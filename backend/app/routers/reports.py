import os
import csv
import io
from datetime import datetime, timedelta
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, KeepTogether
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from app.config import REPORTS_DIR
from app.database import get_db
from app.models import Report, Inspection, Site, User, Violation, SafetyDocument
from app.schemas import ReportRead
from app.security import get_current_user

router = APIRouter(prefix="/api/reports", tags=["Reports"])

REPORT_TYPE_DEFINITIONS = {
    "workplace_safety_inspection": {
        "title": "Workplace Safety Inspection Report",
        "description": "Comprehensive audit of all visual YOLOv8 PPE inspections, worker counts, and overall safety scores."
    },
    "ppe_violation": {
        "title": "PPE Violation Report",
        "description": "Detailed incident log of detected Personal Protective Equipment violations, worker labels, and severity."
    },
    "resolved_pending_violations": {
        "title": "Resolved and Pending Violations Report",
        "description": "Resolution pipeline tracking open, under-review, and resolved workplace PPE infractions."
    },
    "workplace_compliance": {
        "title": "Workplace Compliance Report",
        "description": "Multi-point analysis of helmet, high-vis vest, and safety footwear compliance against policy benchmarks."
    },
    "safety_risk_summary": {
        "title": "Safety Risk Summary",
        "description": "Risk stratification (Critical, High, Medium, Low) and prioritized corrective directives across workzones."
    },
    "ppe_compliance": {
        "title": "PPE Compliance & Protective Gear Report",
        "description": "Detailed multi-point analysis of helmet, high-vis vest, and certified safety footwear compliance indices."
    },
    "safety_violation": {
        "title": "Safety Violation & Non-Compliance Report",
        "description": "Exhaustive incident log of detected safety infractions, assigned workers, evidence notes, and resolution statuses."
    },
    "risk_assessment": {
        "title": "Workplace Risk Assessment & Hazard Report",
        "description": "Severity stratification (Critical, High, Medium, Low) and hazard severity distribution across operating facilities."
    },
    "workzone_compliance": {
        "title": "Workzone & Site Comparative Compliance Report",
        "description": "Comparative safety index evaluation benchmarking performance across individual site zones and active facilities."
    },
    "corrective_action": {
        "title": "Corrective Action & Remediation Report",
        "description": "Tracking of supervisor work orders, pending actions, resolution turnaround rates, and disciplinary escalations."
    },
    "monthly_performance": {
        "title": "Monthly Safety Performance & Governance Report",
        "description": "Executive 30-day safety performance synthesis, trajectory trends, and regulatory OSHA compliance verification."
    }
}


class ReportGenerateRequest(BaseModel):
    report_type: str = Field(default="monthly_performance")
    site_id: Optional[int] = None
    days: int = Field(default=30, ge=1, le=365)


@router.get("/types")
def get_report_types():
    """Returns available report types and descriptions."""
    return REPORT_TYPE_DEFINITIONS


@router.get("", response_model=List[ReportRead])
def list_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Report)
    reports = query.order_by(Report.created_at.desc()).limit(50).all()
    return reports


def _build_report_dataset(
    report_type: str,
    site_id: Optional[int],
    days: int,
    db: Session,
    current_user: User
) -> Dict[str, Any]:
    """Extracts and computes actual stored inspection and violation records for report generation."""
    query = db.query(Inspection)
    viol_query = db.query(Violation)
    site_obj = None

    if current_user.role == "supervisor" and current_user.assigned_site_id:
        query = query.filter(Inspection.site_id == current_user.assigned_site_id)
        viol_query = viol_query.filter(Violation.site_id == current_user.assigned_site_id)
        site_obj = db.query(Site).filter(Site.id == current_user.assigned_site_id).first()
    elif site_id:
        query = query.filter(Inspection.site_id == site_id)
        viol_query = viol_query.filter(Violation.site_id == site_id)
        site_obj = db.query(Site).filter(Site.id == site_id).first()

    since_date = datetime.utcnow() - timedelta(days=days)
    inspections = query.filter(Inspection.upload_timestamp >= since_date).order_by(Inspection.upload_timestamp.desc()).all()
    violations = viol_query.filter(Violation.created_at >= since_date).order_by(Violation.created_at.desc()).all()

    total_ins = len(inspections)
    total_viols = len(violations)
    total_workers = sum(i.workers_detected for i in inspections)
    pass_cnt = sum(1 for i in inspections if i.status == "PASS")
    fail_cnt = sum(1 for i in inspections if i.status == "FAIL")

    avg_score = (sum(i.safety_score for i in inspections) / total_ins) if total_ins > 0 else 100.0
    avg_h = (sum(i.helmet_compliance for i in inspections) / total_ins) if total_ins > 0 else 100.0
    avg_v = (sum(i.vest_compliance for i in inspections) / total_ins) if total_ins > 0 else 100.0
    avg_b = (sum(i.boots_compliance for i in inspections) / total_ins) if total_ins > 0 else 100.0
    overall_comp = round((avg_h * 0.40 + avg_v * 0.35 + avg_b * 0.25), 1)

    open_viols = sum(1 for v in violations if v.status == "Open")
    under_review_viols = sum(1 for v in violations if v.status == "Under Review")
    pending_viols = open_viols + under_review_viols
    resolved_viols = sum(1 for v in violations if v.status == "Resolved")
    high_risk_cnt = sum(1 for v in violations if v.severity in ["critical", "high"])
    res_rate = round((resolved_viols / total_viols) * 100, 1) if total_viols > 0 else 100.0
    img_count = sum(1 for i in inspections if i.media_type == "image")
    vid_count = sum(1 for i in inspections if i.media_type == "video")

    # Categorize violations
    v_categories: Dict[str, int] = {}
    for v in violations:
        cat_name = v.violation_type.replace("_", " ").title()
        v_categories[cat_name] = v_categories.get(cat_name, 0) + 1

    category_list = [
        {"category": k, "count": v, "percentage": round((v / max(1, total_viols)) * 100, 1)}
        for k, v in sorted(v_categories.items(), key=lambda x: x[1], reverse=True)
    ]

    # Risk classifications
    risk_list = [
        {"risk_level": "Critical", "count": sum(1 for v in violations if v.severity == "critical"), "description": "Immediate life-safety threats, high-consequence fall or impact zones."},
        {"risk_level": "High", "count": sum(1 for v in violations if v.severity == "high"), "description": "Absence of mandatory PPE (missing helmet or high-vis vest in equipment zone)."},
        {"risk_level": "Medium", "count": sum(1 for v in violations if v.severity == "medium"), "description": "Non-conforming gear or partial PPE compliance requiring field adjustment."},
        {"risk_level": "Low", "count": sum(1 for v in violations if v.severity == "low"), "description": "Minor procedural infractions or uncertain edge-case detections."}
    ]

    # Relevant governing policies queried from uploaded SafetyDocuments + OSHA standards
    uploaded_docs = db.query(SafetyDocument).filter(SafetyDocument.status == "READY").order_by(SafetyDocument.uploaded_at.desc()).limit(3).all()
    policies = [
        {"standard": "OSHA 29 CFR 1926.100", "title": "Head Protection Standard", "requirement": "Mandatory ANSI Z89.1 certified Type I/II helmets in all active overhead hazard zones."},
        {"standard": "OSHA 29 CFR 1926.201", "title": "Signaling & High-Visibility Apparel", "requirement": "Class 2/3 retroreflective vests conforming to ANSI/ISEA 107 required in equipment zones."},
        {"standard": "OSHA 29 CFR 1926.96", "title": "Occupational Foot Protection", "requirement": "Certified safety boots meeting ASTM F2413 impact and puncture resistance specifications."}
    ]
    for udoc in uploaded_docs:
        policies.append({
            "standard": f"Uploaded Doc #{udoc.id}",
            "title": udoc.title,
            "requirement": udoc.summary or f"Indexed company safety reference ({udoc.total_pages} pages, {udoc.chunk_count} chunks)."
        })

    # Dynamic observations grounded in actual database records
    observations = []
    if total_ins > 0:
        observations.append(
            f"Completed {total_ins} AI visual inspections ({img_count} image, {vid_count} video) screening {total_workers} total worker detections with an average compliance rate of {overall_comp}%."
        )
    else:
        observations.append("No visual inspection records were recorded for the selected site and timeframe.")

    if category_list:
        top_cat = category_list[0]
        observations.append(
            f"Leading PPE infraction category is {top_cat['category']} with {top_cat['count']} incident(s) ({top_cat['percentage']}% of all logged violations)."
        )
    observations.append(
        f"Violation remediation status: {resolved_viols} resolved and {pending_viols} pending ({open_viols} Open, {under_review_viols} Under Review) out of {total_viols} total violations."
    )

    safety_risks = [
        f"{rc['risk_level']} Risk ({rc['count']} incidents): {rc['description']}"
        for rc in risk_list if rc["count"] > 0
    ] or ["No active PPE safety risks flagged within the selected filtering window."]

    # Actionable supervisory recommendations
    recommendations = [
        "Enforce mandatory pre-shift PPE verification gates at all main site access turnstiles.",
        f"Prioritize {category_list[0]['category'] if category_list else 'head protection'} inspections, representing the leading deficiency category ({category_list[0]['percentage'] if category_list else 0}%).",
        "Conduct targeted 15-minute tool-box safety briefings for crews operating near heavy machinery.",
        f"Resolve all {pending_viols} pending safety violation(s) — prioritizing {high_risk_cnt} high/critical risk items within 24 hours."
    ]

    report_def = REPORT_TYPE_DEFINITIONS.get(report_type, REPORT_TYPE_DEFINITIONS["workplace_safety_inspection"])
    site_label = site_obj.name if site_obj else "Enterprise-Wide (All Operating Sites)"

    return {
        "report_type": report_type,
        "report_title": report_def["title"],
        "description": report_def["description"],
        "reporting_period": f"Last {days} Days ({since_date.strftime('%b %d, %Y')} – {datetime.utcnow().strftime('%b %d, %Y')})",
        "site_name": site_label,
        "generated_by": current_user.full_name or current_user.email,
        "generated_at": datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S UTC"),
        "kpis": {
            "total_inspections": total_ins,
            "total_workers_detected": total_workers,
            "total_violations": total_viols,
            "compliance_percentage": overall_comp,
            "average_safety_score": round(avg_score, 1),
            "pass_count": pass_cnt,
            "fail_count": fail_cnt,
            "pass_rate": round((pass_cnt / max(1, total_ins)) * 100, 1),
            "high_risk_violations": high_risk_cnt,
            "open_violations": open_viols,
            "under_review_violations": under_review_viols,
            "pending_violations": pending_viols,
            "resolved_violations": resolved_viols,
            "resolution_rate": res_rate,
            "helmet_compliance": round(avg_h, 1),
            "vest_compliance": round(avg_v, 1),
            "boots_compliance": round(avg_b, 1)
        },
        "observations": observations,
        "safety_risks": safety_risks,
        "violation_categories": category_list,
        "risk_classifications": risk_list,
        "inspections_sample": [
            {
                "id": i.id,
                "date": i.upload_timestamp.strftime("%Y-%m-%d"),
                "filename": i.original_filename,
                "media_type": i.media_type,
                "score": i.safety_score,
                "status": i.status,
                "workers": i.workers_detected,
                "helmet": i.helmet_compliance,
                "vest": i.vest_compliance,
                "boots": i.boots_compliance
            }
            for i in inspections[:15]
        ],
        "violations_sample": [
            {
                "id": v.id,
                "worker": v.worker_label,
                "type": v.violation_type.replace("_", " ").title(),
                "severity": v.severity.upper(),
                "status": v.status,
                "notes": v.review_notes or "Field non-compliance",
                "date": v.created_at.strftime("%Y-%m-%d")
            }
            for v in violations[:15]
        ],
        "relevant_policies": policies,
        "recommendations": recommendations
    }


@router.post("/preview")
def preview_report(
    req: ReportGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Generates structured report preview for interactive in-browser display."""
    return _build_report_dataset(
        report_type=req.report_type,
        site_id=req.site_id,
        days=req.days,
        db=db,
        current_user=current_user
    )


@router.api_route("/generate/pdf", methods=["GET", "POST"])
def generate_compliance_pdf(
    report_type: str = Query("monthly_performance"),
    site_id: Optional[int] = Query(None),
    days: int = Query(30, ge=1, le=365),
    disposition: str = Query("attachment", description="'attachment' or 'inline'"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Renders and streams an official, publication-quality executive PDF report
    tailored to the selected report type using ReportLab.
    """
    data = _build_report_dataset(
        report_type=report_type,
        site_id=site_id,
        days=days,
        db=db,
        current_user=current_user
    )

    clean_type = report_type.replace("_", "-")
    filename = f"VisionDesk_{clean_type}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.pdf"
    pdf_path = os.path.join(REPORTS_DIR, filename)

    doc = SimpleDocTemplate(pdf_path, pagesize=letter, rightMargin=36, leftMargin=36, topMargin=36, bottomMargin=36)
    elements = []
    styles = getSampleStyleSheet()

    PRIMARY = colors.HexColor("#0f172a")
    ACCENT = colors.HexColor("#1d4ed8")
    LIGHT_BG = colors.HexColor("#f8fafc")
    BORDER_COLOR = colors.HexColor("#e2e8f0")
    SUCCESS = colors.HexColor("#16a34a")
    DANGER = colors.HexColor("#dc2626")

    title_style = ParagraphStyle('DocTitle', parent=styles['Heading1'], fontName='Helvetica-Bold', fontSize=17, leading=21, textColor=PRIMARY)
    subtitle_style = ParagraphStyle('DocSubtitle', parent=styles['Normal'], fontName='Helvetica', fontSize=8, leading=12, textColor=colors.HexColor("#64748b"))
    section_heading = ParagraphStyle('SecHead', parent=styles['Heading2'], fontName='Helvetica-Bold', fontSize=11, leading=15, textColor=PRIMARY, spaceBefore=10, spaceAfter=5)
    body_style = ParagraphStyle('DocBody', parent=styles['Normal'], fontName='Helvetica', fontSize=8, leading=11, textColor=colors.HexColor("#334155"))
    kpi_val_style = ParagraphStyle('KPIVal', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=13, leading=16, textColor=PRIMARY)
    kpi_sub_style = ParagraphStyle('KPISub', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=7, leading=9, textColor=colors.HexColor("#64748b"))

    # 1. Header Banner
    header_data = [
        [
            Paragraph(f"<b>VISIONDESK AI — {data['report_title'].upper()}</b><br/><font size=7 color='#1d4ed8'>WORKPLACE SAFETY MONITORING &amp; COMPLIANCE AUDIT</font>", title_style),
            Paragraph(f"<b>PERIOD:</b> {data['reporting_period']}<br/><b>SITE:</b> {data['site_name']}<br/><b>AUDITOR:</b> {data['generated_by']}<br/><b>GENERATED:</b> {data['generated_at']}", subtitle_style)
        ]
    ]
    header_table = Table(header_data, colWidths=[320, 220])
    elements.append(header_table)
    elements.append(HRFlowable(width="100%", thickness=2, color=ACCENT, spaceBefore=4, spaceAfter=10))

    # 2. Executive KPI Cards
    kpis = data["kpis"]
    kpi_data = [
        [
            Paragraph("TOTAL INSPECTIONS", kpi_sub_style),
            Paragraph("TOTAL VIOLATIONS", kpi_sub_style),
            Paragraph("RESOLVED", kpi_sub_style),
            Paragraph("PENDING", kpi_sub_style),
            Paragraph("COMPLIANCE %", kpi_sub_style)
        ],
        [
            Paragraph(f"<b>{kpis['total_inspections']}</b>", kpi_val_style),
            Paragraph(f"<font color='#dc2626'><b>{kpis['total_violations']}</b></font>", kpi_val_style),
            Paragraph(f"<font color='#16a34a'><b>{kpis['resolved_violations']}</b></font>", kpi_val_style),
            Paragraph(f"<font color='#d97706'><b>{kpis['pending_violations']}</b></font>", kpi_val_style),
            Paragraph(f"<b>{kpis['compliance_percentage']}%</b>", kpi_val_style)
        ]
    ]
    kpi_table = Table(kpi_data, colWidths=[108, 108, 108, 108, 108])
    kpi_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), LIGHT_BG),
        ('GRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
    ]))
    elements.append(kpi_table)
    elements.append(Spacer(1, 10))

    # 3. PPE Compliance Index Breakdown
    elements.append(Paragraph("<b>1. PPE COMPLIANCE BENCHMARK</b>", section_heading))
    ppe_data = [
        [Paragraph("<b>Equipment Category</b>", body_style), Paragraph("<b>Target Standard</b>", body_style), Paragraph("<b>Observed Compliance</b>", body_style), Paragraph("<b>Compliance Status</b>", body_style)],
        [Paragraph("Safety Helmet / Hard Hat (ANSI Z89.1)", body_style), Paragraph("95.0%", body_style), Paragraph(f"{kpis['helmet_compliance']}%", body_style), Paragraph("COMPLIANT" if kpis['helmet_compliance'] >= 90 else "ATTENTION REQUIRED", body_style)],
        [Paragraph("High-Visibility Vest (ANSI/ISEA 107)", body_style), Paragraph("95.0%", body_style), Paragraph(f"{kpis['vest_compliance']}%", body_style), Paragraph("COMPLIANT" if kpis['vest_compliance'] >= 90 else "ATTENTION REQUIRED", body_style)],
        [Paragraph("Certified Safety Footwear (ASTM F2413)", body_style), Paragraph("90.0%", body_style), Paragraph(f"{kpis['boots_compliance']}%", body_style), Paragraph("COMPLIANT" if kpis['boots_compliance'] >= 85 else "ATTENTION REQUIRED", body_style)],
    ]
    ppe_table = Table(ppe_data, colWidths=[200, 100, 110, 130])
    ppe_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), PRIMARY),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, LIGHT_BG]),
        ('TOPPADDING', (0,0), (-1,-1), 4),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ]))
    elements.append(ppe_table)
    elements.append(Spacer(1, 10))

    # 4. Violation Breakdown & Risk Stratification
    elements.append(Paragraph("<b>2. SAFETY INFRACTIONS & RISK STRATIFICATION</b>", section_heading))
    viol_rows = [
        [Paragraph("<b>Infraction Category</b>", body_style), Paragraph("<b>Occurrences</b>", body_style), Paragraph("<b>% of Total</b>", body_style), Paragraph("<b>Risk Category</b>", body_style)]
    ]
    for vc in data["violation_categories"][:6]:
        viol_rows.append([
            Paragraph(vc["category"], body_style),
            Paragraph(str(vc["count"]), body_style),
            Paragraph(f"{vc['percentage']}%", body_style),
            Paragraph("HIGH / CRITICAL" if "Helmet" in vc["category"] or "Vest" in vc["category"] else "MEDIUM", body_style)
        ])
    if len(viol_rows) == 1:
        viol_rows.append([Paragraph("No violations recorded in period.", body_style), Paragraph("0", body_style), Paragraph("0%", body_style), Paragraph("PASS", body_style)])

    viol_table = Table(viol_rows, colWidths=[200, 100, 100, 140])
    viol_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#1e293b")),
        ('GRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, LIGHT_BG]),
        ('TOPPADDING', (0,0), (-1,-1), 4),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ]))
    elements.append(viol_table)
    elements.append(Spacer(1, 10))

    # 5. Inspection Log Sample
    elements.append(Paragraph("<b>3. RECENT WORKPLACE AUDIT LOG</b>", section_heading))
    audit_rows = [
        [Paragraph("<b>ID</b>", body_style), Paragraph("<b>Date</b>", body_style), Paragraph("<b>Asset / Filename</b>", body_style), Paragraph("<b>Workers</b>", body_style), Paragraph("<b>Score</b>", body_style), Paragraph("<b>Outcome</b>", body_style)]
    ]
    for ins in data["inspections_sample"][:10]:
        audit_rows.append([
            Paragraph(f"#{ins['id']}", body_style),
            Paragraph(ins["date"], body_style),
            Paragraph(ins["filename"][:25], body_style),
            Paragraph(str(ins["workers"]), body_style),
            Paragraph(f"{ins['score']:.1f}%", body_style),
            Paragraph(ins["status"], body_style)
        ])
    audit_table = Table(audit_rows, colWidths=[35, 75, 220, 60, 75, 75])
    audit_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#334155")),
        ('GRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, LIGHT_BG]),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
    ]))
    elements.append(audit_table)
    elements.append(Spacer(1, 10))

    # 6. Observations, Safety Risks, Policy Grounding & Corrective Recommendations
    elements.append(Paragraph("<b>4. KEY OBSERVATIONS &amp; IDENTIFIED SAFETY RISKS</b>", section_heading))
    obs_text = "<br/>".join([f"• {o}" for o in data.get("observations", [])])
    elements.append(Paragraph(obs_text, body_style))
    elements.append(Spacer(1, 6))

    elements.append(Paragraph("<b>5. REGULATORY POLICY GROUNDING &amp; CORRECTIVE DIRECTIVES</b>", section_heading))
    policy_text = "<br/>".join([f"• <b>{p['standard']} ({p['title']}):</b> {p['requirement']}" for p in data["relevant_policies"]])
    elements.append(Paragraph(policy_text, body_style))
    elements.append(Spacer(1, 6))

    recom_text = "<br/>".join([f"<b>{idx+1}.</b> {r}" for idx, r in enumerate(data["recommendations"])])
    elements.append(Paragraph(recom_text, body_style))

    # Footer
    elements.append(Spacer(1, 14))
    elements.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_COLOR, spaceBefore=4, spaceAfter=6))
    elements.append(Paragraph(f"<font size=7 color='#94a3b8'>VisionDesk AI Workplace Safety Intelligence Platform • Generated: {data['generated_at']} • Official Compliance Audit</font>", subtitle_style))

    doc.build(elements)

    # Save Report record in SQLite DB
    rep = Report(
        report_type=report_type,
        file_path=f"/storage/reports/{filename}",
        format="pdf",
        title=f"{data['report_title']} ({data['site_name']} - Last {days} Days)",
        created_by_id=current_user.id,
        created_at=datetime.utcnow(),
        report_metadata={"days": days, "site_id": site_id, "inspections_count": kpis["total_inspections"]}
    )
    db.add(rep)
    db.commit()

    disp = "inline" if disposition == "inline" else "attachment"
    return FileResponse(
        pdf_path,
        media_type="application/pdf",
        filename=filename if disp == "attachment" else None,
        headers={
            "Content-Disposition": f'{disp}; filename="{filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition"
        }
    )


@router.get("/export/csv")
def export_report_csv(
    report_type: str = Query("workplace_safety_inspection"),
    site_id: Optional[int] = Query(None),
    days: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Exports filtered tabular inspection or violation records directly as downloadable CSV.
    """
    output = io.StringIO()
    writer = csv.writer(output)

    query = db.query(Inspection)
    viol_query = db.query(Violation)

    if current_user.role == "supervisor" and current_user.assigned_site_id:
        query = query.filter(Inspection.site_id == current_user.assigned_site_id)
        viol_query = viol_query.filter(Violation.site_id == current_user.assigned_site_id)
    elif site_id:
        query = query.filter(Inspection.site_id == site_id)
        viol_query = viol_query.filter(Violation.site_id == site_id)

    since_date = datetime.utcnow() - timedelta(days=days)
    sites = {s.id: s.name for s in db.query(Site).all()}

    if report_type in [
        "safety_violation",
        "ppe_violation",
        "resolved_pending_violations",
        "corrective_action",
        "risk_assessment",
        "safety_risk_summary"
    ]:
        # Export Violations Table
        writer.writerow(["Violation ID", "Inspection ID", "Site Name", "Worker Subject", "Violation Type", "Severity", "Confidence", "Status", "Review Notes", "Logged Date"])
        violations = viol_query.filter(Violation.created_at >= since_date).order_by(Violation.created_at.desc()).all()
        for v in violations:
            writer.writerow([
                v.id,
                v.inspection_id,
                sites.get(v.site_id, "Site"),
                v.worker_label,
                v.violation_type,
                v.severity,
                f"{round(v.confidence * 100, 1)}%",
                v.status,
                v.review_notes or "",
                v.created_at.strftime("%Y-%m-%d %H:%M:%S")
            ])
    else:
        # Export Inspections Table
        writer.writerow(["Inspection ID", "Site Name", "Media Type", "Filename", "Safety Score", "Status", "Workers Detected", "Helmet Compliance", "Vest Compliance", "Boots Compliance", "Violations Count", "Timestamp"])
        inspections = query.filter(Inspection.upload_timestamp >= since_date).order_by(Inspection.upload_timestamp.desc()).all()
        for i in inspections:
            writer.writerow([
                i.id,
                sites.get(i.site_id, "Site"),
                i.media_type,
                i.original_filename,
                f"{i.safety_score:.1f}%",
                i.status,
                i.workers_detected,
                f"{i.helmet_compliance:.1f}%",
                f"{i.vest_compliance:.1f}%",
                f"{i.boots_compliance:.1f}%",
                len(i.violations) if i.violations else 0,
                i.upload_timestamp.strftime("%Y-%m-%d %H:%M:%S")
            ])

    output.seek(0)
    filename = f"VisionDesk_{report_type}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.csv"
    return StreamingResponse(
        io.BytesIO(output.getvalue().encode("utf-8")),
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition"
        }
    )
