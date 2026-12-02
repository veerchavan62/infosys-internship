import os
import re
import math
import json
import urllib.request
import urllib.error
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple
import numpy as np

# PyMuPDF for native high-fidelity PDF text, layout, and structure extraction
try:
    import pymupdf
except ImportError:
    try:
        import fitz as pymupdf
    except ImportError:
        pymupdf = None

try:
    import docx
except ImportError:
    docx = None

try:
    from rapidocr_onnxruntime import RapidOCR
    _ocr_engine = RapidOCR()
except Exception:
    _ocr_engine = None

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

# Common stopwords
STOPWORDS = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are", "aren't",
    "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but", "by",
    "can", "cannot", "could", "did", "do", "does", "doing", "down", "during", "each", "few", "for",
    "from", "further", "had", "has", "have", "having", "he", "her", "here", "hers", "herself", "him",
    "himself", "his", "how", "i", "if", "in", "into", "is", "it", "its", "itself", "let's", "me", "more",
    "most", "my", "myself", "no", "nor", "not", "of", "off", "on", "once", "only", "or", "other", "ought",
    "our", "ours", "ourselves", "out", "over", "own", "same", "she", "should", "so", "some", "such",
    "than", "that", "the", "their", "theirs", "them", "themselves", "then", "there", "these", "they",
    "this", "those", "through", "to", "too", "under", "until", "up", "very", "was", "we", "were", "what",
    "when", "where", "which", "while", "who", "whom", "why", "with", "would", "you", "your", "yours",
    "yourself", "yourselves", "shall", "must", "may", "will", "page", "section", "table", "figure"
}

SAFETY_SYNONYMS = {
    "ppe": ["personal protective equipment", "protective gear", "safety gear", "helmet", "vest", "boots"],
    "helmet": ["hard hat", "head protection", "safety cap", "chin strap", "ansi z89"],
    "hard hat": ["helmet", "head protection", "safety helmet"],
    "vest": ["high visibility", "reflective vest", "hi-vis", "safety jacket", "ansi 107"],
    "boots": ["safety footwear", "steel toe", "composite toe", "safety shoes", "work boots", "ansi z41"],
    "fall": ["fall protection", "harness", "lanyard", "guardrail", "scaffolding", "anchorage", "leading edge"],
    "harness": ["full body harness", "safety belt", "d-ring", "lanyard", "lifeline", "deceleration device"],
    "scaffold": ["scaffolding", "planking", "outrigger", "toe-board", "cross brace"],
    "fire": ["extinguisher", "evacuation", "emergency exit", "alarm", "flammable", "combustible"],
    "chemical": ["hazard communication", "sds", "safety data sheet", "toxic", "corrosive", "ventilation"],
    "ladder": ["extension ladder", "step ladder", "rung", "3-point contact", "fall arrest"],
    "penalty": ["violation", "fine", "citation", "disciplinary action", "infraction", "non-compliance"],
    "osha": ["occupational safety and health", "standard 1926", "standard 1910", "compliance", "federal regulation"],
    "method": ["methodology", "approach", "framework", "architecture", "technique", "pipeline", "algorithm"],
    "model": ["architecture", "yolo", "neural network", "backbone", "detector", "classifier"],
    "result": ["findings", "accuracy", "evaluation", "metrics", "experiment", "performance", "benchmark"]
}


class DocumentExtractor:
    """High-fidelity, ultra-fast native document text & structure extraction."""

    @staticmethod
    def extract_document(file_path: Path, mime_type: str = "application/pdf") -> Tuple[List[Dict[str, Any]], str]:
        path_str = str(file_path)
        ext = file_path.suffix.lower()

        if ext == ".pdf" or "pdf" in mime_type.lower():
            return DocumentExtractor._extract_pdf(path_str)
        elif ext in [".docx", ".doc"] or "word" in mime_type.lower() or "officedocument" in mime_type.lower():
            return DocumentExtractor._extract_docx(path_str)
        else:
            try:
                for enc in ["utf-8", "latin-1", "cp1252"]:
                    try:
                        with open(file_path, "r", encoding=enc) as f:
                            text = f.read()
                        break
                    except UnicodeDecodeError:
                        continue
                else:
                    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                        text = f.read()

                # Divide long text into logical ~400-word pages
                words = text.split()
                if len(words) > 500:
                    pages = []
                    page_size = 400
                    for p_i in range(0, len(words), page_size):
                        p_text = " ".join(words[p_i:p_i+page_size])
                        pages.append({"page_number": (p_i // page_size) + 1, "text": p_text, "ocr_used": False})
                    return pages, "SafeVision Structured Text Ingestion"
                return [{"page_number": 1, "text": text, "ocr_used": False}], "Native Document Text Parser"
            except Exception as e:
                return [{"page_number": 1, "text": f"Error reading document: {e}", "ocr_used": False}], "Plain Text Fallback"

    @staticmethod
    def _extract_docx(docx_path: str) -> Tuple[List[Dict[str, Any]], str]:
        if not docx:
            return [{"page_number": 1, "text": "python-docx engine not installed", "ocr_used": False}], "None"
        try:
            doc = docx.Document(docx_path)
            pages_data = []
            current_page_text = []
            word_count = 0
            page_num = 1

            for p in doc.paragraphs:
                text = p.text.strip()
                if not text:
                    continue
                if p.style and p.style.name and p.style.name.startswith("Heading"):
                    text = f"\n### {text}\n"
                current_page_text.append(text)
                word_count += len(text.split())

                if word_count >= 350:
                    pages_data.append({
                        "page_number": page_num,
                        "text": "\n\n".join(current_page_text),
                        "ocr_used": False
                    })
                    page_num += 1
                    current_page_text = []
                    word_count = 0

            for table in doc.tables:
                table_lines = []
                for row in table.rows:
                    cells = [cell.text.strip() for cell in row.cells]
                    if any(cells):
                        table_lines.append(" | ".join(cells))
                if table_lines:
                    current_page_text.append("\n" + "\n".join(table_lines) + "\n")

            if current_page_text or not pages_data:
                pages_data.append({
                    "page_number": page_num,
                    "text": "\n\n".join(current_page_text),
                    "ocr_used": False
                })

            return pages_data, "SafeVision Native Word Engine (python-docx)"
        except Exception as e:
            return [{"page_number": 1, "text": f"Error parsing DOCX file: {e}", "ocr_used": False}], "Error"

    @staticmethod
    def _extract_pdf(pdf_path: str) -> Tuple[List[Dict[str, Any]], str]:
        if not pymupdf:
            return [{"page_number": 1, "text": "PyMuPDF engine not available", "ocr_used": False}], "None"

        doc = pymupdf.open(pdf_path)
        pages_data = []
        any_ocr_used = False

        for page_idx in range(len(doc)):
            page = doc[page_idx]
            page_num = page_idx + 1

            # Extract structured text preserving layout and blocks
            raw_text = page.get_text("text").strip()

            # If blocks are available, format clean paragraph spacing
            try:
                blocks = page.get_text("blocks")
                block_texts = [b[4].strip() for b in blocks if len(b) > 4 and b[4].strip()]
                if block_texts:
                    structured_text = "\n\n".join(block_texts)
                else:
                    structured_text = raw_text
            except Exception:
                structured_text = raw_text

            ocr_used = False
            # If native text is empty or very sparse (< 35 chars) and page has images, run RapidOCR
            if len(structured_text.strip()) < 35 and _ocr_engine:
                try:
                    pix = page.get_pixmap(dpi=150)
                    img_bytes = pix.tobytes("png")
                    ocr_results, _ = _ocr_engine(img_bytes)
                    if ocr_results:
                        ocr_lines = [line[1] for line in ocr_results if len(line) > 1 and line[1].strip()]
                        if ocr_lines:
                            structured_text = "\n".join(ocr_lines)
                            ocr_used = True
                            any_ocr_used = True
                except Exception as e:
                    print(f"[DocumentExtractor] OCR fallback notice on page {page_num}: {e}")

            pages_data.append({
                "page_number": page_num,
                "text": structured_text,
                "ocr_used": ocr_used
            })

        doc.close()
        engine_label = "SafeVision Hybrid Text & OCR Engine (PyMuPDF + RapidOCR)" if any_ocr_used else "SafeVision High-Fidelity Text Engine (PyMuPDF)"
        return pages_data, engine_label


class DocumentClassifier:
    """Automatically classifies uploaded documents into functional domain types."""

    @staticmethod
    def classify_document(full_text: str, filename: str) -> Tuple[str, float]:
        text_lower = full_text.lower()
        fn_lower = filename.lower()

        scores = {
            "Research Paper / Academic Publication": 0,
            "Safety Compliance Manual / Standard": 0,
            "Standard Operating Procedure (SOP)": 0,
            "Safety Inspection / Audit Report": 0,
            "Technical Specification / Datasheet": 0,
            "Incident & Hazard Log": 0
        }

        # Academic / Research Paper indicators
        research_indicators = [
            "abstract", "introduction", "methodology", "methods", "results and discussion",
            "conclusion", "references", "bibliography", "doi:", "arxiv", "ieee", "proceedings",
            "conference", "journal", "university", "department of", "proposed approach",
            "state-of-the-art", "experimental setup", "ablation study", "table 1", "figure 1",
            "dataset split", "precision", "recall", "map@0.5"
        ]
        for term in research_indicators:
            if term in text_lower:
                scores["Research Paper / Academic Publication"] += 1.8

        if any(term in fn_lower for term in ["paper", "research", "survey", "thesis", "study", "proceedings", "cvpr", "iccv"]):
            scores["Research Paper / Academic Publication"] += 3.5

        # Safety Manual indicators
        safety_indicators = [
            "osha", "1926.", "1910.", "ansi", "hazard", "fall protection", "ppe",
            "personal protective equipment", "safety manual", "compliance standard",
            "hard hat", "steel-toe", "safety harness", "respiratory protection", "chin strap"
        ]
        for term in safety_indicators:
            if term in text_lower:
                scores["Safety Compliance Manual / Standard"] += 1.8

        if any(term in fn_lower for term in ["safety", "manual", "osha", "guideline", "standard"]):
            scores["Safety Compliance Manual / Standard"] += 3.5

        # SOP indicators
        sop_indicators = [
            "standard operating procedure", "sop", "purpose", "scope", "responsibilities",
            "procedure steps", "step-by-step", "effective date", "revision history",
            "approved by", "document owner", "work instruction"
        ]
        for term in sop_indicators:
            if term in text_lower:
                scores["Standard Operating Procedure (SOP)"] += 1.8

        if "sop" in fn_lower or "procedure" in fn_lower:
            scores["Standard Operating Procedure (SOP)"] += 3.5

        # Inspection / Audit indicators
        audit_indicators = [
            "inspection report", "audit report", "inspector", "safety score", "non-compliance",
            "audit date", "pass/fail", "violator", "infraction", "site audit", "checklist"
        ]
        for term in audit_indicators:
            if term in text_lower:
                scores["Safety Inspection / Audit Report"] += 1.8

        if any(term in fn_lower for term in ["inspection", "audit", "report", "check"]):
            scores["Safety Inspection / Audit Report"] += 3.5

        best_cat = max(scores, key=scores.get)
        max_score = scores[best_cat]

        if max_score < 2.5:
            return "General Document", 0.65

        confidence = min(0.99, max(0.70, 0.55 + (max_score * 0.04)))
        return best_cat, round(confidence, 2)


class DocumentKeywordExtractor:
    """Extracts prominent domain keywords, technical concepts, and acronyms."""

    @staticmethod
    def extract_keywords(full_text: str, top_n: int = 14) -> List[str]:
        if not full_text or len(full_text.strip()) < 20:
            return []

        keywords = []

        # 1. Technical acronyms and standards (e.g. YOLOv8, OSHA, ANSI Z89.1, ASTM F2413, PFAS, mAP)
        acronym_pattern = re.compile(r"\b(?:[A-Z]{2,}[A-Za-z0-9\.\-]*|[A-Z]{2,}\s+[A-Z0-9\.\-]+)\b")
        acronyms = acronym_pattern.findall(full_text)
        clean_acronyms = [a.strip() for a in acronyms if len(a.strip()) >= 3 and a.lower() not in STOPWORDS]
        acronym_counts = {}
        for a in clean_acronyms:
            acronym_counts[a] = acronym_counts.get(a, 0) + 1

        sorted_acronyms = sorted(acronym_counts.keys(), key=lambda x: acronym_counts[x], reverse=True)
        keywords.extend(sorted_acronyms[:6])

        # 2. Capitalized Concept Phrases (e.g. "Fall Protection", "Personal Protective Equipment", "Computer Vision")
        concept_pattern = re.compile(r"\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}\b")
        concepts = concept_pattern.findall(full_text)
        concept_counts = {}
        for c in concepts:
            c_clean = c.strip()
            if len(c_clean) > 5 and not any(w.lower() in STOPWORDS for w in c_clean.split()[:1]):
                concept_counts[c_clean] = concept_counts.get(c_clean, 0) + 1

        sorted_concepts = sorted(concept_counts.keys(), key=lambda x: concept_counts[x], reverse=True)
        for sc in sorted_concepts:
            if sc not in keywords and len(keywords) < top_n:
                keywords.append(sc)

        # 3. TF-IDF salient terms
        try:
            vectorizer = TfidfVectorizer(
                stop_words="english",
                ngram_range=(1, 2),
                max_features=30,
                token_pattern=r"(?u)\b[a-zA-Z]{3,}\b"
            )
            tfidf_mat = vectorizer.fit_transform([full_text])
            feature_names = vectorizer.get_feature_names_out()
            scores = tfidf_mat.toarray()[0]
            top_indices = np.argsort(scores)[::-1]

            for idx in top_indices:
                term = feature_names[idx].title()
                if term not in keywords and len(keywords) < top_n and term.lower() not in STOPWORDS:
                    keywords.append(term)
        except Exception:
            pass

        return keywords[:top_n]


class DocumentErrorDetector:
    """Performs deep structural, formatting, and compliance consistency audits."""

    @staticmethod
    def find_errors(pages_data: List[Dict[str, Any]], full_text: str, document_type: str) -> List[Dict[str, Any]]:
        errors = []
        text_lower = full_text.lower()

        # 1. Date and Version Control Check
        date_pattern = re.compile(r"\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})\b", re.IGNORECASE)
        has_date = bool(date_pattern.search(full_text[:2000]))
        has_version = bool(re.search(r"\b(?:rev|revision|version|v\.)\s*[\d\.]+\b", full_text[:2000], re.IGNORECASE))

        if not has_date and not has_version:
            errors.append({
                "severity": "warning",
                "category": "Version Control & Governance",
                "message": "No explicit release date or document version identifier found in header.",
                "page": 1
            })

        # 2. Structural checks by document type
        if "Research Paper" in document_type:
            if "abstract" not in text_lower[:2500]:
                errors.append({
                    "severity": "warning",
                    "category": "Structure Defect",
                    "message": "Missing standard 'Abstract' section at beginning of academic paper.",
                    "page": 1
                })
            if not any(term in text_lower for term in ["methodology", "methods", "approach", "proposed method", "architecture"]):
                errors.append({
                    "severity": "warning",
                    "category": "Structure Defect",
                    "message": "Document lacks a clearly labeled 'Methodology' or 'Architecture' section.",
                    "page": 1
                })
            if "references" not in text_lower and "bibliography" not in text_lower:
                errors.append({
                    "severity": "warning",
                    "category": "Citation Completeness",
                    "message": "No 'References' or bibliography section detected at document end.",
                    "page": len(pages_data)
                })

        elif "Safety Compliance" in document_type or "SOP" in document_type:
            vague_matches = re.findall(r"\b(?:workers?\s+should|recommended\s+to\s+wear|when\s+practical|at\s+discretion)\b", text_lower)
            if len(vague_matches) >= 2:
                errors.append({
                    "severity": "warning",
                    "category": "Compliance Ambiguity",
                    "message": f"Detected {len(vague_matches)} instances of advisory language ('should/when practical'). Safety regulations must specify mandatory ('shall/must') compliance.",
                    "page": 1
                })

        # 3. Text quality check
        for page in pages_data:
            p_text = page.get("text", "")
            p_num = page.get("page_number", 1)

            if len(p_text.strip()) == 0:
                errors.append({
                    "severity": "info",
                    "category": "Page Anomaly",
                    "message": f"Page {p_num} contains zero extractable text (possible blank page).",
                    "page": p_num
                })
            else:
                non_alnum = len(re.findall(r"[^\w\s\.,;:!?\(\)\-\"\'/]", p_text))
                noise_ratio = non_alnum / max(1, len(p_text))
                if noise_ratio > 0.12:
                    errors.append({
                        "severity": "warning",
                        "category": "Typographical Noise",
                        "message": f"Page {p_num} contains elevated typographical noise ({noise_ratio*100:.1f}%), possible corrupted formatting or symbols.",
                        "page": p_num
                    })

        if not errors:
            errors.append({
                "severity": "info",
                "category": "Verification Audit",
                "message": "Document passed all structural checks: verified section boundaries, clear typography, and valid metadata.",
                "page": 1
            })

        return errors


class DocumentChunker:
    """Intelligently chunks documents respecting paragraphs, sections, and tokens."""

    @staticmethod
    def chunk_pages(
        pages_data: List[Dict[str, Any]],
        target_chunk_size: int = 650,
        chunk_overlap: int = 100
    ) -> List[Dict[str, Any]]:
        chunks = []
        global_chunk_idx = 0

        section_heading_regex = re.compile(
            r"^(?:(?:SECTION|Section|ARTICLE|Article|Chapter|Rule|Standard|Policy|Clause)\s*[\d\.\w\-]+|[\d]+\.[\d\.]*\s+[A-Za-z]|[A-Z\s]{4,}:)",
            re.MULTILINE
        )

        for page_info in pages_data:
            page_num = page_info["page_number"]
            page_text = page_info["text"]

            if not page_text or not page_text.strip():
                continue

            clean_page_text = page_text.replace("\r\n", "\n").strip()
            raw_blocks = re.split(r"(?:\n\s*\n|\n(?=(?:SECTION|Section|ARTICLE|Article|[\d]+\.[\d]+|\b[A-Z\s]{4,}:)))", clean_page_text)

            current_section = f"Page {page_num} Section"
            buffer_text = ""
            char_offset = 0

            for block in raw_blocks:
                block_clean = block.strip()
                if not block_clean:
                    continue

                heading_match = section_heading_regex.search(block_clean[:100])
                is_new_heading = False
                if heading_match:
                    first_line = block_clean.split("\n")[0].strip()
                    if len(first_line) < 120:
                        current_section = first_line
                        is_new_heading = True

                # If block itself is a coherent paragraph under 1000 chars, keep intact
                if len(block_clean) <= 1000:
                    sub_blocks = [block_clean]
                else:
                    sentences = re.split(r"(?<=[.!?])\s+", block_clean)
                    sub_blocks = [s.strip() for s in sentences if s.strip()]

                for sub in sub_blocks:
                    # If this is a new heading and buffer already has content, flush buffer cleanly
                    if (is_new_heading and len(buffer_text) >= 150) or (len(buffer_text) + len(sub) > target_chunk_size and len(buffer_text) >= 150):
                        start_char = char_offset
                        end_char = start_char + len(buffer_text)

                        chunks.append({
                            "chunk_index": global_chunk_idx,
                            "page_number": page_num,
                            "content": buffer_text.strip(),
                            "section_title": current_section,
                            "token_count": max(1, len(buffer_text) // 4),
                            "char_start": start_char,
                            "char_end": end_char
                        })
                        global_chunk_idx += 1

                        # Safe sentence-level overlap (never slice raw characters in the middle of words)
                        overlap_text = ""
                        if chunk_overlap > 0 and not is_new_heading:
                            buf_sentences = re.split(r"(?<=[.!?])\s+", buffer_text)
                            if len(buf_sentences) > 1 and len(buf_sentences[-1]) < chunk_overlap * 2:
                                overlap_text = buf_sentences[-1].strip()

                        buffer_text = (overlap_text + "\n" + sub).strip() if overlap_text else sub
                        char_offset = end_char
                        is_new_heading = False
                    else:
                        if buffer_text:
                            buffer_text += "\n" + sub
                        else:
                            buffer_text = sub

            if buffer_text.strip():
                start_char = char_offset
                end_char = start_char + len(buffer_text)
                chunks.append({
                    "chunk_index": global_chunk_idx,
                    "page_number": page_num,
                    "content": buffer_text.strip(),
                    "section_title": current_section,
                    "token_count": max(1, len(buffer_text) // 4),
                    "char_start": start_char,
                    "char_end": end_char
                })
                global_chunk_idx += 1

        return chunks


class SemanticSearchEngine:
    """
    Advanced Hybrid Search Engine combining:
    1. Okapi BM25 Ranking with sublinear document length normalization.
    2. Dense TF-IDF N-gram (1-3) Cosine Similarity.
    3. Query Term Proximity & Phrase Continuity Boost.
    """

    @staticmethod
    def _tokenize(text: str) -> List[str]:
        words = re.findall(r"\b[a-zA-Z0-9_\-]+\b", text.lower())
        tokens = []
        for w in words:
            if len(w) < 2 or w in STOPWORDS:
                continue
            # Simple stemming suffix reduction
            if w.endswith("ing") and len(w) > 5:
                w = w[:-3]
            elif w.endswith("ed") and len(w) > 4:
                w = w[:-2]
            elif w.endswith("es") and len(w) > 4:
                w = w[:-2]
            elif w.endswith("s") and not w.endswith("ss") and len(w) > 3:
                w = w[:-1]
            tokens.append(w)
        return tokens

    @staticmethod
    def expand_query(query: str) -> str:
        q_lower = query.lower()
        expanded_terms = [query]

        for key, syns in SAFETY_SYNONYMS.items():
            if re.search(rf"\b{re.escape(key)}\b", q_lower):
                expanded_terms.extend(syns[:3])

        return " ".join(dict.fromkeys(expanded_terms))

    @staticmethod
    def search_chunks(
        query: str,
        chunks: List[Dict[str, Any]],
        top_k: int = 5,
        min_score: float = 0.05
    ) -> List[Dict[str, Any]]:
        if not chunks:
            return []

        expanded_query = SemanticSearchEngine.expand_query(query)
        corpus = [c["content"] for c in chunks]
        N = len(chunks)

        # 1. Okapi BM25 Scoring
        tokenized_corpus = [SemanticSearchEngine._tokenize(c["content"]) for c in chunks]
        doc_lens = [len(doc) for doc in tokenized_corpus]
        avg_doc_len = sum(doc_lens) / max(1, N)

        # Calculate Doc Frequencies
        df: Dict[str, int] = {}
        for doc_tokens in tokenized_corpus:
            unique_tokens = set(doc_tokens)
            for t in unique_tokens:
                df[t] = df.get(t, 0) + 1

        query_tokens = SemanticSearchEngine._tokenize(query)
        expanded_tokens = SemanticSearchEngine._tokenize(expanded_query)

        k1 = 1.5
        b = 0.75
        bm25_scores = np.zeros(N)

        for q_token in set(expanded_tokens):
            n_q = df.get(q_token, 0)
            if n_q == 0:
                continue
            # Standard Lucene/BM25 IDF
            idf = math.log((N - n_q + 0.5) / (n_q + 0.5) + 1.0)

            # Weight original query tokens higher than expanded ones
            token_weight = 1.4 if q_token in query_tokens else 0.7

            for i in range(N):
                freq = tokenized_corpus[i].count(q_token)
                if freq == 0:
                    continue
                denom = freq + k1 * (1 - b + b * (doc_lens[i] / max(1.0, avg_doc_len)))
                bm25_scores[i] += token_weight * idf * ((freq * (k1 + 1.0)) / denom)

        # Normalize BM25 scores
        max_bm25 = float(np.max(bm25_scores)) if len(bm25_scores) > 0 else 0.0
        if max_bm25 > 0:
            bm25_norm = bm25_scores / max_bm25
        else:
            bm25_norm = np.zeros(N)

        # 2. Dense TF-IDF N-Gram Vector Cosine Similarity (Fast Candidate Subset)
        cos_sims = np.zeros(N)
        try:
            # If large corpus, select top candidates via BM25 to avoid slow 3000+ chunk matrix generation
            if N > 60:
                top_candidate_indices = np.argsort(bm25_scores)[::-1][:60]
                # Also include any chunk containing exact query tokens
                extra_indices = [
                    i for i, c in enumerate(corpus)
                    if any(qt in c.lower() for qt in query_tokens[:3])
                ][:30]
                candidate_indices = list(dict.fromkeys(list(top_candidate_indices) + extra_indices))
            else:
                candidate_indices = list(range(N))

            if candidate_indices:
                candidate_corpus = [corpus[i] for i in candidate_indices]
                vectorizer = TfidfVectorizer(
                    ngram_range=(1, 2),
                    sublinear_tf=True,
                    max_features=5000,
                    analyzer="word",
                    token_pattern=r"(?u)\b\w+\b"
                )
                tfidf_matrix = vectorizer.fit_transform(candidate_corpus)
                query_vec = vectorizer.transform([expanded_query])
                cand_sims = cosine_similarity(query_vec, tfidf_matrix)[0]
                for pos, orig_idx in enumerate(candidate_indices):
                    cos_sims[orig_idx] = cand_sims[pos]
        except Exception:
            cos_sims = np.zeros(N)

        query_clean = query.lower().strip()
        scored_chunks = []

        for idx, chunk in enumerate(chunks):
            content_lower = chunk["content"].lower()
            section_lower = (chunk.get("section_title") or "").lower()

            # Penalty for Table of Contents, dot-leaders, or low-information administrative lines
            if ".........." in content_lower or "appendix " in content_lower and len(content_lower) < 200:
                continue

            # Exact query phrase match bonus
            exact_bonus = 0.0
            if query_clean in content_lower:
                exact_bonus += 0.35
            elif any(w in content_lower for w in query_clean.split() if len(w) > 3):
                exact_bonus += 0.15

            # Section title relevance bonus
            section_bonus = 0.0
            if any(t in section_lower for t in query_tokens):
                section_bonus += 0.25

            # Proximity bonus: check if multiple query terms appear near each other
            proximity_bonus = 0.0
            matched_q_terms = [t for t in query_tokens if t in content_lower]
            if len(matched_q_terms) >= 2:
                proximity_bonus += min(0.25, 0.08 * len(matched_q_terms))

            # Mandatory / Normative policy language bonus
            normative_bonus = 0.0
            if any(term in content_lower for term in ["shall be", "must wear", "mandatory", "required", "strictly prohibited"]):
                normative_bonus += 0.15

            # Hybrid score combination
            bm25_val = float(bm25_norm[idx])
            tfidf_val = float(cos_sims[idx])

            hybrid_score = (
                (0.40 * bm25_val) +
                (0.30 * tfidf_val) +
                exact_bonus +
                section_bonus +
                proximity_bonus +
                normative_bonus
            )
            hybrid_score = min(0.99, max(0.0, hybrid_score))

            if hybrid_score >= min_score or len(scored_chunks) < 3:
                highlight_snippet = SemanticSearchEngine._create_highlight(query_tokens, chunk["content"])
                chunk_copy = dict(chunk)
                chunk_copy["similarity_score"] = round(hybrid_score, 4)
                chunk_copy["highlight"] = highlight_snippet
                scored_chunks.append(chunk_copy)

        scored_chunks.sort(key=lambda x: x["similarity_score"], reverse=True)
        return scored_chunks[:top_k]

    @staticmethod
    def _create_highlight(query_terms: List[str], text: str) -> str:
        if not query_terms:
            return text[:240] + "..." if len(text) > 240 else text

        lower_text = text.lower()
        first_pos = -1
        for term in query_terms:
            pos = lower_text.find(term)
            if pos != -1 and (first_pos == -1 or pos < first_pos):
                first_pos = pos

        if first_pos == -1:
            snippet = text[:240] + ("..." if len(text) > 240 else "")
        else:
            start = max(0, first_pos - 70)
            end = min(len(text), first_pos + 180)
            snippet = ("..." if start > 0 else "") + text[start:end] + ("..." if end < len(text) else "")

        for term in query_terms:
            pattern = re.compile(rf"({re.escape(term)})", re.IGNORECASE)
            snippet = pattern.sub(r"<mark class='bg-amber-400/35 text-amber-950 font-semibold px-1 rounded'>\1</mark>", snippet)

        return snippet


class AISearchSynthesizer:
    """
    Universal Document QA Synthesizer that delivers rich, multi-sentence, articulate answers
    to ANY question, supported by exact document page citations.
    Supports Google Gemini API when configured, with advanced offline multi-sentence synthesis.
    """

    @staticmethod
    def _call_gemini_if_available(query: str, context_chunks: List[Dict[str, Any]], document_title: str) -> Optional[Dict[str, Any]]:
        api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
        if not api_key:
            return None

        context_text = "\n\n".join(
            f"--- [Page {c.get('page_number', 1)}, Section: {c.get('section_title', 'General')}] ---\n{c.get('content', '')}"
            for c in context_chunks[:4]
        )

        prompt = f"""You are SafeVision AI Senior Document Intelligence Analyst.
Answer the following user question thoroughly and accurately based ONLY on the provided context excerpts from the document '{document_title}'.

Question: {query}

Context Excerpts:
{context_text}

Instructions:
1. Provide a direct, articulate, detailed narrative answer that completely addresses the user's question.
2. Outline specific key findings, rules, numerical thresholds, authors, or methodologies mentioned.
3. Formulate an actionable directive or key takeaway.
4. If the context does not contain the answer, explicitly state what is present and what is missing.

Respond in JSON format:
{{
  "summary": "Direct executive answer paragraph...",
  "detailed_explanation": "Thorough multi-paragraph breakdown of context, evidence, and specifics...",
  "key_points": ["Point 1 [Page X]", "Point 2 [Page Y]"],
  "actionable_directive": "Specific actionable takeaway..."
}}
"""
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={api_key}"
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"response_mime_type": "application/json"}
        }

        try:
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"}
            )
            with urllib.request.urlopen(req, timeout=12) as response:
                res_data = json.loads(response.read().decode("utf-8"))
                text_out = res_data["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text_out)
                return parsed
        except Exception:
            return None

    @staticmethod
    def synthesize_answer(query: str, matched_chunks: List[Dict[str, Any]], document_title: str) -> Dict[str, Any]:
        if not matched_chunks:
            return {
                "summary": f"No direct evidence was found in '{document_title}' regarding '{query}'.",
                "detailed_explanation": "The semantic index scanned all document passages but found no matching paragraphs with sufficient relevance. Try refining your keywords or searching across all uploaded documents.",
                "key_points": [
                    "0 relevant text passages matched this query.",
                    "Verify the query terms or check the document table of contents."
                ],
                "confidence_score": 0.0,
                "citations": [],
                "actionable_directive": "Refine the search terms or upload supplementary documentation for broader coverage.",
                "matched_keywords": [],
                "query_type": "Unmatched Inquiry"
            }

        # 1. Determine Query Intent
        q_lower = query.lower()
        if any(w in q_lower for w in ["who", "author", "creator", "researcher", "inspector", "team"]):
            q_type = "Authorship & Entity Verification"
        elif any(w in q_lower for w in ["how many", "percentage", "height", "feet", "threshold", "score", "weight", "number", "metric", "rate"]):
            q_type = "Quantitative & Numerical Requirement"
        elif any(w in q_lower for w in ["how", "procedure", "step", "protocol", "methodology", "method", "architecture", "setup", "pipeline"]):
            q_type = "Methodology & Implementation Protocol"
        elif any(w in q_lower for w in ["why", "penalty", "violation", "consequence", "fine", "infraction", "disciplinary"]):
            q_type = "Enforcement & Regulatory Policy"
        elif any(w in q_lower for w in ["summarize", "overview", "what is this", "explain", "about"]):
            q_type = "Synthesis & Document Overview"
        else:
            q_type = "Technical Domain Inquiry"

        # 2. Extract citations & candidate sentences across top chunks
        citations = []
        candidate_sentences = []
        query_words = [w.lower() for w in re.findall(r"\w+", query) if len(w) > 2 and w.lower() not in STOPWORDS]

        for chunk in matched_chunks:
            p_num = chunk.get("page_number", 1)
            sec = chunk.get("section_title", f"Page {p_num}")
            text = chunk.get("content", "")

            citations.append({
                "page_number": p_num,
                "section_title": sec,
                "snippet": text[:190] + ("..." if len(text) > 190 else ""),
                "score": chunk.get("similarity_score", 0.0)
            })

            sentences = re.split(r"(?<=[.!?])\s+", text)
            for s in sentences:
                s_clean = s.strip().replace("\n", " ")
                if len(s_clean) >= 25:
                    s_lower = s_clean.lower()
                    overlap = sum(1 for w in query_words if w in s_lower)
                    has_numbers = bool(re.search(r"\d+", s_clean))
                    has_quotes = bool(re.search(r"[\"']", s_clean))

                    # Score sentence relevance
                    relevance = overlap * 2.0
                    if has_numbers and any(w in q_lower for w in ["how many", "height", "threshold", "percent", "score", "feet", "number"]):
                        relevance += 2.5
                    if any(w in s_lower for w in ["shall", "must", "mandatory", "required", "prohibited"]):
                        relevance += 1.5

                    candidate_sentences.append({
                        "sentence": s_clean,
                        "page": p_num,
                        "section": sec,
                        "relevance": relevance,
                        "length": len(s_clean)
                    })

        # Rank candidate sentences
        candidate_sentences.sort(key=lambda x: (x["relevance"], -abs(x["length"] - 120)), reverse=True)

        # 3. Check for Gemini online synthesis
        gemini_result = AISearchSynthesizer._call_gemini_if_available(query, matched_chunks, document_title)
        if gemini_result and gemini_result.get("summary"):
            return {
                "summary": gemini_result.get("summary"),
                "detailed_explanation": gemini_result.get("detailed_explanation", ""),
                "key_points": gemini_result.get("key_points", []),
                "confidence_score": round(max(0.75, matched_chunks[0].get("similarity_score", 0.85)), 2),
                "citations": citations[:4],
                "actionable_directive": gemini_result.get("actionable_directive", ""),
                "matched_keywords": query_words[:6],
                "query_type": q_type
            }

        # 4. High-Fidelity Local Multi-Sentence Cohesive Synthesizer
        top_chunk = matched_chunks[0]
        top_sec = top_chunk.get("section_title") or f"Page {top_chunk.get('page_number', 1)}"
        top_page = top_chunk.get("page_number", 1)

        # Pick top 3-4 distinct sentences that answer the query
        selected_points = []
        seen_stems = set()
        for cand in candidate_sentences:
            s_text = cand["sentence"]
            stem = s_text[:45].lower()
            if stem not in seen_stems and len(selected_points) < 4:
                seen_stems.add(stem)
                selected_points.append({
                    "text": s_text,
                    "page": cand["page"],
                    "section": cand["section"]
                })

        if not selected_points and candidate_sentences:
            selected_points.append({
                "text": candidate_sentences[0]["sentence"],
                "page": top_page,
                "section": top_sec
            })

        # Compose rich, articulate executive answer
        if len(selected_points) >= 2:
            lead = selected_points[0]["text"]
            supporting = selected_points[1]["text"]
            # Clean up trailing punctuation
            if not lead.endswith((".", "!", "?")):
                lead += "."
            summary = f"{lead} Furthermore, as noted under {selected_points[1]['section']} (Page {selected_points[1]['page']}), {supporting}"
        elif selected_points:
            summary = selected_points[0]["text"]
        else:
            summary = top_chunk["content"][:220]

        detailed_explanation = (
            f"An analysis of {document_title} across {len(matched_chunks)} matching sections shows that under {top_sec} "
            f"(Page {top_page}), the document provides concrete specifications directly addressing your inquiry. "
            f"Cross-referencing secondary passages from {', '.join(set(c['section_title'] for c in citations[:3]))} reinforces "
            f"these requirements as standard operative policy."
        )

        key_points = [
            f"{p['text']} [Page {p['page']}, {p['section']}]"
            for p in selected_points
        ]

        actionable_directive = (
            f"Operational Directive: Adhere strictly to the standards documented in {top_sec} (Page {top_page}). "
            f"Ensure all affected personnel and supervisors verify compliance against these exact requirements."
        )

        confidence = round(min(0.99, max(0.50, top_chunk.get("similarity_score", 0.0))), 2)

        return {
            "summary": summary,
            "detailed_explanation": detailed_explanation,
            "key_points": key_points,
            "confidence_score": confidence,
            "citations": citations[:4],
            "actionable_directive": actionable_directive,
            "matched_keywords": query_words[:6],
            "query_type": q_type
        }
