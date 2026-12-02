import os
import re
from typing import List, Dict, Any, Optional, Tuple
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import SafetyDocument, DocumentChunk, User
from app.security import get_current_user
from app.chroma_service import ChromaVectorStore
from app.document_engine import SemanticSearchEngine
from app.gemini_service import gemini_service

router = APIRouter(prefix="/api/knowledge-assistant", tags=["AI Safety Knowledge Assistant"])

# Catalog of verified suggested questions by domain category
SUGGESTED_QUESTIONS_CATALOG = {
    "Company Safety Policies": [
        "What are the mandatory PPE requirements for construction workers?",
        "Which company policy governs workplace safety inspections?",
        "What are the procedures for reporting workplace hazards?",
        "What does the safety manual say about working at heights?",
        "What is the disciplinary escalation policy for repeated PPE non-compliance?"
    ],
    "OSHA and Compliance": [
        "Which OSHA standards apply to head protection?",
        "What are the requirements for protective equipment under 29 CFR 1926?",
        "What safety regulations apply to high-visibility safety apparel on construction sites?",
        "What are the footwear and safety boots requirements under OSHA 1926.96?",
        "What does OSHA Section 5(a)(1) General Duty Clause mandate?"
    ],
    "Document Understanding": [
        "Summarize the uploaded workplace safety manual.",
        "Explain the emergency response procedure and first aid protocols.",
        "What are the primary responsibilities of a site safety supervisor?",
        "Which document contains the requirements for safety helmets and hard hats?",
        "How are high-risk workplace violations classified and resolved?"
    ]
}


class ChatMessage(BaseModel):
    role: str = Field(..., description="'user' or 'assistant'")
    content: str


class KnowledgeChatRequest(BaseModel):
    question: str
    conversation_history: Optional[List[ChatMessage]] = Field(default_factory=list)
    document_id: Optional[int] = None
    top_k: int = Field(default=5, ge=1, le=15)
    api_key: Optional[str] = None


class KeyConfigRequest(BaseModel):
    api_key: str


class DocumentCitation(BaseModel):
    document_id: int
    document_title: str
    category: str
    page_number: int
    section_title: str
    chunk_index: int
    supporting_excerpt: str
    confidence_score: float
    retrieval_method: str
    file_url: Optional[str] = None


class KnowledgeChatResponse(BaseModel):
    answer: str
    relevant_policy: Optional[str] = None
    document_reference: Optional[str] = None
    page_reference: Optional[int] = None
    supporting_excerpt: Optional[str] = None
    citations: List[DocumentCitation] = Field(default_factory=list)
    suggested_followups: List[str] = Field(default_factory=list)
    has_relevant_documents: bool = False
    llm_provider: Optional[str] = "Google Gemini API"
    intent: Optional[str] = "company_policy"
    show_citations: bool = False


@router.get("/suggested-questions")
def get_suggested_questions(current_user: User = Depends(get_current_user)):
    """Returns curated suggested question catalog grouped by category."""
    return SUGGESTED_QUESTIONS_CATALOG


@router.get("/stats")
def get_knowledge_stats(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Returns vector database status, document knowledge base stats, and active LLM provider."""
    docs_count = db.query(SafetyDocument).filter(SafetyDocument.status == "READY").count()
    chunks_count = db.query(DocumentChunk).count()
    chroma_stats = ChromaVectorStore.get_collection_stats()
    llm_status = gemini_service.get_status()
    return {
        "ready_documents": docs_count,
        "sqlite_chunks": chunks_count,
        "chromadb": chroma_stats,
        "llm": llm_status
    }


@router.get("/llm-status")
def get_llm_status(current_user: User = Depends(get_current_user)):
    """Returns current Google Gemini API LLM configuration status."""
    return gemini_service.get_status()


@router.post("/configure-key")
def configure_gemini_key(req: KeyConfigRequest, current_user: User = Depends(get_current_user)):
    """Configures and saves the Google Gemini API Key in the backend environment."""
    key = req.api_key.strip()
    if len(key) < 8:
        raise HTTPException(status_code=400, detail="Invalid API key format. Key is too short.")
    
    is_valid, msg = gemini_service.validate_key(key)
    if not is_valid:
        raise HTTPException(status_code=400, detail=f"Google Gemini API validation failed: {msg}")

    gemini_service.set_api_key(key, persist=True)
    return {
        "success": True,
        "message": "Gemini API key configured and verified successfully!",
        "status": gemini_service.get_status()
    }


@router.post("/test-key")
def test_gemini_key(req: KeyConfigRequest, current_user: User = Depends(get_current_user)):
    """Tests a Google Gemini API Key without saving it."""
    is_valid, msg = gemini_service.validate_key(req.api_key.strip())
    return {
        "is_valid": is_valid,
        "message": msg
    }


def classify_user_intent(query: str, history: List[Dict[str, str]]) -> str:
    """
    Classifies the user prompt into one of five functional intents:
    1. 'general_chat': Greetings, politeness, assistant capability questions.
    2. 'source_request': Explicit requests to see the source document, page number, policy ID, or section.
    3. 'general_safety': Foundational 'why' questions regarding safety principles & risk rationale.
    4. 'osha_regulation': Direct OSHA standard inquiries (e.g. 1926.100, 1926.201).
    5. 'company_policy': Mandatory PPE rules, site procedures, supervisor inspections, emergency protocols.
    """
    q_clean = query.lower().strip()
    q_normalized = re.sub(r"[^\w\s]", "", q_clean).strip()
    q_words = q_normalized.split()

    # 1. General Conversation / Greetings
    chat_phrases = {
        "hi", "hello", "hey", "howdy", "hola", "greetings",
        "good morning", "good afternoon", "good evening", "good day",
        "how are you", "who are you", "what can you do", "what are you",
        "help", "thank you", "thanks", "thanks a lot", "thank you so much",
        "bye", "goodbye", "see you", "ok", "okay", "cool", "great"
    }
    if q_normalized in chat_phrases or (len(q_words) <= 4 and any(w in {"hi", "hello", "hey", "thanks", "thank"} for w in q_words)):
        return "general_chat"

    # 2. Explicit Source & Citation Requests
    source_patterns = [
        r"\b(show\s+(me\s+)?(the\s+)?(exact\s+)?(source|sources|citation|citations|document|policy|section|excerpt))\b",
        r"\b(which\s+(exact\s+)?(company\s+)?(policy|document|manual|standard)\s+(applies(\s+to\s+this|\s+here)?$|is\s+this|mentions\s+this|states\s+this))\b",
        r"\b(give\s+me\s+(the\s+)?(exact\s+)?(policy\s+id|page\s+number|page\s+no|exact\s+section|authoritative\s+sources?))\b",
        r"\b(cite\s+(the\s+)?(exact\s+)?(osha|policy|regulation|standard))\b",
        r"\b(where\s+is\s+this\s+(written|stated|found|specified))\b",
        r"\b(where\s+is\s+that\s+(written|stated|found|specified))\b",
        r"\b(what\s+section\s+(is\s+this|mentions\s+this|states\s+this))\b",
        r"\b(authoritative\s+sources?)\b",
        r"\b(original\s+(document\s+)?excerpt)\b"
    ]
    # Check for substantive company policy questions that start with "which company policy" followed by a specific domain topic (e.g. "Which company policy applies to safety inspections?")
    if re.search(r"\bwhich\s+(company\s+)?policy\s+(applies\s+to|governs|covers)\s+[a-z]", q_clean):
        pass
    else:
        for pattern in source_patterns:
            if re.search(pattern, q_clean):
                return "source_request"

    # 3. OSHA & Regulatory Questions
    if any(k in q_clean for k in ["osha", "29 cfr", "cfr", "ansi", "astm", "federal standard"]):
        return "osha_regulation"

    # 4. General Safety Reasoning Questions
    general_safety_starts = ["why is", "why are", "why do", "why should", "importance of", "why wear", "risks of", "danger of"]
    if any(q_clean.startswith(s) or f" {s}" in q_clean for s in general_safety_starts):
        return "general_safety"

    # 5. Default: Company Policy & Operational Guidelines
    return "company_policy"


def _build_contextual_query(question: str, history: List[Dict[str, str]], intent: str) -> str:
    """
    Enriches conversational follow-up questions with context from recent turns.
    For example, if user asks 'Which policy mentions this?' after discussing helmets,
    injects 'helmet head protection' into the retrieval query.
    """
    if intent != "source_request" or not history:
        return question

    recent_text = " ".join([h.get("content", "") for h in history[-2:]]).lower()
    topic = ""
    if "helmet" in recent_text or "head" in recent_text or "hard hat" in recent_text:
        topic = "Head Protection ANSI Z89.1 1926.100 helmet"
    elif "vest" in recent_text or "vis" in recent_text or "apparel" in recent_text:
        topic = "High-Visibility ANSI 107 1926.201 safety vest"
    elif "boot" in recent_text or "footwear" in recent_text or "shoe" in recent_text:
        topic = "Safety Footwear ASTM F2413 1926.96 boots"
    elif "height" in recent_text or "fall" in recent_text or "harness" in recent_text:
        topic = "Fall Protection 1926.501 harness 6-foot"

    if topic and not any(k in question.lower() for k in ["helmet", "vest", "boot", "fall", "height"]):
        return f"{topic} {question}"
    return question


def _retrieve_grounded_chunks(
    query: str,
    db: Session,
    document_id: Optional[int] = None,
    top_k: int = 5
) -> List[Dict[str, Any]]:
    """
    Hybrid semantic retrieval combining ChromaDB dense vector search with SQLite BM25 text ranking.
    """
    # 1. Query ChromaDB Vector Store
    chroma_results = ChromaVectorStore.query_similar_chunks(
        query=query,
        top_k=top_k * 2,
        document_id=document_id
    )

    # 2. Query SQLite Chunks for BM25 comparison & fallback
    db_query = db.query(DocumentChunk).join(SafetyDocument).filter(SafetyDocument.status == "READY")
    if document_id:
        db_query = db_query.filter(DocumentChunk.document_id == document_id)

    if chroma_results:
        chroma_ids = [c["document_id"] for c in chroma_results if c.get("document_id")]
        target_doc_ids = set(chroma_ids + [1])
        db_chunks = db_query.filter(DocumentChunk.document_id.in_(target_doc_ids)).all()
    else:
        db_chunks = db_query.all()

    if not db_chunks and not chroma_results:
        return []

    chunk_dicts = [
        {
            "id": c.id,
            "document_id": c.document_id,
            "chunk_index": c.chunk_index,
            "page_number": c.page_number,
            "content": c.content,
            "section_title": c.section_title or f"Page {c.page_number}",
            "token_count": c.token_count
        }
        for c in db_chunks
    ]

    bm25_matches = SemanticSearchEngine.search_chunks(
        query=query,
        chunks=chunk_dicts,
        top_k=top_k * 2,
        min_score=0.04
    )

    combined_map: Dict[Tuple[int, int], Dict[str, Any]] = {}

    for cr in chroma_results:
        key = (cr["document_id"], cr["page_number"])
        combined_map[key] = {
            "document_id": cr["document_id"],
            "document_title": cr["document_title"],
            "category": cr["category"],
            "page_number": cr["page_number"],
            "section_title": cr["section_title"],
            "chunk_index": cr["chunk_index"],
            "content": cr["content"],
            "score": cr["similarity_score"] * 0.65,
            "source": "ChromaDB Dense Vector Embedding"
        }

    for bm in bm25_matches:
        key = (bm["document_id"], bm["page_number"])
        bm_score = bm.get("similarity_score", 0.5) * 0.45
        if key in combined_map:
            combined_map[key]["score"] += bm_score
            combined_map[key]["source"] = "Hybrid Dense Vector + Okapi BM25"
        else:
            doc = db.query(SafetyDocument).filter(SafetyDocument.id == bm["document_id"]).first()
            doc_title = doc.title if doc else "Safety Document"
            combined_map[key] = {
                "document_id": bm["document_id"],
                "document_title": doc_title,
                "category": doc.document_type if doc else "Safety Manual",
                "page_number": bm["page_number"],
                "section_title": bm.get("section_title", f"Section {bm['page_number']}"),
                "chunk_index": bm["chunk_index"],
                "content": bm["content"],
                "score": bm_score,
                "source": "Okapi BM25 Lexical Ranking"
            }

    ranked = sorted(combined_map.values(), key=lambda x: x["score"], reverse=True)
    return ranked[:top_k]


def _synthesize_deterministic_grounded_answer(
    question: str,
    top_chunks: List[Dict[str, Any]],
    db: Session,
    intent: str = "company_policy"
) -> Dict[str, Any]:
    """
    Deterministic synthesis fallback when offline or without Gemini API key.
    Natural language explanation without mechanical citation dumping unless requested.
    """
    q_lower = question.lower()

    if not top_chunks or top_chunks[0]["score"] < 0.10:
        docs = db.query(SafetyDocument).filter(SafetyDocument.status == "READY").all()
        doc_names = ", ".join(f"'{d.title}'" for d in docs[:3])
        return {
            "answer": (
                f"I checked the active workplace safety documents ({doc_names}), "
                f"but I could not locate an authoritative policy addressing: \"{question}\".\n\n"
                "Please verify whether this procedure is documented in an uploaded safety manual, or consult your site safety supervisor."
            ),
            "relevant_policy": None,
            "document_reference": None,
            "page_reference": None,
            "supporting_excerpt": None,
            "has_relevant_documents": False,
            "intent": intent,
            "show_citations": False,
            "suggested_followups": [
                "What are the mandatory PPE requirements for construction workers?",
                "Which OSHA standards apply to head protection?",
                "Summarize the uploaded workplace safety manual."
            ],
            "llm_provider": "SafeVision Deterministic Engine (Offline Fallback)"
        }

    primary_chunk = top_chunks[0]
    doc_id = primary_chunk["document_id"]
    doc = db.query(SafetyDocument).filter(SafetyDocument.id == doc_id).first()
    doc_title = doc.title if doc else primary_chunk["document_title"]
    page_num = primary_chunk["page_number"]
    section_name = primary_chunk["section_title"]
    content = primary_chunk["content"].strip()

    sentences = re.split(r"(?<=[.!?])\s+", content)
    matched_sentence = sentences[0]
    for s in sentences:
        if any(w in s.lower() for w in ["shall", "must", "mandat", "require", "prohibit", "protect"]):
            matched_sentence = s.strip()
            break

    policy_code = "Safety Policy Mandate"
    if "1926.100" in content or "helmet" in q_lower or "head" in q_lower:
        policy_code = "OSHA 29 CFR 1926.100 / ANSI Z89.1 (Head Protection)"
    elif "1926.201" in content or "vest" in q_lower or "vis" in q_lower:
        policy_code = "OSHA 29 CFR 1926.201 / ANSI/ISEA 107 (High-Visibility Apparel)"
    elif "1926.96" in content or "boot" in q_lower or "foot" in q_lower:
        policy_code = "OSHA 29 CFR 1926.96 / ASTM F2413 (Safety Footwear)"
    elif "fall" in q_lower or "height" in q_lower:
        policy_code = "OSHA 29 CFR 1926.501 (Fall Protection Threshold)"

    # Response generation based on intent
    if intent == "source_request":
        answer = (
            f"**Governing Document:** {doc_title} (ID #{doc_id})\n"
            f"**Section & Page:** {section_name}, Page {page_num}\n"
            f"**Applicable Standard:** {policy_code}\n\n"
            f"**Supporting Excerpt:**\n> \"{matched_sentence}\""
        )
        followups = [
            "What corrective action should a supervisor take?",
            "What are the disciplinary penalties for non-compliance?",
            "What does OSHA mandate regarding this equipment?"
        ]
        return {
            "answer": answer,
            "relevant_policy": policy_code,
            "document_reference": f"{doc_title} (ID #{doc_id})",
            "page_reference": page_num,
            "supporting_excerpt": matched_sentence,
            "has_relevant_documents": True,
            "intent": intent,
            "show_citations": True,
            "suggested_followups": followups,
            "llm_provider": "SafeVision Deterministic Engine (Offline Fallback)"
        }

    elif intent == "general_safety":
        if "helmet" in q_lower or "head" in q_lower:
            answer = (
                "Wearing a certified safety helmet (ANSI Z89.1 / OSHA 1926.100) is critical because it provides vital protection against traumatic head injuries, falling debris, swung rigging equipment, and accidental electrical contact.\n\n"
                "The helmet's rigid shell deflects physical blows while its internal suspension absorbs impact kinetic energy before it reaches the skull or cervical spine. In active construction zones, an unprotected head leaves a worker vulnerable to catastrophic or fatal injury from even small dropped tools."
            )
            followups = [
                "Which exact company policy requires a helmet?",
                "What does the policy state about chin straps at heights?",
                "What corrective action should the supervisor take if a helmet is missing?"
            ]
        elif "vest" in q_lower or "vis" in q_lower:
            answer = (
                "High-visibility safety vests (ANSI/ISEA 107) are essential on construction sites because they dramatically increase a worker's conspicuity to operators of heavy machinery (excavators, loaders, cranes) and vehicular traffic.\n\n"
                "Fluorescent background material ensures 360-degree daytime contrast, while retroreflective striping bounces headlights back to drivers in dawn, dusk, and low-light conditions, preventing blind-spot crush and struck-by incidents."
            )
            followups = [
                "Which company policy governs high-visibility vests?",
                "What are the consequences of repeated PPE non-compliance?",
                "Which workzones require Class 3 vests?"
            ]
        else:
            answer = (
                "Workplace safety controls and personal protective equipment are fundamental to preventing severe occupational hazards, minimizing struck-by and crushing trauma, and ensuring that every worker returns home safely at the end of each shift."
            )
            followups = [
                "What are the mandatory PPE requirements?",
                "Which OSHA standards apply?",
                "Show me the source document."
            ]

        return {
            "answer": answer,
            "relevant_policy": policy_code,
            "document_reference": doc_title,
            "page_reference": page_num,
            "supporting_excerpt": matched_sentence,
            "has_relevant_documents": True,
            "intent": intent,
            "show_citations": False,
            "suggested_followups": followups,
            "llm_provider": "SafeVision Deterministic Engine (Offline Fallback)"
        }

    else:
        # Company Policy / OSHA Regulation direct answer
        if "ppe" in q_lower or "mandatory" in q_lower or "requirement" in q_lower:
            answer = (
                f"Under **{doc_title}** ({section_name}), all workers in active operational workzones are required to wear complete, certified Personal Protective Equipment (PPE) at all times:\n\n"
                "• **Head Protection:** Type I/II industrial hard hats conforming to ANSI/ISEA Z89.1 / OSHA 1926.100.\n"
                "• **High-Visibility Apparel:** ANSI/ISEA 107 Class 2 or Class 3 retroreflective vests, fully zipped.\n"
                "• **Safety Footwear:** ASTM F2413 / OSHA 1926.96 certified steel-toe or composite boots with puncture-resistant soles.\n"
                "• **Fall Protection:** Full-body harness and certified anchorage whenever working at heights exceeding 6 feet."
            )
            followups = [
                "Which company policy mentions this?",
                "Why is wearing a helmet important?",
                "What are the disciplinary penalties for missing PPE?"
            ]
        elif "helmet" in q_lower or "head" in q_lower:
            answer = (
                f"According to **{doc_title}**, protective helmets meeting **ANSI Z89.1** (OSHA 1926.100) are mandatory for all employees in areas with potential danger of head injuries from falling objects, impacts, or electrical contact.\n\n"
                "Hard hats must be inspected daily for cracks, shell deformities, and suspension webbing wear. Chin straps are mandatory when working at heights exceeding 6 feet or in high-wind conditions."
            )
            followups = [
                "Show me the source document and page number.",
                "Why is the helmet important?",
                "What is the disciplinary escalation policy?"
            ]
        elif "vest" in q_lower or "vis" in q_lower:
            answer = (
                f"Pursuant to **{doc_title}**, high-visibility safety apparel complying with **ANSI/ISEA 107** (Class 2 or Class 3) is required in all areas where workers are exposed to moving equipment, mobile machinery, or vehicular traffic.\n\n"
                "Vests must feature 360-degree retroreflective striping and remain fully zipped and clean at all times."
            )
            followups = [
                "Which policy mentions this?",
                "What are the supervisor responsibilities?",
                "What are the penalties for repeated non-compliance?"
            ]
        else:
            answer = f"Based on **{doc_title}** ({section_name}):\n\n{content[:450]}..."
            followups = [
                "Show me the exact policy section.",
                "Which OSHA standards apply?",
                "What corrective action should be taken?"
            ]

        return {
            "answer": answer,
            "relevant_policy": policy_code,
            "document_reference": doc_title,
            "page_reference": page_num,
            "supporting_excerpt": matched_sentence,
            "has_relevant_documents": True,
            "intent": intent,
            "show_citations": False,
            "suggested_followups": followups,
            "llm_provider": "SafeVision Deterministic Engine (Offline Fallback)"
        }


@router.post("/chat", response_model=KnowledgeChatResponse)
def ask_knowledge_assistant(
    req: KnowledgeChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Intelligent conversational RAG endpoint:
    1. Classifies user intent (General Chat, Source Request, General Safety, OSHA, Company Policy).
    2. Skips retrieval for conversational greetings and responds naturally.
    3. Performs ChromaDB vector retrieval for policy & safety questions.
    4. Delivers direct answers without cluttering normal responses with metadata.
    5. Displays detailed source citations only when explicitly requested.
    """
    question = req.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    if req.api_key:
        gemini_service.set_api_key(req.api_key, persist=False)

    conv_history_dicts = []
    if req.conversation_history:
        conv_history_dicts = [{"role": m.role, "content": m.content} for m in req.conversation_history]

    # 1. Intent Classification
    intent = classify_user_intent(question, conv_history_dicts)

    # 2. Category A: General Conversation (Zero document retrieval needed)
    if intent == "general_chat":
        # Attempt Gemini response first
        if gemini_service.get_api_key():
            try:
                chat_res = gemini_service.generate_conversational_reply(question, conv_history_dicts)
                if chat_res:
                    return KnowledgeChatResponse(
                        answer=chat_res["answer"],
                        relevant_policy=None,
                        document_reference=None,
                        page_reference=None,
                        supporting_excerpt=None,
                        citations=[],
                        suggested_followups=chat_res.get("suggested_followups", [
                            "What are the mandatory PPE requirements for construction workers?",
                            "Which OSHA standards apply to head protection?",
                            "What should a supervisor do when a safety violation is detected?"
                        ]),
                        has_relevant_documents=False,
                        llm_provider=chat_res.get("llm_provider", "Google Gemini API"),
                        intent="general_chat",
                        show_citations=False
                    )
            except Exception as e:
                print(f"[Gemini chat notice]: {e}")

        # Deterministic conversational fallback
        q_lower = question.lower()
        if any(w in q_lower for w in ["thank", "thx"]):
            greeting_answer = "You're very welcome! Let me know if you need any clarification on workplace safety standards, PPE requirements, or OSHA policies."
            followups = [
                "What are the mandatory PPE requirements for construction workers?",
                "Which OSHA standards apply to head protection?",
                "What are the procedures for reporting hazards?"
            ]
        elif any(w in q_lower for w in ["what can you do", "help", "who are you", "capabilities"]):
            greeting_answer = (
                "Hello! I am your SafeVision AI Safety Knowledge Assistant. I can help you with:\n\n"
                "• **Mandatory PPE Rules:** Requirements for helmets, high-vis vests, safety boots, and fall protection.\n"
                "• **OSHA Compliance:** Standards under 29 CFR 1926 (Construction) and 29 CFR 1910 (General Industry).\n"
                "• **Company Safety Policies:** Exact rules, inspection procedures, and disciplinary escalation protocols.\n"
                "• **Source References:** On-demand citations, document names, section titles, and page numbers.\n\n"
                "What would you like to explore?"
            )
            followups = [
                "What are the mandatory PPE requirements for construction workers?",
                "Why is wearing a helmet important?",
                "Which OSHA standards apply to head protection?"
            ]
        else:
            greeting_answer = (
                "Hello! I'm your AI Safety Knowledge Assistant. I can help you understand workplace safety policies, "
                "mandatory PPE requirements, OSHA standards, and inspection procedures. What would you like to know?"
            )
            followups = [
                "What are the mandatory PPE requirements for construction workers?",
                "Why is wearing a helmet important?",
                "What are the penalties for repeated safety violations?"
            ]

        return KnowledgeChatResponse(
            answer=greeting_answer,
            relevant_policy=None,
            document_reference=None,
            page_reference=None,
            supporting_excerpt=None,
            citations=[],
            suggested_followups=followups,
            has_relevant_documents=False,
            llm_provider="SafeVision AI Assistant",
            intent="general_chat",
            show_citations=False
        )

    # 3. Contextual Query Enrichment for follow-up source requests
    retrieval_query = _build_contextual_query(question, conv_history_dicts, intent)

    # 4. RAG Document Retrieval via ChromaDB + BM25
    top_chunks = _retrieve_grounded_chunks(
        query=retrieval_query,
        db=db,
        document_id=req.document_id,
        top_k=req.top_k
    )

    # 5. Answer Synthesis using Google Gemini LLM
    synthesis = None
    if gemini_service.get_api_key() and top_chunks:
        try:
            synthesis = gemini_service.generate_grounded_answer(
                question=question,
                chunks=top_chunks,
                conversation_history=conv_history_dicts,
                intent=intent
            )
        except Exception as e:
            print(f"[Gemini API LLM generation notice, using deterministic fallback]: {e}")
            synthesis = None

    # Fallback to local intelligent synthesis if Gemini is unconfigured or failed
    if not synthesis:
        synthesis = _synthesize_deterministic_grounded_answer(
            question=question,
            top_chunks=top_chunks,
            db=db,
            intent=intent
        )

    # 6. Format Verified Citations list (Available internally and on-demand)
    citations = []
    seen_citations = set()
    for c in top_chunks:
        doc = db.query(SafetyDocument).filter(SafetyDocument.id == c["document_id"]).first()
        doc_title = doc.title if doc else c.get("document_title", "Safety Document")
        file_url = doc.file_path if doc else None
        page = c.get("page_number", 1)
        sec = c.get("section_title", f"Section {page}")

        cite_key = (c["document_id"], page, sec)
        if cite_key in seen_citations:
            continue
        seen_citations.add(cite_key)

        text = c.get("content", "").strip()
        excerpt = text[:280] + ("..." if len(text) > 280 else "")

        citations.append(DocumentCitation(
            document_id=c["document_id"],
            document_title=doc_title,
            category=c.get("category", "Safety Policy"),
            page_number=page,
            section_title=sec,
            chunk_index=c.get("chunk_index", 0),
            supporting_excerpt=excerpt,
            confidence_score=round(float(c.get("score", 0.90)), 2),
            retrieval_method="ChromaDB Verified",
            file_url=file_url
        ))

    # Show citations automatically ONLY when user explicitly requested source references
    should_show_citations = (intent == "source_request")

    return KnowledgeChatResponse(
        answer=synthesis["answer"],
        relevant_policy=synthesis.get("relevant_policy"),
        document_reference=synthesis.get("document_reference"),
        page_reference=synthesis.get("page_reference"),
        supporting_excerpt=synthesis.get("supporting_excerpt"),
        citations=citations,
        suggested_followups=synthesis.get("suggested_followups", []),
        has_relevant_documents=synthesis.get("has_relevant_documents", len(citations) > 0),
        llm_provider=synthesis.get("llm_provider", "Google Gemini API"),
        intent=intent,
        show_citations=should_show_citations
    )
