from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database import get_db
from app.models import Inspection, Violation, Site, User
from app.schemas import DashboardSummary
from app.security import get_current_user

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("/summary", response_model=DashboardSummary)
def get_dashboard_summary(
    site_id: Optional[int] = None,
    days: Optional[int] = None,
    violation_category: Optional[str] = None,
    risk_level: Optional[str] = None,
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Returns dynamically computed Workplace Intelligence KPIs from actual inspection and violation records.
    """
    ins_query = db.query(Inspection)
    viol_query = db.query(Violation)

    if current_user.role == "supervisor" and current_user.assigned_site_id:
        ins_query = ins_query.filter(Inspection.site_id == current_user.assigned_site_id)
        viol_query = viol_query.filter(Violation.site_id == current_user.assigned_site_id)
    elif site_id:
        ins_query = ins_query.filter(Inspection.site_id == site_id)
        viol_query = viol_query.filter(Violation.site_id == site_id)

    if days:
        since_date = datetime.utcnow() - timedelta(days=days)
        ins_query = ins_query.filter(Inspection.upload_timestamp >= since_date)
        viol_query = viol_query.filter(Violation.created_at >= since_date)

    if status_filter:
        ins_query = ins_query.filter(Inspection.status == status_filter.upper())

    if violation_category:
        viol_query = viol_query.filter(Violation.violation_type == violation_category)

    if risk_level:
        viol_query = viol_query.filter(Violation.severity == risk_level.lower())

    inspections = ins_query.all()
    violations = viol_query.all()
    total_inspections = len(inspections)

    total_images = sum(1 for i in inspections if i.media_type == "image")
    total_videos = sum(1 for i in inspections if i.media_type == "video")
    total_workers = sum(i.workers_detected for i in inspections)

    pass_count = sum(1 for i in inspections if i.status == "PASS")
    fail_count = sum(1 for i in inspections if i.status == "FAIL")
    review_count = sum(1 for i in inspections if i.status == "REVIEW")

    total_violations = len(violations)
    high_risk_violations = sum(1 for v in violations if v.severity in ["critical", "high"])
    open_violations = sum(1 for v in violations if v.status == "Open")
    under_review_violations = sum(1 for v in violations if v.status == "Under Review")
    pending_corrective_actions = open_violations + under_review_violations
    resolved_violations = sum(1 for v in violations if v.status == "Resolved")

    # Overdue corrective actions: open violations older than 7 days
    seven_days_ago = datetime.utcnow() - timedelta(days=7)
    overdue_actions = sum(1 for v in violations if v.status == "Open" and v.created_at <= seven_days_ago)

    # Compliant vs non-compliant workers
    non_compliant_workers = min(total_workers, total_violations)
    compliant_workers = max(0, total_workers - non_compliant_workers)

    avg_score = (sum(i.safety_score for i in inspections) / total_inspections) if total_inspections > 0 else 100.0

    # Calculate overall compliance
    avg_helmet = (sum(i.helmet_compliance for i in inspections) / total_inspections) if total_inspections > 0 else 100.0
    avg_vest = (sum(i.vest_compliance for i in inspections) / total_inspections) if total_inspections > 0 else 100.0
    avg_boots = (sum(i.boots_compliance for i in inspections) / total_inspections) if total_inspections > 0 else 100.0
    overall_compliance = round((avg_helmet * 0.40 + avg_vest * 0.35 + avg_boots * 0.25), 1)

    # Calculate real historical trends ONLY if prior-period database records exist
    has_historical_trends = False
    inspections_trend_pct = None
    violations_trend_pct = None
    resolved_trend_pct = None
    compliance_trend_pct = None

    if days and days > 0:
        prev_start = datetime.utcnow() - timedelta(days=days * 2)
        prev_end = datetime.utcnow() - timedelta(days=days)

        prev_ins_q = db.query(Inspection).filter(
            Inspection.upload_timestamp >= prev_start,
            Inspection.upload_timestamp < prev_end
        )
        prev_viol_q = db.query(Violation).filter(
            Violation.created_at >= prev_start,
            Violation.created_at < prev_end
        )
        if current_user.role == "supervisor" and current_user.assigned_site_id:
            prev_ins_q = prev_ins_q.filter(Inspection.site_id == current_user.assigned_site_id)
            prev_viol_q = prev_viol_q.filter(Violation.site_id == current_user.assigned_site_id)
        elif site_id:
            prev_ins_q = prev_ins_q.filter(Inspection.site_id == site_id)
            prev_viol_q = prev_viol_q.filter(Violation.site_id == site_id)

        if status_filter:
            prev_ins_q = prev_ins_q.filter(Inspection.status == status_filter.upper())
        if violation_category:
            prev_viol_q = prev_viol_q.filter(Violation.violation_type == violation_category)
        if risk_level:
            prev_viol_q = prev_viol_q.filter(Violation.severity == risk_level.lower())

        prev_ins = prev_ins_q.all()
        prev_viols = prev_viol_q.all()

        if len(prev_ins) > 0:
            has_historical_trends = True
            inspections_trend_pct = round(((total_inspections - len(prev_ins)) / len(prev_ins)) * 100, 1)

            prev_avg_h = sum(i.helmet_compliance for i in prev_ins) / len(prev_ins)
            prev_avg_v = sum(i.vest_compliance for i in prev_ins) / len(prev_ins)
            prev_avg_b = sum(i.boots_compliance for i in prev_ins) / len(prev_ins)
            prev_comp = round((prev_avg_h * 0.40 + prev_avg_v * 0.35 + prev_avg_b * 0.25), 1)
            compliance_trend_pct = round(overall_compliance - prev_comp, 1)

        if len(prev_viols) > 0:
            has_historical_trends = True
            violations_trend_pct = round(((total_violations - len(prev_viols)) / len(prev_viols)) * 100, 1)
            prev_resolved = sum(1 for v in prev_viols if v.status == "Resolved")
            if prev_resolved > 0:
                resolved_trend_pct = round(((resolved_violations - prev_resolved) / prev_resolved) * 100, 1)

    return {
        "total_inspections": total_inspections,
        "total_images_analyzed": total_images,
        "total_videos_analyzed": total_videos,
        "total_workers_detected": total_workers,
        "compliant_workers": compliant_workers,
        "non_compliant_workers": non_compliant_workers,
        "overall_compliance_percentage": overall_compliance,
        "pass_count": pass_count,
        "fail_count": fail_count,
        "review_count": review_count,
        "total_violations": total_violations,
        "high_risk_violations": high_risk_violations,
        "pending_corrective_actions": pending_corrective_actions,
        "resolved_violations": resolved_violations,
        "overdue_actions": overdue_actions,
        "average_safety_score": round(avg_score, 1),
        "open_violations_count": open_violations,
        "has_historical_trends": has_historical_trends,
        "inspections_trend_pct": inspections_trend_pct,
        "violations_trend_pct": violations_trend_pct,
        "resolved_trend_pct": resolved_trend_pct,
        "compliance_trend_pct": compliance_trend_pct,
    }


@router.get("/compliance")
def get_compliance_analytics(
    site_id: Optional[int] = None,
    days: int = Query(30, ge=1, le=365),
    media_type: Optional[str] = None,
    status_filter: Optional[str] = None,
    violation_category: Optional[str] = None,
    risk_level: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Returns visual trend datasets, distribution analytics, and corrective action metrics.
    """
    query = db.query(Inspection)

    if current_user.role == "supervisor" and current_user.assigned_site_id:
        query = query.filter(Inspection.site_id == current_user.assigned_site_id)
    elif site_id:
        query = query.filter(Inspection.site_id == site_id)

    if media_type:
        query = query.filter(Inspection.media_type == media_type.lower())
    if status_filter:
        query = query.filter(Inspection.status == status_filter.upper())

    since_date = datetime.utcnow() - timedelta(days=days)
    query = query.filter(Inspection.upload_timestamp >= since_date)
    inspections = query.order_by(Inspection.upload_timestamp.asc()).all()

    # 1. Timeline Trends (by day)
    trend_dict: Dict[str, Dict[str, Any]] = {}
    for i in inspections:
        d_str = i.upload_timestamp.strftime("%b %d")
        if d_str not in trend_dict:
            trend_dict[d_str] = {
                "date": d_str,
                "scores": [],
                "helmets": [],
                "vests": [],
                "boots": [],
                "count": 0
            }
        trend_dict[d_str]["scores"].append(i.safety_score)
        trend_dict[d_str]["helmets"].append(i.helmet_compliance)
        trend_dict[d_str]["vests"].append(i.vest_compliance)
        trend_dict[d_str]["boots"].append(i.boots_compliance)
        trend_dict[d_str]["count"] += 1

    timeline_trend = []
    for d_str, val in trend_dict.items():
        timeline_trend.append({
            "date": d_str,
            "avg_score": round(sum(val["scores"]) / len(val["scores"]), 1),
            "helmet_comp": round(sum(val["helmets"]) / len(val["helmets"]), 1),
            "vest_comp": round(sum(val["vests"]) / len(val["vests"]), 1),
            "boots_comp": round(sum(val["boots"]) / len(val["boots"]), 1),
            "inspections": val["count"]
        })

    # 2. PASS vs FAIL vs REVIEW distribution
    pass_cnt = sum(1 for i in inspections if i.status == "PASS")
    fail_cnt = sum(1 for i in inspections if i.status == "FAIL")
    review_cnt = sum(1 for i in inspections if i.status == "REVIEW")
    status_distribution = [
        {"name": "PASS", "value": pass_cnt, "color": "#10b981"},
        {"name": "FAIL", "value": fail_cnt, "color": "#ef4444"},
        {"name": "REVIEW", "value": review_cnt, "color": "#f59e0b"}
    ]

    # 3. Overall PPE category compliance
    n = len(inspections) or 1
    category_compliance = [
        {"category": "Safety Helmet", "compliance": round(sum(i.helmet_compliance for i in inspections) / n, 1), "target": 95},
        {"category": "Reflective Vest", "compliance": round(sum(i.vest_compliance for i in inspections) / n, 1), "target": 95},
        {"category": "Safety Boots", "compliance": round(sum(i.boots_compliance for i in inspections) / n, 1), "target": 90}
    ]

    # 4. Violation Breakdown by Type
    viol_query = db.query(Violation).filter(Violation.created_at >= since_date)
    if current_user.role == "supervisor" and current_user.assigned_site_id:
        viol_query = viol_query.filter(Violation.site_id == current_user.assigned_site_id)
    elif site_id:
        viol_query = viol_query.filter(Violation.site_id == site_id)

    if violation_category:
        viol_query = viol_query.filter(Violation.violation_type == violation_category)
    if risk_level:
        viol_query = viol_query.filter(Violation.severity == risk_level.lower())

    violations = viol_query.all()
    type_counts: Dict[str, int] = {}
    for v in violations:
        formatted = v.violation_type.replace("_", " ").title()
        type_counts[formatted] = type_counts.get(formatted, 0) + 1

    violation_breakdown = [
        {"type": k, "count": v} for k, v in sorted(type_counts.items(), key=lambda x: x[1], reverse=True)
    ]

    # 5. Severity Breakdown
    sev_counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    for v in violations:
        s = v.severity.lower()
        if s in sev_counts:
            sev_counts[s] += 1
    severity_distribution = [
        {"name": "Critical", "count": sev_counts["critical"], "color": "#dc2626"},
        {"name": "High", "count": sev_counts["high"], "color": "#ea580c"},
        {"name": "Medium", "count": sev_counts["medium"], "color": "#f59e0b"},
        {"name": "Low", "count": sev_counts["low"], "color": "#3b82f6"}
    ]

    # 6. Corrective Action Tracking
    open_c = sum(1 for v in violations if v.status == "Open")
    review_c = sum(1 for v in violations if v.status == "Under Review")
    resolved_c = sum(1 for v in violations if v.status == "Resolved")
    total_c = len(violations)
    resolution_rate = round((resolved_c / total_c) * 100, 1) if total_c > 0 else 100.0

    seven_days_ago = datetime.utcnow() - timedelta(days=7)
    overdue_c = sum(1 for v in violations if v.status == "Open" and v.created_at <= seven_days_ago)

    corrective_action_tracking = {
        "open": open_c,
        "under_review": review_c,
        "resolved": resolved_c,
        "total": total_c,
        "resolution_rate": resolution_rate,
        "overdue": overdue_c
    }

    # 7. Score Bins Distribution
    score_bins = [
        {"range": "90–100 (Excellent)", "count": sum(1 for i in inspections if i.safety_score >= 90)},
        {"range": "75–89 (Good)", "count": sum(1 for i in inspections if 75 <= i.safety_score < 90)},
        {"range": "50–74 (Needs Impr.)", "count": sum(1 for i in inspections if 50 <= i.safety_score < 75)},
        {"range": "< 50 (Critical)", "count": sum(1 for i in inspections if i.safety_score < 50)}
    ]

    # 8. Site Comparison
    sites = db.query(Site).all()
    site_comparison = []
    for s in sites:
        s_ins = [i for i in inspections if i.site_id == s.id]
        if s_ins:
            site_viols = [v for v in violations if v.site_id == s.id]
            site_comparison.append({
                "site_id": s.id,
                "site_name": s.name,
                "inspections": len(s_ins),
                "avg_score": round(sum(i.safety_score for i in s_ins) / len(s_ins), 1),
                "violations": len(site_viols),
                "resolved": sum(1 for v in site_viols if v.status == "Resolved"),
                "compliance_percentage": round((sum(i.safety_score for i in s_ins) / len(s_ins)), 1)
            })

    return {
        "timeline_trend": timeline_trend,
        "status_distribution": status_distribution,
        "category_compliance": category_compliance,
        "violation_breakdown": violation_breakdown,
        "severity_distribution": severity_distribution,
        "corrective_action_tracking": corrective_action_tracking,
        "score_bins": score_bins,
        "site_comparison": site_comparison
    }


@router.get("/drilldown")
def get_analytics_drilldown(
    metric: str = Query(..., description="Metric key or category clicked in chart"),
    site_id: Optional[int] = None,
    days: Optional[int] = None,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Returns exact underlying records and supporting evidence for a clicked KPI card or chart slice.
    """
    ins_query = db.query(Inspection)
    viol_query = db.query(Violation)

    if current_user.role == "supervisor" and current_user.assigned_site_id:
        ins_query = ins_query.filter(Inspection.site_id == current_user.assigned_site_id)
        viol_query = viol_query.filter(Violation.site_id == current_user.assigned_site_id)
    elif site_id:
        ins_query = ins_query.filter(Inspection.site_id == site_id)
        viol_query = viol_query.filter(Violation.site_id == site_id)

    if days:
        since_date = datetime.utcnow() - timedelta(days=days)
        ins_query = ins_query.filter(Inspection.upload_timestamp >= since_date)
        viol_query = viol_query.filter(Violation.created_at >= since_date)

    m = metric.lower().strip()
    return_type = "violations"

    if m in ["pass", "fail", "review"]:
        inspections = ins_query.filter(Inspection.status == m.upper()).order_by(Inspection.upload_timestamp.desc()).limit(limit).all()
        return_type = "inspections"
    elif m in ["total_inspections", "inspections"]:
        inspections = ins_query.order_by(Inspection.upload_timestamp.desc()).limit(limit).all()
        return_type = "inspections"
    elif m in ["high_risk", "critical", "high"]:
        if m == "critical":
            violations = viol_query.filter(Violation.severity == "critical")
        elif m == "high":
            violations = viol_query.filter(Violation.severity == "high")
        else:
            violations = viol_query.filter(Violation.severity.in_(["critical", "high"]))
        violations = violations.order_by(Violation.created_at.desc()).limit(limit).all()
    elif m in ["pending", "pending_actions", "open"]:
        violations = viol_query.filter(Violation.status.in_(["Open", "Under Review"])).order_by(Violation.created_at.desc()).limit(limit).all()
    elif m in ["resolved", "resolved_actions"]:
        violations = viol_query.filter(Violation.status == "Resolved").order_by(Violation.created_at.desc()).limit(limit).all()
    elif "helmet" in m:
        violations = viol_query.filter(Violation.violation_type.ilike("%helmet%")).order_by(Violation.created_at.desc()).limit(limit).all()
    elif "vest" in m:
        violations = viol_query.filter(Violation.violation_type.ilike("%vest%")).order_by(Violation.created_at.desc()).limit(limit).all()
    elif "boot" in m or "footwear" in m:
        violations = viol_query.filter(Violation.violation_type.ilike("%boot%")).order_by(Violation.created_at.desc()).limit(limit).all()
    else:
        # Default to all matching violations
        violations = viol_query.order_by(Violation.created_at.desc()).limit(limit).all()

    if return_type == "inspections":
        sites = {s.id: s.name for s in db.query(Site).all()}
        data = [
            {
                "id": i.id,
                "site_name": sites.get(i.site_id, "Site"),
                "status": i.status,
                "safety_score": i.safety_score,
                "workers_detected": i.workers_detected,
                "violations_count": len(i.violations) if i.violations else 0,
                "media_type": i.media_type,
                "original_filename": i.original_filename,
                "annotated_media_path": i.annotated_media_path,
                "upload_timestamp": i.upload_timestamp.isoformat()
            }
            for i in inspections
        ]
        return {"return_type": "inspections", "records": data, "count": len(data), "metric": metric}
    else:
        sites = {s.id: s.name for s in db.query(Site).all()}
        data = [
            {
                "id": v.id,
                "inspection_id": v.inspection_id,
                "worker_label": v.worker_label,
                "violation_type": v.violation_type,
                "severity": v.severity,
                "status": v.status,
                "confidence": v.confidence,
                "site_name": sites.get(v.site_id, "Site"),
                "review_notes": v.review_notes,
                "policy_metadata": v.policy_metadata,
                "created_at": v.created_at.isoformat()
            }
            for v in violations
        ]
        return {"return_type": "violations", "records": data, "count": len(data), "metric": metric}


@router.get("/ai-insights")
def get_ai_analytical_insights(
    site_id: Optional[int] = None,
    days: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Computes rigorous data-driven analytical insights, compliance trajectories, and AI-grounded executive summaries.
    """
    ins_query = db.query(Inspection)
    viol_query = db.query(Violation)

    if current_user.role == "supervisor" and current_user.assigned_site_id:
        ins_query = ins_query.filter(Inspection.site_id == current_user.assigned_site_id)
        viol_query = viol_query.filter(Violation.site_id == current_user.assigned_site_id)
    elif site_id:
        ins_query = ins_query.filter(Inspection.site_id == site_id)
        viol_query = viol_query.filter(Violation.site_id == site_id)

    since_date = datetime.utcnow() - timedelta(days=days)
    inspections = ins_query.filter(Inspection.upload_timestamp >= since_date).order_by(Inspection.upload_timestamp.asc()).all()
    violations = viol_query.filter(Violation.created_at >= since_date).all()

    if not inspections and not violations:
        return {
            "has_data": False,
            "message": "Insufficient historical inspection records for the selected date range. Upload images or run inspections to generate insights."
        }

    total_ins = len(inspections) or 1
    total_viols = len(violations) or 1

    # 1. Frequently Occurring Violations
    type_counts: Dict[str, int] = {}
    for v in violations:
        type_counts[v.violation_type] = type_counts.get(v.violation_type, 0) + 1

    frequent_list = [
        {
            "category": k.replace("_", " ").title(),
            "count": v,
            "percentage": round((v / total_viols) * 100, 1)
        }
        for k, v in sorted(type_counts.items(), key=lambda x: x[1], reverse=True)
    ]
    top_viol = frequent_list[0] if frequent_list else {"category": "None", "percentage": 0.0, "count": 0}

    # 2. Lowest Compliance Workzone
    sites = db.query(Site).all()
    zone_stats = []
    for s in sites:
        s_ins = [i for i in inspections if i.site_id == s.id]
        if s_ins:
            avg_sc = sum(i.safety_score for i in s_ins) / len(s_ins)
            zone_stats.append({"site_name": s.name, "score": avg_sc, "ins_count": len(s_ins)})
    lowest_zone = min(zone_stats, key=lambda x: x["score"]) if zone_stats else None

    # 3. Compliance Trajectory: split into two halves of time window
    halfway_date = since_date + timedelta(days=days // 2)
    first_half = [i.safety_score for i in inspections if i.upload_timestamp < halfway_date]
    second_half = [i.safety_score for i in inspections if i.upload_timestamp >= halfway_date]

    first_avg = (sum(first_half) / len(first_half)) if first_half else 85.0
    second_avg = (sum(second_half) / len(second_half)) if second_half else first_avg
    score_delta = round(second_avg - first_avg, 1)
    trajectory = "improving" if score_delta > 1.0 else ("declining" if score_delta < -1.0 else "stable")

    # 4. Corrective Action Rate
    resolved_count = sum(1 for v in violations if v.status == "Resolved")
    resolution_rate = round((resolved_count / total_viols) * 100, 1)

    # 5. Critical Unresolved Violations
    critical_unresolved = [
        {
            "id": v.id,
            "worker_label": v.worker_label,
            "violation_type": v.violation_type.replace("_", " ").title(),
            "severity": v.severity,
            "created_at": v.created_at.strftime("%Y-%m-%d %H:%M")
        }
        for v in violations if v.severity in ["critical", "high"] and v.status == "Open"
    ][:5]

    # 6. Dynamic AI Grounded Narrative Summary
    narrative = (
        f"{top_viol['category']} accounted for the highest proportion ({top_viol['percentage']}%, {top_viol['count']} infractions) "
        f"of recorded PPE deficiencies during the last {days} days. "
        f"Overall workplace compliance is currently {trajectory} ({'+' if score_delta > 0 else ''}{score_delta}% change period-over-period). "
    )
    if lowest_zone:
        narrative += f"The lowest compliance was observed at {lowest_zone['site_name']} with an average safety index of {lowest_zone['score']:.1f}%. "
    narrative += f"Supervisors have successfully resolved {resolution_rate}% of flagged non-compliance items ({resolved_count} of {total_viols})."

    return {
        "has_data": True,
        "frequent_violations": frequent_list,
        "top_violation": top_viol,
        "lowest_compliance_zone": lowest_zone,
        "compliance_trajectory": {
            "status": trajectory,
            "score_delta": score_delta,
            "first_half_avg": round(first_avg, 1),
            "second_half_avg": round(second_avg, 1)
        },
        "resolution_rate": resolution_rate,
        "critical_unresolved_count": len(critical_unresolved),
        "critical_unresolved_sample": critical_unresolved,
        "narrative_summary": narrative
    }
