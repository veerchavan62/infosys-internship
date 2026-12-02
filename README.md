# VisionDesk AI — Workplace Safety Monitoring, RAG & LangGraph Compliance Platform

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**VisionDesk AI** is an enterprise-ready full-stack AI workplace safety monitoring, PPE visual inspection, document intelligence, and compliance reporting platform built with **FastAPI**, **React (TypeScript + Tailwind CSS)**, **Ultralytics YOLOv8**, **ChromaDB**, **LangGraph**, and **Google Gemini**.

---

## Key Capabilities

- **Workplace Intelligence Dashboard**
  - Responsive enterprise SaaS interface with a collapsible navy-blue sidebar, interactive notifications, and role-based access control (`Admin` / `Supervisor`).
  - Reusable **KPI Cards** tracking **Total Inspections**, **Total PPE Violations**, **Resolved Violations**, and **Compliance Percentage** with real period-over-period database trends and interactive drill-down modals.
  - Interactive **Recharts** visualizations for compliance trends, violation distribution, risk stratification, PPE benchmarks, and workzone comparisons.

- **Image & Video PPE Detection (YOLOv8)**
  - Dedicated **Image Detection** and **Video Detection** studios supporting image uploads, CCTV/MP4 video stream frame-by-frame tracking, live webcam snapshot capture, and construction dataset exploration.
  - Detects worker compliance for **Safety Helmets (ANSI Z89.1)**, **High-Visibility Vests (ANSI/ISEA 107)**, and **Safety Boots (ASTM F2413)** with explainable 0–100 safety scoring.

- **Document Intelligence & ChromaDB RAG Q&A**
  - PDF, DOCX, and TXT ingestion pipeline with PyMuPDF + RapidOCR extraction, semantic chunking with overlap, SHA-256 deduplication, and persistent **ChromaDB** vector storage.
  - Integrated **AI Q&A Chat** directly inside the **Documents** workspace displaying grounded answers alongside exact **document titles, page numbers, sections, and verbatim excerpts**.

- **5-Node LangGraph Agentic Workflow**
  - Built on `langgraph` `StateGraph` with typed state management:
    1. `query_analysis` — Intent routing, keyword extraction, and entity recognition.
    2. `visual_detection_retrieval` — Live SQLite inspection and PPE violation querying.
    3. `document_retrieval` — Hybrid ChromaDB vector + BM25 semantic search.
    4. `ai_answer_generation` — Google Gemini synthesis with deterministic grounded fallback.
    5. `answer_validation` — Grounding, page-citation verification, insufficient-context guard, and single regeneration loop.
  - Supports conditional routing and parallel execution (`visual_detection_retrieval` + `document_retrieval`) when queries span both inspection records and safety policies.

- **Automated Compliance & Safety Reports**
  - Generates **Workplace Safety Inspection**, **PPE Violation**, **Resolved & Pending Violations**, **Workplace Compliance**, and **Safety Risk Summary** reports with interactive charts, observations, identified risks, **ReportLab PDF exports**, and **CSV exports**.

---

## Architecture Overview

```text
Frontend (React 19 + TypeScript + Vite + Tailwind CSS v4 + Recharts + Lucide)
   │
   ▼  /api proxy
Backend (FastAPI + SQLAlchemy ORM + JWT Auth + ReportLab)
   ├── YOLOv8 Engine (Ultralytics + OpenCV)
   ├── Persistent Vector Store (ChromaDB + Hybrid BM25)
   ├── LangGraph 5-Node Workflow (StateGraph + Gemini LLM)
   └── SQLite Database (WAL mode)
```

---

## Quickstart

### 1. Backend Setup
```bash
cd backend
python -m venv venv
# Windows: .\venv\Scripts\activate  |  Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Add your GEMINI_API_KEY in backend/.env
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
