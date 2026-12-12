"""Real Net Cost Estimator (Module 2, Feature 1) - Kamran.

Formulas (from the project proposal):
    Total Cost    = tuition + living costs + one-time costs - scholarship
    Real Net Cost = Total Cost - part-time earnings
    part-time earnings = hours per week x hourly wage x working weeks

All amounts in the database are in the program country's own currency
(Country.currency, e.g. EUR for Germany, CAD for Canada). Results are
also converted to the student's currency with a live Frankfurter rate.
"""

from datetime import datetime, timedelta, timezone

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models import City, Country, ExchangeRate, OneTimeCost, Program, Scholarship, University

FRANKFURTER_URL = "https://api.frankfurter.dev/v2/rates"
RATE_MAX_AGE = timedelta(hours=12)  # reuse a saved rate for 12 hours before asking again

# Rent changes with living style; the other monthly costs stay the same.
RENT_FACTOR = {"shared_flat": 1.0, "studio": 1.5, "dorm": 0.7}
RENT_LABEL = {"shared_flat": "Shared flat, 1 room", "studio": "Studio apartment", "dorm": "Student dorm room"}

# Student-visa work rules, by country ISO code:
# (max hours per week during studies, typical student hourly wage in local currency, rule text)
WORK_RULES = {
    "DE": (20, 13.50, "Germany student visa: 140 full or 280 half days of work per year (about 20 h/week)."),
    "CA": (24, 17.75, "Canada study permit: up to 24 hours per week off campus during classes."),
    "NL": (16, 14.40, "Netherlands: up to 16 hours per week during the academic year (work permit needed)."),
    "AU": (24, 24.95, "Australia student visa: up to 48 hours per fortnight during study periods."),
    "GB": (20, 12.21, "UK student visa: up to 20 hours per week during term time."),
    "FR": (20, 11.88, "France student visa: up to 964 hours per year (about 20 h/week)."),
}
DEFAULT_WORK_RULE = (20, 0.0, "Check the destination country's student visa work rules.")

# Used only when Frankfurter cannot be reached AND no rate was saved before (e.g. lab PC offline).
# Approximate values: 1 EUR = x.
OFFLINE_EUR_RATES = {"EUR": 1.0, "USD": 1.16, "GBP": 0.87, "CAD": 1.62, "AUD": 1.77, "BDT": 135.0, "INR": 104.0}


def money(value: float) -> float:
    return round(value, 2)


# ---------------------------------------------------------------------------
# Lookups
# ---------------------------------------------------------------------------
def load_program(db: Session, program_id: int) -> Program:
    program = db.get(Program, program_id)
    if program is None:
        raise HTTPException(status_code=404, detail="Program not found")
    return program


def program_location(db: Session, program: Program) -> tuple[University, City, Country]:
    university = program.university
    country = db.get(Country, university.country_id)
    city = db.get(City, university.city_id) if university.city_id else None
    if city is None:
        raise HTTPException(status_code=400, detail="This program's city has no living-cost data yet")
    return university, city, country


def load_scholarship(db: Session, scholarship_id: int | None, country: Country) -> Scholarship | None:
    if scholarship_id is None:
        return None
    scholarship = db.get(Scholarship, scholarship_id)
    if scholarship is None:
        raise HTTPException(status_code=404, detail="Scholarship not found")
    if scholarship.country_id != country.id:
        raise HTTPException(status_code=400, detail=f"This scholarship is not offered in {country.name}")
    return scholarship


def program_years(program: Program, country: Country) -> int:
    """Typical program length. UK degrees are one year shorter."""
    years = {"Bachelors": 4, "Masters": 2, "PhD": 3}.get(program.degree_level, 2)
    if country.iso_code == "GB":
        years -= 1
    return years


def work_rule(country: Country) -> dict:
    max_hours, wage, text = WORK_RULES.get(country.iso_code, DEFAULT_WORK_RULE)
    return {"max_hours_per_week": max_hours, "typical_hourly_wage": wage, "rule": text}


# ---------------------------------------------------------------------------
# API 3.1: living costs
# ---------------------------------------------------------------------------
def living_costs(city: City, living_style: str) -> dict:
    """Monthly living costs of a city for one living style."""
    if living_style not in RENT_FACTOR:
        raise HTTPException(status_code=400, detail="living_style must be shared_flat, studio or dorm")
    items = [
        {"name": "Rent", "note": RENT_LABEL[living_style], "monthly": money(city.monthly_rent * RENT_FACTOR[living_style])},
        {"name": "Food & groceries", "note": "Cooking at home", "monthly": money(city.monthly_food)},
        {"name": "Transport", "note": "Monthly student pass", "monthly": money(city.monthly_transport)},
        {"name": "Health insurance", "note": "Student health insurance", "monthly": money(city.health_insurance)},
        {"name": "Miscellaneous", "note": "Phone, internet, personal", "monthly": money(city.misc_cost)},
    ]
    monthly_total = sum(item["monthly"] for item in items)
    return {
        "city_id": city.id,
        "city": city.name,
        "living_style": living_style,
        "items": items,
        "monthly_total": money(monthly_total),
        "yearly_total": money(monthly_total * 12),
        "last_verified_at": city.last_verified_at,
    }


# ---------------------------------------------------------------------------
# API 3.2: exchange rate (Frankfurter, cached in the database)
# ---------------------------------------------------------------------------
def get_rate(db: Session, base: str, target: str) -> dict:
    """Return 1 base = rate target.

    Order: saved rate if fresh -> live Frankfurter (then save it) -> saved rate
    even if old -> rough offline rate. The "source" field says which one was used.
    """
    base, target = base.upper(), target.upper()
    now = datetime.now(timezone.utc)
    if base == target:
        return {"base": base, "target": target, "rate": 1.0, "source": "same currency", "fetched_at": now}

    saved = db.query(ExchangeRate).filter(ExchangeRate.base == base, ExchangeRate.target == target).first()
    if saved and _aware(saved.fetched_at) > now - RATE_MAX_AGE:
        return _rate_out(saved, "saved (less than 12 hours old)")

    try:
        response = httpx.get(FRANKFURTER_URL, params={"base": base, "quotes": target}, timeout=8.0)
    except httpx.HTTPError:
        response = None  # no internet or Frankfurter is down

    if response is not None and response.status_code == 200 and response.json():
        rate = float(response.json()[0]["rate"])
        if saved is None:
            saved = ExchangeRate(base=base, target=target, rate=rate)
            db.add(saved)
        saved.rate = rate
        saved.fetched_at = now
        db.commit()
        return _rate_out(saved, "Frankfurter (live)")

    if response is not None and response.status_code in (200, 404, 422):
        # Frankfurter answered, but it does not know one of the currencies.
        raise HTTPException(status_code=400, detail=f"Unknown currency pair {base}/{target}")

    if saved:
        return _rate_out(saved, "saved rate (Frankfurter unreachable)")

    if base in OFFLINE_EUR_RATES and target in OFFLINE_EUR_RATES:
        rate = OFFLINE_EUR_RATES[target] / OFFLINE_EUR_RATES[base]
        return {"base": base, "target": target, "rate": round(rate, 6),
                "source": "approximate offline rate (Frankfurter unreachable)", "fetched_at": None}
    raise HTTPException(status_code=503, detail="Exchange-rate service is unreachable. Try again later.")


def _aware(moment: datetime) -> datetime:
    """SQLite returns datetimes without a timezone; treat them as UTC."""
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def _rate_out(row: ExchangeRate, source: str) -> dict:
    return {"base": row.base, "target": row.target, "rate": row.rate, "source": source, "fetched_at": row.fetched_at}


# ---------------------------------------------------------------------------
# One-time and hidden costs
# ---------------------------------------------------------------------------
def one_time_items(db: Session, program: Program, country: Country) -> list[dict]:
    """Application fee of the program + the country's one-time costs."""
    items = [{"name": "Application fee", "note": "Charged by the university", "amount": money(program.application_fee), "is_hidden": False}]
    rows = db.query(OneTimeCost).filter(OneTimeCost.country_id == country.id).order_by(OneTimeCost.id).all()
    for row in rows:
        items.append({"name": row.name, "note": row.note, "amount": money(row.amount), "is_hidden": row.is_hidden})
    return items


def hidden_costs(one_time: list[dict], city: City) -> list[dict]:
    """Costs most university pages leave out: hidden one-time costs + yearly health insurance."""
    hidden = [{"name": item["name"], "amount": item["amount"], "per": "once"} for item in one_time if item["is_hidden"]]
    hidden.append({"name": "Health insurance", "amount": money(city.health_insurance * 12), "per": "year"})
    return hidden


# ---------------------------------------------------------------------------
# The calculation (used by APIs 3.3, 3.4, 3.5 and by recommendations)
# ---------------------------------------------------------------------------
def calculate(
    db: Session,
    program: Program,
    living_style: str,
    scholarship: Scholarship | None,
    part_time: dict,
    currency: str,
) -> dict:
    """Calculate year 1, every later year and the full program.

    part_time = {"enabled", "hours_per_week", "hourly_wage", "working_weeks"}
    """
    university, city, country = program_location(db, program)
    local = country.currency
    years = program_years(program, country)
    rule = work_rule(country)

    tuition = program.tuition_fee
    living = living_costs(city, living_style)["yearly_total"]
    one_time_list = one_time_items(db, program, country)
    one_time = sum(item["amount"] for item in one_time_list)
    scholarship_amount = scholarship.amount if scholarship else 0.0

    earnings = 0.0
    if part_time["enabled"]:
        earnings = part_time["hours_per_week"] * part_time["hourly_wage"] * part_time["working_weeks"]

    # Year 1 pays the one-time costs; later years do not.
    year1_total = tuition + living + one_time - scholarship_amount
    later_total = tuition + living - scholarship_amount
    full_total = year1_total + later_total * (years - 1)

    rate = get_rate(db, local, currency)

    def period(one_time_part: float, total: float, n_years: int) -> dict:
        net = total - earnings * n_years
        return {
            "tuition": money(tuition * n_years),
            "living_costs": money(living * n_years),
            "one_time_costs": money(one_time_part),
            "scholarship": money(scholarship_amount * n_years),
            "total_cost": money(total),
            "part_time_earnings": money(earnings * n_years),
            "real_net_cost": money(net),
            "in_your_currency": {
                "total_cost": money(total * rate["rate"]),
                "real_net_cost": money(net * rate["rate"]),
            },
        }

    warnings = []
    if part_time["enabled"] and part_time["hours_per_week"] > rule["max_hours_per_week"]:
        warnings.append(
            f"{part_time['hours_per_week']:g} hours/week is above the visa limit of "
            f"{rule['max_hours_per_week']} hours/week in {country.name}."
        )
    if "offline" in rate["source"] or "unreachable" in rate["source"]:
        warnings.append(f"Live exchange rate unavailable; using {rate['source']}.")

    return {
        "program": {
            "id": program.id,
            "name": program.name,
            "university": university.name,
            "city": city.name,
            "country": country.name,
            "degree_level": program.degree_level,
            "years": years,
        },
        "local_currency": local,
        "your_currency": rate["target"],
        "exchange_rate": rate,
        "inputs": {
            "living_style": living_style,
            "scholarship": {"id": scholarship.id, "name": scholarship.name, "amount_per_year": scholarship.amount}
            if scholarship else None,
            "part_time": {**part_time, "visa_limit_hours_per_week": rule["max_hours_per_week"]},
        },
        "year_1": period(one_time, year1_total, 1),
        "each_later_year": period(0.0, later_total, 1),
        "full_program": period(one_time, full_total, years),
        "warnings": warnings,
    }


def resolve_part_time(country: Country, part_time: dict, current: dict | None = None) -> dict:
    """Fill empty part-time values: first from the saved estimate, then from the country's typical values."""
    rule = work_rule(country)
    defaults = current or {
        "hours_per_week": rule["max_hours_per_week"],
        "hourly_wage": rule["typical_hourly_wage"],
        "working_weeks": 40,
    }
    return {
        "enabled": part_time.get("enabled", True),
        "hours_per_week": part_time.get("hours_per_week") if part_time.get("hours_per_week") is not None else defaults["hours_per_week"],
        "hourly_wage": part_time.get("hourly_wage") if part_time.get("hourly_wage") is not None else defaults["hourly_wage"],
        "working_weeks": part_time.get("working_weeks") if part_time.get("working_weeks") is not None else defaults["working_weeks"],
    }


def default_real_net_cost_eur(db: Session, program: Program) -> float:
    """Year-1 real net cost in EUR with default inputs (shared flat, no scholarship,
    typical part-time work). Used by recommendations to compare with the student's budget."""
    _, _, country = program_location(db, program)
    part_time = resolve_part_time(country, {"enabled": True})
    result = calculate(db, program, "shared_flat", None, part_time, "EUR")
    return result["year_1"]["in_your_currency"]["real_net_cost"]
