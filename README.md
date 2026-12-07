# Unimap — Workflows 1 & 2 (Auth & Admin Management)

Full-stack implementation of **Registration & Login System** and **Admin Role & Access Management** for Unimap using **FastAPI + PostgreSQL + SQLAlchemy** (backend) and **React.js + Vite + TailwindCSS** (frontend).

---

## Project Structure

```
unimap/
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI entrypoint & CORS
│   │   ├── config.py               # Environment config
│   │   ├── database.py             # SQLAlchemy engine & session
│   │   ├── models.py               # ORM models (Users, 7 Reference tables, Moderation, ChangeLog, Alerts)
│   │   ├── schemas.py              # Pydantic v2 schemas
│   │   ├── security.py             # bcrypt hashing + PyJWT auth/verification tokens
│   │   ├── dependencies.py         # Role-based access dependencies
│   │   ├── services/
│   │   │   ├── email_service.py    # Brevo API + local console fallback
│   │   │   └── alert_service.py    # Audit logging + affected-student alert triggers
│   │   └── routers/
│   │       ├── auth.py             # Student register, Mentor apply, Email verify, Login
│   │       ├── admin.py            # Mentor approval, Reference CRUD, Moderation, Change logs
│   │       └── student.py          # Alerts, Shortlists, Tip & Outcome submissions
│   ├── seed.py                     # Seeds default Admin, sample reference data, & test queues
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── api/client.js           # Axios client with JWT interceptor
    │   ├── context/AuthContext.jsx # Auth state & role helpers
    │   ├── components/             # Navbar, ProtectedRoute, Admin tabs
    │   └── pages/                  # Auth pages + Student/Mentor/Admin dashboards
    ├── package.json
    ├── vite.config.js
    └── .env.example
```

---

## Quick Start

### 1. Backend Setup (FastAPI + PostgreSQL)

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env` and set your PostgreSQL connection string (local PostgreSQL or Neon):
```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/unimap
```
*(Tip: For a quick zero-config local test without PostgreSQL running yet, you can temporarily set `DATABASE_URL=sqlite:///./unimap_dev.db`.)*

Seed the default Admin account and sample data:
```bash
python seed.py
```

Run the API server:
```bash
uvicorn app.main:app --reload --port 8000
```
API docs will be available at `http://localhost:8000/docs`.

### 2. Frontend Setup (React + Vite + TailwindCSS)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:5173`.

---

## Default Seeded Accounts (from `seed.py`)

| Role    | Email                   | Password     | Notes |
|---------|-------------------------|--------------|-------|
| Admin   | `admin@unimap.edu`      | `Admin123!`  | Verified & active |
| Student | `student@unimap.edu`    | `Student123!`| Verified, has 1 shortlisted program |
| Mentor  | `mentor@stanford.edu`   | `Mentor123!` | Verified, status=`pending` (approve from Admin panel!) |

---

## Testing Email Verification Locally
If `BREVO_API_KEY` is left empty in `backend/.env`, the backend logs every verification link and alert email directly to the terminal console **and** returns a `dev_verification_link` in the registration JSON response so you can test the confirmation flow immediately.
