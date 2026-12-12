"""Seed data for the Real Net Cost Estimator and Admission Chance features (Kamran).

Called at the end of seed.py; can also be run alone: `python seed_cost_recommendations.py`.
Safe to run many times: rows that already exist are skipped.

Amounts are illustrative demo values in each country's own currency, not verified fees.
"""

from app.database import Base, SessionLocal, engine
from app.models import AdmissionOutcome, Country, OneTimeCost, Program, University

# name, amount (local currency), note, is_hidden
ONE_TIME_COSTS = {
    "Germany": [
        ("Student visa fee", 75, "German embassy, Dhaka", False),
        ("IELTS Academic", 220, "Language test", False),
        ("Flight", 900, "Dhaka to Germany, one way", True),
        ("First-month setup", 1500, "Rent deposit, SIM, bedding, registration", True),
    ],
    "Canada": [
        ("Study permit + biometrics", 235, "IRCC fees", False),
        ("IELTS Academic", 355, "Language test", False),
        ("Flight", 1600, "Dhaka to Canada, one way", True),
        ("First-month setup", 2500, "Rent deposit, SIM, winter clothes", True),
    ],
    "Netherlands": [
        ("Residence permit fee", 228, "IND student permit", False),
        ("IELTS Academic", 220, "Language test", False),
        ("Flight", 850, "Dhaka to Amsterdam, one way", True),
        ("First-month setup", 1800, "Rent deposit, SIM, bike, registration", True),
    ],
    "Australia": [
        ("Student visa fee", 2000, "Subclass 500", False),
        ("IELTS Academic", 390, "Language test", False),
        ("Flight", 1500, "Dhaka to Australia, one way", True),
        ("First-month setup", 2500, "Bond, SIM, furniture", True),
    ],
    "United Kingdom": [
        ("Student visa fee", 524, "UKVI", False),
        ("Immigration Health Surcharge", 776, "Paid upfront with the visa", True),
        ("IELTS for UKVI", 190, "Language test", False),
        ("Flight", 700, "Dhaka to London, one way", True),
        ("First-month setup", 1500, "Deposit, SIM, bedding", True),
    ],
    "France": [
        ("Campus France + VLS-TS visa", 354, "Campus France fee and visa", False),
        ("CVEC student fee", 105, "Paid once a year to CROUS", False),
        ("IELTS Academic", 220, "Language test", False),
        ("Flight", 800, "Dhaka to Paris, one way", True),
        ("First-month setup", 1300, "Deposit, SIM, insurance paperwork", True),
    ],
}

# Demo anonymous outcomes so the admission-chance feature has data to show:
# (university, program, [(gpa, ielts, year, admitted), ...])
DEMO_OUTCOMES = [
    ("Technical University of Munich", "MSc Informatics", [
        (3.40, 7.0, 2024, True), (3.50, 7.0, 2024, True), (3.30, 6.5, 2025, False),
        (3.45, 7.5, 2025, True), (3.35, 7.0, 2025, False), (3.60, 7.0, 2026, True),
        (3.55, 6.5, 2026, True), (3.25, 7.0, 2026, False), (3.70, 7.5, 2026, True),
    ]),
    ("University of Toronto", "MSc Computer Science", [
        (3.60, 7.0, 2024, False), (3.80, 7.5, 2024, True), (3.70, 7.0, 2025, True),
        (3.55, 7.0, 2025, False), (3.65, 7.5, 2025, False), (3.75, 7.0, 2026, True),
        (3.50, 7.0, 2026, False),
    ]),
]


def seed_cost_and_outcomes(db) -> None:
    added_costs = 0
    for country_name, items in ONE_TIME_COSTS.items():
        country = db.query(Country).filter(Country.name == country_name).first()
        if not country:
            continue
        for name, amount, note, is_hidden in items:
            exists = db.query(OneTimeCost).filter(
                OneTimeCost.country_id == country.id, OneTimeCost.name == name
            ).first()
            if not exists:
                db.add(OneTimeCost(country_id=country.id, name=name, amount=amount, note=note, is_hidden=is_hidden))
                added_costs += 1

    added_outcomes = 0
    for university_name, program_name, rows in DEMO_OUTCOMES:
        program = (
            db.query(Program)
            .join(University, Program.university_id == University.id)
            .filter(University.name == university_name, Program.name == program_name)
            .first()
        )
        if not program:
            continue
        already = db.query(AdmissionOutcome).filter(AdmissionOutcome.program_id == program.id).count()
        if already:
            continue  # do not add the demo rows twice
        for gpa, ielts, year, admitted in rows:
            db.add(AdmissionOutcome(
                program_id=program.id,
                gpa=gpa,
                test_score=f"IELTS {ielts:g}",
                admission_year=year,
                decision="admitted" if admitted else "rejected",
                status="approved",
            ))
            added_outcomes += 1

    db.commit()
    print(f"One-time costs added: {added_costs}, demo admission outcomes added: {added_outcomes}")


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    try:
        seed_cost_and_outcomes(session)
    finally:
        session.close()
