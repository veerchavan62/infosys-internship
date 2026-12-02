from typing import Dict, List, Any, Optional

def calculate_safety_metrics(
    workers: List[Dict[str, Any]],
    settings: Any = None
) -> Dict[str, Any]:
    """
    Calculates PPE compliance and safety scores for a set of detected workers.
    
    workers list items format:
    {
        "worker_id": int,
        "bbox": [x1, y1, x2, y2],
        "helmet": bool or None (None if occluded/out of frame),
        "vest": bool or None,
        "boots": bool or None,
        "helmet_conf": float,
        "vest_conf": float,
        "boots_conf": float,
    }
    """
    pass_threshold = getattr(settings, "pass_threshold", 90.0) if settings else 90.0
    w_helmet = getattr(settings, "helmet_weight", 0.40) if settings else 0.40
    w_vest = getattr(settings, "vest_weight", 0.35) if settings else 0.35
    w_boots = getattr(settings, "boots_weight", 0.25) if settings else 0.25
    crit_helmet = getattr(settings, "critical_fail_on_missing_helmet", True) if settings else True
    crit_vest = getattr(settings, "critical_fail_on_missing_vest", True) if settings else True
    crit_boots = getattr(settings, "critical_fail_on_missing_boots", False) if settings else False

    total_workers = len(workers)
    if total_workers == 0:
        return {
            "safety_score": 100.0,
            "status": "PASS",
            "tier": "Excellent",
            "helmet_compliance": 100.0,
            "vest_compliance": 100.0,
            "boots_compliance": 100.0,
            "compliant_workers": 0,
            "violators_count": 0,
            "violations": [],
            "reasons": ["No personnel detected in the active frame."],
            "unknown_categories": []
        }

    # Track assessments per category
    helmet_assessed, helmet_compliant = 0, 0
    vest_assessed, vest_compliant = 0, 0
    boots_assessed, boots_compliant = 0, 0

    violations = []
    compliant_workers_count = 0
    has_critical_violation = False

    for w in workers:
        wid = w.get("worker_id", 1)
        w_label = f"Worker #{wid}"
        worker_violations = []

        # Helmet check
        h_val = w.get("helmet")
        if h_val is not None:
            helmet_assessed += 1
            if h_val:
                helmet_compliant += 1
            else:
                sev = "critical" if crit_helmet else "high"
                if sev == "critical":
                    has_critical_violation = True
                worker_violations.append({
                    "worker_label": w_label,
                    "violation_type": "missing_helmet",
                    "severity": sev,
                    "confidence": w.get("helmet_conf", 0.92),
                    "description": f"{w_label} is missing a required safety helmet/hard hat."
                })

        # Vest check
        v_val = w.get("vest")
        if v_val is not None:
            vest_assessed += 1
            if v_val:
                vest_compliant += 1
            else:
                sev = "critical" if crit_vest else "high"
                if sev == "critical":
                    has_critical_violation = True
                worker_violations.append({
                    "worker_label": w_label,
                    "violation_type": "missing_vest",
                    "severity": sev,
                    "confidence": w.get("vest_conf", 0.89),
                    "description": f"{w_label} is not wearing a high-visibility safety vest."
                })

        # Boots check
        b_val = w.get("boots")
        if b_val is not None:
            boots_assessed += 1
            if b_val:
                boots_compliant += 1
            else:
                sev = "critical" if crit_boots else "medium"
                if sev == "critical":
                    has_critical_violation = True
                worker_violations.append({
                    "worker_label": w_label,
                    "violation_type": "missing_boots",
                    "severity": sev,
                    "confidence": w.get("boots_conf", 0.85),
                    "description": f"{w_label} is wearing non-compliant footwear instead of certified safety boots."
                })

        # Gloves check
        g_val = w.get("gloves")
        if g_val is not None and not g_val:
            worker_violations.append({
                "worker_label": w_label,
                "violation_type": "missing_gloves",
                "severity": "medium",
                "confidence": w.get("gloves_conf", 0.90),
                "description": f"{w_label} is handling active materials without certified protective safety gloves."
            })

        # Goggles check
        eye_val = w.get("goggles")
        if eye_val is not None and not eye_val:
            worker_violations.append({
                "worker_label": w_label,
                "violation_type": "missing_goggles",
                "severity": "high",
                "confidence": w.get("goggles_conf", 0.90),
                "description": f"{w_label} is in an operational hazard zone without ANSI Z87.1 approved eye protection."
            })

        if len(worker_violations) == 0:
            compliant_workers_count += 1
        else:
            if len(worker_violations) > 1:
                # Add compound note
                worker_violations.append({
                    "worker_label": w_label,
                    "violation_type": "multiple_violations",
                    "severity": "critical" if any(v["severity"] == "critical" for v in worker_violations) else "high",
                    "confidence": round(sum(v["confidence"] for v in worker_violations) / len(worker_violations), 2),
                    "description": f"{w_label} has multiple safety non-compliances ({len(worker_violations)} infractions)."
                })
            violations.extend(worker_violations)

    # Calculate compliance % per category
    helmet_comp_pct = (helmet_compliant / helmet_assessed * 100.0) if helmet_assessed > 0 else None
    vest_comp_pct = (vest_compliant / vest_assessed * 100.0) if vest_assessed > 0 else None
    boots_comp_pct = (boots_compliant / boots_assessed * 100.0) if boots_assessed > 0 else None

    # Weighted safety score calculation
    weighted_sum = 0.0
    active_weight_total = 0.0
    unknown_cats = []

    if helmet_comp_pct is not None:
        weighted_sum += helmet_comp_pct * w_helmet
        active_weight_total += w_helmet
    else:
        unknown_cats.append("helmet")

    if vest_comp_pct is not None:
        weighted_sum += vest_comp_pct * w_vest
        active_weight_total += w_vest
    else:
        unknown_cats.append("vest")

    if boots_comp_pct is not None:
        weighted_sum += boots_comp_pct * w_boots
        active_weight_total += w_boots
    else:
        unknown_cats.append("boots")

    if active_weight_total > 0:
        raw_score = round(weighted_sum / active_weight_total, 1)
    else:
        raw_score = 100.0

    # Determine status & reasons
    reasons = []
    status = "PASS"

    if has_critical_violation:
        status = "FAIL"
        reasons.append("Critical PPE violation detected on site (mandatory safety equipment missing).")

    if raw_score < pass_threshold:
        status = "FAIL"
        reasons.append(f"Overall safety score ({raw_score}%) fell below minimum pass threshold ({pass_threshold}%).")

    if status == "PASS" and len(violations) > 0:
        reasons.append("Non-critical infractions detected; inspection passed threshold but requires supervisor attention.")
    elif status == "PASS":
        reasons.append("All detected workers are fully compliant with mandatory safety regulations.")

    # Status tier
    if raw_score >= 90.0:
        tier = "Excellent"
    elif raw_score >= 75.0:
        tier = "Good"
    elif raw_score >= 50.0:
        tier = "Needs Improvement"
    else:
        tier = "Critical"

    violators_count = total_workers - compliant_workers_count

    return {
        "safety_score": raw_score,
        "status": status,
        "tier": tier,
        "helmet_compliance": round(helmet_comp_pct, 1) if helmet_comp_pct is not None else 100.0,
        "vest_compliance": round(vest_comp_pct, 1) if vest_comp_pct is not None else 100.0,
        "boots_compliance": round(boots_comp_pct, 1) if boots_comp_pct is not None else 100.0,
        "compliant_workers": compliant_workers_count,
        "violators_count": violators_count,
        "violations": violations,
        "reasons": reasons,
        "unknown_categories": unknown_cats,
    }
