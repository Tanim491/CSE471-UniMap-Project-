import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import Base, SessionLocal, engine, ensure_all_columns
from app.routers import auth, admin, student, mentorship, cost, recommendations, partner, marketplace, partner_admin, supervisors, visa_guide, arrival, jobs, housing, city_life, decisions
# Import feature models before create_all so SQLAlchemy registers their tables.
import app.models_visa_guide  # noqa: F401
import app.models_arrival  # noqa: F401
import app.models_jobs  # noqa: F401
import app.models_housing  # noqa: F401
from app.services.roadmap_service import check_and_send_deadline_reminders
from app.services.realtime_university_service import sync_live_deadlines

# Create tables on startup (swap to Alembic migrations once schema stabilizes)
Base.metadata.create_all(bind=engine)
ensure_all_columns()


async def _deadline_reminder_loop() -> None:
    """Periodically sync live program deadlines and send 14-day / 3-day reminders."""
    while True:
        try:
            db = SessionLocal()
            try:
                sync_live_deadlines(db, force=False)
                check_and_send_deadline_reminders(db)
            finally:
                db.close()
        except Exception as exc:
            print(f"[REMINDER JOB ERROR] {exc}")
        await asyncio.sleep(12 * 60 * 60)


@asynccontextmanager
async def lifespan(_: FastAPI):
    task = asyncio.create_task(_deadline_reminder_loop())
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(
    title="Unimap API",
    description="Transparent University Discovery and Real-Cost Admission Planning Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL, "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(student.router)
app.include_router(mentorship.router)
app.include_router(partner.router)
app.include_router(marketplace.router)
app.include_router(partner_admin.router)
app.include_router(cost.router)
app.include_router(recommendations.router)
app.include_router(supervisors.router)
app.include_router(visa_guide.router)
app.include_router(arrival.router)
app.include_router(jobs.router)
app.include_router(housing.router)
app.include_router(city_life.router)
app.include_router(decisions.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "unimap-api"}
