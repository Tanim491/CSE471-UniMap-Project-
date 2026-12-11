from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from app.config import settings

connect_args = {}
if settings.DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def ensure_shortlist_columns() -> None:
    """Safely add new shortlist columns to existing dev/prod tables if missing."""
    inspector = inspect(engine)
    if "student_shortlists" not in inspector.get_table_names():
        return

    existing_cols = {col["name"] for col in inspector.get_columns("student_shortlists")}
    statements = []
    if "notes" not in existing_cols:
        statements.append("ALTER TABLE student_shortlists ADD COLUMN notes TEXT")
    if "reminder_14d_sent" not in existing_cols:
        statements.append(
            "ALTER TABLE student_shortlists ADD COLUMN reminder_14d_sent BOOLEAN NOT NULL DEFAULT FALSE"
        )
    if "reminder_3d_sent" not in existing_cols:
        statements.append(
            "ALTER TABLE student_shortlists ADD COLUMN reminder_3d_sent BOOLEAN NOT NULL DEFAULT FALSE"
        )

    if statements:
        with engine.begin() as conn:
            for stmt in statements:
                conn.execute(text(stmt))


def ensure_proof_of_funds_columns() -> None:
    """Add proof-of-funds columns introduced after the table was first created."""
    inspector = inspect(engine)
    if "proof_of_funds_rules" not in inspector.get_table_names():
        return

    existing_cols = {col["name"] for col in inspector.get_columns("proof_of_funds_rules")}
    if "depreciation_buffer_percent" in existing_cols:
        return

    with engine.begin() as conn:
        conn.execute(
            text(
                "ALTER TABLE proof_of_funds_rules "
                "ADD COLUMN depreciation_buffer_percent FLOAT NOT NULL DEFAULT 5"
            )
        )


def ensure_university_columns() -> None:
    """Safely add map coordinate columns to existing universities table if missing."""
    inspector = inspect(engine)
    if "universities" not in inspector.get_table_names():
        return

    existing_cols = {col["name"] for col in inspector.get_columns("universities")}
    statements = []
    if "latitude" not in existing_cols:
        statements.append("ALTER TABLE universities ADD COLUMN latitude FLOAT")
    if "longitude" not in existing_cols:
        statements.append("ALTER TABLE universities ADD COLUMN longitude FLOAT")

    if statements:
        with engine.begin() as conn:
            for stmt in statements:
                conn.execute(text(stmt))


def ensure_all_columns() -> None:
    ensure_university_columns()
    ensure_shortlist_columns()
    ensure_proof_of_funds_columns()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
