"""City Life Comparison (Module 1, Feature 4) - Kamran.

The "cold start" problem: a new platform has no student reviews yet, but the
first students still need to know what life in a city is like. So every city
starts with a STARTING STANDARD built from data we already have or can fetch
for free, without any users:

    1. Living costs        - admin data (City table), same numbers as the cost estimator
    2. Climate             - Open-Meteo archive API (last full year, free, no key)
    3. Places near campus  - OpenStreetMap Overpass API (free, no key):
                             supermarkets, public transport stops, healthcare
    4. Student reports     - students add their real monthly costs; the average
                             is shown once 5 reports exist (same rule as admission chance)

Each city gets simple 0-100 scores so cities can be compared fairly.
"""

from datetime import date, datetime, timedelta, timezone

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models import City, CityCostReport, CityLifeSnapshot, Country, University
from app.services import cost_service as costs

OPEN_METEO_URL = "https://archive-api.open-meteo.com/v1/archive"
OVERPASS_URL = "https://overpass-api.de/api/interpreter"
HEADERS = {"User-Agent": "UniMap-student-project/1.0"}

SNAPSHOT_MAX_AGE = timedelta(days=30)  # public data changes slowly: refresh once a month
RADIUS_M = 2000  # count places within 2 km of the main campus
MIN_REPORTS = 5  # show the student-reported average only from 5 reports


# ---------------------------------------------------------------------------
# Lookups
# ---------------------------------------------------------------------------
def load_city(db: Session, city_id: int) -> City:
    city = db.get(City, city_id)
    if city is None:
        raise HTTPException(status_code=404, detail="City not found")
    return city


def campus_of(db: Session, city: City) -> University | None:
    """The best-ranked university in the city, used as the map point for climate and places."""
    universities = (
        db.query(University)
        .filter(University.city_id == city.id, University.latitude.isnot(None))
        .all()
    )
    if not universities:
        return None
    return min(universities, key=lambda u: u.ranking or 9999)


# ---------------------------------------------------------------------------
# Live public data (Open-Meteo + Overpass)
# ---------------------------------------------------------------------------
def fetch_climate(lat: float, lon: float) -> dict:
    """Average, warmest-month and coldest-month temperature + rainy days, last full year."""
    year = date.today().year - 1
    response = httpx.get(
        OPEN_METEO_URL,
        params={
            "latitude": lat,
            "longitude": lon,
            "start_date": f"{year}-01-01",
            "end_date": f"{year}-12-31",
            "daily": "temperature_2m_mean,precipitation_sum",
            "timezone": "auto",
        },
        timeout=20.0,
    )
    response.raise_for_status()
    daily = response.json()["daily"]

    by_month: dict[str, list[float]] = {}
    for day, temp in zip(daily["time"], daily["temperature_2m_mean"]):
        if temp is not None:
            by_month.setdefault(day[:7], []).append(temp)  # "2025-01" -> temperatures
    month_means = [sum(t) / len(t) for t in by_month.values()]
    temps = [t for t in daily["temperature_2m_mean"] if t is not None]
    rainy_days = sum(1 for mm in daily["precipitation_sum"] if mm is not None and mm >= 1.0)

    return {
        "avg_temp_c": round(sum(temps) / len(temps), 1),
        "warmest_month_c": round(max(month_means), 1),
        "coldest_month_c": round(min(month_means), 1),
        "rainy_days_per_year": rainy_days,
    }


def fetch_places(lat: float, lon: float) -> dict:
    """Count supermarkets, transport stops and healthcare places near campus.

    One Overpass query with three "out count" parts; the answer has
    three count elements in the same order.
    """
    around = f"(around:{RADIUS_M},{lat},{lon})"
    query = (
        "[out:json][timeout:25];"
        f'nwr["shop"="supermarket"]{around};out count;'
        f'(nwr["highway"="bus_stop"]{around};'
        f'nwr["railway"~"^(station|halt|tram_stop|subway_entrance)$"]{around};);out count;'
        f'nwr["amenity"~"^(hospital|clinic|doctors|pharmacy)$"]{around};out count;'
    )
    response = httpx.post(OVERPASS_URL, data={"data": query}, headers=HEADERS, timeout=90.0)
    response.raise_for_status()
    counts = [int(e["tags"]["total"]) for e in response.json()["elements"]]
    return {"supermarkets": counts[0], "transit_stops": counts[1], "healthcare_places": counts[2]}


def _aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def get_snapshot(db: Session, city: City, force: bool = False) -> CityLifeSnapshot | None:
    """Saved snapshot if fresh -> live fetch (then save) -> old snapshot if the APIs fail."""
    saved = db.query(CityLifeSnapshot).filter(CityLifeSnapshot.city_id == city.id).first()
    now = datetime.now(timezone.utc)
    if saved and not force and _aware(saved.fetched_at) > now - SNAPSHOT_MAX_AGE:
        return saved

    campus = campus_of(db, city)
    if campus is None:
        return saved  # no map point for this city yet

    try:
        climate = fetch_climate(campus.latitude, campus.longitude)
        places = fetch_places(campus.latitude, campus.longitude)
    except (httpx.HTTPError, KeyError, ValueError, IndexError):
        return saved  # offline or API down: keep the old numbers (may be None)

    if saved is None:
        saved = CityLifeSnapshot(city_id=city.id)
        db.add(saved)
    for key, value in {**climate, **places}.items():
        setattr(saved, key, value)
    saved.source = f"Open-Meteo {date.today().year - 1} climate; OpenStreetMap within 2 km of {campus.name}"
    saved.fetched_at = now
    db.commit()
    db.refresh(saved)
    return saved


# ---------------------------------------------------------------------------
# Scores (0-100, higher is better). Simple, fixed formulas.
# ---------------------------------------------------------------------------
def clamp(value: float) -> int:
    return round(max(0.0, min(100.0, value)))


def scores(monthly_eur: float, snapshot: CityLifeSnapshot | None) -> dict:
    """
    affordability : EUR 700/month or less = 100, EUR 2,200/month or more = 0
    climate       : 15 C average = 100, minus 5 points per degree away from 15 C
    daily needs   : 5 points per supermarket near campus (20+ = 100)
    transport     : 1 point per stop/station near campus (100+ = 100)
    healthcare    : 5 points per hospital/clinic/doctor/pharmacy (20+ = 100)
    overall       : average of the scores we have
    """
    result = {"affordability": clamp(100 - (monthly_eur - 700) / 15)}
    if snapshot and snapshot.avg_temp_c is not None:
        result["climate"] = clamp(100 - 5 * abs(snapshot.avg_temp_c - 15))
    if snapshot and snapshot.supermarkets is not None:
        result["daily_needs"] = clamp(snapshot.supermarkets * 5)
        result["transport"] = clamp(snapshot.transit_stops)
        result["healthcare"] = clamp(snapshot.healthcare_places * 5)
    result["overall"] = round(sum(result.values()) / len(result))
    return result


# ---------------------------------------------------------------------------
# Student-reported costs
# ---------------------------------------------------------------------------
def reports_summary(db: Session, city: City) -> dict:
    rows = db.query(CityCostReport).filter(CityCostReport.city_id == city.id).all()
    count = len(rows)
    if count < MIN_REPORTS:
        return {
            "shown": False,
            "reports": count,
            "message": f"Not enough student reports yet ({count} of {MIN_REPORTS} needed)",
        }

    def avg(values: list[float]) -> float:
        return costs.money(sum(values) / len(values))

    return {
        "shown": True,
        "reports": count,
        "monthly_rent": avg([r.monthly_rent for r in rows]),
        "monthly_food": avg([r.monthly_food for r in rows]),
        "monthly_transport": avg([r.monthly_transport for r in rows]),
        "message": f"Average of {count} student reports",
    }


# ---------------------------------------------------------------------------
# One city's full profile (used by the profile and compare APIs)
# ---------------------------------------------------------------------------
def city_profile(db: Session, city: City, currency: str, refresh: bool = True) -> dict:
    """refresh=False only reads the saved snapshot (fast, for the city list)."""
    country = db.get(Country, city.country_id)
    living = costs.living_costs(city, "shared_flat")
    to_eur = costs.get_rate(db, country.currency, "EUR")["rate"]
    to_yours = costs.get_rate(db, country.currency, currency)

    if refresh:
        snapshot = get_snapshot(db, city)
    else:
        snapshot = db.query(CityLifeSnapshot).filter(CityLifeSnapshot.city_id == city.id).first()

    monthly_eur = living["monthly_total"] * to_eur
    public = None
    if snapshot:
        public = {
            "avg_temp_c": snapshot.avg_temp_c,
            "warmest_month_c": snapshot.warmest_month_c,
            "coldest_month_c": snapshot.coldest_month_c,
            "rainy_days_per_year": snapshot.rainy_days_per_year,
            "supermarkets": snapshot.supermarkets,
            "transit_stops": snapshot.transit_stops,
            "healthcare_places": snapshot.healthcare_places,
            "source": snapshot.source,
            "fetched_at": snapshot.fetched_at,
        }

    return {
        "city_id": city.id,
        "city": city.name,
        "country": country.name,
        "country_code": country.iso_code,
        "local_currency": country.currency,
        "universities": [
            u.name for u in db.query(University).filter(University.city_id == city.id).order_by(University.name)
        ],
        "living_costs": {
            "items": living["items"],
            "monthly_total": living["monthly_total"],
            "monthly_total_eur": costs.money(monthly_eur),
            "monthly_total_in_your_currency": costs.money(living["monthly_total"] * to_yours["rate"]),
            "your_currency": to_yours["target"],
            "last_verified_at": living["last_verified_at"],
        },
        "public_data": public,
        "scores": scores(monthly_eur, snapshot),
        "student_reports": reports_summary(db, city),
    }


# Rows of the comparison table: (key, label, where the value is, is higher better?)
COMPARE_ROWS = [
    ("monthly_cost", "Monthly cost (your currency)", ("living_costs", "monthly_total_in_your_currency"), False),
    ("avg_temp", "Average temperature (C)", ("public_data", "avg_temp_c"), None),
    ("rainy_days", "Rainy days per year", ("public_data", "rainy_days_per_year"), False),
    ("supermarkets", "Supermarkets near campus", ("public_data", "supermarkets"), True),
    ("transit", "Transport stops near campus", ("public_data", "transit_stops"), True),
    ("healthcare", "Healthcare places near campus", ("public_data", "healthcare_places"), True),
    ("overall", "Overall score", ("scores", "overall"), True),
]


def compare_table(profiles: list[dict]) -> list[dict]:
    """One row per measure; marks the best and worst city in each row."""
    rows = []
    for key, label, (part, field), higher_is_better in COMPARE_ROWS:
        values = {p["city_id"]: (p[part] or {}).get(field) for p in profiles}
        known = {cid: v for cid, v in values.items() if v is not None}
        best = worst = None
        if higher_is_better is not None and len(known) >= 2 and len(set(known.values())) > 1:
            pick_best = max if higher_is_better else min
            pick_worst = min if higher_is_better else max
            best = pick_best(known, key=known.get)
            worst = pick_worst(known, key=known.get)
        rows.append({"key": key, "label": label, "values": values, "best_city_id": best, "worst_city_id": worst})
    return rows
