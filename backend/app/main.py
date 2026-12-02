from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.config import STORAGE_DIR
from app.database import engine, Base, SessionLocal
from app.seed_data import seed_database
from app.routers import auth, inspections, violations, analytics, reports, users, dataset, documents, vision_policy, knowledge_assistant, workflow

# Create DB tables
Base.metadata.create_all(bind=engine)

# Seed initial data
with SessionLocal() as db:
    seed_database(db)

app = FastAPI(
    title="VisionDesk AI — Workplace Safety & Compliance Platform",
    description="Full-stack AI safety monitoring platform detecting PPE compliance (helmet, vest, boots) with ChromaDB RAG and LangGraph workflows",
    version="3.0.0"
)

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount media and storage directory
app.mount("/storage", StaticFiles(directory=str(STORAGE_DIR)), name="storage")

# Include Routers
app.include_router(auth.router)
app.include_router(inspections.router)
app.include_router(violations.router)
app.include_router(analytics.router)
app.include_router(reports.router)
app.include_router(users.router)
app.include_router(dataset.router)
app.include_router(documents.router)
app.include_router(vision_policy.router)
app.include_router(knowledge_assistant.router)
app.include_router(workflow.router)

@app.get("/")
def root_status():
    return {
        "status": "online",
        "service": "VisionDesk AI Workplace Safety Monitoring & Compliance Platform",
        "version": "3.0.0",
        "model": "YOLOv8 Computer Vision + ChromaDB RAG + LangGraph",
        "features": [
            "PPE Detection (Helmet, Vest, Boots)",
            "Safety Score (0-100)",
            "Video Frame-by-Frame Tracking",
            "ChromaDB Document RAG & Citations",
            "LangGraph 5-Node Agentic Workflow",
            "PDF & CSV Compliance Report Generation",
            "Role-Based Access Control"
        ]
    }
