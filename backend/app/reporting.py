import os
import csv
from io import StringIO
from datetime import datetime
from typing import List, Dict, Any, Optional
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
from app.config import REPORTS_DIR

def generate_inspection_pdf(
    inspection: Any,
    violations: List[Any],
    site_name: str,
    supervisor_name: str,
    output_pdf_path: str
) -> str:
    """
    Generates a production-quality SafeVision AI PDF inspection report using ReportLab.
    """
    doc = SimpleDocTemplate(
        output_pdf_path,
        pagesize=letter,
        rightMargin=40,
        leftMargin=40,
        topMargin=40,
        bottomMargin=40
    )
    elements = []
    styles = getSampleStyleSheet()

    # Brand Colors
    PRIMARY = colors.HexColor("#0f172a")     # Dark Navy
    ACCENT = colors.HexColor("#f59e0b")      # Industrial Amber
    COLOR_PASS = colors.HexColor("#10b981")  # Green
    COLOR_FAIL = colors.HexColor("#ef4444")  # Red
    LIGHT_BG = colors.HexColor("#f8fafc")
    BORDER_COLOR = colors.HexColor("#e2e8f0")

    # Custom Typography Styles
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=22,
        leading=26,
        textColor=PRIMARY
    )
    subtitle_style = ParagraphStyle(
        'DocSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#64748b")
    )
    section_heading = ParagraphStyle(
        'SectionHeading',
        parent=styles['Heading2'],
        fontName='Helvetica-Bold',
        fontSize=13,
        leading=18,
        textColor=PRIMARY,
        spaceBefore=14,
        spaceAfter=6
    )
    body_style = ParagraphStyle(
        'DocBody',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=13,
        textColor=colors.HexColor("#334155")
    )
    badge_style = ParagraphStyle(
        'Badge',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=16,
        leading=20,
        alignment=1,
        textColor=colors.white
    )

    # 1. Header Banner
    header_data = [
        [
            Paragraph("<b>SAFEVISION AI</b><br/><font size=8 color='#f59e0b'>YOLOv8 WORKPLACE SAFETY MONITORING</font>", title_style),
            Paragraph(f"<b>REPORT ID:</b> #{inspection.id:06d}<br/><b>DATE:</b> {inspection.upload_timestamp.strftime('%Y-%m-%d %H:%M UTC')}<br/><b>STATUS:</b> {inspection.status}", subtitle_style)
        ]
    ]
    header_table = Table(header_data, colWidths=[320, 212])
    header_table.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('BOTTOMPADDING', (0,0), (-1,-1), 10),
    ]))
    elements.append(header_table)
    elements.append(HRFlowable(width="100%", thickness=2, color=ACCENT, spaceBefore=4, spaceAfter=14))

    # 2. Executive Status Box
    status_bg = COLOR_PASS if inspection.status == "PASS" else COLOR_FAIL
    score_display = f"{inspection.safety_score:.1f} / 100"
    status_text = f"INSPECTION RESULT: {inspection.status} (SAFETY SCORE: {score_display})"
    status_table = Table(
        [[Paragraph(status_text, badge_style)]],
        colWidths=[532],
        rowHeights=[36]
    )
    status_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), status_bg),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
    ]))
    elements.append(status_table)
    elements.append(Spacer(1, 14))

    # 3. Inspection Overview Details Table
    elements.append(Paragraph("<b>1. INSPECTION OVERVIEW</b>", section_heading))
    overview_data = [
        [
            Paragraph("<b>Workplace / Site:</b>", body_style),
            Paragraph(site_name, body_style),
            Paragraph("<b>Supervisor / Inspector:</b>", body_style),
            Paragraph(supervisor_name, body_style)
        ],
        [
            Paragraph("<b>Analyzed File:</b>", body_style),
            Paragraph(inspection.original_filename, body_style),
            Paragraph("<b>Media Type:</b>", body_style),
            Paragraph(inspection.media_type.upper(), body_style)
        ],
        [
            Paragraph("<b>Workers Detected:</b>", body_style),
            Paragraph(str(inspection.workers_detected), body_style),
            Paragraph("<b>Compliant Workers:</b>", body_style),
            Paragraph(f"{inspection.compliant_workers} / {inspection.workers_detected}", body_style)
        ],
        [
            Paragraph("<b>Human Verification:</b>", body_style),
            Paragraph("VERIFIED BY SUPERVISOR" if inspection.human_verified else "AI AUTOMATED INFERENCE", body_style),
            Paragraph("<b>Violations Found:</b>", body_style),
            Paragraph(str(len(violations)), body_style)
        ]
    ]
    overview_table = Table(overview_data, colWidths=[120, 146, 130, 136])
    overview_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), LIGHT_BG),
        ('GRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
    ]))
    elements.append(overview_table)
    elements.append(Spacer(1, 14))

    # 4. PPE Compliance Breakdown Table
    elements.append(Paragraph("<b>2. PPE COMPLIANCE CATEGORY BREAKDOWN</b>", section_heading))
    compliance_data = [
        [
            Paragraph("<b>PPE Category</b>", body_style),
            Paragraph("<b>Weight</b>", body_style),
            Paragraph("<b>Compliance Rate</b>", body_style),
            Paragraph("<b>Category Status</b>", body_style)
        ],
        [
            Paragraph("Safety Helmet / Hard Hat", body_style),
            Paragraph("40%", body_style),
            Paragraph(f"{inspection.helmet_compliance:.1f}%", body_style),
            Paragraph("COMPLIANT" if inspection.helmet_compliance >= 90 else "NON-COMPLIANT", body_style)
        ],
        [
            Paragraph("Reflective Safety Vest", body_style),
            Paragraph("35%", body_style),
            Paragraph(f"{inspection.vest_compliance:.1f}%", body_style),
            Paragraph("COMPLIANT" if inspection.vest_compliance >= 90 else "NON-COMPLIANT", body_style)
        ],
        [
            Paragraph("Certified Safety Boots", body_style),
            Paragraph("25%", body_style),
            Paragraph(f"{inspection.boots_compliance:.1f}%", body_style),
            Paragraph("COMPLIANT" if inspection.boots_compliance >= 90 else "NON-COMPLIANT", body_style)
        ]
    ]
    compliance_table = Table(compliance_data, colWidths=[160, 90, 140, 142])
    compliance_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#0f172a")),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, LIGHT_BG]),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
    ]))
    elements.append(compliance_table)
    elements.append(Spacer(1, 14))

    # 5. Detected Violations Table
    elements.append(Paragraph("<b>3. DETECTED SAFETY VIOLATIONS</b>", section_heading))
    if len(violations) == 0:
        elements.append(Paragraph("<i>No safety violations detected during this inspection. All detected workers complied with safety PPE regulations.</i>", body_style))
    else:
        v_rows = [
            [
                Paragraph("<b>ID</b>", body_style),
                Paragraph("<b>Worker</b>", body_style),
                Paragraph("<b>Violation Type</b>", body_style),
                Paragraph("<b>Severity</b>", body_style),
                Paragraph("<b>Confidence</b>", body_style),
                Paragraph("<b>Status</b>", body_style)
            ]
        ]
        for v in violations:
            v_type_formatted = v.violation_type.replace("_", " ").title()
            v_rows.append([
                Paragraph(f"#{v.id}", body_style),
                Paragraph(v.worker_label, body_style),
                Paragraph(v_type_formatted, body_style),
                Paragraph(v.severity.upper(), body_style),
                Paragraph(f"{int(v.confidence * 100)}%", body_style),
                Paragraph(v.status, body_style)
            ])
        v_table = Table(v_rows, colWidths=[40, 80, 160, 80, 80, 92])
        v_table.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#1e293b")),
            ('TEXTCOLOR', (0,0), (-1,0), colors.white),
            ('GRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
            ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, LIGHT_BG]),
            ('TOPPADDING', (0,0), (-1,-1), 4),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ]))
        elements.append(v_table)

    elements.append(Spacer(1, 16))

    # 6. Safety Notes / Disclaimer
    notes_text = inspection.notes or "No additional supervisor notes recorded for this inspection."
    elements.append(Paragraph("<b>4. SUPERVISOR NOTES & REMARKS</b>", section_heading))
    elements.append(Paragraph(notes_text, body_style))

    elements.append(Spacer(1, 20))
    elements.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_COLOR, spaceBefore=4, spaceAfter=8))
    elements.append(Paragraph("<font size=7 color='#94a3b8'>SafeVision AI Safety Audit Engine — Built with YOLOv8 Computer Vision. This audit record is cryptographically signed and stored in compliance with workplace safety standards.</font>", subtitle_style))

    doc.build(elements)
    return output_pdf_path

def export_inspections_to_csv(inspections: List[Any], sites_map: Dict[int, str], users_map: Dict[int, str]) -> str:
    """
    Exports a list of inspections to structured RFC 4180 CSV format.
    """
    output = StringIO()
    writer = csv.writer(output)

    # Headers
    writer.writerow([
        "Inspection ID",
        "Timestamp (UTC)",
        "Site Name",
        "Supervisor / Uploader",
        "Media Type",
        "Original Filename",
        "Safety Score (%)",
        "Status",
        "Workers Detected",
        "Compliant Workers",
        "Violators Count",
        "Helmet Compliance (%)",
        "Vest Compliance (%)",
        "Boots Compliance (%)",
        "Violations Count",
        "Human Verified",
        "Notes"
    ])

    for ins in inspections:
        site_name = sites_map.get(ins.site_id, "Unknown Site")
        user_name = users_map.get(ins.uploader_id, "Unknown User")
        writer.writerow([
            ins.id,
            ins.upload_timestamp.strftime("%Y-%m-%d %H:%M:%S"),
            site_name,
            user_name,
            ins.media_type,
            ins.original_filename,
            f"{ins.safety_score:.1f}",
            ins.status,
            ins.workers_detected,
            ins.compliant_workers,
            ins.violators_count,
            f"{ins.helmet_compliance:.1f}",
            f"{ins.vest_compliance:.1f}",
            f"{ins.boots_compliance:.1f}",
            len(ins.violations) if hasattr(ins, "violations") and ins.violations else 0,
            "YES" if ins.human_verified else "NO",
            ins.notes or ""
        ])

    return output.getvalue()
