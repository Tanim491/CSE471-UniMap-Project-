import httpx
from app.config import settings


def send_email(to_email: str, subject: str, html_content: str) -> bool:
    """Send email via Brevo API if configured, otherwise log to console for local dev."""
    if not settings.BREVO_API_KEY:
        print("=" * 60)
        print(f"[DEV EMAIL STUB] To: {to_email}")
        print(f"Subject: {subject}")
        print(f"Body: {html_content}")
        print("=" * 60)
        return True

    url = "https://api.brevo.com/v3/smtp/email"
    headers = {
        "api-key": settings.BREVO_API_KEY,
        "Content-Type": "application/json",
    }
    payload = {
        "sender": {"name": settings.BREVO_SENDER_NAME, "email": settings.BREVO_SENDER_EMAIL},
        "to": [{"email": to_email}],
        "subject": subject,
        "htmlContent": html_content,
    }
    try:
        resp = httpx.post(url, json=payload, headers=headers, timeout=10.0)
        return resp.status_code in (200, 201, 202)
    except Exception as exc:
        print(f"[EMAIL ERROR] Failed to send email to {to_email}: {exc}")
        return False


def send_verification_email(to_email: str, name: str, verification_link: str) -> None:
    html = (
        f"<p>Hi {name},</p>"
        f"<p>Welcome to <b>Unimap</b>! Please verify your email address by clicking the link below:</p>"
        f"<p><a href='{verification_link}'>{verification_link}</a></p>"
        f"<p>This link expires in 24 hours.</p>"
    )
    send_email(to_email, "Verify your Unimap account", html)


def send_mentor_decision_email(to_email: str, name: str, decision: str, note: str | None = None) -> None:
    status_text = "approved! You can now log in to your Mentor Dashboard." if decision == "approved" else "not approved at this time."
    note_html = f"<p><b>Admin Note:</b> {note}</p>" if note else ""
    html = f"<p>Hi {name},</p><p>Your Unimap Mentor application has been <b>{decision}</b>: {status_text}</p>{note_html}"
    send_email(to_email, f"Unimap Mentor Application {decision.title()}", html)


def send_student_alert_email(to_email: str, name: str, title: str, message: str) -> None:
    html = f"<p>Hi {name},</p><p><b>{title}</b></p><p>{message}</p><p>Log in to Unimap to review your roadmap.</p>"
    send_email(to_email, f"[Unimap Alert] {title}", html)


def send_deadline_reminder_email(
    to_email: str,
    name: str,
    program_name: str,
    university_name: str,
    deadline: str,
    days_left: int,
    window_days: int,
) -> bool:
    urgency = "Urgent: 3-Day" if window_days <= 3 else "14-Day"
    html = (
        f"<p>Hi {name},</p>"
        f"<p>This is your <b>{urgency} deadline reminder</b> for <b>{program_name}</b> "
        f"({university_name}).</p>"
        f"<p><b>Application Deadline:</b> {deadline} ({days_left} day(s) remaining)</p>"
        f"<p>Log in to Unimap to review your remaining roadmap tasks and export your calendar.</p>"
    )
    return send_email(
        to_email,
        f"[Unimap Reminder] {program_name} deadline in {days_left} day(s)",
        html,
    )
def send_mentorship_notification_email(
    to_email: str,
    recipient_name: str,
    subject: str,
    headline: str,
    details: str,
    meeting_link: str | None = None,
) -> None:
    link_html = f"<p><b>Meeting Link:</b> <a href='{meeting_link}'>{meeting_link}</a></p>" if meeting_link else ""
    html = (
        f"<p>Hi {recipient_name},</p>"
        f"<p><b>{headline}</b></p>"
        f"<p>{details}</p>"
        f"{link_html}"
        f"<p>Log in to Unimap to manage your mentorship session or download the .ics calendar invite.</p>"
    )
    send_email(to_email, f"[Unimap Mentorship] {subject}", html)


def send_partner_decision_email(to_email: str, business_name: str, decision: str, note: str | None = None) -> None:
    note_html = f"<p><b>Admin Note:</b> {note}</p>" if note else ""
    html = (
        f"<p>Hello {business_name},</p>"
        f"<p>Your Unimap Partner Agency verification status has been updated to <b>{decision}</b>.</p>"
        f"{note_html}"
        f"<p>Log in to your Partner Dashboard to manage your profile and services.</p>"
    )
    send_email(to_email, f"Unimap Partner Verification: {decision.title()}", html)


def send_partner_inquiry_email(to_email: str, recipient_name: str, subject: str, body: str) -> None:
    html = (
        f"<p>Hi {recipient_name},</p>"
        f"<p>{body}</p>"
        f"<p>Log in to Unimap to reply and track your inquiry status.</p>"
    )
    send_email(to_email, f"[Unimap Marketplace] {subject}", html)
