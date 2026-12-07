"""Run `python seed.py` to initialize tables with a default Admin, Student, Pending Mentor, and sample reference data."""
from app.database import Base, engine, SessionLocal
from app.models import (
    User, Country, City, University, Program, Scholarship,
    VisaRule, ProofOfFundsRule, PolicyChange, CountryTip,
    AdmissionOutcome, StudentShortlist
)
from app.security import hash_password


def seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # 1. Admin
        admin = db.query(User).filter(User.email == "admin@unimap.edu").first()
        if not admin:
            admin = User(
                name="Unimap Admin",
                email="admin@unimap.edu",
                password_hash=hash_password("Admin123!"),
                role="admin",
                is_verified=True,
            )
            db.add(admin)

        # 2. Sample Student
        student = db.query(User).filter(User.email == "student@unimap.edu").first()
        if not student:
            student = User(
                name="Arafat Rahman",
                email="student@unimap.edu",
                phone="+8801711000000",
                country_of_residence="Bangladesh",
                password_hash=hash_password("Student123!"),
                role="student",
                is_verified=True,
            )
            db.add(student)

        # 3. Pending Mentor
        mentor = db.query(User).filter(User.email == "mentor@stanford.edu").first()
        if not mentor:
            mentor = User(
                name="Nadia Karim",
                email="mentor@stanford.edu",
                institutional_email="mentor@stanford.edu",
                university="Stanford University",
                program="MS Computer Science",
                graduation_year=2025,
                password_hash=hash_password("Mentor123!"),
                role="mentor",
                mentor_status="pending",
                is_verified=True,
            )
            db.add(mentor)

        db.commit()
        db.refresh(student)

        # 4. Sample Reference Data
        if db.query(Country).count() == 0:
            de = Country(name="Germany", iso_code="DE", currency="EUR", language="German / English", capital="Berlin")
            ca = Country(name="Canada", iso_code="CA", currency="CAD", language="English / French", capital="Ottawa")
            db.add_all([de, ca])
            db.commit()
            db.refresh(de)
            db.refresh(ca)

            munich = City(country_id=de.id, name="Munich", monthly_rent=750, monthly_food=300, monthly_transport=58, health_insurance=125, misc_cost=150)
            toronto = City(country_id=ca.id, name="Toronto", monthly_rent=1400, monthly_food=450, monthly_transport=156, health_insurance=75, misc_cost=200)
            db.add_all([munich, toronto])
            db.commit()
            db.refresh(munich)
            db.refresh(toronto)

            tum = University(name="Technical University of Munich", country_id=de.id, city_id=munich.id, website="https://www.tum.de", ranking=28)
            uoft = University(name="University of Toronto", country_id=ca.id, city_id=toronto.id, website="https://www.utoronto.ca", ranking=25)
            db.add_all([tum, uoft])
            db.commit()
            db.refresh(tum)
            db.refresh(uoft)

            p1 = Program(
                university_id=tum.id,
                name="MSc Informatics",
                degree_level="Masters",
                field="Computer Science",
                tuition_fee=4000,
                application_fee=75,
                deadline="2026-05-31",
                requirements="GPA >= 3.2, IELTS 6.5, BSc in CS",
                language="English",
            )
            p2 = Program(
                university_id=uoft.id,
                name="MSc Computer Science",
                degree_level="Masters",
                field="Computer Science",
                tuition_fee=32000,
                application_fee=125,
                deadline="2026-12-01",
                requirements="GPA >= 3.5, IELTS 7.0",
                language="English",
            )
            db.add_all([p1, p2])
            db.commit()
            db.refresh(p1)

            db.add(StudentShortlist(student_id=student.id, program_id=p1.id, status="preparing"))
            db.add(Scholarship(country_id=de.id, name="DAAD EPOS Scholarship", degree_level="Masters", amount=11208, deadline="2026-08-31", eligibility_criteria="2+ years work experience, strong academic record", is_combinable=False))
            db.add(VisaRule(country_id=de.id, nationality="Bangladesh", visa_type="National Student Visa (Section 16b)", processing_time="8-12 weeks", required_documents="Passport, Admission Letter, Blocked Account, Health Insurance", part_time_work_rules="140 full days or 280 half days/year", post_study_work_rules="18 months Job Seeker Visa", official_source_url="https://www.make-it-in-germany.com"))
            db.add(ProofOfFundsRule(country_id=de.id, min_funds_amount=11904, currency="EUR", holding_period_months=0, accepted_sponsors="Self, Parents (via Blocked Account)", blocked_account_required=True, loan_accepted=True, official_source_url="https://www.auswaertiges-amt.de"))
            db.add(PolicyChange(country_id=de.id, title="Germany Blocked Account Threshold Updated to EUR 11,904/year", category="financial_threshold", summary="Minimum annual blocked account requirement increased from EUR 11,208 to EUR 11,904 effective Winter intake.", official_source_url="https://www.auswaertiges-amt.de", status="pending"))
            db.add(CountryTip(country_id=de.id, author_id=student.id, content="Book your German Embassy Dhaka appointment at least 6 months in advance due to long waitlists.", status="pending"))
            db.add(AdmissionOutcome(program_id=p1.id, gpa=3.72, test_score="IELTS 7.5", admission_year=2025, decision="admitted", status="pending"))
            db.commit()

        print("Seed completed successfully!")
        print("Admin:   admin@unimap.edu / Admin123!")
        print("Student: student@unimap.edu / Student123!")
        print("Mentor:  mentor@stanford.edu / Mentor123! (pending approval)")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
