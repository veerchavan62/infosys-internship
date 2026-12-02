import re
import operator
from typing import TypedDict, Annotated, List, Dict, Any, Optional
from datetime import datetime, timedelta
from langgraph.graph import StateGraph, START, END
from langchain_core.runnables import RunnableConfig
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import Inspection, Violation, Detection, Site, SafetyDocument, DocumentChunk
from app.chroma_service import ChromaVectorStore
from app.document_engine import SemanticSearchEngine
from app.gemini_service import gemini_service
from app.routers.knowledge_assistant import _retrieve_grounded_chunks, classify_user_intent


class VisionDeskState(TypedDict, total=False):
    """Structured workflow state for VisionDesk AI LangGraph Agentic Pipeline."""
    question: str
    conversation_history: List[Dict[str, str]]
    document_id: Optional[int]
    site_id: Optional[int]
    user_role: str
    assigned_site_id: Optional[int]
    top_k: int

    # Node 1 outputs
    intent: str  # "general" | "visual" | "document" | "both"
    sub_intent: str
    keywords: List[str]
    entities: Dict[str, Any]

    # Node 2 outputs (Visual Detection Retrieval)
    visual_findings: List[Dict[str, Any]]
    visual_summary: Dict[str, Any]

    # Node 3 outputs (Document Retrieval)
    document_chunks: List[Dict[str, Any]]
    citations: List[Dict[str, Any]]

    # Node 4 outputs (AI Answer Generation)
    draft_answer: str
    llm_provider: str
    suggested_followups: List[str]

    # Node 5 outputs (Answer Validation)
    final_answer: str
    validation_status: str  # "VALID" | "REGENERATED" | "INSUFFICIENT_INFO" | "DIRECT_CHAT"
    validation_notes: str
    needs_regeneration: bool
    retry_count: int

    # Parallel-safe trace log
    execution_trace: Annotated[List[str], operator.add]


def _get_db_from_config(config: Optional[RunnableConfig]) -> tuple[Session, bool]:
    """Retrieves request DB session from LangGraph RunnableConfig or opens a scoped session."""
    if config and isinstance(config, dict):
        db = config.get("configurable", {}).get("db")
        if db is not None:
            return db, False
    return SessionLocal(), True


# ---------------------------------------------------------------------------
# NODE 1: Query Analysis Node
# ---------------------------------------------------------------------------
def query_analysis_node(state: VisionDeskState) -> Dict[str, Any]:
    """
    Analyzes user question, determines intent, extracts keywords/entities,
    and routes to document retrieval, visual detection retrieval, both, or direct chat.
    """
    question = (state.get("question") or "").strip()
    history = state.get("conversation_history") or []
    q_lower = question.lower()
    q_norm = re.sub(r"[^\w\s#]", "", q_lower).strip()
    q_words = q_norm.split()

    # Extract domain keywords & entities
    ppe_entities = [k for k in ["helmet", "hard hat", "vest", "high-vis", "boots", "footwear", "gloves", "goggles", "harness"] if k in q_lower]
    worker_matches = re.findall(r"worker\s*#?\s*(\d+)", q_lower)
    standard_matches = re.findall(r"(?:osha|cfr|ansi|astm)\s*[0-9a-zA-Z\.\-]+", q_lower)

    stopwords = {"the", "a", "an", "is", "are", "was", "were", "what", "which", "who", "how", "why", "where", "when", "show", "me", "give", "tell", "in", "on", "of", "to", "for", "and", "or", "with", "about", "our", "this", "that"}
    keywords = [w for w in q_words if len(w) > 2 and w not in stopwords][:10]

    entities = {
        "ppe_types": ppe_entities,
        "worker_ids": worker_matches,
        "standards": standard_matches,
        "mentions_video": any(w in q_lower for w in ["video", "cctv", "stream", "footage", "clip"]),
        "mentions_image": any(w in q_lower for w in ["image", "photo", "picture", "snapshot", "frame"]),
    }

    # Intent routing classification
    sub_intent = classify_user_intent(question, history)

    visual_triggers = [
        "inspection", "inspections", "detected", "detection", "detections", "violator", "violators",
        "recent violation", "open violation", "resolved violation", "pending violation", "missing helmet",
        "missing vest", "missing boots", "how many violation", "total violation", "safety score",
        "compliance rate", "compliance percentage", "site a", "metro tower", "skyline bridge", "harbor",
        "worker #", "this worker", "this man", "video", "cctv", "footage", "image", "uploaded media",
        "audit log", "summary stats", "kpi", "our violation", "our recent"
    ]
    doc_triggers = [
        "policy", "policies", "manual", "document", "pdf", "osha", "29 cfr", "ansi", "astm",
        "regulation", "standard", "guideline", "procedure", "sop", "rule", "section", "page",
        "requirement", "mandate", "uploaded doc", "citation", "source", "chapter", "escalation"
    ]

    wants_visual = (
        any(t in q_lower for t in visual_triggers)
        or bool(worker_matches)
        or ("violation" in q_lower and any(w in q_lower for w in ["recent", "our", "current", "open", "resolved", "pending", "flagged", "today", "detected"]))
    )
    wants_doc = any(t in q_lower for t in doc_triggers) or bool(state.get("document_id"))

    if sub_intent == "general_chat" and not wants_visual and not wants_doc:
        routing_intent = "general"
    elif wants_visual and wants_doc:
        routing_intent = "both"
    elif wants_visual:
        routing_intent = "visual"
    else:
        # Default substantive workplace safety queries go to RAG document retrieval
        routing_intent = "document"

    return {
        "intent": routing_intent,
        "sub_intent": sub_intent,
        "keywords": keywords,
        "entities": entities,
        "execution_trace": [f"query_analysis(intent={routing_intent}, keywords={keywords[:4]})"]
    }


def route_after_analysis(state: VisionDeskState):
    """Conditional routing edge based on Query Analysis Node output."""
    intent = state.get("intent", "document")
    if intent == "general":
        return "ai_answer_generation"
    if intent == "visual":
        return "visual_detection_retrieval"
    if intent == "both":
        return ["visual_detection_retrieval", "document_retrieval"]
    return "document_retrieval"


# ---------------------------------------------------------------------------
# NODE 2: Visual Detection Retrieval Node
# ---------------------------------------------------------------------------
def visual_detection_retrieval_node(state: VisionDeskState, config: RunnableConfig) -> Dict[str, Any]:
    """
    Retrieves actual inspection records, image/video detection stats, and PPE violations
    from the existing SQLite database. Never fabricates visual findings.
    """
    db, should_close = _get_db_from_config(config)
    try:
        site_id = state.get("site_id")
        user_role = state.get("user_role", "admin")
        assigned_site_id = state.get("assigned_site_id")
        entities = state.get("entities") or {}
        q_lower = (state.get("question") or "").lower()

        ins_q = db.query(Inspection)
        viol_q = db.query(Violation)

        if user_role == "supervisor" and assigned_site_id:
            ins_q = ins_q.filter(Inspection.site_id == assigned_site_id)
            viol_q = viol_q.filter(Violation.site_id == assigned_site_id)
        elif site_id:
            ins_q = ins_q.filter(Inspection.site_id == site_id)
            viol_q = viol_q.filter(Violation.site_id == site_id)

        # Optional media type filtering
        if entities.get("mentions_video") and not entities.get("mentions_image"):
            ins_q = ins_q.filter(Inspection.media_type == "video")
        elif entities.get("mentions_image") and not entities.get("mentions_video"):
            ins_q = ins_q.filter(Inspection.media_type == "image")

        all_inspections = ins_q.order_by(Inspection.upload_timestamp.desc()).all()
        all_violations = viol_q.order_by(Violation.created_at.desc()).all()
        sites_map = {s.id: s.name for s in db.query(Site).all()}

        # Filter violations if user asked about specific PPE or status
        filtered_viols = all_violations
        ppe_types = entities.get("ppe_types") or []
        if "helmet" in ppe_types or "hard hat" in ppe_types:
            v_sub = [v for v in filtered_viols if "helmet" in v.violation_type.lower()]
            if v_sub:
                filtered_viols = v_sub
        elif "vest" in ppe_types or "high-vis" in ppe_types:
            v_sub = [v for v in filtered_viols if "vest" in v.violation_type.lower()]
            if v_sub:
                filtered_viols = v_sub
        elif "boots" in ppe_types or "footwear" in ppe_types:
            v_sub = [v for v in filtered_viols if "boot" in v.violation_type.lower()]
            if v_sub:
                filtered_viols = v_sub

        if "resolved" in q_lower and "open" not in q_lower and "pending" not in q_lower:
            v_sub = [v for v in filtered_viols if v.status == "Resolved"]
            if v_sub:
                filtered_viols = v_sub
        elif "open" in q_lower or "pending" in q_lower:
            v_sub = [v for v in filtered_viols if v.status in ("Open", "Under Review")]
            if v_sub:
                filtered_viols = v_sub

        total_ins = len(all_inspections)
        avg_score = round(sum(i.safety_score for i in all_inspections) / total_ins, 1) if total_ins > 0 else 100.0
        avg_h = round(sum(i.helmet_compliance for i in all_inspections) / total_ins, 1) if total_ins > 0 else 100.0
        avg_v = round(sum(i.vest_compliance for i in all_inspections) / total_ins, 1) if total_ins > 0 else 100.0
        avg_b = round(sum(i.boots_compliance for i in all_inspections) / total_ins, 1) if total_ins > 0 else 100.0
        comp_pct = round(avg_h * 0.40 + avg_v * 0.35 + avg_b * 0.25, 1)

        total_v = len(all_violations)
        resolved_v = sum(1 for v in all_violations if v.status == "Resolved")
        open_v = sum(1 for v in all_violations if v.status == "Open")
        review_v = sum(1 for v in all_violations if v.status == "Under Review")

        visual_summary = {
            "total_inspections": total_ins,
            "image_inspections": sum(1 for i in all_inspections if i.media_type == "image"),
            "video_inspections": sum(1 for i in all_inspections if i.media_type == "video"),
            "total_workers_detected": sum(i.workers_detected for i in all_inspections),
            "average_safety_score": avg_score,
            "compliance_percentage": comp_pct,
            "total_violations": total_v,
            "resolved_violations": resolved_v,
            "pending_violations": open_v + review_v,
            "helmet_compliance": avg_h,
            "vest_compliance": avg_v,
            "boots_compliance": avg_b,
        }

        findings = []
        for ins in all_inspections[:5]:
            findings.append({
                "record_type": "inspection",
                "id": ins.id,
                "site_name": sites_map.get(ins.site_id, f"Site #{ins.site_id}"),
                "media_type": ins.media_type,
                "filename": ins.original_filename,
                "status": ins.status,
                "safety_score": round(ins.safety_score, 1),
                "workers_detected": ins.workers_detected,
                "timestamp": ins.upload_timestamp.strftime("%Y-%m-%d %H:%M"),
            })

        for viol in filtered_viols[:6]:
            findings.append({
                "record_type": "violation",
                "id": viol.id,
                "inspection_id": viol.inspection_id,
                "site_name": sites_map.get(viol.site_id, f"Site #{viol.site_id}"),
                "worker_label": viol.worker_label,
                "violation_type": viol.violation_type.replace("_", " ").title(),
                "severity": viol.severity.upper(),
                "status": viol.status,
                "confidence": round(viol.confidence * 100, 1),
                "notes": viol.review_notes or "PPE non-compliance flagged by YOLOv8",
                "timestamp": viol.created_at.strftime("%Y-%m-%d %H:%M"),
            })

        return {
            "visual_findings": findings,
            "visual_summary": visual_summary,
            "execution_trace": [f"visual_detection_retrieval(inspections={total_ins}, violations={total_v})"]
        }
    finally:
        if should_close:
            db.close()


# ---------------------------------------------------------------------------
# NODE 3: Document Retrieval Node
# ---------------------------------------------------------------------------
def document_retrieval_node(state: VisionDeskState, config: RunnableConfig) -> Dict[str, Any]:
    """
    Performs semantic similarity search via ChromaDB + BM25 hybrid ranking,
    preserving exact document titles, page numbers, sections, and excerpts.
    """
    db, should_close = _get_db_from_config(config)
    try:
        question = (state.get("question") or "").strip()
        document_id = state.get("document_id")
        top_k = int(state.get("top_k") or 5)

        chunks = _retrieve_grounded_chunks(
            query=question,
            db=db,
            document_id=document_id,
            top_k=top_k
        )

        citations = []
        seen = set()
        for c in chunks:
            doc = db.query(SafetyDocument).filter(SafetyDocument.id == c["document_id"]).first()
            doc_title = doc.title if doc else c.get("document_title", "Safety Document")
            file_url = doc.file_path if doc else None
            page = int(c.get("page_number", 1))
            sec = c.get("section_title") or f"Page {page}"
            key = (c["document_id"], page, sec)
            if key in seen:
                continue
            seen.add(key)
            text = (c.get("content") or "").strip()
            excerpt = text[:320] + ("..." if len(text) > 320 else "")
            citations.append({
                "document_id": c["document_id"],
                "document_title": doc_title,
                "category": c.get("category", "Safety Policy"),
                "page_number": page,
                "section_title": sec,
                "chunk_index": int(c.get("chunk_index", 0)),
                "supporting_excerpt": excerpt,
                "confidence_score": round(float(c.get("score", 0.85)), 2),
                "retrieval_method": c.get("source", "ChromaDB Vector Search"),
                "file_url": file_url,
            })

        return {
            "document_chunks": chunks,
            "citations": citations,
            "execution_trace": [f"document_retrieval(chunks={len(chunks)}, citations={len(citations)})"]
        }
    finally:
        if should_close:
            db.close()


# ---------------------------------------------------------------------------
# NODE 4: AI Answer Generation Node
# ---------------------------------------------------------------------------
def ai_answer_generation_node(state: VisionDeskState) -> Dict[str, Any]:
    """
    Generates a clear, strictly grounded response using Google Gemini LLM
    (with deterministic offline fallback) from retrieved visual and/or document context.
    """
    question = (state.get("question") or "").strip()
    intent = state.get("intent", "document")
    sub_intent = state.get("sub_intent", "company_policy")
    history = state.get("conversation_history") or []
    chunks = state.get("document_chunks") or []
    visual_summary = state.get("visual_summary") or {}
    visual_findings = state.get("visual_findings") or []
    retry_count = int(state.get("retry_count") or 0)
    validation_notes = state.get("validation_notes") or ""

    # Case 1: General conversational message
    if intent == "general":
        if gemini_service.get_api_key():
            res = gemini_service.generate_conversational_reply(question, history)
            if res and res.get("answer"):
                return {
                    "draft_answer": res["answer"],
                    "llm_provider": res.get("llm_provider", "Google Gemini API"),
                    "suggested_followups": res.get("suggested_followups", []),
                    "execution_trace": ["ai_answer_generation(mode=general_chat, llm=gemini)"]
                }
        return {
            "draft_answer": (
                "Hello! I am the VisionDesk AI Assistant. I can analyze your uploaded workplace safety documents, "
                "inspect recent YOLOv8 image and video PPE violations, and verify compliance against OSHA regulations. "
                "What would you like to check today?"
            ),
            "llm_provider": "VisionDesk Assistant Engine",
            "suggested_followups": [
                "What are the mandatory PPE requirements for construction workers?",
                "How many PPE violations were detected recently?",
                "Which OSHA policy applies to missing safety helmets?"
            ],
            "execution_trace": ["ai_answer_generation(mode=general_chat, llm=deterministic)"]
        }

    # Check if retrieval actually produced usable evidence
    has_docs = len(chunks) > 0 and max((c.get("score", 0) for c in chunks), default=0) >= 0.08
    has_visual = bool(visual_summary) and (visual_summary.get("total_inspections", 0) > 0 or len(visual_findings) > 0)

    if intent == "document" and not has_docs:
        return {
            "draft_answer": (
                "Insufficient information was found in the currently uploaded safety documents to answer this question reliably. "
                "Please upload a relevant PDF safety manual or policy document and try again."
            ),
            "llm_provider": "VisionDesk Grounding Guard",
            "suggested_followups": [
                "Summarize the uploaded safety documents.",
                "What are the mandatory PPE requirements?"
            ],
            "execution_trace": ["ai_answer_generation(insufficient_doc_evidence)"]
        }

    if intent == "visual" and not has_visual:
        return {
            "draft_answer": (
                "No visual detection or inspection records were found matching your query in the database. "
                "Run an Image or Video Detection inspection first to generate workplace safety findings."
            ),
            "llm_provider": "VisionDesk Grounding Guard",
            "suggested_followups": [
                "What are the mandatory PPE requirements in our safety policy?",
                "Show overall inspection statistics."
            ],
            "execution_trace": ["ai_answer_generation(insufficient_visual_evidence)"]
        }

    # Format retrieved contexts cleanly for Gemini synthesis
    context_sections = []
    if has_visual:
        v_lines = [
            f"VISUAL INSPECTION SUMMARY (Live Database):",
            f"- Total Inspections: {visual_summary.get('total_inspections', 0)} "
            f"({visual_summary.get('image_inspections', 0)} images, {visual_summary.get('video_inspections', 0)} videos)",
            f"- Workers Detected: {visual_summary.get('total_workers_detected', 0)}",
            f"- Compliance Percentage: {visual_summary.get('compliance_percentage', 0)}% | Avg Safety Score: {visual_summary.get('average_safety_score', 0)}/100",
            f"- PPE Breakdown: Helmet {visual_summary.get('helmet_compliance', 0)}%, Vest {visual_summary.get('vest_compliance', 0)}%, Boots {visual_summary.get('boots_compliance', 0)}%",
            f"- Violations: {visual_summary.get('total_violations', 0)} total ({visual_summary.get('resolved_violations', 0)} resolved, {visual_summary.get('pending_violations', 0)} pending)"
        ]
        insp_items = [f for f in visual_findings if f["record_type"] == "inspection"][:4]
        if insp_items:
            v_lines.append("Recent Inspections:")
            for it in insp_items:
                v_lines.append(f"  * Inspection #{it['id']} ({it['media_type']} '{it['filename']}' at {it['site_name']}): Status={it['status']}, Score={it['safety_score']}%, Workers={it['workers_detected']}")
        viol_items = [f for f in visual_findings if f["record_type"] == "violation"][:5]
        if viol_items:
            v_lines.append("Recent PPE Violations:")
            for vt in viol_items:
                v_lines.append(f"  * Violation #{vt['id']} (Inspection #{vt['inspection_id']}, {vt['site_name']}): {vt['worker_label']} - {vt['violation_type']} [{vt['severity']}, Status={vt['status']}] - {vt['notes']}")
        context_sections.append("\n".join(v_lines))

    if has_docs:
        d_lines = ["SAFETY DOCUMENT EXCERPTS (ChromaDB Vector Search):"]
        for idx, c in enumerate(chunks[:5], 1):
            d_lines.append(
                f"[Source {idx}] Document: \"{c.get('document_title')}\" | Page {c.get('page_number')} | Section: {c.get('section_title')}\n"
                f"Excerpt: {(c.get('content') or '').strip()[:750]}"
            )
        context_sections.append("\n\n".join(d_lines))

    combined_context = "\n\n---\n\n".join(context_sections)
    regeneration_instruction = f"\nPREVIOUS VALIDATION FEEDBACK TO FIX:\n{validation_notes}\n" if retry_count > 0 and validation_notes else ""

    prompt = f"""You are the VisionDesk AI Safety Intelligence Assistant.
Answer the user's question directly and accurately using ONLY the verified context below.

RULES:
1. Do NOT invent policy rules, page numbers, statistics, or inspection results that are not in the provided context.
2. When citing uploaded safety documents, naturally reference the exact document title and page number (e.g., "according to [Document Title], Page [N]").
3. When citing visual detection results, report the exact inspection IDs, worker labels, scores, and counts provided.
4. If the provided context does not contain enough information to answer a part of the question, state that clearly.
5. Keep formatting clean with concise paragraphs and bullet points where helpful.
{regeneration_instruction}
VERIFIED CONTEXT:
{combined_context}

USER QUESTION:
{question}

ANSWER:"""

    if gemini_service.get_api_key():
        gem_res = gemini_service._call_gemini_api(prompt, max_tokens=900)
        if gem_res:
            text, model_name = gem_res
            return {
                "draft_answer": text,
                "llm_provider": f"Google Gemini ({model_name})",
                "suggested_followups": _build_followups(intent),
                "execution_trace": [f"ai_answer_generation(llm={model_name}, retry={retry_count})"]
            }

    # Deterministic Grounded Fallback (zero external LLM dependency)
    fallback_parts = []
    if has_visual:
        fallback_parts.append(
            f"**Workplace Visual Inspection Overview:** Across **{visual_summary['total_inspections']}** inspections "
            f"({visual_summary['image_inspections']} images, {visual_summary['video_inspections']} videos), overall PPE compliance is "
            f"**{visual_summary['compliance_percentage']}%** with **{visual_summary['total_violations']}** total PPE violations "
            f"(**{visual_summary['resolved_violations']}** resolved, **{visual_summary['pending_violations']}** pending)."
        )
        viol_items = [f for f in visual_findings if f["record_type"] == "violation"][:3]
        if viol_items:
            bullets = "\n".join(
                f"• **Violation #{v['id']}** ({v['site_name']}): {v['worker_label']} — {v['violation_type']} ({v['severity']}, {v['status']})"
                for v in viol_items
            )
            fallback_parts.append(bullets)

    if has_docs:
        top = chunks[0]
        doc_title = top.get("document_title", "Safety Document")
        page_num = top.get("page_number", 1)
        snippet = (top.get("content") or "").strip()[:480]
        fallback_parts.append(
            f"Based on **{doc_title}** (Page {page_num}, {top.get('section_title', 'Policy Section')}):\n\n{snippet}"
        )

    return {
        "draft_answer": "\n\n".join(fallback_parts) if fallback_parts else "Insufficient information was found to answer this question.",
        "llm_provider": "VisionDesk Grounded Engine (Offline Fallback)",
        "suggested_followups": _build_followups(intent),
        "execution_trace": [f"ai_answer_generation(llm=deterministic_fallback, retry={retry_count})"]
    }


def _build_followups(intent: str) -> List[str]:
    if intent == "visual":
        return [
            "Which OSHA standards apply to our most frequent PPE violations?",
            "Show me pending safety violations requiring action.",
            "Compare helmet and vest compliance percentages."
        ]
    if intent == "both":
        return [
            "What corrective actions are required by policy for open violations?",
            "Show the exact page reference for head protection rules."
        ]
    return [
        "How many PPE violations have been detected in recent inspections?",
        "What are the escalation steps for repeated non-compliance?",
        "Which OSHA regulations cover high-visibility safety vests?"
    ]


# ---------------------------------------------------------------------------
# NODE 5: Answer Validation Node
# ---------------------------------------------------------------------------
def answer_validation_node(state: VisionDeskState) -> Dict[str, Any]:
    """
    Validates that the generated answer:
    1. Addresses the user's question.
    2. Is grounded in retrieved visual/document evidence without fabricated citations.
    3. Flags insufficient information cleanly or triggers a single targeted regeneration.
    """
    intent = state.get("intent", "document")
    draft = (state.get("draft_answer") or "").strip()
    chunks = state.get("document_chunks") or []
    citations = state.get("citations") or []
    visual_findings = state.get("visual_findings") or []
    visual_summary = state.get("visual_summary") or {}
    retry_count = int(state.get("retry_count") or 0)

    if intent == "general":
        return {
            "final_answer": draft,
            "validation_status": "DIRECT_CHAT",
            "validation_notes": "Conversational response passed directly without retrieval.",
            "needs_regeneration": False,
            "execution_trace": ["answer_validation(status=DIRECT_CHAT)"]
        }

    # Check if retrieval was empty
    has_doc_evidence = len(chunks) > 0 and max((c.get("score", 0) for c in chunks), default=0) >= 0.08
    has_visual_evidence = bool(visual_summary) and (visual_summary.get("total_inspections", 0) > 0 or len(visual_findings) > 0)

    if (intent == "document" and not has_doc_evidence) or (intent == "visual" and not has_visual_evidence) or (intent == "both" and not has_doc_evidence and not has_visual_evidence):
        limitation_msg = (
            draft if "insufficient" in draft.lower() or "no visual" in draft.lower()
            else "Insufficient verified information was found in the uploaded safety documents or inspection records to answer this question accurately."
        )
        return {
            "final_answer": limitation_msg,
            "validation_status": "INSUFFICIENT_INFO",
            "validation_notes": "No sufficiently relevant evidence retrieved; returned explicit limitation notice.",
            "needs_regeneration": False,
            "execution_trace": ["answer_validation(status=INSUFFICIENT_INFO)"]
        }

    # Check answer completeness
    if len(draft) < 25:
        if retry_count < 1:
            return {
                "validation_notes": "Draft answer was too brief. Provide a clear, thorough explanation grounded strictly in the retrieved context.",
                "needs_regeneration": True,
                "retry_count": retry_count + 1,
                "execution_trace": ["answer_validation(retry=draft_too_short)"]
            }
        return {
            "final_answer": "Insufficient detailed evidence was found to compose a complete answer.",
            "validation_status": "INSUFFICIENT_INFO",
            "validation_notes": "Draft remained insufficient after regeneration.",
            "needs_regeneration": False,
            "execution_trace": ["answer_validation(status=INSUFFICIENT_INFO)"]
        }

    # Validate page citations mentioned in text against retrieved pages (prevent hallucinated page refs)
    retrieved_pages = {int(c.get("page_number", 1)) for c in citations}
    mentioned_pages = {int(p) for p in re.findall(r"\bpage\s+(\d+)\b", draft.lower())}
    invalid_pages = mentioned_pages - retrieved_pages if retrieved_pages else set()

    if invalid_pages and retry_count < 1:
        return {
            "validation_notes": f"Do NOT cite page(s) {sorted(invalid_pages)} because they were not in the retrieved chunks. Only reference pages {sorted(retrieved_pages)}.",
            "needs_regeneration": True,
            "retry_count": retry_count + 1,
            "execution_trace": [f"answer_validation(retry=invalid_pages_{sorted(invalid_pages)})"]
        }

    final_status = "REGENERATED" if retry_count > 0 else "VALID"
    notes = (
        f"Verified against {len(citations)} document citation(s)"
        + (f" and {visual_summary.get('total_inspections', 0)} inspection record(s)." if has_visual_evidence else ".")
    )

    return {
        "final_answer": draft,
        "validation_status": final_status,
        "validation_notes": notes,
        "needs_regeneration": False,
        "execution_trace": [f"answer_validation(status={final_status})"]
    }


def route_after_validation(state: VisionDeskState):
    """Conditional edge after Answer Validation: regenerate once if needed, else END."""
    if state.get("needs_regeneration"):
        return "ai_answer_generation"
    return END


# ---------------------------------------------------------------------------
# Compile LangGraph Workflow
# ---------------------------------------------------------------------------
def build_visiondesk_graph():
    builder = StateGraph(VisionDeskState)

    builder.add_node("query_analysis", query_analysis_node)
    builder.add_node("visual_detection_retrieval", visual_detection_retrieval_node)
    builder.add_node("document_retrieval", document_retrieval_node)
    builder.add_node("ai_answer_generation", ai_answer_generation_node)
    builder.add_node("answer_validation", answer_validation_node)

    builder.add_edge(START, "query_analysis")
    builder.add_conditional_edges(
        "query_analysis",
        route_after_analysis,
        {
            "ai_answer_generation": "ai_answer_generation",
            "visual_detection_retrieval": "visual_detection_retrieval",
            "document_retrieval": "document_retrieval",
        }
    )
    builder.add_edge("visual_detection_retrieval", "ai_answer_generation")
    builder.add_edge("document_retrieval", "ai_answer_generation")
    builder.add_edge("ai_answer_generation", "answer_validation")
    builder.add_conditional_edges(
        "answer_validation",
        route_after_validation,
        {
            "ai_answer_generation": "ai_answer_generation",
            END: END,
        }
    )

    return builder.compile()


visiondesk_workflow_app = build_visiondesk_graph()


def run_visiondesk_workflow(
    question: str,
    db: Session,
    conversation_history: Optional[List[Dict[str, str]]] = None,
    document_id: Optional[int] = None,
    site_id: Optional[int] = None,
    user_role: str = "admin",
    assigned_site_id: Optional[int] = None,
    top_k: int = 5,
) -> Dict[str, Any]:
    """Executes the compiled LangGraph workflow and returns structured results."""
    initial_state: VisionDeskState = {
        "question": question,
        "conversation_history": conversation_history or [],
        "document_id": document_id,
        "site_id": site_id,
        "user_role": user_role,
        "assigned_site_id": assigned_site_id,
        "top_k": top_k,
        "retry_count": 0,
        "execution_trace": [],
    }
    final_state = visiondesk_workflow_app.invoke(
        initial_state,
        config={"configurable": {"db": db}}
    )
    return {
        "answer": final_state.get("final_answer") or final_state.get("draft_answer") or "",
        "intent": final_state.get("intent", "document"),
        "sub_intent": final_state.get("sub_intent", "company_policy"),
        "keywords": final_state.get("keywords", []),
        "entities": final_state.get("entities", {}),
        "visual_findings": final_state.get("visual_findings", []),
        "visual_summary": final_state.get("visual_summary", {}),
        "citations": final_state.get("citations", []),
        "retrieved_documents": list(dict.fromkeys([c["document_title"] for c in final_state.get("citations", [])])),
        "page_references": sorted({c["page_number"] for c in final_state.get("citations", [])}),
        "validation_status": final_state.get("validation_status", "VALID"),
        "validation_notes": final_state.get("validation_notes", ""),
        "execution_trace": final_state.get("execution_trace", []),
        "llm_provider": final_state.get("llm_provider", "VisionDesk LangGraph Engine"),
        "suggested_followups": final_state.get("suggested_followups", []),
    }
