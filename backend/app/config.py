import os
from pathlib import Path

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = BASE_DIR / "storage"
UPLOADS_DIR = STORAGE_DIR / "uploads"
ANNOTATED_DIR = STORAGE_DIR / "annotated"
REPORTS_DIR = STORAGE_DIR / "reports"
MODELS_DIR = STORAGE_DIR / "models"
DOCUMENTS_DIR = STORAGE_DIR / "documents"

for directory in [STORAGE_DIR, UPLOADS_DIR, ANNOTATED_DIR, REPORTS_DIR, MODELS_DIR, DOCUMENTS_DIR]:
    directory.mkdir(parents=True, exist_ok=True)

# Database
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR}/safevision.db")

# Security
SECRET_KEY = os.getenv("SECRET_KEY", "safevision-ai-super-secret-production-key-2026")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24 hours

# Default Admin and Supervisor Credentials
DEFAULT_ADMIN_EMAIL = "admin@safevision.ai"
DEFAULT_ADMIN_PASSWORD = "Admin@123"
DEFAULT_SUPERVISOR_EMAIL = "supervisor@safevision.ai"
DEFAULT_SUPERVISOR_PASSWORD = "Supervisor@123"

# YOLO Model paths
PPE_MODEL_PATH = os.getenv("PPE_MODEL_PATH", str(BASE_DIR / "ppe_yolov8s.pt"))
YOLO_MODEL_PATH = os.getenv("YOLO_MODEL_PATH", str(MODELS_DIR / "yolov8n.pt"))
if os.path.exists(PPE_MODEL_PATH):
    DEFAULT_VISION_MODEL = PPE_MODEL_PATH
else:
    DEFAULT_VISION_MODEL = YOLO_MODEL_PATH
