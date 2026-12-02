import io
import json
import urllib.request
import urllib.error
import uuid

from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph
from reportlab.lib.styles import getSampleStyleSheet

from app.security import create_access_token

BASE_API = "http://127.0.0.1:8000/api"
VITE_PROXY_API = "http://127.0.0.1:5173/api"
TOKEN = create_access_token({"sub": "admin@safevision.ai", "role": "admin", "id": 1})


def request_json(url, method="GET", body=None, auth=True):
    headers = {"Content-Type": "application/json"}
    if auth:
        headers["Authorization"] = f"Bearer {TOKEN}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.status, json.loads(resp.read().decode("utf-8"))


def upload_multipart(url, filename, content_bytes, content_type="application/pdf"):
    boundary = f"----VisionDeskBoundary{uuid.uuid4().hex}"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n"
    ).encode("utf-8") + content_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.status, json.loads(resp.read().decode("utf-8"))


def build_test_pdf_bytes(text_content: str) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter)
    styles = getSampleStyleSheet()
    doc.build([Paragraph(text_content, styles["Normal"])])
    return buf.getvalue()


def main():
    results = []

    def check(name, cond, detail=""):
        results.append((name, cond, detail))
        tag = "PASS" if cond else "FAIL"
        print(f"[{tag}] {name} {('-> ' + detail) if detail else ''}", flush=True)

    # 1. Security: Unauthorized request blocked
    try:
        request_json(f"{BASE_API}/analytics/summary", auth=False)
        check("Security: Auth required on summary", False, "Should have failed 401")
    except urllib.error.HTTPError as e:
        check("Security: Auth required on summary", e.code == 401, f"HTTP {e.code}")

    # 2. Dashboard KPIs & Consistency with Reports
    _, summary = request_json(f"{BASE_API}/analytics/summary?days=30")
    _, report_preview = request_json(
        f"{BASE_API}/reports/preview",
        method="POST",
        body={"report_type": "workplace_safety_inspection", "days": 30},
    )
    rk = report_preview["kpis"]
    consistent = (
        summary["total_inspections"] == rk["total_inspections"]
        and summary["total_violations"] == rk["total_violations"]
        and summary["resolved_violations"] == rk["resolved_violations"]
        and summary["overall_compliance_percentage"] == rk["compliance_percentage"]
    )
    check(
        "Dashboard KPI <-> Report Consistency",
        consistent,
        f"Inspections={summary['total_inspections']}, Violations={summary['total_violations']}, Resolved={summary['resolved_violations']}, Compliance={summary['overall_compliance_percentage']}%",
    )

    # 3. Existing Image & Video Detection Records
    _, img_inspections = request_json(f"{BASE_API}/inspections?media_type=image&limit=5")
    _, vid_inspections = request_json(f"{BASE_API}/inspections?media_type=video&limit=5")
    has_img = len(img_inspections) > 0
    has_vid = len(vid_inspections) > 0
    check("Image & Video Detection Records Preserved", has_img and has_vid, f"ImagesSample={len(img_inspections)}, VideosSample={len(vid_inspections)}")

    # 4. Document Upload Error Handling & Deduplication
    try:
        upload_multipart(f"{BASE_API}/documents/upload", "bad.exe", b"MZ...", "application/octet-stream")
        check("Doc Upload: Reject unsupported format", False, "Accepted .exe")
    except urllib.error.HTTPError as e:
        check("Doc Upload: Reject unsupported format", e.code == 400, f"HTTP {e.code}")

    try:
        upload_multipart(f"{BASE_API}/documents/upload", "empty.pdf", b"", "application/pdf")
        check("Doc Upload: Reject empty file", False, "Accepted 0-byte file")
    except urllib.error.HTTPError as e:
        check("Doc Upload: Reject empty file", e.code == 400, f"HTTP {e.code}")

    pdf_bytes = build_test_pdf_bytes(
        "VisionDesk E2E Test Policy: Section 9.4 Craneway Rigging requires dual-lanyard Class A harnesses and ANSI Z89.1 helmets."
    )
    _, doc1 = upload_multipart(f"{BASE_API}/documents/upload", "visiondesk_e2e_test.pdf", pdf_bytes)
    _, doc2 = upload_multipart(f"{BASE_API}/documents/upload", "visiondesk_e2e_test.pdf", pdf_bytes)
    check(
        "Doc Upload: Extract, Embed & Deduplicate",
        doc1["status"] == "READY" and doc1["chunk_count"] >= 1 and doc1["id"] == doc2["id"],
        f"doc_id={doc1['id']}, chunks={doc1['chunk_count']}, dedup_id={doc2['id']}",
    )
    # Clean up temporary test document
    request_json(f"{BASE_API}/documents/{doc1['id']}", method="DELETE")

    # 5. LangGraph Workflow Architecture & Routing Tests
    _, graph_info = request_json(f"{BASE_API}/workflow/graph")
    check(
        "LangGraph Compiled Nodes Present",
        all(
            n in graph_info["nodes"]
            for n in ["query_analysis", "visual_detection_retrieval", "document_retrieval", "ai_answer_generation", "answer_validation"]
        ),
        f"nodes={graph_info['nodes']}",
    )

    # 5a General chat
    _, wf_gen = request_json(f"{BASE_API}/workflow/ask", method="POST", body={"question": "Hello"})
    check("LangGraph Route: General", wf_gen["intent"] == "general" and wf_gen["validation_status"] == "DIRECT_CHAT")

    # 5b Document query
    _, wf_doc = request_json(
        f"{BASE_API}/workflow/ask",
        method="POST",
        body={"question": "What are the mandatory PPE requirements for construction workers?"},
    )
    check(
        "LangGraph Route: Document RAG + Citations",
        wf_doc["intent"] == "document" and len(wf_doc["citations"]) > 0 and len(wf_doc["page_references"]) > 0,
        f"docs={wf_doc['retrieved_documents']}, pages={wf_doc['page_references']}, validation={wf_doc['validation_status']}",
    )

    # 5c Visual query
    _, wf_vis = request_json(
        f"{BASE_API}/workflow/ask",
        method="POST",
        body={"question": "How many inspections and helmet violations are recorded?"},
    )
    check(
        "LangGraph Route: Visual Detection Retrieval",
        wf_vis["intent"] == "visual" and len(wf_vis["visual_findings"]) > 0,
        f"findings={len(wf_vis['visual_findings'])}, validation={wf_vis['validation_status']}",
    )

    # 5d Both (Parallel) query
    _, wf_both = request_json(
        f"{BASE_API}/workflow/ask",
        method="POST",
        body={"question": "Which OSHA policy applies to our recent missing helmet violations?"},
    )
    trace_str = " ".join(wf_both["execution_trace"])
    check(
        "LangGraph Route: Parallel Both (Visual + Document)",
        wf_both["intent"] == "both"
        and "visual_detection_retrieval" in trace_str
        and "document_retrieval" in trace_str
        and wf_both["validation_status"] in ("VALID", "REGENERATED"),
        f"validation={wf_both['validation_status']}, docs={len(wf_both['retrieved_documents'])}, visual={len(wf_both['visual_findings'])}",
    )

    # 6. Reports Categories & PDF/CSV Exports
    report_cats = [
        "workplace_safety_inspection",
        "ppe_violation",
        "resolved_pending_violations",
        "workplace_compliance",
        "safety_risk_summary",
    ]
    all_cats_ok = True
    for rcat in report_cats:
        _, rdata = request_json(
            f"{BASE_API}/reports/preview",
            method="POST",
            body={"report_type": rcat, "days": 30},
        )
        if not rdata.get("report_title") or "observations" not in rdata or "pending_violations" not in rdata["kpis"]:
            all_cats_ok = False
    check("Reports: All 5 Categories Preview + Observations", all_cats_ok)

    pdf_req = urllib.request.Request(
        f"{BASE_API}/reports/generate/pdf?report_type=resolved_pending_violations&days=30",
        headers={"Authorization": f"Bearer {TOKEN}"},
    )
    with urllib.request.urlopen(pdf_req, timeout=30) as resp:
        pdf_head = resp.read(5)
    check("Reports: PDF Export Valid Header", pdf_head == b"%PDF-", f"header={pdf_head!r}")

    csv_req = urllib.request.Request(
        f"{BASE_API}/reports/export/csv?report_type=ppe_violation&days=30",
        headers={"Authorization": f"Bearer {TOKEN}"},
    )
    with urllib.request.urlopen(csv_req, timeout=30) as resp:
        csv_text = resp.read(200).decode("utf-8", errors="ignore")
    check("Reports: CSV Export Valid Header", "Violation ID" in csv_text, f"first_line={csv_text.splitlines()[0]}")

    # 7. Vite Frontend Proxy Integration
    with urllib.request.urlopen("http://127.0.0.1:5173/", timeout=10) as resp:
        html = resp.read().decode("utf-8", errors="ignore")
    _, proxy_graph = request_json(f"{VITE_PROXY_API}/workflow/graph")
    check(
        "Frontend Vite + API Proxy Integration",
        "VisionDesk AI" in html and len(proxy_graph.get("nodes", [])) >= 5,
        "Vite serves VisionDesk AI & /api proxies to FastAPI",
    )

    failed = [r for r in results if not r[1]]
    print(f"\nSUMMARY: {len(results) - len(failed)}/{len(results)} tests passed.")
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
