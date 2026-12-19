"""Seed data for City Life Comparison and the Decision & Offer Tracker (Kamran).

Called at the end of seed.py; can also be run alone: `python seed_city_life_decisions.py`.
Safe to run many times: rows that already exist are skipped.

STARTING_STANDARDS = the public data for every city, fetched live from Open-Meteo
(2025 climate) and OpenStreetMap (places within 2 km of the main campus) on
19 Dec 2026. Saving it here means the page works on day one and offline (lab PC).
After 30 days the app fetches fresh numbers by itself.
"""

from datetime import date, datetime, timedelta, timezone

from app.database import Base, SessionLocal, engine
from app.models import (
    ApplicationDecision, City, CityLifeSnapshot, Program, StudentShortlist, University, User,
)
from app.services.roadmap_service import generate_roadmap_for_shortlist

FETCHED_ON = datetime(2026, 12, 19, tzinfo=timezone.utc)
SOURCE = "Open-Meteo 2025 climate; OpenStreetMap within 2 km of the main campus (saved 19 Dec 2026)"

# city: (avg C, warmest month C, coldest month C, rainy days, supermarkets, transport stops, healthcare places)
STARTING_STANDARDS = {
    "Munich": (9.4, 18.9, 0.9, 130, 4, 32, 6),
    "Berlin": (10.5, 19.2, 0.6, 118, 14, 143, 41),
    "Aachen": (11.2, 19.2, 2.0, 133, 22, 189, 82),
    "Toronto": (9.0, 24.2, -5.3, 121, 55, 467, 190),
    "Vancouver": (10.4, 19.2, 1.7, 157, 5, 61, 7),
    "Montreal": (7.2, 22.9, -9.6, 156, 34, 496, 74),
    "Amsterdam": (11.4, 18.8, 3.7, 120, 24, 131, 27),
    "Delft": (11.4, 18.8, 3.7, 121, 19, 115, 16),
    "Sydney": (18.1, 22.6, 11.5, 135, 41, 280, 46),
    "Melbourne": (15.2, 21.3, 9.7, 120, 46, 334, 88),
    "London": (12.3, 20.2, 4.0, 107, 38, 470, 240),
    "Edinburgh": (10.1, 16.3, 3.3, 144, 9, 406, 78),
    "Paris": (13.0, 21.7, 4.3, 125, 55, 647, 256),
    "Lyon": (13.6, 24.1, 4.5, 122, 28, 238, 79),
}

# Demo results for student@unimap.edu: (university, program, status, reply in days, scholarship/year)
DEMO_DECISIONS = [
    ("Freie Universität Berlin", "MSc Computer Science", "admitted", 5, 0),
    ("University of British Columbia", "MSc Computer Science", "admitted", 21, 5000),
    ("University of Toronto", "MSc Computer Science", "rejected", None, 0),
    ("Delft University of Technology", "MSc Computer Science", "waiting", None, 0),
]


def seed_city_life_and_decisions(db) -> None:
    added_snapshots = 0
    for city in db.query(City).all():
        values = STARTING_STANDARDS.get(city.name)
        exists = db.query(CityLifeSnapshot).filter(CityLifeSnapshot.city_id == city.id).first()
        if values is None or exists:
            continue
        avg, warm, cold, rainy, shops, stops, health = values
        db.add(CityLifeSnapshot(
            city_id=city.id,
            avg_temp_c=avg,
            warmest_month_c=warm,
            coldest_month_c=cold,
            rainy_days_per_year=rainy,
            supermarkets=shops,
            transit_stops=stops,
            healthcare_places=health,
            source=SOURCE,
            fetched_at=FETCHED_ON,
        ))
        added_snapshots += 1

    added_decisions = 0
    student = db.query(User).filter(User.email == "student@unimap.edu").first()
    if student:
        for uni_name, program_name, status, reply_days, offer in DEMO_DECISIONS:
            program = (
                db.query(Program)
                .join(University, Program.university_id == University.id)
                .filter(University.name == uni_name, Program.name == program_name)
                .first()
            )
            if program is None:
                continue
            item = (
                db.query(StudentShortlist)
                .filter(StudentShortlist.student_id == student.id, StudentShortlist.program_id == program.id)
                .first()
            )
            if item is None:  # put the program on the shortlist, with its roadmap
                item = StudentShortlist(student_id=student.id, program_id=program.id, status="applied")
                db.add(item)
                db.flush()
                generate_roadmap_for_shortlist(db, item, program)
            exists = (
                db.query(ApplicationDecision)
                .filter(ApplicationDecision.student_id == student.id, ApplicationDecision.program_id == program.id)
                .first()
            )
            if exists:
                continue
            item.status = "applied"
            db.add(ApplicationDecision(
                student_id=student.id,
                program_id=program.id,
                status=status,
                decided_on=None if status == "waiting" else (date.today() - timedelta(days=3)).isoformat(),
                reply_by=(date.today() + timedelta(days=reply_days)).isoformat() if reply_days else None,
                scholarship_offer=offer,
            ))
            added_decisions += 1

    db.commit()
    print(f"City life snapshots added: {added_snapshots}, demo decisions added: {added_decisions}")


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    try:
        seed_city_life_and_decisions(session)
    finally:
        session.close()
