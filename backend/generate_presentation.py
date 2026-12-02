import os
import sys
from reportlab.lib import colors
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle

# Presentation Geometry (16:9 Widescreen standard in points)
PAGE_WIDTH = 960
PAGE_HEIGHT = 540

# Color Palette
DARK_BG = colors.HexColor("#0b1120")
DARK_CARD = colors.HexColor("#131d33")
DARK_BORDER = colors.HexColor("#1e293b")
DARK_MUTED = colors.HexColor("#94a3b8")

LIGHT_BG = colors.HexColor("#f8fafc")
CARD_BG = colors.white
CARD_BORDER = colors.HexColor("#e2e8f0")

PRIMARY = colors.HexColor("#0f172a")       # Deep Navy
SECONDARY = colors.HexColor("#334155")     # Slate Body
MUTED = colors.HexColor("#64748b")         # Light Slate
ACCENT_AMBER = colors.HexColor("#f59e0b")  # Industrial Amber
ACCENT_BLUE = colors.HexColor("#2563eb")   # Engineering Blue
SUCCESS_GREEN = colors.HexColor("#10b981") # Safety Green
DANGER_RED = colors.HexColor("#ef4444")    # Hazard Red
CODE_BG = colors.HexColor("#0f172a")

# Typography Styles
styles = {
    'title_dark': ParagraphStyle('TD', fontName='Helvetica-Bold', fontSize=24, leading=28, textColor=colors.white),
    'title_light': ParagraphStyle('TL', fontName='Helvetica-Bold', fontSize=19, leading=23, textColor=PRIMARY),
    'subtitle_light': ParagraphStyle('STL', fontName='Helvetica', fontSize=9.5, leading=13, textColor=MUTED),
    'card_title': ParagraphStyle('CT', fontName='Helvetica-Bold', fontSize=11.5, leading=15, textColor=PRIMARY),
    'card_title_dark': ParagraphStyle('CTD', fontName='Helvetica-Bold', fontSize=11.5, leading=15, textColor=colors.white),
    'card_body': ParagraphStyle('CB', fontName='Helvetica', fontSize=8.5, leading=12, textColor=SECONDARY),
    'card_body_dark': ParagraphStyle('CBD', fontName='Helvetica', fontSize=8.5, leading=12, textColor=DARK_MUTED),
    'bullet_text': ParagraphStyle('BT', fontName='Helvetica', fontSize=8.2, leading=11.8, textColor=SECONDARY),
    'code_text': ParagraphStyle('COD', fontName='Courier', fontSize=7.8, leading=10.5, textColor=colors.HexColor("#38bdf8")),
}

class TechnicalPresentationDeck:
    def __init__(self, output_path: str):
        self.output_path = output_path
        self.c = canvas.Canvas(output_path, pagesize=(PAGE_WIDTH, PAGE_HEIGHT))
        self.total_slides = 10
        self.current_slide = 0

    def draw_rounded_rect(self, x, y, w, h, r=6, fill_color=None, stroke_color=None, stroke_width=1):
        self.c.saveState()
        if fill_color:
            self.c.setFillColor(fill_color)
        if stroke_color:
            self.c.setStrokeColor(stroke_color)
            self.c.setLineWidth(stroke_width)
        self.c.roundRect(x, y, w, h, r, fill=1 if fill_color else 0, stroke=1 if stroke_color else 0)
        self.c.restoreState()

    def draw_card(self, x, y, w, h, r=6, fill_color=CARD_BG, border_color=CARD_BORDER, accent_top=None):
        self.draw_rounded_rect(x, y, w, h, r, fill_color=fill_color, stroke_color=border_color, stroke_width=1)
        if accent_top:
            self.c.saveState()
            self.c.setFillColor(accent_top)
            self.c.roundRect(x, y + h - 4, w, 4, 2, fill=1, stroke=0)
            self.c.restoreState()

    def draw_badge(self, x, y, text, bg_color=ACCENT_AMBER, text_color=colors.white, font_size=8, pad_x=7, pad_y=3):
        self.c.saveState()
        self.c.setFont('Helvetica-Bold', font_size)
        text_w = self.c.stringWidth(text, 'Helvetica-Bold', font_size)
        box_w = text_w + pad_x * 2
        box_h = font_size + pad_y * 2
        self.draw_rounded_rect(x, y, box_w, box_h, r=3, fill_color=bg_color, stroke_color=None)
        self.c.setFillColor(text_color)
        self.c.drawString(x + pad_x, y + pad_y + 1, text)
        self.c.restoreState()
        return box_w

    def draw_paragraph(self, text, x, y, w, h, style):
        p = Paragraph(text, style)
        _, actual_h = p.wrap(w, h)
        p.drawOn(self.c, x, y + h - actual_h)
        return actual_h

    def draw_header(self, category: str, title: str, subtitle: str, dark: bool = False):
        y_top = PAGE_HEIGHT - 32
        badge_w = self.draw_badge(40, y_top - 6, category.upper(), bg_color=ACCENT_AMBER, text_color=PRIMARY, font_size=8)
        
        self.c.saveState()
        self.c.setFont('Helvetica-Bold', 10)
        self.c.setFillColor(ACCENT_AMBER if dark else PRIMARY)
        self.c.drawRightString(PAGE_WIDTH - 40, y_top + 2, "SAFEVISION AI")
        self.c.setFont('Helvetica', 8)
        self.c.setFillColor(DARK_MUTED if dark else MUTED)
        self.c.drawRightString(PAGE_WIDTH - 40, y_top - 10, "Technical Implementation & Image Detection Deck")
        self.c.restoreState()

        self.draw_paragraph(title, 40, y_top - 36, PAGE_WIDTH - 240, 26, styles['title_dark' if dark else 'title_light'])
        self.draw_paragraph(subtitle, 40, y_top - 54, PAGE_WIDTH - 120, 18, styles['card_body_dark' if dark else 'subtitle_light'])
        
        self.c.saveState()
        self.c.setStrokeColor(DARK_BORDER if dark else colors.HexColor("#e2e8f0"))
        self.c.setLineWidth(1)
        self.c.line(40, y_top - 62, PAGE_WIDTH - 40, y_top - 62)
        self.c.restoreState()

    def draw_footer(self, slide_num: int, total_slides: int, dark: bool = False):
        y_foot = 24
        self.c.saveState()
        self.c.setStrokeColor(DARK_BORDER if dark else colors.HexColor("#e2e8f0"))
        self.c.setLineWidth(1)
        self.c.line(40, y_foot + 12, PAGE_WIDTH - 40, y_foot + 12)

        self.c.setFont('Helvetica', 8)
        self.c.setFillColor(DARK_MUTED if dark else MUTED)
        self.c.drawString(40, y_foot - 2, "SafeVision AI — Engineering Walkthrough: System Implementation & YOLOv8 Computer Vision Pipeline")
        self.c.drawCentredString(PAGE_WIDTH / 2, y_foot - 2, "TECHNICAL ARCHITECTURE DOCUMENTATION")
        self.c.drawRightString(PAGE_WIDTH - 40, y_foot - 2, f"Slide {slide_num} of {total_slides}")
        self.c.restoreState()

    def next_slide(self):
        self.c.showPage()

    # ==================== SLIDE 1: COVER (TECHNICAL) ====================
    def render_slide_1(self):
        self.current_slide += 1
        self.c.setFillColor(DARK_BG)
        self.c.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, fill=1, stroke=0)

        # Subtle engineering grid
        self.c.saveState()
        self.c.setStrokeColor(colors.HexColor("#1e293b"))
        self.c.setLineWidth(1)
        for i in range(80, PAGE_WIDTH, 100):
            self.c.line(i, 0, i, PAGE_HEIGHT)
        for j in range(50, PAGE_HEIGHT, 70):
            self.c.line(0, j, PAGE_WIDTH, j)
        self.c.restoreState()

        # Amber Bar
        self.c.setFillColor(ACCENT_AMBER)
        self.c.rect(60, PAGE_HEIGHT - 120, 8, 85, fill=1, stroke=0)

        self.draw_badge(76, PAGE_HEIGHT - 65, "SYSTEM IMPLEMENTATION & VISION ARCHITECTURE", bg_color=ACCENT_AMBER, text_color=PRIMARY, font_size=9, pad_x=9, pad_y=4)

        self.c.setFillColor(colors.white)
        self.c.setFont('Helvetica-Bold', 34)
        self.c.drawString(76, PAGE_HEIGHT - 105, "SAFEVISION AI: IMPLEMENTATION & DETECTION")

        self.c.setFillColor(DARK_MUTED)
        self.c.setFont('Helvetica', 14)
        self.c.drawString(76, PAGE_HEIGHT - 132, "How the System Works, Detects PPE in Images, Scores Compliance, and Serves Results")

        # 4 Core Technical Modules
        cards_y = 160
        card_w = 195
        card_h = 165
        spacing = 25
        modules = [
            ("1. YOLOv8 & OpenCV", "Ultralytics YOLOv8 inference, bounding box extraction, and OpenCV HSV/Canny anatomical sub-region analysis.", ACCENT_AMBER),
            ("2. Anatomical PPE Logic", "Head (Top 25%), Torso (18%–72%), and Feet (Bottom 20%) segmentation for helmet, vest, and boots.", SUCCESS_GREEN),
            ("3. Scoring & Overrides", "0–100 explainable weighted scoring, unknown/occluded state handling, and zero-tolerance Critical Overrides.", ACCENT_BLUE),
            ("4. Full-Stack Stack", "FastAPI asynchronous backend, SQLAlchemy database, React 19 UI, and ReportLab 5.x PDF export.", colors.HexColor("#a855f7"))
        ]

        for idx, (mtitle, mdesc, maccent) in enumerate(modules):
            x = 60 + idx * (card_w + spacing)
            self.draw_card(x, cards_y, card_w, card_h, r=6, fill_color=DARK_CARD, border_color=DARK_BORDER, accent_top=maccent)
            self.draw_paragraph(mtitle, x + 12, cards_y + card_h - 32, card_w - 24, 20, styles['card_title_dark'])
            self.draw_paragraph(mdesc, x + 12, cards_y + 16, card_w - 24, card_h - 48, styles['card_body_dark'])

        # Bottom Codebase Summary Box
        self.draw_card(60, 55, PAGE_WIDTH - 120, 75, r=6, fill_color=colors.HexColor("#0f172a"), border_color=DARK_BORDER)
        c_items = [
            ("DETECT ENGINE", "yolo_detector.py (YOLOv8 + HSV + Canny)"),
            ("SCORING ENGINE", "scoring.py (Weighted + Overrides)"),
            ("BACKEND API", "FastAPI + SQLAlchemy + JWT RBAC"),
            ("FRONTEND UI", "React 19 + TypeScript + Vite + Tailwind")
        ]
        cw = (PAGE_WIDTH - 160) / 4
        for idx, (lbl, val) in enumerate(c_items):
            cx = 76 + idx * cw
            self.c.setFont('Helvetica-Bold', 8)
            self.c.setFillColor(ACCENT_AMBER)
            self.c.drawString(cx, 108, lbl)
            self.c.setFont('Helvetica-Bold', 9)
            self.c.setFillColor(colors.white)
            self.c.drawString(cx, 88, val)

        self.draw_footer(self.current_slide, self.total_slides, dark=True)
        self.next_slide()

    # ==================== SLIDE 2: SYSTEM INVENTORY ====================
    def render_slide_2(self):
        self.current_slide += 1
        self.c.setFillColor(LIGHT_BG)
        self.c.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, fill=1, stroke=0)

        self.draw_header(
            "IMPLEMENTATION INVENTORY",
            "What Has Been Built in SafeVision AI",
            "A complete technical inventory of all backend, computer vision, database, and frontend modules"
        )

        card_w = 275
        card_h = 370
        card_y = 68
        spacing = 27

        # Column 1: Backend & Security
        x1 = 40
        self.draw_card(x1, card_y, card_w, card_h, r=6, fill_color=CARD_BG, border_color=CARD_BORDER, accent_top=PRIMARY)
        self.draw_paragraph("1. Backend Core & Security", x1 + 16, card_y + card_h - 30, card_w - 32, 20, styles['card_title'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(MUTED)
        self.c.drawString(x1 + 16, card_y + card_h - 44, "FastAPI + SQLAlchemy + RBAC")

        b_items = [
            "<b>FastAPI Application (<code>app/main.py</code>):</b> Asynchronous REST API with CORS, static mounts, and structured error handlers.",
            "<b>Relational Models (<code>app/models.py</code>):</b> SQLAlchemy models for User, Site, Inspection, Detection, Violation, Report, and SafetySettings.",
            "<b>JWT & Password Hashing (<code>app/security.py</code>):</b> 12-round bcrypt salted password hashes and HMAC-SHA256 bearer tokens.",
            "<b>Role-Based Access Control:</b> Route guards enforcing Admin privileges (site creation, global settings) vs Supervisor (scoped to assigned site).",
            "<b>Database Seeder (<code>app/seed_data.py</code>):</b> Populates realistic construction sites, users, realistic inspections, and safety settings."
        ]
        by = card_y + card_h - 58
        for b in b_items:
            hb = self.draw_paragraph(f"• {b}", x1 + 16, by - 55, card_w - 32, 55, styles['bullet_text'])
            by -= (hb + 6)

        # Column 2: Computer Vision & Scoring
        x2 = x1 + card_w + spacing
        self.draw_card(x2, card_y, card_w, card_h, r=6, fill_color=CARD_BG, border_color=CARD_BORDER, accent_top=ACCENT_AMBER)
        self.draw_paragraph("2. Computer Vision & Scoring", x2 + 16, card_y + card_h - 30, card_w - 32, 20, styles['card_title'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(MUTED)
        self.c.drawString(x2 + 16, card_y + card_h - 44, "YOLOv8 + OpenCV + Scoring")

        cv_items = [
            "<b>YOLOv8 Person Detection (<code>app/yolo_detector.py</code>):</b> Loads Ultralytics model, extracts person bounding boxes, and predicts confidence.",
            "<b>Anatomical Sub-Region Segmentation:</b> Slices person crop into Head (0–25%), Torso (18–72%), and Feet (80–100%) for targeted PPE evaluation.",
            "<b>Color & Edge Computer Vision:</b> HSV color masks for Hard Hats & High-Vis Vests; Canny edge detector for Protective Boots.",
            "<b>Explainable Scoring (<code>app/scoring.py</code>):</b> 0–100 weighted index (w_h=40%, w_v=35%, w_b=25%) with Critical Overrides.",
            "<b>Video & Dataset Pipeline:</b> Sampled frame extraction, H.264 web transcoding, and ground truth loader (<code>app/dataset.py</code>)."
        ]
        by = card_y + card_h - 58
        for b in cv_items:
            hb = self.draw_paragraph(f"• {b}", x2 + 16, by - 55, card_w - 32, 55, styles['bullet_text'])
            by -= (hb + 6)

        # Column 3: Frontend & Reporting
        x3 = x2 + card_w + spacing
        self.draw_card(x3, card_y, card_w, card_h, r=6, fill_color=CARD_BG, border_color=CARD_BORDER, accent_top=SUCCESS_GREEN)
        self.draw_paragraph("3. Frontend & Reporting", x3 + 16, card_y + card_h - 30, card_w - 32, 20, styles['card_title'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(MUTED)
        self.c.drawString(x3 + 16, card_y + card_h - 44, "React 19 + TypeScript + ReportLab")

        fe_items = [
            "<b>React 19 UI (<code>frontend/src/</code>):</b> Component-driven dashboard with dark/light themes, Lucide icons, and responsive layouts.",
            "<b>Interactive Inspection Console:</b> Live upload, bounding box canvas display, inspection history, and violation management.",
            "<b>Animated Radar Scanner:</b> Custom HTML5 Canvas radar animation simulating real-time AI scanning during inference.",
            "<b>Supervisor Verification:</b> Human-in-the-loop review modal allowing supervisors to verify or dispute AI findings.",
            "<b>ReportLab 5.x PDF Generator (<code>app/reporting.py</code>):</b> Produces branded, formal audit reports and streaming RFC 4180 CSV exports."
        ]
        by = card_y + card_h - 58
        for b in fe_items:
            hb = self.draw_paragraph(f"• {b}", x3 + 16, by - 55, card_w - 32, 55, styles['bullet_text'])
            by -= (hb + 6)

        self.draw_footer(self.current_slide, self.total_slides)
        self.next_slide()

    # ==================== SLIDE 3: IMAGE PIPELINE OVERVIEW ====================
    def render_slide_3(self):
        self.current_slide += 1
        self.c.setFillColor(LIGHT_BG)
        self.c.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, fill=1, stroke=0)

        self.draw_header(
            "IMAGE DETECTION WORKFLOW",
            "End-to-End Image Processing Pipeline",
            "Step-by-step lifecycle of an image from file upload to neural inference, annotation, and database persistence"
        )

        step_w = 165
        step_h = 365
        step_y = 70
        spacing = 14
        steps = [
            ("1. INGESTION", "Upload & Decode", [
                "<b>File Ingestion:</b> Image uploaded via multipart POST to <code>/api/inspections/upload</code>.",
                "<b>Storage Vault:</b> File saved to <code>storage/uploads/</code> with unique timestamp filename.",
                "<b>Array Loading:</b> Loaded via OpenCV: <code>cv2.imread()</code> as a BGR NumPy matrix."
            ], PRIMARY),
            ("2. PERSON YOLO", "YOLOv8 Detection", [
                "<b>Model Inference:</b> <code>yolov8n.pt</code> runs at <code>conf=0.40</code>.",
                "<b>Box Extraction:</b> Parses predicted boxes, selecting class <code>person</code>.",
                "<b>Coordinates:</b> Normalized $[x_1, y_1, x_2, y_2]$ mapped to image resolution."
            ], ACCENT_BLUE),
            ("3. ANATOMY", "Sub-Region Slicing", [
                "<b>Crop Extraction:</b> <code>crop = img[y1:y2, x1:x2]</code>.",
                "<b>Color Space:</b> Converted to HSV via <code>cv2.cvtColor()</code>.",
                "<b>Anatomical Slices:</b> Head (top 25%), Torso (18%–72%), and Feet (bottom 20%)."
            ], ACCENT_AMBER),
            ("4. PPE ANALYSIS", "Computer Vision", [
                "<b>Hard Hat Mask:</b> HSV thresholding for yellow, white, orange, blue.",
                "<b>Safety Vest Mask:</b> Fluorescent yellow/orange HSV filters.",
                "<b>Boots Edge Detector:</b> Canny edge filtering detecting shoe soles."
            ], SUCCESS_GREEN),
            ("5. SCORING & SAVE", "Scoring & Annotate", [
                "<b>Weighted Score:</b> 0–100 compliance grading in <code>scoring.py</code>.",
                "<b>Critical Overrides:</b> Automatic FAIL if helmet/vest missing.",
                "<b>Annotation:</b> Draws boxes and watermark; saves to <code>storage/annotated/</code>."
            ], colors.HexColor("#a855f7"))
        ]

        for idx, (sbadge, stitle, sbullets, saccent) in enumerate(steps):
            x = 40 + idx * (step_w + spacing)
            self.draw_card(x, step_y, step_w, step_h, r=6, fill_color=CARD_BG, border_color=CARD_BORDER, accent_top=saccent)
            self.draw_badge(x + 10, step_y + step_h - 26, sbadge, bg_color=saccent, text_color=colors.white, font_size=7)
            self.draw_paragraph(stitle, x + 10, step_y + step_h - 48, step_w - 20, 18, styles['card_title'])

            by = step_y + step_h - 60
            for b in sbullets:
                hb = self.draw_paragraph(b, x + 10, by - 65, step_w - 20, 65, styles['bullet_text'])
                by -= (hb + 10)

            # Draw connecting arrow between steps
            if idx < len(steps) - 1:
                ax = x + step_w + 3
                ay = step_y + step_h / 2
                self.c.saveState()
                self.c.setFont('Helvetica-Bold', 12)
                self.c.setFillColor(MUTED)
                self.c.drawString(ax, ay, "→")
                self.c.restoreState()

        self.draw_footer(self.current_slide, self.total_slides)
        self.next_slide()

    # ==================== SLIDE 4: YOLOv8 PERSON DETECTION ====================
    def render_slide_4(self):
        self.current_slide += 1
        self.c.setFillColor(LIGHT_BG)
        self.c.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, fill=1, stroke=0)

        self.draw_header(
            "YOLOv8 DETECTION ENGINE",
            "Person Bounding Box Detection & Crop Extraction",
            "How SafeVision AI loads Ultralytics YOLOv8, detects worker personnel, and extracts bounding box coordinates"
        )

        col_w = 425
        col_h = 370
        col_y = 68

        # Left Column: Implementation Mechanics
        x_l = 40
        self.draw_card(x_l, col_y, col_w, col_h, r=6, fill_color=CARD_BG, border_color=CARD_BORDER, accent_top=ACCENT_BLUE)
        self.draw_paragraph("Ultralytics YOLOv8 Inference Workflow", x_l + 16, col_y + col_h - 30, col_w - 32, 20, styles['card_title'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(MUTED)
        self.c.drawString(x_l + 16, col_y + col_h - 44, "Implemented in backend/app/yolo_detector.py")

        pts = [
            "<b>Model Initialization (<code>get_yolo_model()</code>):</b> Loads <code>YOLO_MODEL_PATH</code> (custom PPE model) if present, or downloads and caches <code>yolov8n.pt</code> automatically. Cached globally in memory for sub-40ms warm inference.",
            "<b>Confidence Filtering:</b> Executes <code>model(input_image_path, conf=0.40)</code> to suppress low-confidence background clutter and false detections.",
            "<b>Bounding Box Normalization:</b> Extracts <code>box.xyxy[0]</code>, clamped to valid image dimensions: <code>x1 = max(0, int(v))</code> and <code>x2 = min(img_w, int(v))</code>.",
            "<b>Multi-Worker Enumeration:</b> Iterates through all detected person bounding boxes, assigning each person a distinct worker ID (<code>Worker #1</code>, <code>Worker #2</code>, etc.).",
            "<b>Ground Truth Integration (<code>app/dataset.py</code>):</b> For dataset images from <code>construction-ppe.ndjson</code>, exact labeled ground truth boxes are mapped directly for deterministic benchmarking."
        ]
        by = col_y + col_h - 58
        for p in pts:
            hp = self.draw_paragraph(f"• {p}", x_l + 16, by - 55, col_w - 32, 55, styles['bullet_text'])
            by -= (hp + 6)

        # Right Column: Actual Code Snippet
        x_r = x_l + col_w + 30
        self.draw_card(x_r, col_y, col_w, col_h, r=6, fill_color=CODE_BG, border_color=DARK_BORDER)
        self.draw_badge(x_r + 16, col_y + col_h - 26, "ACTUAL CODE: yolo_detector.py", bg_color=PRIMARY, text_color=ACCENT_AMBER, font_size=8)
        
        code_lines = [
            "# 1. Run YOLOv8 Inference",
            "model = get_yolo_model()",
            "results = model(input_image_path, conf=conf_threshold)",
            "boxes = results[0].boxes",
            "",
            "# 2. Parse Person Bounding Boxes",
            "for box in boxes:",
            "    cls_name = results[0].names[int(box.cls[0])]",
            "    conf = float(box.conf[0])",
            "    x1, y1, x2, y2 = [int(v) for v in box.xyxy[0]]",
            "",
            "    if cls_name == 'person':",
            "        # 3. Analyze Anatomical PPE Sub-Regions",
            "        ppe = detect_ppe_in_person_crop(",
            "            image_bgr, (x1, y1, x2, y2)",
            "        )",
            "        detected_workers.append({",
            "            'worker_id': worker_idx,",
            "            'bbox': [x1, y1, x2, y2],",
            "            'helmet': ppe['helmet'],",
            "            'vest': ppe['vest'],",
            "            'boots': ppe['boots'],",
            "            'helmet_conf': ppe['helmet_conf'],",
            "            'vest_conf': ppe['vest_conf'],",
            "            'boots_conf': ppe['boots_conf']",
            "        })",
            "        worker_idx += 1"
        ]
        
        cy = col_y + col_h - 44
        for cl in code_lines:
            self.c.setFont('Courier', 7.5)
            if cl.startswith('#'):
                self.c.setFillColor(colors.HexColor("#94a3b8"))
            elif 'if ' in cl or 'for ' in cl or 'in ' in cl:
                self.c.setFillColor(colors.HexColor("#f472b6"))
            else:
                self.c.setFillColor(colors.HexColor("#38bdf8"))
            self.c.drawString(x_r + 16, cy, cl)
            cy -= 11.5

        self.draw_footer(self.current_slide, self.total_slides)
        self.next_slide()

    # ==================== SLIDE 5: HELMET DETECTION ====================
    def render_slide_5(self):
        self.current_slide += 1
        self.c.setFillColor(LIGHT_BG)
        self.c.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, fill=1, stroke=0)

        self.draw_header(
            "ANATOMICAL DETECTION: HEAD",
            "Head Sub-Region & Safety Helmet / Hard Hat Detection",
            "How the system isolates the head region and applies multi-spectral HSV color masks to detect hard hats"
        )

        col_w = 425
        col_h = 370
        col_y = 68

        # Left Column: How it works
        x_l = 40
        self.draw_card(x_l, col_y, col_w, col_h, r=6, fill_color=CARD_BG, border_color=CARD_BORDER, accent_top=ACCENT_AMBER)
        self.draw_paragraph("Head Sub-Region Extraction & Color Segmentation", x_l + 16, col_y + col_h - 30, col_w - 32, 20, styles['card_title'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(MUTED)
        self.c.drawString(x_l + 16, col_y + col_h - 44, "Function: detect_ppe_in_person_crop()")

        h_steps = [
            "<b>Head Slicing (Top 25%):</b> Slices the worker bounding box from $y_1$ down to $y_1 + 0.25 \times h_{\\text{box}}$. This isolates the head and scalp area, avoiding interference from shoulder jackets.",
            "<b>HSV Color Conversion:</b> Converts the crop from BGR to HSV (Hue-Saturation-Value). HSV decouples chromaticity (color) from illumination and shadows, making detection robust under daylight or twilight.",
            "<b>Four Calibrated Hard Hat Color Masks:</b>",
            "&nbsp;&nbsp;• <b>Yellow/Amber:</b> $H \\in [16, 38], S \\in [50, 255], V \\in [70, 255]$",
            "&nbsp;&nbsp;• <b>White:</b> $S < 45, V > 160$ (High brightness, low saturation)",
            "&nbsp;&nbsp;• <b>Orange/Red:</b> $H \\in [3, 18], S > 80, V > 80$",
            "&nbsp;&nbsp;• <b>Blue:</b> $H \\in [95, 135], S > 70, V > 60$",
            "<b>Mask Fusion:</b> Combines all 4 masks via bitwise OR: <code>cv2.bitwise_or()</code>.",
            "<b>Thresholding & Confidence:</b> Computes active pixel ratio: $\\text{ratio} = \\text{non\\_zero} / \\text{total\\_pixels}$. If $\\text{ratio} > 0.08$ (8% coverage), helmet is marked <b>PRESENT</b> (confidence up to 0.98); otherwise marked <b>MISSING</b>."
        ]
        by = col_y + col_h - 58
        for p in h_steps:
            hp = self.draw_paragraph(p, x_l + 16, by - 36, col_w - 32, 36, styles['bullet_text'])
            by -= (hp + 4)

        # Right Column: Actual Code Snippet
        x_r = x_l + col_w + 30
        self.draw_card(x_r, col_y, col_w, col_h, r=6, fill_color=CODE_BG, border_color=DARK_BORDER)
        self.draw_badge(x_r + 16, col_y + col_h - 26, "ACTUAL CODE: HEAD REGION (yolo_detector.py)", bg_color=PRIMARY, text_color=ACCENT_AMBER, font_size=8)

        code_helmet = [
            "# 1. Extract Head Sub-Region (Top 25%)",
            "head_h = max(int(h_box * 0.25), 5)",
            "head_crop_hsv = hsv_crop[0:head_h, :]",
            "",
            "# 2. Build Calibrated HSV Color Masks",
            "yellow = cv2.inRange(head_crop_hsv,",
            "    np.array([16, 50, 70]), np.array([38, 255, 255]))",
            "white = cv2.inRange(head_crop_hsv,",
            "    np.array([0, 0, 160]), np.array([180, 50, 255]))",
            "orange = cv2.inRange(head_crop_hsv,",
            "    np.array([3, 80, 80]), np.array([18, 255, 255]))",
            "blue = cv2.inRange(head_crop_hsv,",
            "    np.array([95, 70, 60]), np.array([135, 255, 255]))",
            "",
            "# 3. Bitwise Fusion of Hard Hat Colors",
            "helmet_mask = cv2.bitwise_or(yellow,",
            "    cv2.bitwise_or(white, cv2.bitwise_or(orange, blue)))",
            "",
            "# 4. Calculate Ratio & Decide Compliance",
            "helmet_ratio = np.count_nonzero(helmet_mask) / (",
            "    head_crop_hsv.shape[0] * head_crop_hsv.shape[1] + 1e-5",
            ")",
            "has_helmet = bool(helmet_ratio > 0.08)",
            "helmet_conf = round(min(0.98, max(0.65,",
            "    0.60 + helmet_ratio * 1.5 if has_helmet else 0.85)), 2)"
        ]
        cy = col_y + col_h - 44
        for cl in code_helmet:
            self.c.setFont('Courier', 7.5)
            if cl.startswith('#'):
                self.c.setFillColor(colors.HexColor("#94a3b8"))
            elif 'bool' in cl or 'if ' in cl or 'else ' in cl:
                self.c.setFillColor(colors.HexColor("#f472b6"))
            else:
                self.c.setFillColor(colors.HexColor("#38bdf8"))
            self.c.drawString(x_r + 16, cy, cl)
            cy -= 11.5

        self.draw_footer(self.current_slide, self.total_slides)
        self.next_slide()

    # ==================== SLIDE 6: VEST DETECTION ====================
    def render_slide_6(self):
        self.current_slide += 1
        self.c.setFillColor(LIGHT_BG)
        self.c.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, fill=1, stroke=0)

        self.draw_header(
            "ANATOMICAL DETECTION: TORSO",
            "Torso Sub-Region & High-Visibility Safety Vest Detection",
            "How the system isolates the worker torso and detects ANSI/ISEA fluorescent yellow & neon orange reflective apparel"
        )

        col_w = 425
        col_h = 370
        col_y = 68

        # Left Column: Implementation Mechanics
        x_l = 40
        self.draw_card(x_l, col_y, col_w, col_h, r=6, fill_color=CARD_BG, border_color=CARD_BORDER, accent_top=SUCCESS_GREEN)
        self.draw_paragraph("Torso Sub-Region & Fluorescent Masking", x_l + 16, col_y + col_h - 30, col_w - 32, 20, styles['card_title'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(MUTED)
        self.c.drawString(x_l + 16, col_y + col_h - 44, "Function: detect_ppe_in_person_crop()")

        v_steps = [
            "<b>Torso Slicing (18% to 72%):</b> Slices from $y_1 + 0.18 \\times h_{\\text{box}}$ down to $y_1 + 0.72 \\times h_{\\text{box}}$. This captures the chest, back, and waist while avoiding the neck above and legs below.",
            "<b>High-Vis Color Segmentation:</b> Standard construction vests use high-chroma fluorescent colors regulated by ANSI/ISEA 107. SafeVision AI applies targeted HSV threshold bounds:",
            "&nbsp;&nbsp;• <b>Fluorescent Safety Yellow / Lime:</b> $H \\in [25, 68], S \\in [60, 255], V \\in [70, 255]$",
            "&nbsp;&nbsp;• <b>Fluorescent Safety Orange:</b> $H \\in [4, 24], S \\in [90, 255], V \\in [90, 255]$",
            "<b>Bitwise Fusion:</b> Fuses yellow and orange masks via <code>cv2.bitwise_or(vis_yellow, vis_orange)</code>.",
            "<b>Coverage Thresholding:</b> Evaluates active vest pixels against torso area. If $\\text{ratio} > 0.10$ (10% torso coverage), the vest is confirmed <b>PRESENT</b> (confidence up to 0.99).",
            "<b>Confidence Weighting:</b> Confidence scales smoothly with coverage ratio: $\\text{conf} = 0.65 + \\text{ratio} \\times 1.4$, capped at 0.99."
        ]
        by = col_y + col_h - 58
        for p in v_steps:
            hp = self.draw_paragraph(p, x_l + 16, by - 36, col_w - 32, 36, styles['bullet_text'])
            by -= (hp + 6)

        # Right Column: Actual Code Snippet
        x_r = x_l + col_w + 30
        self.draw_card(x_r, col_y, col_w, col_h, r=6, fill_color=CODE_BG, border_color=DARK_BORDER)
        self.draw_badge(x_r + 16, col_y + col_h - 26, "ACTUAL CODE: TORSO REGION (yolo_detector.py)", bg_color=PRIMARY, text_color=SUCCESS_GREEN, font_size=8)

        code_vest = [
            "# 1. Extract Torso Sub-Region (18% - 72%)",
            "torso_top = int(h_box * 0.18)",
            "torso_bottom = int(h_box * 0.72)",
            "torso_crop_hsv = hsv_crop[torso_top:torso_bottom, :]",
            "",
            "# 2. Fluorescent High-Vis HSV Color Masks",
            "vis_yellow = cv2.inRange(torso_crop_hsv,",
            "    np.array([25, 60, 70]), np.array([68, 255, 255]))",
            "vis_orange = cv2.inRange(torso_crop_hsv,",
            "    np.array([4, 90, 90]), np.array([24, 255, 255]))",
            "",
            "# 3. Bitwise Fusion of High-Vis Colors",
            "vest_mask = cv2.bitwise_or(vis_yellow, vis_orange)",
            "",
            "# 4. Calculate Torso Coverage Ratio",
            "vest_ratio = np.count_nonzero(vest_mask) / (",
            "    torso_crop_hsv.shape[0] * torso_crop_hsv.shape[1] + 1e-5",
            ")",
            "",
            "# 5. Decision & Confidence",
            "has_vest = bool(vest_ratio > 0.10)",
            "vest_conf = round(min(0.99, max(0.68,",
            "    0.65 + vest_ratio * 1.4 if has_vest else 0.88)), 2)"
        ]
        cy = col_y + col_h - 44
        for cl in code_vest:
            self.c.setFont('Courier', 7.5)
            if cl.startswith('#'):
                self.c.setFillColor(colors.HexColor("#94a3b8"))
            elif 'bool' in cl or 'if ' in cl or 'else ' in cl:
                self.c.setFillColor(colors.HexColor("#f472b6"))
            else:
                self.c.setFillColor(colors.HexColor("#38bdf8"))
            self.c.drawString(x_r + 16, cy, cl)
            cy -= 11.5

        self.draw_footer(self.current_slide, self.total_slides)
        self.next_slide()

    # ==================== SLIDE 7: BOOTS & OCCLUSION ====================
    def render_slide_7(self):
        self.current_slide += 1
        self.c.setFillColor(LIGHT_BG)
        self.c.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, fill=1, stroke=0)

        self.draw_header(
            "ANATOMICAL DETECTION: FEET",
            "Protective Boots Detection & Occlusion Handling",
            "Canny edge contour detection, border cut-off detection, and explicit UNKNOWN state management"
        )

        col_w = 425
        col_h = 370
        col_y = 68

        # Left Column: Mechanics
        x_l = 40
        self.draw_card(x_l, col_y, col_w, col_h, r=6, fill_color=CARD_BG, border_color=CARD_BORDER, accent_top=ACCENT_BLUE)
        self.draw_paragraph("Canny Edge Filtering & Cut-Off Logic", x_l + 16, col_y + col_h - 30, col_w - 32, 20, styles['card_title'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(MUTED)
        self.c.drawString(x_l + 16, col_y + col_h - 44, "Function: detect_ppe_in_person_crop()")

        b_steps = [
            "<b>Cut-Off Boundary Detection:</b> Checks if the worker's bounding box reaches the bottom edge of the image: <code>is_cut_off = (y2 >= img_h - 10)</code>.",
            "<b>Explicit <code>UNKNOWN</code> State:</b> If the worker's legs are cut off or occluded behind scaffolding, boots are tagged <code>has_boots = None</code>. This prevents falsely failing workers when their feet are simply out of frame.",
            "<b>Feet Slicing (Bottom 20%):</b> If visible, extracts the lower 20% of the worker: $y_1 + 0.80 \\times h_{\\text{box}}$ to $y_2$.",
            "<b>Canny Edge Detection:</b> Converts the feet crop to grayscale and applies <code>cv2.Canny(feet_gray, 40, 140)</code>. Industrial steel-toe boots exhibit dense edge signatures from leather stitching, eyelets, heavy soles, and reinforced toe caps.",
            "<b>Decision Threshold:</b> If edge density exceeds $0.06$ (6% edge coverage), boots are tagged <b>COMPLIANT</b> (confidence up to 0.95); otherwise non-compliant."
        ]
        by = col_y + col_h - 58
        for p in b_steps:
            hp = self.draw_paragraph(p, x_l + 16, by - 48, col_w - 32, 48, styles['bullet_text'])
            by -= (hp + 6)

        # Right Column: Actual Code Snippet
        x_r = x_l + col_w + 30
        self.draw_card(x_r, col_y, col_w, col_h, r=6, fill_color=CODE_BG, border_color=DARK_BORDER)
        self.draw_badge(x_r + 16, col_y + col_h - 26, "ACTUAL CODE: FEET REGION (yolo_detector.py)", bg_color=PRIMARY, text_color=ACCENT_BLUE, font_size=8)

        code_boots = [
            "# 1. Check if Worker Feet are Cut Off at Edge",
            "is_cut_off = (y2 >= img_h - 10)",
            "",
            "if not is_cut_off:",
            "    # 2. Extract Feet Crop (Bottom 20%)",
            "    feet_top = max(int(h_box * 0.80), 0)",
            "    feet_crop_bgr = person_crop[feet_top:, :]",
            "",
            "    # 3. Grayscale + Canny Edge Detection",
            "    feet_gray = cv2.cvtColor(feet_crop_bgr, cv2.COLOR_BGR2GRAY)",
            "    edges = cv2.Canny(feet_gray, 40, 140)",
            "    edge_ratio = np.count_nonzero(edges) / (",
            "        feet_gray.shape[0] * feet_gray.shape[1] + 1e-5",
            "    )",
            "",
            "    # 4. Heavy Boot Sole & Lacing Threshold",
            "    has_boots = bool(edge_ratio > 0.06)",
            "    boots_conf = round(min(0.95, max(0.65,",
            "        0.60 + edge_ratio * 1.5 if has_boots else 0.82)), 2)",
            "else:",
            "    # 5. Out of Frame -> Set UNKNOWN (None)",
            "    has_boots = None",
            "    boots_conf = 0.0"
        ]
        cy = col_y + col_h - 44
        for cl in code_boots:
            self.c.setFont('Courier', 7.5)
            if cl.startswith('#'):
                self.c.setFillColor(colors.HexColor("#94a3b8"))
            elif 'if ' in cl or 'else:' in cl or 'bool' in cl:
                self.c.setFillColor(colors.HexColor("#f472b6"))
            else:
                self.c.setFillColor(colors.HexColor("#38bdf8"))
            self.c.drawString(x_r + 16, cy, cl)
            cy -= 11.5

        self.draw_footer(self.current_slide, self.total_slides)
        self.next_slide()

    # ==================== SLIDE 8: SCORING & OVERRIDES ====================
    def render_slide_8(self):
        self.current_slide += 1
        self.c.setFillColor(LIGHT_BG)
        self.c.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, fill=1, stroke=0)

        self.draw_header(
            "SCORING & VIOLATION LOGIC",
            "Explainable Safety Scoring & Critical Overrides",
            "Detailed mathematical compliance scoring, dynamic weight re-normalization, and zero-tolerance fail triggers"
        )

        col_w = 425
        col_h = 370
        col_y = 68

        # Left Column: Scoring Formulation
        x_l = 40
        self.draw_card(x_l, col_y, col_w, col_h, r=6, fill_color=CARD_BG, border_color=CARD_BORDER, accent_top=PRIMARY)
        self.draw_paragraph("Mathematical Compliance Calculation", x_l + 16, col_y + col_h - 30, col_w - 32, 20, styles['card_title'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(MUTED)
        self.c.drawString(x_l + 16, col_y + col_h - 44, "Function: calculate_safety_metrics() in app/scoring.py")

        s_pts = [
            "<b>Configurable Category Weights:</b>",
            "&nbsp;&nbsp;• <code>w_helmet = 0.40</code> (40% — Head impact protection)",
            "&nbsp;&nbsp;• <code>w_vest = 0.35</code> (35% — High-visibility apparel)",
            "&nbsp;&nbsp;• <code>w_boots = 0.25</code> (25% — Puncture & slip resistance)",
            "<b>Weight Re-Normalization on UNKNOWN:</b> If boots are occluded (<code>None</code>), active weights adjust dynamically: $\\text{active\\_weight} = w_h + w_v = 0.75$. The score is divided by active weight so workers are not penalized for out-of-frame limbs.",
            "<b>Status Tiers:</b>",
            "&nbsp;&nbsp;• $\\ge 90.0$: <code>EXCELLENT (PASS)</code>",
            "&nbsp;&nbsp;• $75.0 – 89.9$: <code>GOOD (PASS)</code>",
            "&nbsp;&nbsp;• $50.0 – 74.9$: <code>NEEDS IMPROVEMENT (REVIEW)</code>",
            "&nbsp;&nbsp;• $< 50.0$: <code>CRITICAL (FAIL)</code>",
            "<b>Zero-Tolerance Critical Override:</b> If any worker is missing a required helmet or vest in hazardous zones, <code>has_critical_violation = True</code>, which <b>instantly forces overall status to FAIL</b> regardless of total score."
        ]
        by = col_y + col_h - 58
        for p in s_pts:
            hp = self.draw_paragraph(p, x_l + 16, by - 36, col_w - 32, 36, styles['bullet_text'])
            by -= (hp + 4)

        # Right Column: Actual Code Snippet
        x_r = x_l + col_w + 30
        self.draw_card(x_r, col_y, col_w, col_h, r=6, fill_color=CODE_BG, border_color=DARK_BORDER)
        self.draw_badge(x_r + 16, col_y + col_h - 26, "ACTUAL CODE: scoring.py", bg_color=PRIMARY, text_color=ACCENT_AMBER, font_size=8)

        code_scoring = [
            "# 1. Weighted Accumulation with Occlusion Handling",
            "weighted_sum = 0.0",
            "active_weight_total = 0.0",
            "",
            "if helmet_comp_pct is not None:",
            "    weighted_sum += helmet_comp_pct * w_helmet",
            "    active_weight_total += w_helmet",
            "if vest_comp_pct is not None:",
            "    weighted_sum += vest_comp_pct * w_vest",
            "    active_weight_total += w_vest",
            "if boots_comp_pct is not None:",
            "    weighted_sum += boots_comp_pct * w_boots",
            "    active_weight_total += w_boots",
            "",
            "raw_score = round(weighted_sum / active_weight_total, 1)",
            "",
            "# 2. Critical Failure Override Trigger",
            "status = 'PASS'",
            "if has_critical_violation:",
            "    status = 'FAIL'",
            "    reasons.append('Critical PPE violation detected on site.')",
            "",
            "if raw_score < pass_threshold:",
            "    status = 'FAIL'",
            "    reasons.append(f'Score {raw_score}% fell below {pass_threshold}%.')"
        ]
        cy = col_y + col_h - 44
        for cl in code_scoring:
            self.c.setFont('Courier', 7.5)
            if cl.startswith('#'):
                self.c.setFillColor(colors.HexColor("#94a3b8"))
            elif 'if ' in cl or 'is not' in cl:
                self.c.setFillColor(colors.HexColor("#f472b6"))
            else:
                self.c.setFillColor(colors.HexColor("#38bdf8"))
            self.c.drawString(x_r + 16, cy, cl)
            cy -= 11.5

        self.draw_footer(self.current_slide, self.total_slides)
        self.next_slide()

    # ==================== SLIDE 9: OPENCV ANNOTATION ENGINE ====================
    def render_slide_9(self):
        self.current_slide += 1
        self.c.setFillColor(LIGHT_BG)
        self.c.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, fill=1, stroke=0)

        self.draw_header(
            "VISUAL RENDERING ENGINE",
            "OpenCV Annotation & Visual Watermark Rendering",
            "How SafeVision AI draws color-coded bounding boxes, sub-region indicators, and status watermarks on detected media"
        )

        col_w = 425
        col_h = 370
        col_y = 68

        # Left Column: Rendering Rules
        x_l = 40
        self.draw_card(x_l, col_y, col_w, col_h, r=6, fill_color=CARD_BG, border_color=CARD_BORDER, accent_top=SUCCESS_GREEN)
        self.draw_paragraph("Annotation Engine Rules & Watermarking", x_l + 16, col_y + col_h - 30, col_w - 32, 20, styles['card_title'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(MUTED)
        self.c.drawString(x_l + 16, col_y + col_h - 44, "Function: render_safety_annotations() in app/yolo_detector.py")

        r_steps = [
            "<b>Color-Coded Worker Bounding Boxes:</b>",
            "&nbsp;&nbsp;• <b>Emerald Green (BGR <code>46, 204, 113</code>):</b> Full PPE compliance.",
            "&nbsp;&nbsp;• <b>Crimson Red (BGR <code>46, 46, 235</code>):</b> Missing required safety gear.",
            "<b>Worker Tag Pills:</b> Draws dark navy pill tags above the worker with worker ID and pass/fail indicator: <code>cv2.rectangle()</code> and <code>cv2.putText()</code>.",
            "<b>Anatomical Sub-Boxes:</b> Draws thin sub-boxes for Head, Torso, and Boots with individual confidence ratings (e.g., <code>Helmet 94%</code> or <code>NO HELMET</code>).",
            "<b>Top Watermark Status Bar:</b> Renders an industrial inspection banner across the top of the image showing:",
            "&nbsp;&nbsp;• Inspection verdict: <code>STATUS: PASS</code> or <code>STATUS: FAIL</code>",
            "&nbsp;&nbsp;• Safety Score: <code>SCORE: 94.5 / 100</code>",
            "&nbsp;&nbsp;• Personnel count: <code>WORKERS: 3 DETECTED (3 COMPLIANT)</code>",
            "<b>Automatic Thumbnailing:</b> Creates a proportional 320px width thumbnail for responsive frontend inspection grids."
        ]
        by = col_y + col_h - 58
        for p in r_steps:
            hp = self.draw_paragraph(p, x_l + 16, by - 36, col_w - 32, 36, styles['bullet_text'])
            by -= (hp + 4)

        # Right Column: Actual Code Snippet
        x_r = x_l + col_w + 30
        self.draw_card(x_r, col_y, col_w, col_h, r=6, fill_color=CODE_BG, border_color=DARK_BORDER)
        self.draw_badge(x_r + 16, col_y + col_h - 26, "ACTUAL CODE: render_safety_annotations()", bg_color=PRIMARY, text_color=SUCCESS_GREEN, font_size=8)

        code_render = [
            "# 1. Define Visual Color Palette (BGR)",
            "COLOR_PASS = (46, 204, 113)  # Emerald Green",
            "COLOR_FAIL = (46, 46, 235)   # Red",
            "COLOR_DARK = (15, 23, 42)    # Dark Navy",
            "",
            "# 2. Draw Worker Bounding Box",
            "box_color = COLOR_PASS if is_compliant else COLOR_FAIL",
            "cv2.rectangle(img, (x1, y1), (x2, y2), box_color, 2)",
            "",
            "# 3. Draw Sub-Boxes for PPE Items",
            "for sb in worker.get('sub_boxes', []):",
            "    bx1, by1, bx2, by2 = sb['box']",
            "    sb_col = COLOR_PASS if 'no_' not in sb['class_name'] else COLOR_FAIL",
            "    cv2.rectangle(img, (bx1, by1), (bx2, by2), sb_col, 1)",
            "    lbl = f\"{sb['class_name']} {int(sb['confidence']*100)}%\"",
            "    cv2.putText(img, lbl, (bx1 + 4, by1 + 14),",
            "        cv2.FONT_HERSHEY_SIMPLEX, 0.42, sb_col, 1)",
            "",
            "# 4. Top Executive Watermark Header",
            "cv2.rectangle(img, (0, 0), (img_w, 42), COLOR_DARK, -1)",
            "cv2.putText(img, f'SAFEVISION AI | {status} | SCORE: {score}',",
            "    (16, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 255, 255), 2)"
        ]
        cy = col_y + col_h - 44
        for cl in code_render:
            self.c.setFont('Courier', 7.5)
            if cl.startswith('#'):
                self.c.setFillColor(colors.HexColor("#94a3b8"))
            elif 'cv2.' in cl:
                self.c.setFillColor(colors.HexColor("#f472b6"))
            else:
                self.c.setFillColor(colors.HexColor("#38bdf8"))
            self.c.drawString(x_r + 16, cy, cl)
            cy -= 11.5

        self.draw_footer(self.current_slide, self.total_slides)
        self.next_slide()

    # ==================== SLIDE 10: FULL-STACK INTEGRATION ====================
    def render_slide_10(self):
        self.current_slide += 1
        self.c.setFillColor(DARK_BG)
        self.c.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, fill=1, stroke=0)

        self.draw_header(
            "FULL-STACK INTEGRATION",
            "Frontend, Database & Supervisor Verification Workflow",
            "How the entire system links together from the browser UI to the database and PDF audit report generation",
            dark=True
        )

        col_w = 275
        col_h = 370
        col_y = 68
        spacing = 27

        # Column 1: Database Persistence
        x1 = 40
        self.draw_card(x1, col_y, col_w, col_h, r=6, fill_color=DARK_CARD, border_color=DARK_BORDER, accent_top=ACCENT_BLUE)
        self.draw_paragraph("1. Database Schema", x1 + 16, col_y + col_h - 30, col_w - 32, 20, styles['card_title_dark'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(DARK_MUTED)
        self.c.drawString(x1 + 16, col_y + col_h - 44, "SQLAlchemy 2.0 ORM")

        db_pts = [
            "<b>Inspection Table:</b> Stores site ID, supervisor ID, original filename, annotated image path, safety score, pass/fail status, and timestamp.",
            "<b>Detection Table:</b> Individual worker records with coordinates $[x_1, y_1, x_2, y_2]$ and class labels.",
            "<b>Violation Table:</b> Stores specific infractions (<code>missing_helmet</code>, <code>missing_vest</code>), severity (<code>critical</code>, <code>high</code>), status (<code>open</code>, <code>resolved</code>), and supervisor notes.",
            "<b>SafetySettings Table:</b> Dynamic configurable weights (helmet, vest, boots) and pass threshold per site."
        ]
        by = col_y + col_h - 58
        for p in db_pts:
            hp = self.draw_paragraph(f"• {p}", x1 + 16, by - 55, col_w - 32, 55, styles['card_body_dark'])
            by -= (hp + 8)

        # Column 2: REST API Endpoints
        x2 = x1 + col_w + spacing
        self.draw_card(x2, col_y, col_w, col_h, r=6, fill_color=DARK_CARD, border_color=DARK_BORDER, accent_top=ACCENT_AMBER)
        self.draw_paragraph("2. FastAPI REST Routes", x2 + 16, col_y + col_h - 30, col_w - 32, 20, styles['card_title_dark'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(DARK_MUTED)
        self.c.drawString(x2 + 16, col_y + col_h - 44, "Asynchronous API Layer")

        api_pts = [
            "<b><code>POST /api/auth/login</code>:</b> Authenticates user credentials via bcrypt and issues signed JWT access tokens.",
            "<b><code>POST /api/inspections/upload</code>:</b> Ingests image/video, executes YOLOv8 detector, and writes database records.",
            "<b><code>PATCH /api/inspections/{id}/verify</code>:</b> Human-in-the-loop verification endpoint allowing supervisors to approve AI findings.",
            "<b><code>GET /api/reports/inspection/{id}/pdf</code>:</b> Streams an on-the-fly formal ReportLab PDF audit document.",
            "<b><code>GET /api/reports/export/csv</code>:</b> Streams RFC 4180 CSV exports of historical compliance records."
        ]
        by = col_y + col_h - 58
        for p in api_pts:
            hp = self.draw_paragraph(f"• {p}", x2 + 16, by - 55, col_w - 32, 55, styles['card_body_dark'])
            by -= (hp + 8)

        # Column 3: React Frontend & Supervisor Console
        x3 = x2 + col_w + spacing
        self.draw_card(x3, col_y, col_w, col_h, r=6, fill_color=DARK_CARD, border_color=DARK_BORDER, accent_top=SUCCESS_GREEN)
        self.draw_paragraph("3. React Frontend & UI", x3 + 16, col_y + col_h - 30, col_w - 32, 20, styles['card_title_dark'])
        self.c.setFont('Helvetica-Bold', 8.5)
        self.c.setFillColor(DARK_MUTED)
        self.c.drawString(x3 + 16, col_y + col_h - 44, "Vite + React 19 + Tailwind CSS")

        fe_pts = [
            "<b>Radar Scanner Canvas:</b> Visual green sweep radar animating during image/video upload and inference.",
            "<b>Inspection Modal:</b> High-resolution image zoom with toggleable bounding box overlays and worker breakdowns.",
            "<b>Violation Registry:</b> Interactive filterable data table for managing safety tickets from Open to Resolved.",
            "<b>Analytics Dashboards:</b> Real-time charts showing safety score trends, worker counts, and OSHA category distributions.",
            "<b>Production Ready:</b> Fully functional pairing between React 19 client and FastAPI server."
        ]
        by = col_y + col_h - 58
        for p in fe_pts:
            hp = self.draw_paragraph(f"• {p}", x3 + 16, by - 55, col_w - 32, 55, styles['card_body_dark'])
            by -= (hp + 8)

        self.draw_footer(self.current_slide, self.total_slides, dark=True)
        self.c.save()
        print(f"Presentation generated at: {self.output_path}")

def main():
    target_pdf = os.path.abspath("SafeVision_AI_Presentation.pdf")
    print(f"Rebuilding SafeVision AI Technical PDF Presentation at: {target_pdf}")
    deck = TechnicalPresentationDeck(target_pdf)
    deck.render_slide_1()
    deck.render_slide_2()
    deck.render_slide_3()
    deck.render_slide_4()
    deck.render_slide_5()
    deck.render_slide_6()
    deck.render_slide_7()
    deck.render_slide_8()
    deck.render_slide_9()
    deck.render_slide_10()
    print("Done! Total file size:", os.path.getsize(target_pdf), "bytes")

if __name__ == '__main__':
    main()
