import io
import os
import re
import uuid
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import httpx
import jwt
import numpy as np
from fastapi import HTTPException
from PIL import Image, ImageStat
from pypdf import PdfReader
from rapidocr_onnxruntime import RapidOCR
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Program, ProgramDocumentRule, University, User, VaultDocument

ALLOWED_EXTENSIONS = {"pdf", "png", "jpg", "jpeg"}
MAX_VAULT_FILE_BYTES = 10 * 1024 * 1024  # 10 MB

TEST_VALIDITY_DAYS = {
    "IELTS": 730,
    "TOEFL": 730,
    "PTE": 730,
    "DUOLINGO": 730,
    "GRE": 1825,
    "GMAT": 1825,
    "SAT": 1825,
}

DOC_CATEGORY_KEYWORDS = {
    "transcript": {
        "min_hits": 2,
        "anchors": {"transcript", "gpa", "cgpa", "marksheet", "academic record"},
        "keywords": {
            "transcript", "gpa", "cgpa", "grade", "grades", "credit", "credits",
            "semester", "marksheet", "registrar", "academic record", "course", "degree",
        },
    },
    "test_score": {
        "min_hits": 2,
        "anchors": {"ielts", "toefl", "gre", "gmat", "sat", "pte", "duolingo"},
        "keywords": {
            "ielts", "toefl", "gre", "gmat", "sat", "pte", "duolingo", "band",
            "listening", "reading", "writing", "speaking", "score", "trf",
            "verbal", "quantitative", "test report", "examinee",
        },
    },
    "passport": {
        "min_hits": 2,
        "anchors": {"passport"},
        "keywords": {
            "passport", "nationality", "surname", "given name", "date of birth",
            "date of expiry", "date of issue", "issuing", "republic", "citizen", "mrz",
        },
    },
    "sop": {
        "min_hits": 3,
        "anchors": {"statement of purpose", "research interest", "career goal", "applying", "motivation"},
        "keywords": {
            "statement of purpose", "motivation", "research", "interest", "program",
            "university", "career", "goal", "goals", "background", "degree",
            "applicant", "master", "phd", "bachelor", "academic", "applying",
        },
    },
    "cv": {
        "min_hits": 3,
        "anchors": {"curriculum vitae", "resume", "education", "work experience"},
        "keywords": {
            "education", "experience", "skills", "projects", "work", "internship",
            "curriculum vitae", "resume", "email", "phone", "publications", "awards",
        },
    },
    "recommendation_letter": {
        "min_hits": 2,
        "anchors": {"recommend", "recommendation", "reference"},
        "keywords": {
            "recommend", "recommendation", "applicant", "student", "academic",
            "professor", "reference", "sincerely", "letter", "performance",
        },
    },
}

TEST_TYPE_KEYWORDS = {
    "IELTS": {"ielts", "trf", "test report form", "overall band"},
    "TOEFL": {"toefl", "ets", "ibt"},
    "PTE": {"pte", "pearson"},
    "DUOLINGO": {"duolingo", "det"},
    "GRE": {"gre", "ets", "verbal reasoning", "quantitative reasoning"},
    "GMAT": {"gmat", "gmac"},
    "SAT": {"sat", "college board"},
}

_UNRELATED_FILENAME_RE = re.compile(
    r"(^|[^a-z0-9])(lec|lecture|slides?|syllabus|homework|assignment|quiz|exam)([^a-z0-9]|$)",
    re.IGNORECASE,
)
_UNRELATED_TEXT_TERMS = {
    "lecture", "slide", "slides", "syllabus", "homework", "quiz",
    "sociology", "chapter 1", "chapter 2", "learning objectives",
}

# Sensible admin-maintained defaults seeded automatically if a program has no custom rules yet.
# No page count/size limits: any number of pages and any page dimensions are accepted.
DEFAULT_PROGRAM_DOCUMENT_RULES = [
    {
        "doc_type": "transcript",
        "title": "Official Academic Transcript",
        "is_required": True,
        "allowed_format": "pdf",
        "max_size_mb": 5.0,
        "max_pages": None,
        "naming_pattern": "{student}_Transcript",
    },
    {
        "doc_type": "test_score",
        "title": "Language / Admission Test Score",
        "is_required": True,
        "allowed_format": "pdf",
        "max_size_mb": 3.0,
        "max_pages": None,
        "naming_pattern": "{student}_TestScore",
    },
    {
        "doc_type": "passport",
        "title": "Passport Bio Page Copy",
        "is_required": True,
        "allowed_format": "pdf",
        "max_size_mb": 3.0,
        "max_pages": None,
        "naming_pattern": "{student}_Passport",
    },
    {
        "doc_type": "sop",
        "title": "Statement of Purpose (SOP)",
        "is_required": True,
        "allowed_format": "pdf",
        "max_size_mb": 2.0,
        "max_pages": None,
        "naming_pattern": "{student}_SOP",
    },
    {
        "doc_type": "cv",
        "title": "Curriculum Vitae / Resume",
        "is_required": False,
        "allowed_format": "pdf",
        "max_size_mb": 2.0,
        "max_pages": None,
        "naming_pattern": "{student}_CV",
    },
]

_OCR_ENGINE: RapidOCR | None = None


def _get_ocr() -> RapidOCR:
    global _OCR_ENGINE
    if _OCR_ENGINE is None:
        _OCR_ENGINE = RapidOCR()
    return _OCR_ENGINE


def _extract_ocr_text_from_image_bytes(raw_bytes: bytes) -> str:
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            arr = np.array(img.convert("RGB"))
        result, _ = _get_ocr()(arr)
        if not result:
            return ""
        return " ".join(str(item[1]) for item in result if len(item) >= 2 and item[1]).strip()
    except Exception:
        return ""


def _storage_root() -> Path:
    backend_dir = Path(__file__).resolve().parents[2]
    configured = Path(settings.VAULT_STORAGE_DIR)
    root = configured if configured.is_absolute() else (backend_dir / configured)
    root.mkdir(parents=True, exist_ok=True)
    return root


def _sanitize_slug(value: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9_-]+", "_", value.strip())
    return cleaned.strip("_") or "Document"


def _detect_magic_extension(data: bytes) -> str | None:
    if data.startswith(b"%PDF-"):
        return "pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    return None


def _verify_document_content(
    doc_type: str,
    filename: str,
    extracted_text: str,
    test_type: str | None = None,
) -> None:
    """Reject unrelated files, unreadable scans, or documents mismatched to the selected category."""
    if _UNRELATED_FILENAME_RE.search(filename):
        raise HTTPException(
            status_code=400,
            detail=(
                f"Filename '{filename}' looks like course/lecture material rather than a valid "
                f"{doc_type.replace('_', ' ')}. Please upload the correct document."
            ),
        )

    text_lower = extracted_text.lower()
    unrelated_hits = sum(1 for term in _UNRELATED_TEXT_TERMS if term in text_lower)

    if doc_type == "other":
        if unrelated_hits >= 2:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file appears to be lecture/course material, not an application document.",
            )
        return

    label = doc_type.replace("_", " ")
    if len(text_lower.strip()) < 25:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Could not extract enough readable text to verify this file as a '{label}'. "
                f"Please upload a clear, valid {label}."
            ),
        )

    rule = DOC_CATEGORY_KEYWORDS.get(doc_type)
    if not rule:
        return

    hits = sum(1 for kw in rule["keywords"] if kw in text_lower)
    anchors = rule.get("anchors", set())
    anchor_hit = any(a in text_lower for a in anchors) if anchors else True

    if not anchor_hit or hits < rule["min_hits"] or (unrelated_hits >= 2 and hits < rule["min_hits"] + 2):
        raise HTTPException(
            status_code=400,
            detail=(
                f"Uploaded file content does not match '{label}'. "
                f"Please upload a genuine {label}."
            ),
        )

    if doc_type == "test_score" and test_type:
        clean_tt = test_type.strip().upper()
        expected_terms = TEST_TYPE_KEYWORDS.get(clean_tt, {clean_tt.lower()})
        if not any(term in text_lower for term in expected_terms):
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Uploaded file does not appear to be a valid {clean_tt} score report. "
                    f"Select the matching Test Type or upload the correct {clean_tt} file."
                ),
            )


def inspect_upload(
    *,
    filename: str,
    data: bytes,
    doc_type: str,
    test_type: str | None = None,
    test_date: str | None = None,
) -> dict:
    """
    Run automated upload checks: file extension & magic-byte verification,
    size limit check, PDF/image legibility check, and test-score validity check.
    """
    if not filename or "." not in filename:
        raise HTTPException(status_code=400, detail="File must have a valid extension (.pdf, .png, .jpg).")

    ext = filename.rsplit(".", 1)[-1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '.{ext}'. Allowed types: PDF, PNG, JPG.",
        )

    size_bytes = len(data)
    if size_bytes == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty (0 bytes).")
    if size_bytes > MAX_VAULT_FILE_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds maximum vault limit of 10 MB.")

    detected = _detect_magic_extension(data)
    expected_family = "jpg" if ext in {"jpg", "jpeg"} else ext
    if detected != expected_family:
        raise HTTPException(
            status_code=400,
            detail=f"File content does not match '.{ext}' format (corrupted or renamed file).",
        )

    page_count: int | None = None
    legibility_status = "passed"
    legibility_note = "File verified."
    extracted_for_content = ""

    if ext == "pdf":
        try:
            reader = PdfReader(io.BytesIO(data))
            if reader.is_encrypted:
                legibility_status = "failed"
                legibility_note = "PDF is password-protected; upload an unlocked PDF."
            else:
                page_count = len(reader.pages)
                if page_count == 0:
                    legibility_status = "failed"
                    legibility_note = "PDF contains 0 pages."
                else:
                    extracted_for_content = " ".join(
                        (page.extract_text() or "").strip()
                        for page in reader.pages[:5]
                    ).strip()
                    if len(extracted_for_content) < 30:
                        ocr_chunks: list[str] = []
                        for page in reader.pages[:3]:
                            for img_obj in getattr(page, "images", []):
                                ocr_text = _extract_ocr_text_from_image_bytes(img_obj.data)
                                if ocr_text:
                                    ocr_chunks.append(ocr_text)
                        if ocr_chunks:
                            extracted_for_content = f"{extracted_for_content} {' '.join(ocr_chunks)}".strip()
                    if not extracted_for_content:
                        legibility_status = "failed"
                        legibility_note = "PDF has no readable text or legible scan; upload a clear document."
                    else:
                        legibility_status = "passed"
                        legibility_note = f"Readable PDF ({page_count} page(s))."
        except Exception:
            raise HTTPException(status_code=400, detail="Could not parse PDF file; it may be corrupted.")
    else:
        try:
            with Image.open(io.BytesIO(data)) as img:
                img.verify()
            with Image.open(io.BytesIO(data)) as img:
                width, height = img.size
                gray = img.convert("L")
                stddev = ImageStat.Stat(gray).stddev[0]
            page_count = 1
            if stddev < 2.0:
                legibility_status = "failed"
                legibility_note = f"Image ({width}x{height}px) appears blank or uniform."
            else:
                extracted_for_content = _extract_ocr_text_from_image_bytes(data)
                if not extracted_for_content:
                    legibility_status = "failed"
                    legibility_note = f"No readable text detected in image ({width}x{height}px)."
                else:
                    legibility_status = "passed"
                    legibility_note = f"Clear legible image ({width}x{height}px)."
        except Exception:
            raise HTTPException(status_code=400, detail="Could not read image file; it may be corrupted.")

    if legibility_status == "failed":
        raise HTTPException(status_code=400, detail=legibility_note)

    _verify_document_content(doc_type, filename, extracted_for_content, test_type=test_type)

    # Test score validity check
    validity_status = "n/a"
    validity_note = None
    clean_test_type = test_type.strip().upper() if test_type and test_type.strip() else None
    clean_test_date = test_date.strip() if test_date and test_date.strip() else None

    if doc_type == "test_score":
        if clean_test_date:
            try:
                taken_on = date.fromisoformat(clean_test_date)
            except ValueError:
                raise HTTPException(status_code=400, detail="Invalid test_date format; use YYYY-MM-DD.")
            window_days = TEST_VALIDITY_DAYS.get(clean_test_type or "IELTS", 730)
            expires_on = taken_on + timedelta(days=window_days)
            days_remaining = (expires_on - date.today()).days
            if days_remaining < 0:
                validity_status = "expired"
                validity_note = f"{clean_test_type or 'Test score'} expired on {expires_on.isoformat()}."
            elif days_remaining <= 60:
                validity_status = "expiring_soon"
                validity_note = f"{clean_test_type or 'Test score'} expires in {days_remaining} day(s) ({expires_on.isoformat()})."
            else:
                validity_status = "valid"
                validity_note = f"Valid until {expires_on.isoformat()} ({days_remaining} day(s) left)."
        else:
            validity_note = "Add test date to verify score validity window."

    mime_map = {
        "pdf": "application/pdf",
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
    }

    return {
        "file_extension": ext,
        "mime_type": mime_map[ext],
        "file_size_bytes": size_bytes,
        "page_count": page_count,
        "legibility_status": legibility_status,
        "legibility_note": legibility_note,
        "test_type": clean_test_type,
        "test_date": clean_test_date,
        "validity_status": validity_status,
        "validity_note": validity_note,
    }


def _use_supabase() -> bool:
    return bool(settings.SUPABASE_URL.strip() and settings.SUPABASE_SERVICE_KEY.strip())


def store_vault_file(student_id: int, filename: str, data: bytes, mime_type: str) -> tuple[str, str]:
    """Store file in Supabase Storage if configured, otherwise in private local vault storage."""
    safe_name = f"{uuid.uuid4().hex}_{_sanitize_slug(os.path.splitext(filename)[0])}.{filename.rsplit('.', 1)[-1].lower()}"
    storage_key = f"{student_id}/{safe_name}"

    if _use_supabase():
        base = settings.SUPABASE_URL.rstrip("/")
        url = f"{base}/storage/v1/object/{settings.SUPABASE_VAULT_BUCKET}/{storage_key}"
        headers = {
            "Authorization": f"Bearer {settings.SUPABASE_SERVICE_KEY}",
            "apikey": settings.SUPABASE_SERVICE_KEY,
            "Content-Type": mime_type,
        }
        resp = httpx.post(url, content=data, headers=headers, timeout=15.0)
        if resp.status_code in (200, 201):
            return "supabase", storage_key

    student_dir = _storage_root() / str(student_id)
    student_dir.mkdir(parents=True, exist_ok=True)
    target_path = student_dir / safe_name
    target_path.write_bytes(data)
    return "local", storage_key


def read_vault_file(doc: VaultDocument) -> bytes:
    if doc.storage_backend == "supabase" and _use_supabase():
        base = settings.SUPABASE_URL.rstrip("/")
        url = f"{base}/storage/v1/object/authenticated/{settings.SUPABASE_VAULT_BUCKET}/{doc.storage_key}"
        headers = {
            "Authorization": f"Bearer {settings.SUPABASE_SERVICE_KEY}",
            "apikey": settings.SUPABASE_SERVICE_KEY,
        }
        resp = httpx.get(url, headers=headers, timeout=15.0)
        if resp.status_code == 200:
            return resp.content
        raise HTTPException(status_code=404, detail="Document could not be retrieved from storage.")

    file_path = _storage_root() / doc.storage_key
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Stored vault file was not found on disk.")
    return file_path.read_bytes()


def delete_vault_file(doc: VaultDocument) -> None:
    if doc.storage_backend == "supabase" and _use_supabase():
        base = settings.SUPABASE_URL.rstrip("/")
        url = f"{base}/storage/v1/object/{settings.SUPABASE_VAULT_BUCKET}/{doc.storage_key}"
        headers = {
            "Authorization": f"Bearer {settings.SUPABASE_SERVICE_KEY}",
            "apikey": settings.SUPABASE_SERVICE_KEY,
        }
        try:
            httpx.delete(url, headers=headers, timeout=10.0)
        except Exception:
            pass
        return

    file_path = _storage_root() / doc.storage_key
    if file_path.exists():
        file_path.unlink()


def create_signed_download_token(doc: VaultDocument) -> tuple[str, int]:
    ttl = settings.VAULT_SIGNED_URL_EXPIRE_SECONDS
    exp = datetime.now(timezone.utc) + timedelta(seconds=ttl)
    payload = {
        "scope": "vault_download",
        "doc_id": doc.id,
        "student_id": doc.student_id,
        "exp": exp,
    }
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return token, ttl


def verify_signed_download_token(token: str) -> tuple[int, int]:
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Signed vault link has expired. Generate a new link.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid signed vault link.")

    if payload.get("scope") != "vault_download":
        raise HTTPException(status_code=401, detail="Invalid token scope.")
    return int(payload["doc_id"]), int(payload["student_id"])


def ensure_default_rules_for_program(db: Session, program: Program) -> list[ProgramDocumentRule]:
    existing = (
        db.query(ProgramDocumentRule)
        .filter(ProgramDocumentRule.program_id == program.id)
        .order_by(ProgramDocumentRule.is_required.desc(), ProgramDocumentRule.id)
        .all()
    )
    if existing:
        return existing

    created: list[ProgramDocumentRule] = []
    for tpl in DEFAULT_PROGRAM_DOCUMENT_RULES:
        rule = ProgramDocumentRule(
            program_id=program.id,
            **tpl,
        )
        db.add(rule)
        created.append(rule)
    db.flush()
    return created


def _build_target_filename(student_name: str, rule: ProgramDocumentRule, ext: str) -> str:
    student_slug = _sanitize_slug(student_name)
    base = (
        rule.naming_pattern
        .replace("{student}", student_slug)
        .replace("{doc_type}", _sanitize_slug(rule.doc_type))
    )
    return f"{_sanitize_slug(base)}.{ext}"


def _evaluate_rule_against_doc(
    student_name: str,
    rule: ProgramDocumentRule,
    doc: VaultDocument | None,
) -> dict:
    allowed = {fmt.strip().lower() for fmt in rule.allowed_format.split(",") if fmt.strip()}
    if "jpg" in allowed or "jpeg" in allowed:
        allowed.update({"jpg", "jpeg"})

    auto_fix_notes: list[str] = []
    warnings: list[str] = []

    if doc is None:
        if rule.is_required:
            warnings.append(f"Missing required document: {rule.title}.")
        return {
            "rule_id": rule.id,
            "doc_type": rule.doc_type,
            "title": rule.title,
            "is_required": rule.is_required,
            "allowed_format": rule.allowed_format,
            "max_size_mb": rule.max_size_mb,
            "max_pages": rule.max_pages,
            "naming_pattern": rule.naming_pattern,
            "is_uploaded": False,
            "matched_document_id": None,
            "matched_filename": None,
            "target_filename": None,
            "auto_fix_notes": auto_fix_notes,
            "warnings": warnings,
        }

    target_ext = doc.file_extension
    if doc.file_extension not in allowed:
        if "pdf" in allowed and doc.file_extension in {"png", "jpg", "jpeg"}:
            target_ext = "pdf"
            auto_fix_notes.append(f"Auto-converts .{doc.file_extension} image to .pdf for submission.")
        else:
            warnings.append(
                f"File format .{doc.file_extension} is not accepted (expected {rule.allowed_format})."
            )

    target_filename = _build_target_filename(student_name, rule, target_ext)
    if doc.original_filename != target_filename:
        auto_fix_notes.append(f"Auto-renames '{doc.original_filename}' to '{target_filename}'.")

    size_mb = doc.file_size_bytes / (1024 * 1024)
    if size_mb > rule.max_size_mb:
        warnings.append(
            f"File size {size_mb:.2f} MB exceeds program limit of {rule.max_size_mb} MB."
        )

    if doc.legibility_status == "failed":
        warnings.append(f"Legibility check failed: {doc.legibility_note}")
    elif doc.legibility_status == "warning":
        warnings.append(f"Legibility warning: {doc.legibility_note}")

    if doc.validity_status == "expired":
        warnings.append(doc.validity_note or "Test score has expired.")
    elif doc.validity_status == "expiring_soon":
        warnings.append(doc.validity_note or "Test score is expiring soon.")

    return {
        "rule_id": rule.id,
        "doc_type": rule.doc_type,
        "title": rule.title,
        "is_required": rule.is_required,
        "allowed_format": rule.allowed_format,
        "max_size_mb": rule.max_size_mb,
        "max_pages": rule.max_pages,
        "naming_pattern": rule.naming_pattern,
        "is_uploaded": True,
        "matched_document_id": doc.id,
        "matched_filename": doc.original_filename,
        "target_filename": target_filename,
        "auto_fix_notes": auto_fix_notes,
        "warnings": warnings,
        "_doc": doc,
        "_target_ext": target_ext,
    }


def evaluate_program_readiness(db: Session, student: User, program: Program) -> dict:
    university = db.get(University, program.university_id)
    rules = ensure_default_rules_for_program(db, program)

    docs = (
        db.query(VaultDocument)
        .filter(VaultDocument.student_id == student.id)
        .order_by(VaultDocument.uploaded_at.desc(), VaultDocument.id.desc())
        .all()
    )
    latest_by_type: dict[str, VaultDocument] = {}
    for doc in docs:
        latest_by_type.setdefault(doc.doc_type, doc)

    checklist = []
    required_rules = [r for r in rules if r.is_required]
    completed_required = 0
    auto_fix_count = 0
    warning_count = 0

    for rule in rules:
        matched_doc = latest_by_type.get(rule.doc_type)
        entry = _evaluate_rule_against_doc(student.name, rule, matched_doc)
        if rule.is_required and entry["is_uploaded"]:
            completed_required += 1
        auto_fix_count += len(entry["auto_fix_notes"])
        warning_count += len(entry["warnings"])
        checklist.append(entry)

    total_required = len(required_rules)
    readiness_score = round((completed_required / total_required) * 100) if total_required > 0 else 100

    return {
        "program_id": program.id,
        "program_name": program.name,
        "university_name": university.name if university else "University",
        "deadline": program.deadline,
        "completed_required": completed_required,
        "total_required": total_required,
        "readiness_score": readiness_score,
        "can_build_cleanly": warning_count == 0 and completed_required == total_required,
        "auto_fix_count": auto_fix_count,
        "warning_count": warning_count,
        "checklist": checklist,
    }


def _convert_image_bytes_to_pdf(raw_bytes: bytes) -> bytes:
    with Image.open(io.BytesIO(raw_bytes)) as img:
        rgb = img.convert("RGB")
        out = io.BytesIO()
        rgb.save(out, format="PDF", resolution=150.0)
        return out.getvalue()


def build_application_package_zip(db: Session, student: User, program: Program) -> tuple[bytes, str]:
    readiness = evaluate_program_readiness(db, student, program)
    buf = io.BytesIO()
    summary_lines = [
        f"Unimap Application Package Summary",
        f"Student: {student.name} ({student.email})",
        f"University: {readiness['university_name']}",
        f"Program: {readiness['program_name']}",
        f"Deadline: {readiness['deadline'] or 'TBA'}",
        f"Readiness Score: {readiness['readiness_score']}% ({readiness['completed_required']}/{readiness['total_required']} required)",
        "",
        "=== PACKAGED DOCUMENTS ===",
    ]

    warnings_section: list[str] = []

    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for item in readiness["checklist"]:
            doc: VaultDocument | None = item.get("_doc")
            for w in item["warnings"]:
                warnings_section.append(f"- [{item['title']}] {w}")

            if not doc or not item["target_filename"]:
                continue

            raw_bytes = read_vault_file(doc)
            target_ext = item.get("_target_ext") or doc.file_extension
            if target_ext == "pdf" and doc.file_extension in {"png", "jpg", "jpeg"}:
                file_bytes = _convert_image_bytes_to_pdf(raw_bytes)
            else:
                file_bytes = raw_bytes

            zf.writestr(item["target_filename"], file_bytes)
            fixes_str = f" | Fixes: {'; '.join(item['auto_fix_notes'])}" if item["auto_fix_notes"] else ""
            summary_lines.append(f"- {item['target_filename']} (from {doc.original_filename}){fixes_str}")

        summary_lines.append("")
        summary_lines.append("=== WARNINGS (CANNOT AUTO-FIX) ===")
        if warnings_section:
            summary_lines.extend(warnings_section)
        else:
            summary_lines.append("None — all program formatting rules satisfied!")

        zf.writestr("package_summary.txt", "\n".join(summary_lines))

    pkg_name = f"{_sanitize_slug(readiness['university_name'])}_{_sanitize_slug(readiness['program_name'])}_Package.zip"
    return buf.getvalue(), pkg_name
