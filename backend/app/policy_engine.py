import re
from typing import Dict, Any, List, Optional, Tuple
from sqlalchemy.orm import Session
from app.models import SafetyDocument, DocumentChunk
from app.document_engine import SemanticSearchEngine

# Standardized benchmarks for rapid grounding and regulatory fallback
BENCHMARK_POLICIES = {
    "missing_helmet": {
        "standard_code": "SEC 3.1.1 - HEAD PROTECTION",
        "policy_title": "HEAD PROTECTION",
        "semantic_query": "mandatory head protection safety helmet hard hat ANSI Z89.1 chin strap fall hazard falling objects impact daily inspection",
        "default_rule": "All personnel in designated construction and heavy machinery zones MUST wear ANSI/ISEA Z89.1 certified hard hats at all times while on site. Removal of head protection is a Level 3 safety violation. Please consult document: \"Site Safety Manual Rev 7.2\" for full policy details.",
        "compliance_requirements": "All hard hats must be inspected daily for cracks, dents, and suspension wear. Chin straps are mandatory when working at heights exceeding 6 feet or in high wind conditions.",
        "recommended_corrective_action": "Immediate work stoppage for worker. Issue certified ANSI Z89.1 Type I/II hard hat, verify 4-point suspension clearance, and log mandatory safety briefing before allowing return to active duty."
    },
    "missing_vest": {
        "standard_code": "SEC 4.2.2 - HIGH-VISIBILITY SAFETY APPAREL",
        "policy_title": "HIGH-VISIBILITY BODY WEAR",
        "semantic_query": "high visibility reflective safety vest safety jacket ANSI 107 Class 2 Class 3 traffic vehicular machinery low light retroreflective",
        "default_rule": "All workers exposed to public vehicular traffic, heavy construction equipment, or operating in low-light environments must wear ANSI/ISEA 107 Class 2 or Class 3 high-visibility safety apparel with 360-degree retroreflective striping.",
        "compliance_requirements": "Vests must remain fully zipped and clean at all times. Must provide minimum 201 sq in retroreflective material visible from all approach angles.",
        "recommended_corrective_action": "Equip worker with an approved ANSI Class 2/3 high-visibility vest immediately. Fasten all closures and inspect retroreflective performance before worker enters vehicle/crane operating zones."
    },
    "missing_boots": {
        "standard_code": "SEC 2.8.4 - CERTIFIED OCCUPATIONAL FOOTWEAR",
        "policy_title": "CERTIFIED FOOTWEAR",
        "semantic_query": "protective footwear safety shoes boots steel toe composite toe ASTM F2413 puncture resistant slip resistant ankle support",
        "default_rule": "Safety-toe footwear meeting ASTM F2413 standards with impact resistance (75 ft-lbs), compression resistance (2,500 lbs), and puncture-resistant soles are mandatory across all active operational sites.",
        "compliance_requirements": "Steel-toe or certified composite-toe with non-skid tread and ankle support. Sneakers, sandals, or soft leather shoes are strictly prohibited.",
        "recommended_corrective_action": "Escort worker off hazardous site floor. Require certified ASTM F2413 steel-toe safety boots before site access clearance is re-authorized."
    },
    "missing_gloves": {
        "standard_code": "OSHA 1926.95 / ANSI/ISEA 105",
        "policy_title": "Hand Protection & Hazardous Material Protocol",
        "semantic_query": "hand protection safety gloves cut resistant puncture resistant chemical handling ASTM ANSI mechanical hazards",
        "default_rule": "Appropriate hand protection shall be worn when employees are exposed to hazards including skin absorption of harmful substances, severe cuts, lacerations, severe abrasions, punctures, and thermal burns.",
        "compliance_requirements": "Task-specific glove ratings: ANSI Cut Level A4+ for sharp metal/glass handling, chemical-resistant nitrile/neoprene for solvents and fuels.",
        "recommended_corrective_action": "Provide task-certified safety gloves immediately. Inspect fit, grip texture, and mechanical integrity before handling raw construction materials or tools."
    },
    "missing_goggles": {
        "standard_code": "OSHA 1926.102 / ANSI Z87.1",
        "policy_title": "Eye & Face Protection Standard",
        "semantic_query": "eye and face protection safety glasses goggles ANSI Z87.1 flying particles chemical splash welding grinding dust",
        "default_rule": "Employees shall be provided with eye and face protection equipment when machines or operations present potential eye or face injury from physical, chemical, or optical radiation hazards.",
        "compliance_requirements": "ANSI Z87.1 stamped impact-resistant safety glasses with side shields, chemical splash goggles, or full-face shields during grinding, cutting, or chemical handling.",
        "recommended_corrective_action": "Halt grinding, cutting, or chemical transfer operations immediately. Equip worker with ANSI Z87.1 approved impact safety glasses or face shield."
    },
    "multiple_violations": {
        "standard_code": "OSHA Section 5(a)(1) General Duty & Disciplinary Matrix",
        "policy_title": "Compound Safety Non-Compliance & Escalation Protocol",
        "semantic_query": "multiple safety violations compound infractions stop work order disciplinary escalation penalty Tier 2 Tier 3 enforcement",
        "default_rule": "Each employer shall furnish to each employee employment and a place of employment which are free from recognized hazards causing or likely to cause death or serious physical harm. Multiple simultaneous PPE failures constitute an aggravated immediate safety hazard.",
        "compliance_requirements": "Immediate work stoppage mandated under SafeVision AI Tier 2/3 Escalation Matrix. Mandatory safety re-briefing and supervisor sign-off before shift resumption.",
        "recommended_corrective_action": "Issue immediate Stop Work Order for worker. Escalate incident to Site Safety Supervisor, conduct full multi-point PPE compliance audit, and log a formal disciplinary safety incident into SafeVision AI."
    }
}


class PolicyRetrievalEngine:
    """
    Connects detected workplace safety violations with the Document Knowledge Base
    using hybrid Okapi BM25 + dense TF-IDF vector retrieval to surface context-aware
    safety policies, standards, citations, and recommended corrective actions.
    """
    _policy_cache: Dict[Tuple[str, Optional[int]], Dict[str, Any]] = {}

    @classmethod
    def clear_cache(cls):
        cls._policy_cache.clear()

    @classmethod
    def retrieve_policy_for_violation(
        cls,
        violation_type: str,
        db: Session,
        document_id: Optional[int] = None
    ) -> Dict[str, Any]:
        """
        Retrieves relevant workplace safety policies and recommended corrective actions
        from the indexed Document Knowledge Base for a given violation type.
        """
        clean_vtype = (violation_type or "multiple_violations").lower().strip()
        cache_key = (clean_vtype, document_id)
        if cache_key in cls._policy_cache:
            return dict(cls._policy_cache[cache_key])

        benchmark = BENCHMARK_POLICIES.get(clean_vtype, BENCHMARK_POLICIES["multiple_violations"])

        # Base structure
        policy_res = {
            "violation_type": clean_vtype,
            "standard_code": benchmark["standard_code"],
            "policy_title": benchmark["policy_title"],
            "matched_rule": benchmark["default_rule"],
            "compliance_requirements": benchmark["compliance_requirements"],
            "recommended_corrective_action": benchmark["recommended_corrective_action"],
            "source_document_title": "Site Safety Manual Rev 7.2",
            "source_document_id": None,
            "page_number": 1,
            "section_title": "Personal Protective Equipment",
            "matched_passage": None,
            "confidence_score": 0.95,
            "retrieval_method": "Knowledge Base Benchmark Rule"
        }

        # Query Document Knowledge Base
        try:
            chunks_query = db.query(DocumentChunk).join(SafetyDocument).filter(SafetyDocument.status == "READY")
            if document_id:
                chunks_query = chunks_query.filter(DocumentChunk.document_id == document_id)

            db_chunks = chunks_query.all()
            if db_chunks:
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
                    for c in db_chunks
                ]

                # Semantic hybrid search using benchmark query
                matched = SemanticSearchEngine.search_chunks(
                    query=benchmark["semantic_query"],
                    chunks=chunk_dicts,
                    top_k=3,
                    min_score=0.03
                )

                if matched:
                    top_chunk = matched[0]
                    doc = db.query(SafetyDocument).filter(SafetyDocument.id == top_chunk["document_id"]).first()
                    doc_title = doc.title if doc else "Safety Standard Manual"

                    # Extract concise rule sentence from matched chunk
                    content_sentences = re.split(r"(?<=[.!?])\s+", top_chunk["content"].strip())
                    matched_rule_sentence = content_sentences[0]
                    for s in content_sentences:
                        if any(k in s.lower() for k in ["shall", "must", "required", "mandat", "wear", "helmet", "vest", "boots", "ppe"]):
                            matched_rule_sentence = s.strip()
                            break

                    policy_res["source_document_title"] = doc_title
                    policy_res["source_document_id"] = top_chunk["document_id"]
                    policy_res["page_number"] = top_chunk["page_number"]
                    policy_res["section_title"] = top_chunk.get("section_title") or f"Section {top_chunk['page_number']}"
                    policy_res["matched_passage"] = top_chunk["content"][:300].strip() + ("..." if len(top_chunk["content"]) > 300 else "")
                    policy_res["confidence_score"] = round(float(top_chunk.get("similarity_score", 0.92)), 2)
                    policy_res["retrieval_method"] = "Semantic Hybrid Vector Search (PyMuPDF Knowledge Base)"
                    
                    if len(matched_rule_sentence) > 30:
                        policy_res["matched_rule"] = matched_rule_sentence

        except Exception as e:
            print(f"[SafeVision Policy Engine] Retrieval notice: {e}")

        cls._policy_cache[cache_key] = policy_res
        return policy_res

    @classmethod
    def enrich_inspection_violations(cls, violations: List[Any], db: Session) -> List[Any]:
        """
        Enriches a list of Violation model records with retrieved policy metadata
        if they do not already have it saved. Uses in-memory caching to avoid repeated chunk scans.
        """
        if not violations:
            return violations

        updated = False
        type_cache: Dict[str, Any] = {}
        for v in violations:
            if not getattr(v, "policy_metadata", None):
                v_type = getattr(v, "violation_type", "multiple_violations")
                if v_type not in type_cache:
                    type_cache[v_type] = cls.retrieve_policy_for_violation(v_type, db)
                v.policy_metadata = type_cache[v_type]
                updated = True

        if updated:
            try:
                db.commit()
            except Exception as e:
                print(f"[SafeVision Policy Engine] Commit notice: {e}")
                db.rollback()
        return violations

