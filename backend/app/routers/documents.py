import hashlib
import shutil
import uuid
from pathlib import Path
from typing import List, Optional
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.config import DOCUMENTS_DIR
from app.models import User, SafetyDocument, DocumentChunk
from app.schemas import (
    SafetyDocumentRead,
    SafetyDocumentDetail,
    DocumentChunkRead,
    DocumentSearchRequest,
    DocumentSearchResult,
    AISearchAnswer
)
from app.security import get_current_user
from app.document_engine import (
    DocumentExtractor,
    DocumentChunker,
    SemanticSearchEngine,
    AISearchSynthesizer,
    DocumentClassifier,
    DocumentKeywordExtractor,
    DocumentErrorDetector
)

router = APIRouter(prefix="/api/documents", tags=["Safety Documents & OCR AI Search"])


@router.get("", response_model=List[SafetyDocumentRead])
def list_documents(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve all scanned workplace safety documents."""
    docs = db.query(SafetyDocument).order_by(SafetyDocument.uploaded_at.desc()).all()
    return docs


@router.get("/{doc_id}", response_model=SafetyDocumentDetail)
def get_document_details(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get full details and chunk breakdown of a safety document."""
    doc = db.query(SafetyDocument).filter(SafetyDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Safety document not found")
    return doc


@router.get("/{doc_id}/chunks", response_model=List[DocumentChunkRead])
def get_document_chunks(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get all structured chunks for a specific document."""
    chunks = db.query(DocumentChunk).filter(DocumentChunk.document_id == doc_id).order_by(DocumentChunk.chunk_index.asc()).all()
    return chunks


@router.post("/upload", response_model=SafetyDocumentDetail)
async def upload_document(
    file: UploadFile = File(...),
    title: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Upload a PDF or document.
    Extracts text, classifies document type, extracts keywords, audits for errors, and creates semantic search index.
    """
    allowed_exts = [".pdf", ".docx", ".doc", ".png", ".jpg", ".jpeg", ".webp", ".txt", ".md", ".csv"]
    file_ext = Path(file.filename or "").suffix.lower()
    if file_ext not in allowed_exts:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{file_ext}'. Allowed formats: PDF, DOCX, DOC, TXT, MD, CSV, PNG, JPG, JPEG, WEBP"
        )

    MAX_DOC_SIZE_BYTES = 25 * 1024 * 1024  # 25 MB limit

    # Generate unique filename and save to storage
    doc_uuid = uuid.uuid4().hex[:12]
    clean_stem = Path(file.filename or "document").stem[:40].replace(" ", "_")
    saved_filename = f"doc_{clean_stem}_{doc_uuid}{file_ext}"
    saved_path = DOCUMENTS_DIR / saved_filename

    with open(saved_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    file_size = saved_path.stat().st_size
    if file_size == 0:
        saved_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty (0 bytes). Please upload a valid safety document."
        )
    if file_size > MAX_DOC_SIZE_BYTES:
        saved_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=413,
            detail=f"File size ({round(file_size / (1024 * 1024), 1)} MB) exceeds the 25 MB security limit."
        )

    # Compute SHA-256 content hash to avoid duplicate embedding generation
    sha256_hash = hashlib.sha256()
    with open(saved_path, "rb") as f:
        for byte_block in iter(lambda: f.read(65536), b""):
            sha256_hash.update(byte_block)
    content_hash = sha256_hash.hexdigest()

    existing_docs = db.query(SafetyDocument).filter(SafetyDocument.status == "READY").all()
    for ed in existing_docs:
        meta = ed.metadata_info or {}
        if meta.get("content_hash") == content_hash or (ed.filename == file.filename and ed.file_size == file_size and ed.chunk_count > 0):
            # Clean up redundant file copy
            saved_path.unlink(missing_ok=True)
            # Ensure ChromaDB vectors exist without duplicating
            try:
                from app.chroma_service import ChromaVectorStore
                ChromaVectorStore.ensure_document_indexed(ed, db)
            except Exception as chroma_err:
                print(f"[Documents Router] Chroma verification notice: {chroma_err}")
            return ed

    doc_title = title.strip() if (title and title.strip()) else (file.filename or "Document").replace(file_ext, "").replace("_", " ").title()

    # Create Document record in PROCESSING state
    document = SafetyDocument(
        title=doc_title,
        filename=file.filename or saved_filename,
        file_path=f"/storage/documents/{saved_filename}",
        file_size=file_size,
        file_type=file.content_type or "application/pdf",
        total_pages=1,
        chunk_count=0,
        ocr_engine_used="VisionDesk High-Fidelity Text Engine",
        status="PROCESSING",
        uploader_id=current_user.id
    )
    db.add(document)
    db.commit()
    db.refresh(document)

    try:
        # Step 1: High-Fidelity Document Text & Layout Extraction
        pages_data, engine_used = DocumentExtractor.extract_document(
            saved_path,
            mime_type=file.content_type or "application/pdf"
        )

        total_pages = len(pages_data)
        document.total_pages = total_pages
        document.ocr_engine_used = engine_used

        # Aggregate full document text
        full_text = "\n\n".join(p.get("text", "") for p in pages_data).strip()
        if not full_text or len(full_text) < 10:
            raise ValueError("No readable text could be extracted from this document. If this is a corrupt or blank PDF, please upload a readable file.")

        # Step 2: Intelligent Document Type Classification (e.g. Research Paper, Safety Standard, SOP)
        doc_type, doc_type_conf = DocumentClassifier.classify_document(full_text, file.filename or saved_filename)
        document.document_type = doc_type

        # Step 3: Important Keyword Extraction
        keywords = DocumentKeywordExtractor.extract_keywords(full_text, top_n=12)
        document.keywords = keywords

        # Step 4: Document Quality & Error Audit
        detected_errors = DocumentErrorDetector.find_errors(pages_data, full_text, doc_type)
        document.detected_errors = detected_errors

        # Step 5: Intelligent Chunking
        raw_chunks = DocumentChunker.chunk_pages(pages_data, target_chunk_size=550, chunk_overlap=100)
        if not raw_chunks:
            raise ValueError("Document yielded zero valid text chunks for vector indexing.")

        # Step 6: Save Chunks to Database
        chunk_objects = []
        for c in raw_chunks:
            chunk_obj = DocumentChunk(
                document_id=document.id,
                chunk_index=c["chunk_index"],
                page_number=c["page_number"],
                content=c["content"],
                section_title=c.get("section_title"),
                token_count=c.get("token_count", 0),
                char_start=c.get("char_start", 0),
                char_end=c.get("char_end", 0),
                metadata_info={"page": c["page_number"]}
            )
            chunk_objects.append(chunk_obj)

        db.bulk_save_objects(chunk_objects)
        document.chunk_count = len(chunk_objects)
        document.status = "READY"

        avg_tokens = round(sum(c.get("token_count", 0) for c in raw_chunks) / max(1, len(raw_chunks)), 1)
        total_tokens = sum(c.get("token_count", 0) for c in raw_chunks)
        document.metadata_info = {
            "content_hash": content_hash,
            "classification_confidence": round(doc_type_conf * 100, 1),
            "total_chunks": len(raw_chunks),
            "avg_tokens_per_chunk": avg_tokens,
            "total_tokens": total_tokens,
            "chunk_overlap": 100,
            "target_chunk_size": 550,
            "clean_pages": sum(1 for p in pages_data if len(p.get("text", "").strip()) > 0),
            "errors_count": len([e for e in detected_errors if e.get("severity") == "error"]),
            "warnings_count": len([e for e in detected_errors if e.get("severity") == "warning"]),
            "info_count": len([e for e in detected_errors if e.get("severity") == "info"]),
        }

        document.summary = f"Classified as {doc_type} ({int(doc_type_conf*100)}% match). Indexed {len(chunk_objects)} semantic chunks across {total_pages} page(s) with {len(keywords)} key terms extracted."
        db.commit()
        db.refresh(document)

        # Step 7: Index chunks in persistent ChromaDB vector store
        try:
            from app.chroma_service import ChromaVectorStore
            ChromaVectorStore.add_document_chunks(
                document_id=document.id,
                document_title=document.title,
                category=document.document_type or "General Safety",
                chunks=raw_chunks
            )
        except Exception as chroma_err:
            print(f"[Documents Router] Notice indexing chunks to ChromaDB: {chroma_err}")

    except ValueError as ve:
        db.delete(document)
        db.commit()
        saved_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        document.status = "FAILED"
        document.summary = f"Extraction failed: {str(e)}"
        db.commit()
        raise HTTPException(status_code=400 if "PDF" in str(e) or "pdf" in str(e).lower() else 500, detail=f"Failed to process and chunk document: {str(e)}")

    return document


@router.delete("/{doc_id}")
def delete_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Delete a safety document and its chunks."""
    doc = db.query(SafetyDocument).filter(SafetyDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Safety document not found")

    # Delete local file if present
    try:
        file_name = Path(doc.file_path).name
        local_path = DOCUMENTS_DIR / file_name
        if local_path.exists():
            local_path.unlink()
    except Exception:
        pass

    # Delete from ChromaDB vector store
    try:
        from app.chroma_service import ChromaVectorStore
        ChromaVectorStore.delete_document_chunks(doc_id)
    except Exception as e:
        print(f"[Documents Router] Notice deleting from ChromaDB: {e}")

    db.delete(doc)
    db.commit()
    return {"message": f"Safety document #{doc_id} deleted successfully."}


@router.post("/{doc_id}/search", response_model=DocumentSearchResult)
def search_document(
    doc_id: int,
    search_req: DocumentSearchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """AI Semantic Search within a specific safety document."""
    doc = db.query(SafetyDocument).filter(SafetyDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    chunks_query = db.query(DocumentChunk).filter(DocumentChunk.document_id == doc_id).all()
    if not chunks_query:
        return DocumentSearchResult(
            query=search_req.query,
            total_chunks_matched=0,
            matched_chunks=[],
            ai_answer=AISearchAnswer(
                summary=f"No chunks available in '{doc.title}'.",
                key_points=["Document contains no indexed text."],
                confidence_score=0.0,
                citations=[],
                actionable_directive=None
            )
        )

    # Convert to chunk dicts
    chunk_dicts = [
        {
            "id": c.id,
            "document_id": c.document_id,
            "chunk_index": c.chunk_index,
            "page_number": c.page_number,
            "content": c.content,
            "section_title": c.section_title or f"Page {c.page_number}",
            "token_count": c.token_count,
            "char_start": c.char_start,
            "char_end": c.char_end
        }
        for c in chunks_query
    ]

    # Perform hybrid semantic search
    matched_chunks_data = SemanticSearchEngine.search_chunks(
        query=search_req.query,
        chunks=chunk_dicts,
        top_k=search_req.top_k,
        min_score=search_req.min_score
    )

    # Generate AI Synthesized Answer
    ai_answer_dict = AISearchSynthesizer.synthesize_answer(
        query=search_req.query,
        matched_chunks=matched_chunks_data,
        document_title=doc.title
    )

    matched_chunk_models = [
        DocumentChunkRead(
            id=c["id"],
            document_id=c["document_id"],
            chunk_index=c["chunk_index"],
            page_number=c["page_number"],
            content=c["content"],
            section_title=c.get("section_title"),
            token_count=c.get("token_count", 0),
            char_start=c.get("char_start", 0),
            char_end=c.get("char_end", 0),
            similarity_score=c.get("similarity_score"),
            highlight=c.get("highlight")
        )
        for c in matched_chunks_data
    ]

    return DocumentSearchResult(
        query=search_req.query,
        total_chunks_matched=len(matched_chunk_models),
        matched_chunks=matched_chunk_models,
        ai_answer=AISearchAnswer(**ai_answer_dict)
    )


@router.post("/search-all", response_model=DocumentSearchResult)
def search_all_documents(
    search_req: DocumentSearchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """AI Semantic Search across ALL safety documents in the database."""
    chunks_query = db.query(DocumentChunk).join(SafetyDocument).filter(SafetyDocument.status == "READY").all()
    if not chunks_query:
        return DocumentSearchResult(
            query=search_req.query,
            total_chunks_matched=0,
            matched_chunks=[],
            ai_answer=AISearchAnswer(
                summary="No safety documents have been scanned and indexed yet.",
                key_points=["Upload a safety PDF or manual to begin scanning."],
                confidence_score=0.0,
                citations=[],
                actionable_directive="Upload documents or click 'Load OSHA Standard Sample' to seed safety guidelines."
            )
        )

    chunk_dicts = [
        {
            "id": c.id,
            "document_id": c.document_id,
            "chunk_index": c.chunk_index,
            "page_number": c.page_number,
            "content": c.content,
            "section_title": c.section_title or f"Page {c.page_number}",
            "token_count": c.token_count,
            "char_start": c.char_start,
            "char_end": c.char_end
        }
        for c in chunks_query
    ]

    matched_chunks_data = SemanticSearchEngine.search_chunks(
        query=search_req.query,
        chunks=chunk_dicts,
        top_k=search_req.top_k,
        min_score=search_req.min_score
    )

    ai_answer_dict = AISearchSynthesizer.synthesize_answer(
        query=search_req.query,
        matched_chunks=matched_chunks_data,
        document_title="All Safety Documentation"
    )

    matched_chunk_models = [
        DocumentChunkRead(
            id=c["id"],
            document_id=c["document_id"],
            chunk_index=c["chunk_index"],
            page_number=c["page_number"],
            content=c["content"],
            section_title=c.get("section_title"),
            token_count=c.get("token_count", 0),
            char_start=c.get("char_start", 0),
            char_end=c.get("char_end", 0),
            similarity_score=c.get("similarity_score"),
            highlight=c.get("highlight")
        )
        for c in matched_chunks_data
    ]

    return DocumentSearchResult(
        query=search_req.query,
        total_chunks_matched=len(matched_chunk_models),
        matched_chunks=matched_chunk_models,
        ai_answer=AISearchAnswer(**ai_answer_dict)
    )


@router.post("/seed-sample", response_model=SafetyDocumentDetail)
def seed_sample_document(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Seeds a comprehensive OSHA 1926 Workplace Safety Standard document with pre-indexed chunks."""
    existing = db.query(SafetyDocument).filter(SafetyDocument.title.like("%OSHA 1926%")).first()
    if existing:
        return existing

    sample_doc_title = "OSHA 1926 Workplace Construction Safety & PPE Policy Manual"
    sample_filename = "osha_1926_construction_safety_manual.pdf"
    target_path = DOCUMENTS_DIR / sample_filename

    # If test_ins.pdf exists, copy or generate standard content
    from reportlab.lib.pagesizes import letter
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib import colors

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Heading1'],
        fontSize=20,
        leading=24,
        textColor=colors.HexColor('#0f172a'),
        spaceAfter=14
    )
    h2_style = ParagraphStyle(
        'DocH2',
        parent=styles['Heading2'],
        fontSize=14,
        leading=18,
        textColor=colors.HexColor('#d97706'),
        spaceBefore=12,
        spaceAfter=6
    )
    body_style = ParagraphStyle(
        'DocBody',
        parent=styles['Normal'],
        fontSize=10,
        leading=14,
        textColor=colors.HexColor('#334155'),
        spaceAfter=8
    )

    doc_pdf = SimpleDocTemplate(str(target_path), pagesize=letter, rightMargin=40, leftMargin=40, topMargin=40, bottomMargin=40)
    story = [
        Paragraph("OSHA 1926 Comprehensive Construction Safety & PPE Manual", title_style),
        Paragraph("SafeVision AI Mandatory Workplace Compliance Guidelines • Revision 4.2", body_style),
        Spacer(1, 15),

        Paragraph("SECTION 1: PERSONAL PROTECTIVE EQUIPMENT (PPE) MANDATES (1926.95)", h2_style),
        Paragraph("1.1 Head Protection (1926.100): All employees working in areas where there is a possible danger of head injury from impact, falling or flying objects, or from electrical shock and burns, shall be protected by protective helmets meeting ANSI Z89.1 standards. Hard hats must be inspected daily for cracks, dents, and suspension wear. Chin straps are mandatory when working at heights exceeding 6 feet or in high wind conditions.", body_style),
        Paragraph("1.2 High-Visibility Safety Apparel (1926.201): All workers exposed to public vehicular traffic, heavy construction equipment, or operating in low-light environments must wear ANSI/ISEA 107 Class 2 or Class 3 high-visibility safety vests with 360-degree retroreflective striping. Vests must remain fully zipped and clean at all times.", body_style),
        Paragraph("1.3 Protective Footwear (1926.96): Steel-toe or ASTM F2413 compliant safety boots with puncture-resistant soles and ankle support are mandatory on all active construction sites. Tennis shoes, sandals, or soft leather boots are strictly prohibited.", body_style),
        Spacer(1, 10),

        Paragraph("SECTION 2: FALL PROTECTION & WORKING AT HEIGHTS (1926.501)", h2_style),
        Paragraph("2.1 Duty to Have Fall Protection: Employers must provide fall protection systems whenever an employee is on a walking/working surface with an unprotected side or edge that is 6 feet (1.8 m) or more above a lower level. Approved systems include guardrail systems, safety net systems, or personal fall arrest systems (PFAS).", body_style),
        Paragraph("2.2 Personal Fall Arrest Systems (1926.502): PFAS components including full body harnesses, shock-absorbing lanyards, and self-retracting lifelines (SRLs) must be inspected prior to each shift. Harness D-rings must be centered between shoulder blades. Anchorage points must be capable of supporting at least 5,000 lbs (22.2 kN) per employee attached.", body_style),
        Paragraph("2.3 Scaffolding Regulations (1926.451): Scaffolds must be erected, moved, dismantled, or altered only under the supervision of a competent person. Guardrails (top-rail at 38 to 45 inches and mid-rail) and toe-boards (minimum 3.5 inches high) are required on all open sides of platforms 10 feet or higher.", body_style),
        Spacer(1, 10),

        Paragraph("SECTION 3: HAZARD COMMUNICATION & CHEMICAL PROTOCOLS (1910.1200)", h2_style),
        Paragraph("3.1 Safety Data Sheets (SDS): Up-to-date SDS sheets must be readily accessible in the site safety office for every chemical and solvent stored on-site. Chemical secondary containers must be labeled with GHS pictograms, product identifiers, and hazard statements.", body_style),
        Paragraph("3.2 Eye & Face Protection (1926.102): ANSI Z87.1 approved safety glasses with side shields, chemical splash goggles, or full-face shields are mandatory during welding, grinding, cutting, chemical handling, and pneumatic tool operations.", body_style),
        Spacer(1, 10),

        Paragraph("SECTION 4: VIOLATIONS, ENFORCEMENT & ESCALATION MATRIX", h2_style),
        Paragraph("4.1 Tier 1 Infraction (Minor): Improperly worn PPE (e.g. unzipped vest) results in an immediate verbal safety correction, written field note, and re-inspection within 60 minutes.", body_style),
        Paragraph("4.2 Tier 2 Infraction (Severe): Missing hard hat or safety boots in active zones triggers immediate work stoppage for the worker, mandatory safety refresher training, and a formal safety violation logged into SafeVision AI.", body_style),
        Paragraph("4.3 Tier 3 Infraction (Critical): Working at height exceeding 6 feet without fall arrest or tampering with safety guardrails incurs immediate site expulsion, disciplinary hearing, and a critical incident report forwarded to OSHA and executive management.", body_style)
    ]
    doc_pdf.build(story)

    # Now extract and chunk it
    pages_data, engine_used = DocumentExtractor.extract_document(target_path, mime_type="application/pdf")
    full_text = "\n\n".join(p.get("text", "") for p in pages_data)
    doc_type, _ = DocumentClassifier.classify_document(full_text, sample_filename)
    keywords = DocumentKeywordExtractor.extract_keywords(full_text, top_n=12)
    detected_errors = DocumentErrorDetector.find_errors(pages_data, full_text, doc_type)
    raw_chunks = DocumentChunker.chunk_pages(pages_data, target_chunk_size=500, chunk_overlap=80)

    avg_tokens = round(sum(c.get("token_count", 0) for c in raw_chunks) / max(1, len(raw_chunks)), 1)
    total_tokens = sum(c.get("token_count", 0) for c in raw_chunks)
    meta_info = {
        "classification_confidence": 98.0,
        "total_chunks": len(raw_chunks),
        "avg_tokens_per_chunk": avg_tokens,
        "total_tokens": total_tokens,
        "chunk_overlap": 80,
        "target_chunk_size": 500,
        "clean_pages": len(pages_data),
        "errors_count": len([e for e in detected_errors if e.get("severity") == "error"]),
        "warnings_count": len([e for e in detected_errors if e.get("severity") == "warning"]),
        "info_count": len([e for e in detected_errors if e.get("severity") == "info"]),
    }

    doc_record = SafetyDocument(
        title=sample_doc_title,
        filename=sample_filename,
        file_path=f"/storage/documents/{sample_filename}",
        file_size=target_path.stat().st_size,
        file_type="application/pdf",
        total_pages=len(pages_data),
        chunk_count=len(raw_chunks),
        ocr_engine_used=engine_used,
        status="READY",
        document_type=doc_type,
        keywords=keywords,
        detected_errors=detected_errors,
        metadata_info=meta_info,
        summary="Comprehensive OSHA 1926 construction workplace safety, PPE standards, fall protection, and violation enforcement guidelines.",
        uploader_id=current_user.id
    )
    db.add(doc_record)
    db.commit()
    db.refresh(doc_record)

    for c in raw_chunks:
        chunk_obj = DocumentChunk(
            document_id=doc_record.id,
            chunk_index=c["chunk_index"],
            page_number=c["page_number"],
            content=c["content"],
            section_title=c.get("section_title"),
            token_count=c.get("token_count", 0),
            char_start=c.get("char_start", 0),
            char_end=c.get("char_end", 0),
            metadata_info={"page": c["page_number"]}
        )
        db.add(chunk_obj)

    db.commit()
    db.refresh(doc_record)
    return doc_record

