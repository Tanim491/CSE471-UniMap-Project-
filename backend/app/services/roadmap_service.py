from datetime import date, datetime, timedelta, timezone
from sqlalchemy.orm import Session
from app.models import (
    Alert,
    Program,
    RoadmapTask,
    StudentShortlist,
    University,
    User,
)
from app.services.email_service import send_deadline_reminder_email

# Offset days working backward from a program's application deadline.
# Easy to adjust for policy or live modification tests.
ROADMAP_TASK_TEMPLATES = [
    {
        "task_type": "language_test",
        "title": "Language Test (IELTS / TOEFL)",
        "description": "Register, take your language test, and confirm official score reporting.",
        "offset_days": 90,
    },
    {
        "task_type": "sop_draft",
        "title": "Statement of Purpose (SOP) Draft",
        "description": "Draft, revise, and tailor your SOP to the program requirements and faculty.",
        "offset_days": 60,
    },
    {
        "task_type": "recommendation_letters",
        "title": "Recommendation Letters",
        "description": "Confirm recommenders and collect academic or professional reference letters.",
        "offset_days": 45,
    },
    {
        "task_type": "documents",
        "title": "Application Documents Package",
        "description": "Verify transcripts, degree certificates, CV, passport copy, and forms.",
        "offset_days": 21,
    },
    {
        "task_type": "visa",
        "title": "Visa Preparation & Proof of Funds",
        "description": "Review destination visa checklist and prepare proof-of-funds documents.",
        "offset_days": 10,
    },
]


def parse_deadline(deadline_str: str | None) -> date | None:
    """Parse YYYY-MM-DD deadline string; return None if missing or unparseable."""
    if not deadline_str:
        return None
    try:
        return date.fromisoformat(deadline_str.strip())
    except ValueError:
        return None


def calculate_due_date(deadline_date: date | None, offset_days: int) -> str | None:
    """Calculate YYYY-MM-DD due date working backward from the program deadline."""
    if deadline_date is None:
        return None
    return (deadline_date - timedelta(days=offset_days)).isoformat()


def generate_roadmap_for_shortlist(
    db: Session,
    shortlist: StudentShortlist,
    program: Program,
) -> list[RoadmapTask]:
    """
    Create the standard backward-scheduled roadmap tasks for a shortlist entry
    if it does not already have generated tasks.
    """
    existing = (
        db.query(RoadmapTask)
        .filter(RoadmapTask.shortlist_id == shortlist.id)
        .all()
    )
    if existing:
        return existing

    deadline_date = parse_deadline(program.deadline)
    created: list[RoadmapTask] = []
    for tpl in ROADMAP_TASK_TEMPLATES:
        desc = tpl["description"]
        if tpl["task_type"] == "documents" and program.requirements:
            desc = f"{desc} Program notes: {program.requirements}"
        task = RoadmapTask(
            shortlist_id=shortlist.id,
            task_type=tpl["task_type"],
            title=tpl["title"],
            description=desc,
            due_date=calculate_due_date(deadline_date, tpl["offset_days"]),
            offset_days=tpl["offset_days"],
            is_completed=False,
            is_custom=False,
        )
        db.add(task)
        created.append(task)

    db.flush()
    return created


def recalculate_roadmap_for_program(
    db: Session,
    program: Program,
    new_deadline: str | None,
) -> int:
    """
    Recalculate due dates of all system-generated roadmap tasks when an admin
    changes a program deadline, and reset deadline reminder flags.
    Returns the number of shortlisted students whose roadmaps were updated.
    """
    shortlists = (
        db.query(StudentShortlist)
        .filter(StudentShortlist.program_id == program.id)
        .all()
    )
    if not shortlists:
        return 0

    deadline_date = parse_deadline(new_deadline)
    updated_shortlists = 0

    for shortlist in shortlists:
        shortlist.reminder_14d_sent = False
        shortlist.reminder_3d_sent = False

        tasks = generate_roadmap_for_shortlist(db, shortlist, program)
        for task in tasks:
            if not task.is_custom:
                task.due_date = calculate_due_date(deadline_date, task.offset_days)
        updated_shortlists += 1

    db.flush()
    return updated_shortlists


def check_and_send_deadline_reminders(
    db: Session,
    reference_date: date | None = None,
    student_id: int | None = None,
) -> dict:
    """
    Send 14-day and 3-day Brevo reminders + in-app Alerts for upcoming deadlines.
    Tracks sent flags per shortlist so reminders are never duplicated.
    """
    today = reference_date or date.today()
    query = (
        db.query(StudentShortlist, Program, University, User)
        .join(Program, StudentShortlist.program_id == Program.id)
        .join(University, Program.university_id == University.id)
        .join(User, StudentShortlist.student_id == User.id)
        .filter(User.role == "student")
    )
    if student_id is not None:
        query = query.filter(StudentShortlist.student_id == student_id)

    sent_14d = 0
    sent_3d = 0

    for shortlist, program, university, student in query.all():
        deadline_date = parse_deadline(program.deadline)
        if deadline_date is None:
            continue

        days_left = (deadline_date - today).days
        if days_left < 0:
            continue

        if 3 < days_left <= 14 and not shortlist.reminder_14d_sent:
            title = f"14-Day Deadline Reminder: {program.name}"
            message = (
                f"{program.name} at {university.name} is due on {program.deadline} "
                f"({days_left} day(s) remaining). Review your roadmap tasks."
            )
            db.add(
                Alert(
                    user_id=student.id,
                    title=title,
                    message=message,
                    entity_type="program",
                    entity_id=program.id,
                )
            )
            send_deadline_reminder_email(
                student.email,
                student.name,
                program.name,
                university.name,
                program.deadline,
                days_left,
                window_days=14,
            )
            shortlist.reminder_14d_sent = True
            sent_14d += 1

        elif 0 <= days_left <= 3 and not shortlist.reminder_3d_sent:
            title = f"3-Day Urgent Deadline Reminder: {program.name}"
            message = (
                f"Final stretch! {program.name} at {university.name} is due on "
                f"{program.deadline} ({days_left} day(s) remaining)."
            )
            db.add(
                Alert(
                    user_id=student.id,
                    title=title,
                    message=message,
                    entity_type="program",
                    entity_id=program.id,
                )
            )
            send_deadline_reminder_email(
                student.email,
                student.name,
                program.name,
                university.name,
                program.deadline,
                days_left,
                window_days=3,
            )
            shortlist.reminder_3d_sent = True
            sent_3d += 1

    db.commit()
    return {
        "checked_date": today.isoformat(),
        "sent_14d": sent_14d,
        "sent_3d": sent_3d,
        "total_sent": sent_14d + sent_3d,
    }


def _escape_ics_text(value: str) -> str:
    return (
        value.replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
    )


def generate_roadmap_ics(items: list[dict], student_name: str) -> str:
    """
    Build an RFC 5545 iCalendar (.ics) document containing all dated roadmap
    tasks and program deadlines for the student's shortlisted programs.
    """
    dtstamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Unimap//Application Roadmap//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{_escape_ics_text(f'{student_name} - Unimap Application Roadmap')}",
    ]

    for entry in items:
        program_name = entry["program_name"]
        university_name = entry["university_name"]
        deadline_str = entry.get("deadline")

        for task in entry.get("tasks", []):
            due_date = parse_deadline(task.get("due_date"))
            if due_date is None:
                continue
            start_str = due_date.strftime("%Y%m%d")
            end_str = (due_date + timedelta(days=1)).strftime("%Y%m%d")
            status_prefix = "[DONE] " if task.get("is_completed") else ""
            summary = f"{status_prefix}{task['title']} — {program_name}"
            desc = (
                f"University: {university_name}\n"
                f"Program: {program_name}\n"
                f"Task: {task.get('description') or ''}"
            )
            lines.extend(
                [
                    "BEGIN:VEVENT",
                    f"UID:unimap-task-{task['id']}@unimap.edu",
                    f"DTSTAMP:{dtstamp}",
                    f"DTSTART;VALUE=DATE:{start_str}",
                    f"DTEND;VALUE=DATE:{end_str}",
                    f"SUMMARY:{_escape_ics_text(summary)}",
                    f"DESCRIPTION:{_escape_ics_text(desc)}",
                    "END:VEVENT",
                ]
            )

        deadline_date = parse_deadline(deadline_str)
        if deadline_date is not None:
            start_str = deadline_date.strftime("%Y%m%d")
            end_str = (deadline_date + timedelta(days=1)).strftime("%Y%m%d")
            status_label = entry.get("status", "interested")
            deadline_desc = (
                f"Application deadline for {program_name} at {university_name}. "
                f"Status: {status_label}"
            )
            lines.extend(
                [
                    "BEGIN:VEVENT",
                    f"UID:unimap-deadline-{entry['shortlist_id']}@unimap.edu",
                    f"DTSTAMP:{dtstamp}",
                    f"DTSTART;VALUE=DATE:{start_str}",
                    f"DTEND;VALUE=DATE:{end_str}",
                    f"SUMMARY:{_escape_ics_text(f'DEADLINE: {program_name} ({university_name})')}",
                    f"DESCRIPTION:{_escape_ics_text(deadline_desc)}",
                    "END:VEVENT",
                ]
            )

    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"
