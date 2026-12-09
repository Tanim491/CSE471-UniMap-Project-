from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import Base, engine
from app.routers import auth, admin, student, mentorship

# Create tables on startup (swap to Alembic migrations once schema stabilizes)
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Unimap API",
    description="Transparent University Discovery and Real-Cost Admission Planning Platform",
    version="1.0.0",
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


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "unimap-api"}
