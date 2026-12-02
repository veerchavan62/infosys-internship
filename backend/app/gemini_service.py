import os
import re
import json
import logging
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple
import urllib.request
import urllib.error

logger = logging.getLogger(__name__)

# Primary and fallback Gemini models
PRIMARY_MODEL = "gemini-flash-lite-latest"
FALLBACK_MODELS = ["gemini-3.5-flash", "gemini-3-flash-preview", "gemini-2.5-flash"]
GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"


class GeminiService:
    """
    Enterprise Google Gemini API LLM service for the SafeVision AI Safety Knowledge Kit.
    Supports intelligent intent handling: conversational chatting, direct RAG policy answering,
    and on-demand explicit citation retrieval.
    """

    def __init__(self):
        self._api_key: Optional[str] = None
        self._load_key_from_env()

    def _load_key_from_env(self):
        key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
        if key:
            self._api_key = key.strip()
            return

        env_paths = [
            Path(__file__).resolve().parent.parent / ".env",
            Path(__file__).resolve().parent.parent.parent / ".env"
        ]
        for p in env_paths:
            if p.exists():
                try:
                    with open(p, "r", encoding="utf-8") as f:
                        for line in f:
                            line = line.strip()
                            if line.startswith("GEMINI_API_KEY=") or line.startswith("GOOGLE_API_KEY="):
                                parts = line.split("=", 1)
                                if len(parts) == 2 and parts[1].strip():
                                    val = parts[1].strip().strip('"').strip("'")
                                    if val:
                                        self._api_key = val
                                        os.environ["GEMINI_API_KEY"] = val
                                        return
                except Exception as e:
                    logger.warning(f"Error reading .env at {p}: {e}")

    def get_api_key(self) -> Optional[str]:
        if not self._api_key:
            self._load_key_from_env()
        return self._api_key

    def set_api_key(self, key: str, persist: bool = True) -> bool:
        cleaned_key = key.strip()
        self._api_key = cleaned_key
        os.environ["GEMINI_API_KEY"] = cleaned_key

        if persist:
            try:
                env_path = Path(__file__).resolve().parent.parent / ".env"
                existing_lines = []
                if env_path.exists():
                    with open(env_path, "r", encoding="utf-8") as f:
                        existing_lines = [l for l in f.readlines() if not l.startswith("GEMINI_API_KEY=") and not l.startswith("GOOGLE_API_KEY=")]
                
                existing_lines.append(f"GEMINI_API_KEY={cleaned_key}\n")
                with open(env_path, "w", encoding="utf-8") as f:
                    f.writelines(existing_lines)
            except Exception as e:
                logger.error(f"Failed to persist GEMINI_API_KEY to .env: {e}")
        return True

    def get_status(self) -> Dict[str, Any]:
        key = self.get_api_key()
        has_key = bool(key and len(key) >= 10)
        masked = None
        if has_key:
            masked = f"{key[:6]}...{key[-4:]}"
        return {
            "has_key": has_key,
            "masked_key": masked,
            "model": PRIMARY_MODEL,
            "provider": "Google Gemini API",
            "is_active": has_key,
            "supported_models": [PRIMARY_MODEL] + FALLBACK_MODELS
        }

    def validate_key(self, test_key: Optional[str] = None) -> Tuple[bool, str]:
        key = test_key.strip() if test_key else self.get_api_key()
        if not key:
            return False, "No Gemini API Key provided or configured."

        url = f"{GEMINI_API_BASE}/{PRIMARY_MODEL}:generateContent?key={key}"
        payload = {
            "contents": [{"parts": [{"text": "Hello, reply with 'OK' only."}]}],
            "generationConfig": {"maxOutputTokens": 5}
        }
        try:
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"}
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                if resp.status == 200:
                    return True, "Gemini API Key validated successfully!"
                return False, f"HTTP {resp.status} response from Google Gemini API."
        except urllib.error.HTTPError as e:
            try:
                err_body = e.read().decode("utf-8")
                data = json.loads(err_body)
                msg = data.get("error", {}).get("message", str(e))
                return False, f"Google API Error: {msg}"
            except Exception:
                return False, f"Google API HTTP Error: {e.code} {e.reason}"
        except Exception as e:
            return False, f"Connection error: {str(e)}"

    def _call_gemini_api(self, prompt: str, max_tokens: int = 1000) -> Optional[Tuple[str, str]]:
        """Invokes Gemini API with model fallback. Returns (text, model_name)."""
        api_key = self.get_api_key()
        if not api_key:
            return None

        models_to_try = [PRIMARY_MODEL] + FALLBACK_MODELS
        for model_name in models_to_try:
            url = f"{GEMINI_API_BASE}/{model_name}:generateContent?key={api_key}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "temperature": 0.25,
                    "topP": 0.85,
                    "maxOutputTokens": max_tokens
                }
            }
            try:
                req = urllib.request.Request(
                    url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"}
                )
                with urllib.request.urlopen(req, timeout=14) as resp:
                    if resp.status == 200:
                        res_data = json.loads(resp.read().decode("utf-8"))
                        candidates = res_data.get("candidates", [])
                        if candidates and "content" in candidates[0]:
                            parts = candidates[0]["content"].get("parts", [])
                            for p in parts:
                                if isinstance(p, dict) and p.get("text"):
                                    return p["text"].strip(), model_name
            except Exception as e:
                logger.warning(f"Gemini API model {model_name} failed: {e}. Trying next fallback...")
        return None

    def generate_conversational_reply(
        self,
        question: str,
        conversation_history: Optional[List[Dict[str, str]]] = None
    ) -> Optional[Dict[str, Any]]:
        """
        Handles greetings, polite pleasantries, and capability inquiries naturally without document retrieval.
        """
        history_text = ""
        if conversation_history:
            turns = [f"{'User' if h.get('role') == 'user' else 'Assistant'}: {h.get('content')}" for h in conversation_history[-3:]]
            if turns:
                history_text = "RECENT CONVERSATION:\n" + "\n".join(turns) + "\n\n"

        prompt = f"""You are the SafeVision AI Safety Assistant, an intelligent and friendly workplace safety expert.
The user sent a conversational greeting or polite remark.

INSTRUCTIONS:
1. Respond warmly, naturally, and concisely (1-3 sentences max).
2. Briefly introduce what you can assist with (workplace safety policies, PPE mandates, OSHA standards, hazard procedures) if it makes sense contextually.
3. DO NOT cite document names, page numbers, or policy sections.
4. DO NOT dump technical or database retrieval details.
5. Provide 2-3 helpful starter questions at the end:
---
**Suggested Questions:**
- [Question 1]
- [Question 2]
- [Question 3]

{history_text}USER MESSAGE:
"{question}"
"""
        res = self._call_gemini_api(prompt, max_tokens=300)
        if not res:
            return None

        raw_text, model_name = res
        answer_text, followups = self._extract_followups(raw_text, default_followups=[
            "What are the mandatory PPE requirements for construction workers?",
            "Which OSHA standards apply to head protection?",
            "What should a supervisor do when a safety violation is detected?"
        ])

        return {
            "answer": answer_text,
            "relevant_policy": None,
            "document_reference": None,
            "page_reference": None,
            "supporting_excerpt": None,
            "citations": [],
            "suggested_followups": followups,
            "has_relevant_documents": False,
            "intent": "general_chat",
            "show_citations": False,
            "llm_provider": f"Google Gemini API ({model_name})"
        }

    def generate_grounded_answer(
        self,
        question: str,
        chunks: List[Dict[str, Any]],
        conversation_history: Optional[List[Dict[str, str]]] = None,
        intent: str = "company_policy"
    ) -> Optional[Dict[str, Any]]:
        """
        Executes grounded RAG generation using Google Gemini API LLM.
        Direct, natural conversational tone when answering questions.
        Detailed source references provided when intent is 'source_request'.
        """
        # Build context from chunks
        context_lines = []
        for idx, c in enumerate(chunks[:5], 1):
            doc_name = c.get("document_title", "Safety Document")
            sec_title = c.get("section_title", f"Section {c.get('page_number', 1)}")
            page_num = c.get("page_number", 1)
            content = c.get("content", "").strip()
            context_lines.append(
                f"[PASSAGE #{idx} | Document: \"{doc_name}\" | Section: \"{sec_title}\" | Page: {page_num}]\n{content}"
            )
        rag_context = "\n\n".join(context_lines)

        history_text = ""
        if conversation_history:
            turns = [f"{'User' if h.get('role') == 'user' else 'Assistant'}: {h.get('content')}" for h in conversation_history[-4:]]
            if turns:
                history_text = "CONVERSATION HISTORY:\n" + "\n".join(turns) + "\n\n"

        if intent == "source_request":
            instruction = """The user is explicitly asking for the underlying source document, policy reference, section, or page number for workplace safety standards (often referring to the previous conversation).
INSTRUCTIONS:
1. Identify the governing document name, policy standard/ID, exact section title, and page number from the passages.
2. Quote or reference the verbatim requirement directly and concisely.
3. Be direct and clear. Do not invent page numbers or sections not present in the text.
4. Format cleanly in Markdown."""
        elif intent == "general_safety":
            instruction = """The user is asking a general workplace safety reasoning or risk question (e.g. why PPE is important).
INSTRUCTIONS:
1. Provide a direct, informative, and compelling explanation of the safety principles, hazard mitigation, and why the protection is necessary.
2. Use the provided safety documentation where relevant and supplement with sound general safety knowledge.
3. Clearly distinguish general safety knowledge from company-specific mandates.
4. DO NOT write raw citation dumps, similarity percentages, or mechanical metadata blocks into your response."""
        elif intent == "osha_regulation":
            instruction = """The user is asking about specific OSHA regulatory standards or federal requirements.
INSTRUCTIONS:
1. Explain the applicable OSHA standard (e.g., 29 CFR 1926.100, 1926.201, 1926.96) clearly and directly.
2. Weave the standard code naturally into the explanation prose without dumping raw citation tables.
3. Highlight specific threshold numbers, equipment specifications, and inspection rules."""
        else:
            instruction = """The user is asking about company safety policies, PPE requirements, or operational procedures.
INSTRUCTIONS:
1. Answer the question DIRECTLY and CONVERSATIONALLY based on the provided safety documents.
2. DO NOT start with robotic boilerplate like "Based on the uploaded documents...".
3. Mention the governing manual or policy naturally in the prose (e.g., "Under the site safety manual...").
4. Use clean bullet points where helpful.
5. DO NOT dump mechanical citation cards or raw metadata blocks into the text."""

        system_prompt = f"""You are the SafeVision AI Safety Assistant, an intelligent workplace safety and compliance intelligence expert.

{instruction}

Always provide 2-3 specific, relevant follow-up questions at the very end:
---
**Suggested Follow-Ups:**
- [Question 1]
- [Question 2]
- [Question 3]

{history_text}RETRIEVED DOCUMENT PASSAGES:
{rag_context}

USER QUESTION:
"{question}"
"""
        res = self._call_gemini_api(system_prompt, max_tokens=1100)
        if not res:
            return None

        raw_text, model_name = res
        answer_text, followups = self._extract_followups(raw_text, default_followups=[
            "Which exact section in the safety manual specifies this?",
            "What corrective action should a supervisor take?",
            "What are the disciplinary penalties for repeated violations?"
        ])

        # Identify primary document reference
        top_chunk = chunks[0] if chunks else {}
        doc_title = top_chunk.get("document_title", "Workplace Safety Manual")
        doc_id = top_chunk.get("document_id")
        page_num = top_chunk.get("page_number", 1)
        sec_title = top_chunk.get("section_title", f"Section {page_num}")
        content = top_chunk.get("content", "").strip()

        sentences = re.split(r"(?<=[.!?])\s+", content)
        supporting_excerpt = sentences[0] if sentences else content[:200]
        for s in sentences:
            if any(k in s.lower() for k in ["shall", "must", "mandat", "require", "prohibit"]):
                supporting_excerpt = s.strip()
                break

        # Relevant policy code
        policy_code = f"Safety Standard ({sec_title})"
        if "1926.100" in raw_text or "1926.100" in content:
            policy_code = "OSHA 29 CFR 1926.100 / ANSI Z89.1 (Head Protection)"
        elif "1926.201" in raw_text or "1926.201" in content or "107" in raw_text:
            policy_code = "OSHA 29 CFR 1926.201 / ANSI/ISEA 107 (High-Visibility Apparel)"
        elif "1926.96" in raw_text or "F2413" in raw_text:
            policy_code = "OSHA 29 CFR 1926.96 / ASTM F2413 (Safety Footwear)"
        elif "fall" in raw_text.lower() or "height" in raw_text.lower():
            policy_code = "OSHA 29 CFR 1926.501 (Fall Protection Mandate)"

        return {
            "answer": answer_text,
            "relevant_policy": policy_code,
            "document_reference": f"{doc_title} (ID #{doc_id})" if doc_id else doc_title,
            "page_reference": page_num,
            "supporting_excerpt": supporting_excerpt,
            "suggested_followups": followups,
            "has_relevant_documents": True,
            "intent": intent,
            "show_citations": (intent == "source_request"),
            "llm_provider": f"Google Gemini API ({model_name})"
        }

    def _extract_followups(self, raw_text: str, default_followups: List[str]) -> Tuple[str, List[str]]:
        """Splits answer from trailing suggested follow-ups."""
        followups = []
        answer_text = raw_text

        for marker in ["**Suggested Follow-Ups:**", "**Suggested Questions:**", "Suggested Follow-Ups:", "Suggested Questions:"]:
            if marker in raw_text:
                parts = raw_text.split(marker, 1)
                answer_text = parts[0].strip()
                answer_text = re.sub(r"\n---\s*$", "", answer_text).strip()
                lines = parts[1].strip().split("\n")
                for line in lines:
                    cleaned = re.sub(r"^[\s*\-•\d\.\)]+", "", line).strip()
                    if cleaned and len(cleaned) > 5 and "?" in cleaned:
                        followups.append(cleaned)
                break

        if not followups:
            followups = default_followups

        return answer_text, followups[:4]


# Singleton instance
gemini_service = GeminiService()
