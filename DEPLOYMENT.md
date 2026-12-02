# SafeVision AI — Enterprise Deployment & Operational Guide

## Overview

**SafeVision AI** is an enterprise-grade AI-powered Workplace Safety Monitoring and Regulatory Policy Analysis platform. It integrates:
- **YOLOv8 Computer Vision Pipeline**: High-accuracy real-time personal protective equipment (PPE) detection (ANSI Z89.1 Hard Hats, ANSI/ISEA 107 High-Vis Vests, ASTM F2413 Certified Safety Footwear) with worker-associated bounding boxes and non-maximum suppression (NMS).
- **Persistent ChromaDB Vector Store & Hybrid RAG**: High-dimensional dense embeddings (`all-MiniLM-L6-v2`) combined with BM25 sparse keyword ranking, providing grounded regulatory retrieval with exact document titles, page numbers, and verbatim policy citations.
- **AI Safety Knowledge Assistant**: Dedicated interactive conversational assistant with domain-specific suggested query catalog (Company Policies, OSHA Compliance, Document Understanding) and contextual memory.
- **Workplace Intelligence Dashboard**: Real-time dynamic KPIs, 7 interactive data visualizations (Area compliance trends, category breakdowns, risk matrices, workzone benchmarking, corrective action pipelines), and empirical record drill-down modals.
- **Google Gemini API LLM Integration**: Google's `gemini-1.5-flash` (with `gemini-2.0-flash` fallback) synthesizing deep, conversational, policy-grounded answers with exact citations, page references, and dynamic follow-up suggestions.
- **Compliance & Safety Reporting Engine**: 7 specialized regulatory audit templates, live in-browser preview, publication-quality multi-page ReportLab PDF exports, and UTF-8 CSV raw data streaming.
- **Full Theme Customization**: Consistent, contrast-compliant Light Mode and Dark Mode across all views, charts, modals, and landing/login pages.

---

## Architecture Stack

```
┌─────────────────────────────────────────────────────────────────────────┐
│                      Client Frontend (React 18 + TS)                    │
│  Vite • Tailwind CSS • Lucide Icons • Recharts • Dark/Light Mode Theme  │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ REST APIs & Streaming
┌────────────────────────────────────▼────────────────────────────────────┐
│                      FastAPI Enterprise Backend                         │
│  Uvicorn • SQLAlchemy ORM • Pydantic v2 • JWT Security • ReportLab PDF │
└──────┬──────────────────────┬───────────────────────────┬───────────────┘
       │                      │                           │
┌──────▼──────┐       ┌───────▼────────┐          ┌───────▼───────────────┐
│ SQLite DB   │       │ ChromaDB Store │          │ YOLOv8 Computer Vision│
│ WAL Mode    │       │ all-MiniLM-L6  │          │ Ultralytics PyTorch   │
│ Persistence │       │ Dense Vectors  │          │ PPE Detection Weights │
└─────────────┘       └────────────────┘          └───────────────────────┘
```

---

## Directory Structure

```
safevision-ai/
├── backend/
│   ├── app/
│   │   ├── main.py                     # FastAPI entrypoint & router registry
│   │   ├── database.py                 # SQLite engine (WAL mode + busy_timeout)
│   │   ├── models.py                   # SQLAlchemy ORM schema
│   │   ├── schemas.py                  # Pydantic request/response validation
│   │   ├── security.py                 # Password hashing & JWT tokens
│   │   ├── chroma_service.py           # Persistent ChromaDB vector service
│   │   ├── policy_engine.py            # Hybrid RAG & policy verification engine
│   │   ├── yolo_service.py             # YOLOv8 PPE detection & NMS logic
│   │   ├── document_engine.py          # PDF/DOCX/TXT OCR & chunking engine
│   │   └── routers/
│   │       ├── auth.py                 # Authentication & login endpoints
│   │       ├── analytics.py            # KPIs, AI insights & drill-down endpoints
│   │       ├── knowledge_assistant.py  # AI Safety Knowledge Chatbot endpoints
│   │       ├── reports.py              # 7 PDF & CSV reporting engines
│   │       ├── vision_policy.py        # Image inspection & PPE analysis
│   │       ├── documents.py            # Knowledge base ingestion & OCR
│   │       └── dataset.py              # Sample dataset inspection
│   ├── storage/
│   │   ├── db.sqlite3                  # Persistent relational database
│   │   ├── chroma_db/                  # Persistent ChromaDB vector database (4,106 chunks)
│   │   ├── reports/                    # Generated audit PDF archive
│   │   ├── documents/                  # Uploaded policy documents (PDF, DOCX, TXT)
│   │   └── uploads/                    # Uploaded workplace images & video frames
│   ├── requirements.txt                # Python dependencies
│   └── venv/                           # Python virtual environment
│
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── DashboardPage.tsx       # Workplace Intelligence Dashboard
│   │   │   ├── KnowledgeAssistantPage.tsx # AI Safety Knowledge Assistant
│   │   │   ├── VisionPolicyPage.tsx    # Vision Policy Analysis & YOLOv8
│   │   │   ├── ReportsPage.tsx         # 7-Template Report Engine & Preview
│   │   │   ├── AnalyticsPage.tsx       # Deep Analytics & Trajectory Insights
│   │   │   ├── DocumentsPage.tsx       # Document Knowledge Base Management
│   │   │   └── LoginPage.tsx           # Authentication with Theme Toggle
│   │   ├── components/                 # Modals, Navigation, Charts, ThemeToggle
│   │   ├── services/api.ts             # API client with JWT interceptor
│   │   ├── types.ts                    # TypeScript data contracts
│   │   └── App.tsx                     # Routing & authentication guard
│   ├── package.json
│   └── vite.config.ts
└── DEPLOYMENT.md                       # This document
```

---

## Prerequisites

- **Operating System**: Windows 10/11, Ubuntu 20.04+, or macOS
- **Python**: Version `3.10` or `3.11` (or `3.12` compatible)
- **Node.js**: Version `18.x` or `20.x` LTS
- **npm**: Version `9.x` or higher
- **RAM**: Minimum 8 GB (16 GB recommended for running YOLOv8 + ONNX embedding models simultaneously)
- **Disk Space**: 5 GB free disk space for models, ChromaDB vectors, and uploaded datasets

---

## Installation & Setup

### 1. Backend Environment Setup

```bash
# Navigate to backend directory
cd backend

# Create virtual environment (if not already created)
python -m venv venv

# Activate virtual environment
# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# Linux / macOS:
# source venv/bin/activate

# Upgrade pip and install wheel
pip install --upgrade pip setuptools wheel

# Install core dependencies
pip install fastapi uvicorn sqlalchemy pydantic python-multipart python-jose passlib bcrypt python-docx reportlab chromadb rapidocr-onnxruntime ultralytics opencv-python-headless
```

### 2. Initialize Persistent Storage & Database

```bash
# Ensure storage directories exist
mkdir -p storage/chroma_db storage/reports storage/documents storage/uploads

# Run database migration / initialization script
python -c "from app.database import init_db; init_db()"
```

### 3. Verify ChromaDB Vector Store

The system includes a persistent ChromaDB instance at `backend/storage/chroma_db`. All ready documents are automatically indexed on startup or upload.

To check index status:
```bash
python -c "
from app.chroma_service import chroma_service
stats = chroma_service.get_stats()
print('ChromaDB Status:', stats)
"
```
*Expected Output: `{'collection_name': 'safevision_safety_docs', 'total_embedded_chunks': 4106, 'is_active': True}`*

### 4. Frontend Setup & Build

```bash
# Navigate to frontend directory
cd ../frontend

# Install node dependencies
npm install

# Test TypeScript compilation and Vite production build
npm run build
```

---

## Running in Development

### 1. Launch FastAPI Backend
```bash
cd backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
- API Base URL: `http://127.0.0.1:8000`
- Interactive OpenAPI Docs: `http://127.0.0.1:8000/docs`

### 2. Launch Vite Frontend
```bash
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```
- Web Application URL: `http://127.0.0.1:5173`

---

## Default User Accounts

| Role | Email | Password | Assigned Permissions |
| :--- | :--- | :--- | :--- |
| **System Administrator** | `admin@safevision.ai` | `Admin@123` | Full global access across all facilities, reports, and models |
| **Safety Supervisor** | `supervisor@safevision.ai` | `Supervisor@123` | Workzone safety reviews, violation sign-offs, audit logs |

---

## Production Deployment Guide

### Option A: Standard Production Service (Linux / Ubuntu with Systemd)

#### 1. Backend Gunicorn / Uvicorn Service (`/etc/systemd/system/safevision-backend.service`)
```ini
[Unit]
Description=SafeVision AI FastAPI Application Server
After=network.target

[Service]
User=www-data
Group=www-data
WorkingDirectory=/var/www/safevision/backend
Environment="PATH=/var/www/safevision/backend/venv/bin"
ExecStart=/var/www/safevision/backend/venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 4 --proxy-headers
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

#### 2. Build Frontend for Production
```bash
cd /var/www/safevision/frontend
npm run build
# Outputs optimized static files to /var/www/safevision/frontend/dist
```

#### 3. Nginx Reverse Proxy Configuration (`/etc/nginx/sites-available/safevision`)
```nginx
server {
    listen 80;
    server_name safevision.example.com;

    # Frontend Static Files
    location / {
        root /var/www/safevision/frontend/dist;
        index index.html index.htm;
        try_files $uri $uri/ /index.html;
    }

    # Backend API Endpoints
    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 180s;
        client_max_body_size 64M;
    }

    # Storage Downloads (PDFs, Uploads)
    location /storage/ {
        alias /var/www/safevision/backend/storage/;
        autoindex off;
        expires 1d;
    }
}
```

---

## Smoke Test & Verification Checklist

1. **Authentication & Theme**:
   - Navigate to `http://127.0.0.1:5173`.
   - Click Sun/Moon icon to toggle between Light and Dark mode.
   - Login with `admin@safevision.ai` / `Admin@123`.
2. **Workplace Intelligence Dashboard**:
   - Verify dynamic metrics (Inspections, Compliant vs Non-Compliant workers, Safety Score).
   - Test global filters (Site, Date Range, Category, Risk, Status).
   - Click on any KPI card to open the interactive drill-down modal with underlying records.
3. **AI Safety Knowledge Assistant (`/knowledge-assistant`)**:
   - Check ChromaDB stats pill showing `4,106 chunks indexed`.
   - Click a suggested question from Company Policies or OSHA Compliance catalog.
   - Verify structured response returns exact document titles, page numbers, and verbatim excerpts.
4. **Vision Policy Analysis (`/vision-policy`)**:
   - Upload a test construction workplace image.
   - Verify tight YOLOv8 worker and PPE bounding boxes.
   - Verify compliance checklist matches workzone policy (Helmet, Vest, Boots).
5. **Compliance & Safety Reporting (`/reports`)**:
   - Switch between all 7 report templates.
   - Check interactive in-browser preview rendering live metrics and policy grounding.
   - Click **Download Official PDF** and verify valid formatted document.
   - Click **Export CSV** and verify spreadsheet opens cleanly.
6. **Analytics & Trajectory Insights (`/analytics`)**:
   - Check AI Operational Grounding banner with compliance trajectory indicator (+/- pts).
   - Verify corrective action resolution pipeline numbers.

---

## Troubleshooting & Maintenance

- **SQLite `database is locked`**: The system is pre-configured with SQLite WAL journal mode (`PRAGMA journal_mode=WAL`) and `PRAGMA busy_timeout=30000` in `backend/app/database.py`. If a process hangs, terminate orphaned Python instances before restarting Uvicorn.
- **ChromaDB Re-indexing**: To re-index all uploaded policy documents from scratch:
  ```bash
  python -c "
  from app.database import SessionLocal
  from app.models import SafetyDocument
  from app.chroma_service import chroma_service
  db = SessionLocal()
  docs = db.query(SafetyDocument).filter(SafetyDocument.status == 'READY').all()
  chroma_service.reset_collection()
  for d in docs:
      chroma_service.index_document_chunks(d.id, d.title, d.chunks)
  print('Re-index completed:', chroma_service.get_stats())
  "
  ```
- **File Upload Limits**: Default maximum file size is 64 MB. To modify, adjust `client_max_body_size` in Nginx and the request validation size in `backend/app/config.py`.

---

© 2026 SafeVision AI — Enterprise Workplace Safety & Compliance Intelligence. All rights reserved.

