from sqlalchemy.orm import Session
from app.models import (
    ChangeLog, Alert, User, StudentShortlist, Program, University
)
from app.services.email_service import send_student_alert_email

TRACKED_ALERT_FIELDS = {
    "program": {"deadline", "tuition_fee", "application_fee", "requirements"},
    "scholarship": {"deadline", "amount", "eligibility_criteria"},
    "visa_rule": {"required_documents", "part_time_work_rules", "post_study_work_rules", "processing_time"},
    "proof_of_funds": {
        "min_funds_amount",
        "holding_period_months",
        "blocked_account_required",
        "accepted_sponsors",
        "loan_accepted",
        "depreciation_buffer_percent",
    },
}


def log_and_alert_changes(
    db: Session,
    *,
    entity_type: str,
    entity_id: int,
    changes: dict[str, tuple[object, object]],
    admin_id: int,
    country_id: int | None = None,
    entity_label: str = "",
) -> int:
    """
    Records every tracked field change in `change_logs` and creates `alerts`
    (+ Brevo email hook) for affected students. Returns number of alerts created.
    """
    tracked = TRACKED_ALERT_FIELDS.get(entity_type, set())
    significant_changes: list[str] = []

    for field, (old_val, new_val) in changes.items():
        if str(old_val) == str(new_val):
            continue
        if tracked and field not in tracked:
            continue

        db.add(
            ChangeLog(
                entity_type=entity_type,
                entity_id=entity_id,
                field_changed=field,
                old_value=None if old_val is None else str(old_val),
                new_value=None if new_val is None else str(new_val),
                changed_by_admin_id=admin_id,
            )
        )
        significant_changes.append(f"{field}: '{old_val}' -> '{new_val}'")

    if not significant_changes:
        return 0

    affected_students = _find_affected_students(db, entity_type, entity_id, country_id)
    title = f"Update to {entity_label or entity_type.replace('_', ' ').title()}"
    message = "Admin updated critical admission/visa details: " + "; ".join(significant_changes)
    if (
        entity_type == "program"
        and "deadline" in changes
        and str(changes["deadline"][0]) != str(changes["deadline"][1])
    ):
        message += " Your personalized application roadmap dates have been automatically adjusted."

    alerts_created = 0
    for student in affected_students:
        db.add(
            Alert(
                user_id=student.id,
                title=title,
                message=message,
                entity_type=entity_type,
                entity_id=entity_id,
            )
        )
        send_student_alert_email(student.email, student.name, title, message)
        alerts_created += 1

    return alerts_created


def alert_policy_change_published(
    db: Session,
    *,
    policy_id: int,
    country_id: int,
    title: str,
    summary: str,
    admin_id: int,
) -> int:
    db.add(
        ChangeLog(
            entity_type="policy_change",
            entity_id=policy_id,
            field_changed="status",
            old_value="pending",
            new_value="published",
            changed_by_admin_id=admin_id,
        )
    )
    affected_students = _find_affected_students(db, "policy_change", policy_id, country_id)
    alert_title = f"Policy Shift Alert: {title}"
    alerts_created = 0
    for student in affected_students:
        db.add(
            Alert(
                user_id=student.id,
                title=alert_title,
                message=summary,
                entity_type="policy_change",
                entity_id=policy_id,
            )
        )
        send_student_alert_email(student.email, student.name, alert_title, summary)
        alerts_created += 1
    return alerts_created


def _find_affected_students(
    db: Session, entity_type: str, entity_id: int, country_id: int | None
) -> list[User]:
    if entity_type == "program":
        rows = (
            db.query(User)
            .join(StudentShortlist, StudentShortlist.student_id == User.id)
            .filter(StudentShortlist.program_id == entity_id, User.role == "student")
            .all()
        )
        return rows

    if country_id is not None:
        rows = (
            db.query(User)
            .join(StudentShortlist, StudentShortlist.student_id == User.id)
            .join(Program, Program.id == StudentShortlist.program_id)
            .join(University, University.id == Program.university_id)
            .filter(University.country_id == country_id, User.role == "student")
            .distinct()
            .all()
        )
        if rows:
            return rows

    # Fallback: if no student has shortlisted in that country yet, notify verified students for country-wide policy shifts
    if entity_type == "policy_change":
        return db.query(User).filter(User.role == "student", User.is_verified.is_(True)).all()
    return []
