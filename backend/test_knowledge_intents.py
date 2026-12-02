import urllib.request
import json
import time
from app.security import create_access_token

token = create_access_token({"sub": "admin@safevision.ai", "role": "admin", "id": 1})

tests = [
    ("Hi", "general_chat", False, 0),
    ("What can you do?", "general_chat", False, 0),
    ("Why is wearing a helmet important?", "general_safety", False, True),
    ("What are the mandatory PPE requirements for construction workers?", "company_policy", False, True),
    ("Which company policy applies to safety inspections?", "company_policy", False, True),
    ("Show me the exact policy section for helmets", "source_request", True, True),
    ("Give me the authoritative sources and page numbers", "source_request", True, True),
    ("What does OSHA standard 29 CFR 1926 say about head protection?", "osha_regulation", False, True),
    ("Thank you", "general_chat", False, 0)
]

print(f"Starting verification across {len(tests)} test cases...\n" + "="*70)
for q, expected_intent, expected_show_citations, citations_check in tests:
    payload = json.dumps({"question": q, "history": []}).encode("utf-8")
    req = urllib.request.Request(
        "http://127.0.0.1:8000/api/knowledge-assistant/chat",
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}"
        }
    )
    try:
        t0 = time.time()
        with urllib.request.urlopen(req, timeout=30) as resp:
            elapsed = time.time() - t0
            data = json.loads(resp.read().decode("utf-8"))
            intent = data.get("intent")
            show_citations = data.get("show_citations")
            citations = data.get("citations", [])
            answer = data.get("answer", "")
            provider = data.get("provider")
            
            citations_ok = len(citations) == 0 if citations_check == 0 else len(citations) > 0
            intent_ok = (intent == expected_intent)
            show_cit_ok = (show_citations == expected_show_citations)
            
            status = "PASS" if (intent_ok and show_cit_ok and citations_ok) else "WARN"
            print(f"[{status}] Q: \"{q}\" ({elapsed:.2f}s)", flush=True)
            print(f"       Intent: {intent} (expected: {expected_intent})", flush=True)
            print(f"       Show Citations: {show_citations} (expected: {expected_show_citations})", flush=True)
            print(f"       Citations Available: {len(citations)} (citations_ok: {citations_ok})", flush=True)
            print(f"       Provider: {provider}", flush=True)
            print(f"       Snippet: {answer[:130]}...\n", flush=True)
    except Exception as e:
        print(f"[FAIL] Q: \"{q}\" Error: {e}\n", flush=True)
