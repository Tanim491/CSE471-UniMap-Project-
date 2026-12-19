
"""Run `python seed.py` to add UniMap sample data.

This seeder is safe to run repeatedly:
- Existing records are preserved.
- Missing countries, cities, universities, programs and scholarships are added.
- No database reset or deletion is performed.

University/program costs and UniMap Demo scholarships are illustrative
project data, not verified current admission or funding offers.
"""

from datetime import datetime, timedelta, timezone
from app.database import Base, engine, SessionLocal, ensure_all_columns
from app.models import (
    User,
    Country,
    City,
    University,
    Program,
    Scholarship,
    VisaRule,
    ProofOfFundsRule,
    PolicyChange,
    CountryTip,
    AdmissionOutcome,
    StudentShortlist,
    MentorProfile,
    MentorSlot,
    PaidService,
    PlatformSetting,
    PartnerAgency,
    PartnerService,
)
from app.security import hash_password
from seed_cost_recommendations import seed_cost_and_outcomes
from seed_city_life_decisions import seed_city_life_and_decisions


# ---------------------------------------------------------
# 1. COUNTRIES
# ---------------------------------------------------------

COUNTRIES = [
    {
        "name": "Germany",
        "iso_code": "DE",
        "currency": "EUR",
        "language": "German / English",
        "capital": "Berlin",
    },
    {
        "name": "Canada",
        "iso_code": "CA",
        "currency": "CAD",
        "language": "English / French",
        "capital": "Ottawa",
    },
    {
        "name": "Netherlands",
        "iso_code": "NL",
        "currency": "EUR",
        "language": "Dutch / English",
        "capital": "Amsterdam",
    },
    {
        "name": "Australia",
        "iso_code": "AU",
        "currency": "AUD",
        "language": "English",
        "capital": "Canberra",
    },
    {
        "name": "United Kingdom",
        "iso_code": "GB",
        "currency": "GBP",
        "language": "English",
        "capital": "London",
    },
    {
        "name": "France",
        "iso_code": "FR",
        "currency": "EUR",
        "language": "French / English",
        "capital": "Paris",
    },
]


# ---------------------------------------------------------
# 2. CITIES AND ILLUSTRATIVE MONTHLY LIVING COSTS
# ---------------------------------------------------------

CITIES = [
    # Germany
    {
        "country": "Germany",
        "name": "Munich",
        "rent": 750,
        "food": 300,
        "transport": 58,
        "insurance": 125,
        "misc": 150,
    },
    {
        "country": "Germany",
        "name": "Berlin",
        "rent": 650,
        "food": 280,
        "transport": 49,
        "insurance": 125,
        "misc": 140,
    },
    {
        "country": "Germany",
        "name": "Aachen",
        "rent": 500,
        "food": 250,
        "transport": 40,
        "insurance": 125,
        "misc": 120,
    },

    # Canada
    {
        "country": "Canada",
        "name": "Toronto",
        "rent": 1400,
        "food": 450,
        "transport": 156,
        "insurance": 75,
        "misc": 200,
    },
    {
        "country": "Canada",
        "name": "Vancouver",
        "rent": 1500,
        "food": 450,
        "transport": 130,
        "insurance": 75,
        "misc": 200,
    },
    {
        "country": "Canada",
        "name": "Montreal",
        "rent": 950,
        "food": 350,
        "transport": 100,
        "insurance": 75,
        "misc": 160,
    },

    # Netherlands
    {
        "country": "Netherlands",
        "name": "Amsterdam",
        "rent": 1100,
        "food": 350,
        "transport": 100,
        "insurance": 130,
        "misc": 150,
    },
    {
        "country": "Netherlands",
        "name": "Delft",
        "rent": 850,
        "food": 300,
        "transport": 80,
        "insurance": 130,
        "misc": 130,
    },

    # Australia
    {
        "country": "Australia",
        "name": "Sydney",
        "rent": 1600,
        "food": 500,
        "transport": 180,
        "insurance": 60,
        "misc": 250,
    },
    {
        "country": "Australia",
        "name": "Melbourne",
        "rent": 1300,
        "food": 450,
        "transport": 160,
        "insurance": 60,
        "misc": 220,
    },

    # United Kingdom
    {
        "country": "United Kingdom",
        "name": "London",
        "rent": 1200,
        "food": 350,
        "transport": 180,
        "insurance": 80,
        "misc": 200,
    },
    {
        "country": "United Kingdom",
        "name": "Edinburgh",
        "rent": 850,
        "food": 300,
        "transport": 70,
        "insurance": 80,
        "misc": 150,
    },

    # France
    {
        "country": "France",
        "name": "Paris",
        "rent": 1000,
        "food": 350,
        "transport": 90,
        "insurance": 100,
        "misc": 180,
    },
    {
        "country": "France",
        "name": "Lyon",
        "rent": 700,
        "food": 300,
        "transport": 70,
        "insurance": 100,
        "misc": 150,
    },
]


# ---------------------------------------------------------
# 3. UNIVERSITIES
# ---------------------------------------------------------

UNIVERSITIES = [
    {
        "name": "Technical University of Munich",
        "country": "Germany",
        "city": "Munich",
        "website": "https://www.tum.de",
        "ranking": 28,
        "latitude": 48.2622,
        "longitude": 11.6687,
    },
    {
        "name": "Freie Universität Berlin",
        "country": "Germany",
        "city": "Berlin",
        "website": "https://www.fu-berlin.de",
        "ranking": 97,
        "latitude": 52.4526,
        "longitude": 13.2906,
    },
    {
        "name": "RWTH Aachen University",
        "country": "Germany",
        "city": "Aachen",
        "website": "https://www.rwth-aachen.de",
        "ranking": 106,
        "latitude": 50.7780,
        "longitude": 6.0610,
    },
    {
        "name": "University of Toronto",
        "country": "Canada",
        "city": "Toronto",
        "website": "https://www.utoronto.ca",
        "ranking": 25,
        "latitude": 43.6629,
        "longitude": -79.3957,
    },
    {
        "name": "University of British Columbia",
        "country": "Canada",
        "city": "Vancouver",
        "website": "https://www.ubc.ca",
        "ranking": 38,
        "latitude": 49.2606,
        "longitude": -123.2460,
    },
    {
        "name": "McGill University",
        "country": "Canada",
        "city": "Montreal",
        "website": "https://www.mcgill.ca",
        "ranking": 29,
        "latitude": 45.5048,
        "longitude": -73.5772,
    },
    {
        "name": "Delft University of Technology",
        "country": "Netherlands",
        "city": "Delft",
        "website": "https://www.tudelft.nl",
        "ranking": 49,
        "latitude": 52.0020,
        "longitude": 4.3784,
    },
    {
        "name": "University of Amsterdam",
        "country": "Netherlands",
        "city": "Amsterdam",
        "website": "https://www.uva.nl",
        "ranking": 55,
        "latitude": 52.3550,
        "longitude": 4.9550,
    },
    {
        "name": "University of Melbourne",
        "country": "Australia",
        "city": "Melbourne",
        "website": "https://www.unimelb.edu.au",
        "ranking": 13,
        "latitude": -37.7964,
        "longitude": 144.9612,
    },
    {
        "name": "University of Sydney",
        "country": "Australia",
        "city": "Sydney",
        "website": "https://www.sydney.edu.au",
        "ranking": 18,
        "latitude": -33.8886,
        "longitude": 151.1873,
    },
    {
        "name": "University College London",
        "country": "United Kingdom",
        "city": "London",
        "website": "https://www.ucl.ac.uk",
        "ranking": 9,
        "latitude": 51.5246,
        "longitude": -0.1340,
    },
    {
        "name": "University of Edinburgh",
        "country": "United Kingdom",
        "city": "Edinburgh",
        "website": "https://www.ed.ac.uk",
        "ranking": 27,
        "latitude": 55.9445,
        "longitude": -3.1892,
    },
    {
        "name": "Université PSL",
        "country": "France",
        "city": "Paris",
        "website": "https://www.psl.eu",
        "ranking": 24,
        "latitude": 48.8466,
        "longitude": 2.3370,
    },
    {
        "name": "Université Claude Bernard Lyon 1",
        "country": "France",
        "city": "Lyon",
        "website": "https://www.univ-lyon1.fr",
        "ranking": 205,
        "latitude": 45.7800,
        "longitude": 4.8650,
    },
]


# ---------------------------------------------------------
# 4. SAMPLE PROGRAMS
# ---------------------------------------------------------

PROGRAMS = [
    # Germany
    ("Technical University of Munich", "MSc Informatics", "Masters", "Computer Science", 4000, 75, "2027-05-31", "GPA >= 3.2, IELTS 6.5, BSc in CS", "English"),
    ("Technical University of Munich", "MSc Data Engineering and Analytics", "Masters", "Data Science", 4000, 75, "2027-05-31", "Bachelor's degree in CS or related field, IELTS 6.5", "English"),
    ("Freie Universität Berlin", "MSc Computer Science", "Masters", "Computer Science", 0, 100, "2027-04-30", "Relevant bachelor's degree, IELTS 6.5", "English"),
    ("Freie Universität Berlin", "MSc Data Science", "Masters", "Data Science", 0, 100, "2027-04-30", "Background in mathematics and programming", "English"),
    ("RWTH Aachen University", "MSc Software Systems Engineering", "Masters", "Software Engineering", 0, 50, "2027-03-01", "Bachelor's degree in Computer Science", "English"),
    ("RWTH Aachen University", "MSc Data Science", "Masters", "Data Science", 0, 50, "2027-03-01", "Mathematics and programming background", "English"),

    # Canada
    ("University of Toronto", "MSc Computer Science", "Masters", "Computer Science", 32000, 125, "2027-12-01", "GPA >= 3.5, IELTS 7.0", "English"),
    ("University of Toronto", "Master of Applied Computing", "Masters", "Software Engineering", 65000, 125, "2027-02-01", "Relevant bachelor's degree, IELTS 7.0", "English"),
    ("University of British Columbia", "MSc Computer Science", "Masters", "Computer Science", 9500, 168, "2027-01-15", "Strong academic background, IELTS 6.5", "English"),
    ("University of British Columbia", "Master of Data Science", "Masters", "Data Science", 58000, 168, "2027-01-31", "Programming and statistics background", "English"),
    ("McGill University", "MSc Computer Science", "Masters", "Computer Science", 18000, 132, "2027-01-15", "Relevant bachelor's degree, IELTS 6.5", "English"),
    ("McGill University", "MSc Applied Artificial Intelligence", "Masters", "Artificial Intelligence", 22000, 132, "2027-02-01", "Programming and mathematics background", "English"),

    # Netherlands
    ("Delft University of Technology", "MSc Computer Science", "Masters", "Computer Science", 22000, 100, "2027-04-01", "Relevant bachelor's degree, IELTS 7.0", "English"),
    ("Delft University of Technology", "MSc Data Science and AI Technology", "Masters", "Artificial Intelligence", 22000, 100, "2027-04-01", "Mathematics and programming background", "English"),
    ("University of Amsterdam", "MSc Artificial Intelligence", "Masters", "Artificial Intelligence", 20000, 100, "2027-03-01", "Relevant bachelor's degree, IELTS 7.0", "English"),
    ("University of Amsterdam", "MSc Information Studies", "Masters", "Information Technology", 18000, 100, "2027-03-01", "Relevant academic background", "English"),

    # Australia
    ("University of Melbourne", "Master of Information Technology", "Masters", "Information Technology", 52000, 150, "2027-05-31", "Bachelor's degree, IELTS 6.5", "English"),
    ("University of Melbourne", "Master of Data Science", "Masters", "Data Science", 54000, 150, "2027-05-31", "Mathematics and programming background", "English"),
    ("University of Sydney", "Master of Computer Science", "Masters", "Computer Science", 53000, 150, "2027-04-30", "Relevant bachelor's degree, IELTS 6.5", "English"),
    ("University of Sydney", "Master of Information Technology", "Masters", "Information Technology", 51000, 150, "2027-04-30", "Relevant bachelor's degree", "English"),

    # United Kingdom
    ("University College London", "MSc Computer Science", "Masters", "Computer Science", 39000, 90, "2027-03-31", "Relevant bachelor's degree, IELTS 7.0", "English"),
    ("University College London", "MSc Data Science", "Masters", "Data Science", 39000, 90, "2027-03-31", "Mathematics and programming background", "English"),
    ("University of Edinburgh", "MSc Artificial Intelligence", "Masters", "Artificial Intelligence", 42000, 80, "2027-03-31", "Relevant bachelor's degree, IELTS 6.5", "English"),
    ("University of Edinburgh", "MSc Computer Science", "Masters", "Computer Science", 42000, 80, "2027-03-31", "Relevant bachelor's degree, IELTS 6.5", "English"),

    # France
    ("Université PSL", "MSc Computer Science", "Masters", "Computer Science", 5000, 100, "2027-04-15", "Relevant bachelor's degree, IELTS 6.5", "English"),
    ("Université PSL", "MSc Artificial Intelligence", "Masters", "Artificial Intelligence", 5000, 100, "2027-04-15", "Mathematics and programming background", "English"),
    ("Université Claude Bernard Lyon 1", "MSc Computer Science", "Masters", "Computer Science", 4000, 100, "2027-05-01", "Relevant bachelor's degree", "English"),
    ("Université Claude Bernard Lyon 1", "MSc Data Science", "Masters", "Data Science", 4000, 100, "2027-05-01", "Mathematics and programming background", "English"),
    
    
    # Bachelor's programs
    ("Technical University of Munich", "BSc Informatics", "Bachelor", "Computer Science", 3000, 75, "2027-07-15", "Secondary school qualification and mathematics background", "English"),
    ("University of Toronto", "BSc Computer Science", "Bachelor", "Computer Science", 60000, 125, "2027-01-15", "Secondary school qualification and mathematics background", "English"),
    ("Delft University of Technology", "BSc Computer Science and Engineering", "Bachelor", "Computer Science", 18000, 100, "2027-04-01", "Secondary school qualification and mathematics background", "English"),
    ("University of Melbourne", "Bachelor of Science (Computing)", "Bachelor", "Computer Science", 45000, 150, "2027-05-31", "Secondary school qualification and mathematics background", "English"),
    ("University College London", "BSc Computer Science", "Bachelor", "Computer Science", 38000, 90, "2027-06-30", "Secondary school qualification and mathematics background", "English"),
    ("Université PSL", "Bachelor in Computer Science", "Bachelor", "Computer Science", 4000, 100, "2027-04-15", "Secondary school qualification and mathematics background", "English"),

    # PhD programs
    ("Technical University of Munich", "PhD in Computer Science", "PhD", "Computer Science", 0, 75, "2027-12-01", "Relevant Master's degree and research proposal", "English"),
    ("University of Toronto", "PhD in Computer Science", "PhD", "Computer Science", 0, 125, "2027-12-01", "Relevant Master's degree and research experience", "English"),
    ("Delft University of Technology", "PhD in Computer Science", "PhD", "Computer Science", 0, 100, "2027-09-01", "Relevant Master's degree and research proposal", "English"),
    ("University of Melbourne", "PhD in Computing and Information Systems", "PhD", "Information Technology", 0, 150, "2027-10-31", "Relevant Master's degree and research experience", "English"),
    ("University College London", "PhD in Computer Science", "PhD", "Computer Science", 0, 90, "2027-12-01", "Relevant Master's degree and research proposal", "English"),
    ("Université PSL", "PhD in Artificial Intelligence", "PhD", "Artificial Intelligence", 0, 100, "2027-11-01", "Relevant Master's degree and research experience", "English"),

]


# ---------------------------------------------------------
# 5. DEMONSTRATION SCHOLARSHIPS
# ---------------------------------------------------------

DEMO_SCHOLARSHIPS = [
    {
        "country": "Germany",
        "name": "UniMap Demo Excellence Scholarship",
        "amount": 5000,
        "deadline": "2027-06-30",
        "combinable": True,
    },
    {
        "country": "Germany",
        "name": "UniMap Demo Research Support Grant",
        "amount": 3000,
        "deadline": "2027-08-31",
        "combinable": True,
    },
    {
        "country": "Canada",
        "name": "UniMap Demo Graduate Merit Award",
        "amount": 4000,
        "deadline": "2027-07-31",
        "combinable": False,
    },
    {
        "country": "Canada",
        "name": "UniMap Demo Research Grant",
        "amount": 2500,
        "deadline": "2027-09-30",
        "combinable": True,
    },
    {
        "country": "Netherlands",
        "name": "UniMap Demo Holland Study Award",
        "amount": 5000,
        "deadline": "2027-05-31",
        "combinable": False,
    },
    {
        "country": "Australia",
        "name": "UniMap Demo International Student Grant",
        "amount": 6000,
        "deadline": "2027-06-30",
        "combinable": False,
    },
    {
        "country": "United Kingdom",
        "name": "UniMap Demo Academic Excellence Award",
        "amount": 4500,
        "deadline": "2027-07-15",
        "combinable": False,
    },
    {
        "country": "France",
        "name": "UniMap Demo Master's Support Grant",
        "amount": 3500,
        "deadline": "2027-08-15",
        "combinable": True,
    },
    
    
    
    
    {
        "country": "Germany",
        "name": "UniMap Demo Bachelor's Award",
        "amount": 2500,
        "deadline": "2027-09-30",
        "combinable": False,
        "degree_level": "Bachelor",
    },
    {
        "country": "Canada",
        "name": "UniMap Demo Doctoral Research Award",
        "amount": 7000,
        "deadline": "2027-10-31",
        "combinable": True,
        "degree_level": "PhD",
    },
    {
        "country": "Netherlands",
        "name": "UniMap Demo Undergraduate Grant",
        "amount": 3000,
        "deadline": "2027-08-31",
        "combinable": False,
        "degree_level": "Bachelor",
    },
    
    {
        "country": "Australia",
        "name": "UniMap Demo PhD Research Grant",
        "amount": 6500,
        "deadline": "2027-11-30",
        "combinable": False,
        "degree_level": "PhD",
    },
    
    {
        "country": "United Kingdom",
        "name": "UniMap Demo Bachelor's Merit Award",
        "amount": 3500,
        "deadline": "2027-09-30",
        "combinable": False,
        "degree_level": "Bachelor",
    },
    
    {
        "country": "France",
        "name": "UniMap Demo Doctoral Scholarship",
        "amount": 5000,
        "deadline": "2027-10-15",
        "combinable": True,
        "degree_level": "PhD",
    },

]


# ---------------------------------------------------------
# 6. SEED FUNCTION
# ---------------------------------------------------------

def seed():
    Base.metadata.create_all(bind=engine)
    ensure_all_columns()
    db = SessionLocal()

    try:
        # Create default accounts if missing.
        default_users = [
            {
                "email": "admin@unimap.edu",
                "name": "Unimap Admin",
                "password": "Admin123!",
                "role": "admin",
            },
            {
                "email": "student@unimap.edu",
                "name": "Arafat Rahman",
                "password": "Student123!",
                "role": "student",
            },
            {
                "email": "mentor@stanford.edu",
                "name": "Nadia Karim",
                "password": "Mentor123!",
                "role": "mentor",
            },
        ]

        for item in default_users:
            user = db.query(User).filter(
                User.email == item["email"]
            ).first()

            if not user:
                user_data = {
                    "name": item["name"],
                    "email": item["email"],
                    "password_hash": hash_password(item["password"]),
                    "role": item["role"],
                    "is_verified": True,
                }

                if item["role"] == "student":
                    user_data["phone"] = "+8801711000000"
                    user_data["country_of_residence"] = "Bangladesh"

                if item["role"] == "mentor":
                    user_data["institutional_email"] = item["email"]
                    user_data["university"] = "Stanford University"
                    user_data["program"] = "MS Computer Science"
                    user_data["graduation_year"] = 2025
                    user_data["mentor_status"] = "pending"

                db.add(User(**user_data))

        db.commit()

        student = db.query(User).filter(
            User.email == "student@unimap.edu"
        ).first()

        # Add countries.
        for item in COUNTRIES:
            existing = db.query(Country).filter(
                Country.name == item["name"]
            ).first()

            if not existing:
                db.add(Country(**item))

        db.commit()

        # Add cities.
        for item in CITIES:
            country = db.query(Country).filter(
                Country.name == item["country"]
            ).first()

            if not country:
                continue

            existing = db.query(City).filter(
                City.country_id == country.id,
                City.name == item["name"],
            ).first()

            if not existing:
                db.add(
                    City(
                        country_id=country.id,
                        name=item["name"],
                        monthly_rent=item["rent"],
                        monthly_food=item["food"],
                        monthly_transport=item["transport"],
                        health_insurance=item["insurance"],
                        misc_cost=item["misc"],
                    )
                )

        db.commit()

        # Add universities.
        for item in UNIVERSITIES:
            existing = db.query(University).filter(
                University.name == item["name"]
            ).first()

            if existing:
                continue

            country = db.query(Country).filter(
                Country.name == item["country"]
            ).first()

            city = db.query(City).filter(
                City.country_id == country.id,
                City.name == item["city"],
            ).first() if country else None

            if not country or not city:
                print(f"Skipped university: {item['name']}")
                continue

            db.add(
                University(
                    name=item["name"],
                    country_id=country.id,
                    city_id=city.id,
                    website=item["website"],
                    ranking=item["ranking"],
                    latitude=item["latitude"],
                    longitude=item["longitude"],
                )
            )

        db.commit()

        # Add programs.
        for item in PROGRAMS:
            (
                university_name,
                name,
                degree_level,
                field,
                tuition_fee,
                application_fee,
                deadline,
                requirements,
                language,
            ) = item

            university = db.query(University).filter(
                University.name == university_name
            ).first()

            if not university:
                continue

            existing = db.query(Program).filter(
                Program.university_id == university.id,
                Program.name == name,
            ).first()

            if not existing:
                db.add(
                    Program(
                        university_id=university.id,
                        name=name,
                        degree_level=degree_level,
                        field=field,
                        tuition_fee=tuition_fee,
                        application_fee=application_fee,
                        deadline=deadline,
                        requirements=requirements,
                        language=language,
                    )
                )

        db.commit()

        # Ensure original DAAD sample exists.
        germany = db.query(Country).filter(
            Country.name == "Germany"
        ).first()

        daad = db.query(Scholarship).filter(
            Scholarship.name == "DAAD EPOS Scholarship"
        ).first()

        if germany and not daad:
            db.add(
                Scholarship(
                    country_id=germany.id,
                    name="DAAD EPOS Scholarship",
                    degree_level="Masters",
                    amount=11208,
                    deadline="2026-08-31",
                    eligibility_criteria=(
                        "2+ years work experience, strong academic record"
                    ),
                    is_combinable=False,
                )
            )

        db.commit()

        # Add demonstration scholarships.
        for item in DEMO_SCHOLARSHIPS:
            country = db.query(Country).filter(
                Country.name == item["country"]
            ).first()

            if not country:
                continue

            existing = db.query(Scholarship).filter(
                Scholarship.name == item["name"]
            ).first()

            if not existing:
                db.add(
                    Scholarship(
                        country_id=country.id,
                        name=item["name"],
                        degree_level="Masters",
                        amount=item["amount"],
                        deadline=item["deadline"],
                        eligibility_criteria=(
                            "Demonstration scholarship for Master's students"
                        ),
                        is_combinable=item["combinable"],
                    )
                )

        db.commit()

        # Preserve original Germany reference records.
        tum = db.query(University).filter(
            University.name == "Technical University of Munich"
        ).first()

        original_program = db.query(Program).filter(
            Program.university_id == tum.id,
            Program.name == "MSc Informatics",
        ).first() if tum else None

        if student and original_program:
            shortlist = db.query(StudentShortlist).filter(
                StudentShortlist.student_id == student.id,
                StudentShortlist.program_id == original_program.id,
            ).first()

            if not shortlist:
                db.add(
                    StudentShortlist(
                        student_id=student.id,
                        program_id=original_program.id,
                        status="preparing",
                    )
                )

        if germany:
            visa = db.query(VisaRule).filter(
                VisaRule.country_id == germany.id,
                VisaRule.nationality == "Bangladesh",
            ).first()

            if not visa:
                db.add(
                    VisaRule(
                        country_id=germany.id,
                        nationality="Bangladesh",
                        visa_type="National Student Visa (Section 16b)",
                        processing_time="8-12 weeks",
                        required_documents=(
                            "Passport, Admission Letter, Blocked Account, "
                            "Health Insurance"
                        ),
                        part_time_work_rules=(
                            "140 full days or 280 half days/year"
                        ),
                        post_study_work_rules="18 months Job Seeker Visa",
                        official_source_url="https://www.make-it-in-germany.com",
                    )
                )

            funds = db.query(ProofOfFundsRule).filter(
                ProofOfFundsRule.country_id == germany.id
            ).first()

            if not funds:
                db.add(
                    ProofOfFundsRule(
                        country_id=germany.id,
                        min_funds_amount=11904,
                        currency="EUR",
                        holding_period_months=0,
                        accepted_sponsors="Self, Parents (via Blocked Account)",
                        blocked_account_required=True,
                        loan_accepted=True,
                        depreciation_buffer_percent=5,
                        official_source_url="https://www.auswaertiges-amt.de",
                    )
                )

            # Illustrative visa funding rules for the simulator. Admins can
            # correct amounts, holding periods, and source links after verifying
            # the official page. These figures are reference data, not a guarantee.
            extra_rules = [
                {
                    "country": "United Kingdom",
                    "min_funds_amount": 13347,
                    "currency": "GBP",
                    "holding_period_months": 1,
                    "accepted_sponsors": "Self, Parents, Official financial sponsor",
                    "blocked_account_required": False,
                    "loan_accepted": True,
                    "official_source_url": "https://www.gov.uk/student-visa/money",
                },
                {
                    "country": "Canada",
                    "min_funds_amount": 22895,
                    "currency": "CAD",
                    "holding_period_months": 0,
                    "accepted_sponsors": "Self, Parents, Spouse",
                    "blocked_account_required": False,
                    "loan_accepted": True,
                    "official_source_url": "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit/get-documents.html",
                },
                {
                    "country": "Australia",
                    "min_funds_amount": 29710,
                    "currency": "AUD",
                    "holding_period_months": 0,
                    "accepted_sponsors": "Self, Parents, Spouse, Official financial sponsor",
                    "blocked_account_required": False,
                    "loan_accepted": True,
                    "official_source_url": "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500",
                },
                {
                    "country": "Netherlands",
                    "min_funds_amount": 13560,
                    "currency": "EUR",
                    "holding_period_months": 0,
                    "accepted_sponsors": "Self, Parents, Official financial sponsor",
                    "blocked_account_required": False,
                    "loan_accepted": True,
                    "official_source_url": "https://ind.nl/en/study",
                },
                {
                    "country": "France",
                    "min_funds_amount": 7380,
                    "currency": "EUR",
                    "holding_period_months": 0,
                    "accepted_sponsors": "Self, Parents, Official financial sponsor",
                    "blocked_account_required": False,
                    "loan_accepted": True,
                    "official_source_url": "https://france-visas.gouv.fr/en/",
                },
            ]
            for item in extra_rules:
                destination = db.query(Country).filter(Country.name == item["country"]).first()
                if not destination:
                    continue
                existing_rule = db.query(ProofOfFundsRule).filter(
                    ProofOfFundsRule.country_id == destination.id
                ).first()
                if existing_rule:
                    continue
                db.add(
                    ProofOfFundsRule(
                        country_id=destination.id,
                        min_funds_amount=item["min_funds_amount"],
                        currency=item["currency"],
                        holding_period_months=item["holding_period_months"],
                        accepted_sponsors=item["accepted_sponsors"],
                        blocked_account_required=item["blocked_account_required"],
                        loan_accepted=item["loan_accepted"],
                        depreciation_buffer_percent=5,
                        official_source_url=item["official_source_url"],
                    )
                )

            policy = db.query(PolicyChange).filter(
                PolicyChange.country_id == germany.id,
                PolicyChange.title.like("%11,904%"),
            ).first()

            if not policy:
                db.add(
                    PolicyChange(
                        country_id=germany.id,
                        title="Germany Blocked Account Threshold Updated to EUR 11,904/year",
                        category="financial_threshold",
                        summary=(
                            "Demonstration policy record. Verify the current "
                            "official financial requirement before relying on it."
                        ),
                        official_source_url="https://www.auswaertiges-amt.de",
                        status="pending",
                    )
                )

            if student:
                tip = db.query(CountryTip).filter(
                    CountryTip.country_id == germany.id,
                    CountryTip.author_id == student.id,
                ).first()

                if not tip:
                    db.add(
                        CountryTip(
                            country_id=germany.id,
                            author_id=student.id,
                            content=(
                                "Check German student visa appointment "
                                "availability and requirements early."
                            ),
                            status="pending",
                        )
                    )

        db.commit()

        # ---------------------------------------------------------
        # 7. APPROVED MENTORS, MATCHING PROFILES & OPEN SLOTS
        # ---------------------------------------------------------
        approved_mentors = [
            {
                "email": "mentor.tum@unimap.edu",
                "name": "Tahmid Hasan",
                "university": "Technical University of Munich",
                "program": "MSc Informatics",
                "graduation_year": 2025,
                "country": "Germany",
                "field": "Computer Science",
                "degree_level": "Masters",
                "background": (
                    "BSc in CSE from Bangladesh, 2 years software engineering experience, "
                    "DAAD scholarship recipient, GPA 3.75, IELTS 7.5, German blocked account & visa experience."
                ),
                "bio": "Happy to give honest first-hand advice on TUM applications, Munich living costs, and student jobs.",
                "languages": "English, Bengali, German",
                "topics": ["TUM MSc Informatics & SOP tips", "Munich living cost & blocked account"],
            },
            {
                "email": "mentor.toronto@unimap.edu",
                "name": "Sarah Chen",
                "university": "University of Toronto",
                "program": "Master of Data Science",
                "graduation_year": 2025,
                "country": "Canada",
                "field": "Data Science",
                "degree_level": "Masters",
                "background": (
                    "BSc Statistics & CS, 3 years analytics industry experience, "
                    "TA/RA funding guidance, Canadian study permit & co-op preparation."
                ),
                "bio": "Ask me about Canadian graduate admissions, Toronto rent reality, and part-time campus jobs.",
                "languages": "English, Mandarin",
                "topics": ["Data Science portfolio & admissions", "Canada study permit & funding"],
            },
            {
                "email": "mentor.delft@unimap.edu",
                "name": "Lucas van Dijk",
                "university": "Delft University of Technology",
                "program": "PhD in Computer Science",
                "graduation_year": 2027,
                "country": "Netherlands",
                "field": "Artificial Intelligence",
                "degree_level": "PhD",
                "background": (
                    "MSc AI graduate, direct European PhD researcher, "
                    "research proposal writing, supervisor outreach, and Dutch housing tips."
                ),
                "bio": "Sharing transparent insights on funded PhD positions in Europe and TU Delft research culture.",
                "languages": "English, Dutch",
                "topics": ["Reaching out to PhD supervisors", "Research proposal & Delft life"],
            },
            {
                "email": "mentor.ucl@unimap.edu",
                "name": "Ananya Sen",
                "university": "University College London",
                "program": "BSc Computer Science",
                "graduation_year": 2026,
                "country": "United Kingdom",
                "field": "Computer Science",
                "degree_level": "Bachelor",
                "background": (
                    "International undergraduate applicant from South Asia, "
                    "UCAS personal statement, A-Level/HSC transition, and UK student visa guidance."
                ),
                "bio": "Supporting undergraduate applicants navigating UK offers, London budgeting, and scholarships.",
                "languages": "English, Bengali, Hindi",
                "topics": ["UCAS & UK undergraduate applications", "London student budgeting"],
            },
        ]

        base_day = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0) + timedelta(days=2)
        for idx, m in enumerate(approved_mentors):
            mentor_user = db.query(User).filter(User.email == m["email"]).first()
            if not mentor_user:
                mentor_user = User(
                    name=m["name"],
                    email=m["email"],
                    institutional_email=m["email"],
                    university=m["university"],
                    program=m["program"],
                    graduation_year=m["graduation_year"],
                    password_hash=hash_password("Mentor123!"),
                    role="mentor",
                    mentor_status="approved",
                    is_verified=True,
                )
                db.add(mentor_user)
                db.flush()

            profile = db.query(MentorProfile).filter(MentorProfile.mentor_id == mentor_user.id).first()
            if not profile:
                db.add(
                    MentorProfile(
                        mentor_id=mentor_user.id,
                        country=m["country"],
                        university=m["university"],
                        field=m["field"],
                        degree_level=m["degree_level"],
                        background=m["background"],
                        bio=m["bio"],
                        languages=m["languages"],
                        is_accepting_bookings=True,
                    )
                )

            existing_future_slots = (
                db.query(MentorSlot)
                .filter(MentorSlot.mentor_id == mentor_user.id, MentorSlot.start_time > datetime.now(timezone.utc))
                .count()
            )
            if existing_future_slots == 0:
                for slot_offset, topic in enumerate(m["topics"]):
                    slot_start = base_day + timedelta(days=slot_offset * 2, hours=10 + idx)
                    slot_end = slot_start + timedelta(minutes=30)
                    db.add(
                        MentorSlot(
                            mentor_id=mentor_user.id,
                            start_time=slot_start,
                            end_time=slot_end,
                            timezone_name="UTC",
                            topic=topic,
                            is_booked=False,
                        )
                    )

        # ---------------------------------------------------------
        # 8. LABELED PAID SERVICES (Optional Deeper Support)
        # ---------------------------------------------------------
        paid_services = [
            {
                "title": "Deep SOP & Motivation Letter Review",
                "category": "sop_review",
                "description": (
                    "Line-by-line structural and narrative editing on your Statement of Purpose "
                    "with an admissions specialist after your free mentor chat."
                ),
                "price_usd": 49.0,
                "badge_label": "Labeled Paid Service",
                "cta_note": "Optional — basic first-hand mentor advice on Unimap is always $0.",
            },
            {
                "title": "1-on-1 Mock Visa Interview & Document Audit",
                "category": "visa_prep",
                "description": (
                    "Simulated embassy interview plus a full checklist audit of your proof-of-funds, "
                    "sponsorship letters, and visa packet."
                ),
                "price_usd": 39.0,
                "badge_label": "Labeled Paid Service",
                "cta_note": "Optional — visa rules & peer Q&A remain free for every student.",
            },
            {
                "title": "End-to-End Application Strategy Package (3 Universities)",
                "category": "full_package",
                "description": (
                    "Dedicated advisor support across timeline tracking, CV/SOP polishing, "
                    "and scholarship document assembly for up to 3 target universities."
                ),
                "price_usd": 129.0,
                "badge_label": "Labeled Paid Service",
                "cta_note": "Optional deeper support for applicants wanting hands-on review.",
            },
        ]
        for svc in paid_services:
            existing_svc = db.query(PaidService).filter(PaidService.title == svc["title"]).first()
            if not existing_svc:
                db.add(PaidService(**svc))

        db.commit()

        # One-time costs (cost estimator) and demo admission outcomes.
        seed_cost_and_outcomes(db)
        seed_city_life_and_decisions(db)

        # ---------------------------------------------------------
        # 9. PARTNER AGENCY MARKETPLACE & COMMISSION SETTINGS
        # ---------------------------------------------------------
        commission_setting = (
            db.query(PlatformSetting)
            .filter(PlatformSetting.key == "partner_commission_rate")
            .first()
        )
        if not commission_setting:
            db.add(PlatformSetting(key="partner_commission_rate", value="10.0"))

        partner_specs = [
            {
                "email": "partner@edubridge.com",
                "owner_name": "Rashedul Islam",
                "phone": "+8801712345678",
                "business_name": "EduBridge Global Advisory",
                "categories": "Visa Assistance, IELTS Preparation, Blocked Account",
                "service_areas": "Germany, Canada, United Kingdom",
                "website": "https://edubridge.example.com",
                "description": "Verified study-abroad visa documentation, German blocked account setup, and IELTS crash courses.",
                "supporting_document_url": "https://edubridge.example.com/license-2026.pdf",
                "supporting_document_name": "EduBridge_Trade_License_2026.pdf",
                "verification_status": "approved",
                "services": [
                    {
                        "title": "Germany Student Visa & Blocked Account Complete Setup",
                        "category": "Visa Assistance",
                        "destination_country": "Germany",
                        "description": "End-to-end German national visa packet audit, Sperrkonto opening walkthrough, and embassy checklist verification.",
                        "price_usd": 149.0,
                        "duration_label": "2 weeks",
                        "deliverables": "Blocked account setup, SOP/motivation review, visa folder audit",
                        "is_sponsored": True,
                        "sponsored_label": "Sponsored",
                    },
                    {
                        "title": "IELTS Academic 4-Week Score Booster (Band 7.5+)",
                        "category": "IELTS Preparation",
                        "destination_country": "All Destinations",
                        "description": "8 live mock speaking/writing evaluations with band-descriptor feedback.",
                        "price_usd": 99.0,
                        "duration_label": "4 weeks",
                        "deliverables": "4 writing reviews, 4 speaking mocks, study plan",
                        "is_sponsored": False,
                        "sponsored_label": None,
                    },
                    {
                        "title": "UK & Canada Study Permit Document Check",
                        "category": "Visa Assistance",
                        "destination_country": "Canada",
                        "description": "Proof-of-funds review, sponsor affidavit templates, and SOP for visa officers.",
                        "price_usd": 120.0,
                        "duration_label": "10 days",
                        "deliverables": "Financial affidavit checklist, SOP review, submission check",
                        "is_sponsored": False,
                        "sponsored_label": None,
                    },
                ],
            },
            {
                "email": "partner.pending@finpath.com",
                "owner_name": "Farhana Akter",
                "phone": "+8801811223344",
                "business_name": "FinPath Education Loans",
                "categories": "Education Loans, Cross-Border Payment",
                "service_areas": "United Kingdom, Australia, Canada",
                "website": "https://finpath.example.com",
                "description": "Student education loan advisory and international tuition wire guidance.",
                "supporting_document_url": "https://finpath.example.com/registration.pdf",
                "supporting_document_name": "FinPath_Registration_Cert.pdf",
                "verification_status": "pending",
                "services": [],
            },
        ]

        for pspec in partner_specs:
            puser = db.query(User).filter(User.email == pspec["email"]).first()
            if not puser:
                puser = User(
                    name=pspec["owner_name"],
                    email=pspec["email"],
                    phone=pspec["phone"],
                    password_hash=hash_password("Partner123!"),
                    role="partner",
                    is_verified=True,
                )
                db.add(puser)
                db.flush()

            agency = db.query(PartnerAgency).filter(PartnerAgency.user_id == puser.id).first()
            if not agency:
                agency = PartnerAgency(
                    user_id=puser.id,
                    business_name=pspec["business_name"],
                    categories=pspec["categories"],
                    contact_email=pspec["email"],
                    contact_phone=pspec["phone"],
                    website=pspec["website"],
                    service_areas=pspec["service_areas"],
                    description=pspec["description"],
                    supporting_document_url=pspec["supporting_document_url"],
                    supporting_document_name=pspec["supporting_document_name"],
                    verification_status=pspec["verification_status"],
                    verified_at=datetime.now(timezone.utc) if pspec["verification_status"] == "approved" else None,
                )
                db.add(agency)
                db.flush()

            for svc_data in pspec["services"]:
                exists = (
                    db.query(PartnerService)
                    .filter(
                        PartnerService.agency_id == agency.id,
                        PartnerService.title == svc_data["title"],
                    )
                    .first()
                )
                if not exists:
                    db.add(
                        PartnerService(
                            agency_id=agency.id,
                            title=svc_data["title"],
                            category=svc_data["category"],
                            destination_country=svc_data["destination_country"],
                            description=svc_data["description"],
                            price_usd=svc_data["price_usd"],
                            duration_label=svc_data["duration_label"],
                            deliverables=svc_data["deliverables"],
                            is_active=True,
                            is_sponsored=svc_data["is_sponsored"],
                            sponsored_label=svc_data["sponsored_label"],
                            moderation_status="approved",
                        )
                    )

        db.commit()

        # Print database summary.
        print("\n========== UNIMAP DATABASE SUMMARY ==========")
        print("Countries:", db.query(Country).count())
        print("Cities:", db.query(City).count())
        print("Universities:", db.query(University).count())
        print("Programs:", db.query(Program).count())
        print("Scholarships:", db.query(Scholarship).count())
        print("Approved Mentors:", db.query(MentorProfile).count())
        print("Open Mentor Slots:", db.query(MentorSlot).filter(MentorSlot.is_booked.is_(False)).count())
        print("Partner Agencies:", db.query(PartnerAgency).count())
        print("Partner Services:", db.query(PartnerService).count())
        print("=============================================")
        print("\nSeed completed successfully!")
        print("Admin:   admin@unimap.edu / Admin123!")
        print("Student: student@unimap.edu / Student123!")
        print("Mentor (Pending):  mentor@stanford.edu / Mentor123!")
        print("Mentor (Approved): mentor.tum@unimap.edu / Mentor123!")
        print("Partner (Verified): partner@edubridge.com / Partner123!")
        print("Partner (Pending):  partner.pending@finpath.com / Partner123!")

    finally:
        db.close()


if __name__ == "__main__":
    seed()
