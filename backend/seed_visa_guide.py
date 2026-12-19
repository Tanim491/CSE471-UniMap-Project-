"""Student-visa steps for the destinations that seed.py does not cover yet.

Run once after installing the Visa Pathway Guide:  python seed_visa_guide.py
Safe to run many times (a country that already has a rule for Bangladesh is skipped).
Values are a starting point for the demo. Admins should verify them on the
official source link and edit them in the admin panel (Reference Data).
"""

from app.database import Base, SessionLocal, engine
from app.models import Country, VisaRule
import app.models_visa_guide  # noqa: F401  (creates this feature's tables)

# country: (visa type, processing time, documents, part-time work, after graduation, official source)
RULES = {
    "Canada": ("Study Permit", "8-16 weeks",
               "Passport, Letter of Acceptance, Provincial Attestation Letter, Proof of funds, Biometrics, Medical exam",
               "Up to 24 hours/week off campus during classes",
               "Post-Graduation Work Permit up to 3 years",
               "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit.html"),
    "Netherlands": ("MVV + Residence Permit (Study)", "4-8 weeks (university applies for you)",
                    "Passport, Admission letter, Proof of funds, Passport photo, Tuberculosis test",
                    "Up to 16 hours/week with a work permit (TWV)",
                    "Orientation Year (zoekjaar) 1 year",
                    "https://ind.nl/en/residence-permits/study/study-at-university-or-higher-professional-education"),
    "Australia": ("Student Visa (subclass 500)", "4-12 weeks",
                  "Passport, Confirmation of Enrolment (CoE), Genuine Student statement, Proof of funds, OSHC health cover, English test",
                  "Up to 48 hours per fortnight during study periods",
                  "Temporary Graduate visa (subclass 485) 2-3 years",
                  "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500"),
    "United Kingdom": ("Student visa", "About 3 weeks",
                       "Passport, CAS from the university, Proof of funds (28 days), TB test certificate, English test",
                       "Up to 20 hours/week during term time",
                       "Graduate Route 18 months",
                       "https://www.gov.uk/student-visa"),
    "France": ("VLS-TS long-stay student visa", "2-6 weeks (Campus France first)",
               "Passport, Campus France / Etudes en France approval, Admission letter, Proof of funds, Accommodation proof",
               "Up to 964 hours/year (about 20 hours/week)",
               "APS / Talent Passport after graduation",
               "https://www.campusfrance.org/en/student-visa-application"),
}


def seed_visa_guide(db) -> None:
    added = 0
    for country_name, (visa_type, time, docs, work, after, url) in RULES.items():
        country = db.query(Country).filter(Country.name == country_name).first()
        if country is None:
            continue
        if db.query(VisaRule).filter(VisaRule.country_id == country.id, VisaRule.nationality == "Bangladesh").first():
            continue
        db.add(VisaRule(country_id=country.id, nationality="Bangladesh", visa_type=visa_type,
                        processing_time=time, required_documents=docs, part_time_work_rules=work,
                        post_study_work_rules=after, official_source_url=url))
        added += 1
    db.commit()
    print(f"Visa rules added: {added}")


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    try:
        seed_visa_guide(session)
    finally:
        session.close()
