"""Arrival & Pre-departure Guide (leftover feature 5).

Everything a student needs for the first days, live and in one place:
    Open-Meteo forecast      - weather for the next 7 days + local time zone (free, no key)
    Open-Meteo air quality   - European air quality index right now
    Nager.Date               - public holidays (offices and shops closed)
    Wikipedia                - a short introduction to the city
    Overpass (OpenStreetMap) - nearest banks, SIM/phone shops, pharmacies, post offices,
                               town hall (address registration) and supermarkets
"""

import json
import math
import time
from datetime import date, datetime, timedelta, timezone

import httpx

from app.models import University
from app.models_arrival import EssentialsCache

HEADERS = {"User-Agent": "UniMap-student-project/1.0"}
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
HOLIDAYS_URL = "https://date.nager.at/api/v3/NextPublicHolidays/{code}"
WIKI_URL = "https://en.wikipedia.org/api/rest_v1/page/summary/{title}"
OVERPASS_URL = "https://overpass-api.de/api/interpreter"
ESSENTIALS_MAX_AGE = timedelta(days=14)

# Facts that rarely change, by country code
EMERGENCY = {"DE": "112", "NL": "112", "FR": "112", "GB": "999 or 112", "CA": "911", "AU": "000"}
PLUGS = {"DE": "Type C / F, 230 V", "NL": "Type C / F, 230 V", "FR": "Type C / E, 230 V",
         "GB": "Type G, 230 V", "CA": "Type A / B, 120 V", "AU": "Type I, 230 V"}

# The first official step after arriving, by country
FIRST_WEEK_EXTRA = {
    "DE": "Register your address (Anmeldung) at the Bürgeramt within 14 days",
    "NL": "Register at the municipality to get your BSN number",
    "FR": "Validate your VLS-TS visa online within 3 months (ANEF)",
    "GB": "Check your eVisa / BRP and register with a GP (doctor)",
    "CA": "Apply for your Social Insurance Number (SIN) to work",
    "AU": "Apply for a Tax File Number (TFN) to work",
}
BEFORE_FLIGHT = [
    "Passport and visa checked (valid for the whole stay)",
    "Printed and digital copies of admission letter, visa, insurance",
    "Health insurance active from your arrival day",
    "Accommodation confirmed for the first nights",
    "Money for the first month (card + some cash)",
    "Power adapter for the local plugs",
    "Medicines with the prescription in English",
]
FIRST_WEEK = [
    "Buy a local SIM card",
    "Open a bank account",
    "Enrol at the university and get your student card",
    "Get a public transport pass",
]

ESSENTIAL_TAGS = [
    ("bank", '["amenity"="bank"]', "🏦 Bank"),
    ("sim", '["shop"="mobile_phone"]', "📱 SIM / phone shop"),
    ("pharmacy", '["amenity"="pharmacy"]', "💊 Pharmacy"),
    ("post", '["amenity"="post_office"]', "📮 Post office"),
    ("townhall", '["amenity"="townhall"]', "🏛 Town hall / registration"),
    ("supermarket", '["shop"="supermarket"]', "🛒 Supermarket"),
]
WEATHER_CODES = {0: "clear", 1: "mostly clear", 2: "partly cloudy", 3: "cloudy", 45: "fog", 48: "fog",
                 51: "drizzle", 53: "drizzle", 55: "drizzle", 61: "rain", 63: "rain", 65: "heavy rain",
                 71: "snow", 73: "snow", 75: "heavy snow", 80: "showers", 81: "showers", 82: "heavy showers",
                 95: "thunderstorm"}


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def _get_json(url: str, params: dict | None = None, timeout: float = 12.0):
    try:
        response = httpx.get(url, params=params, headers=HEADERS, timeout=timeout, follow_redirects=True)
        return response.json() if response.status_code == 200 else None
    except (httpx.HTTPError, ValueError):
        return None  # offline or the service is down: that box is just hidden


def weather(lat: float, lon: float) -> dict | None:
    data = _get_json(FORECAST_URL, {
        "latitude": lat, "longitude": lon, "timezone": "auto", "forecast_days": 7,
        "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    })
    if not data:
        return None
    d = data["daily"]
    local_time = now_utc() + timedelta(seconds=data.get("utc_offset_seconds", 0))
    return {
        "timezone": data.get("timezone"),
        "local_time": local_time.strftime("%H:%M"),
        "days": [{
            "date": d["time"][i],
            "summary": WEATHER_CODES.get(d["weather_code"][i], "mixed"),
            "max_c": d["temperature_2m_max"][i],
            "min_c": d["temperature_2m_min"][i],
            "rain_chance": d["precipitation_probability_max"][i],
        } for i in range(len(d["time"]))],
        "source": "Open-Meteo",
    }


def air_quality(lat: float, lon: float) -> dict | None:
    data = _get_json(AIR_URL, {"latitude": lat, "longitude": lon, "current": "european_aqi,pm2_5"})
    if not data or "current" not in data:
        return None
    aqi = data["current"].get("european_aqi")
    level = "good" if aqi is not None and aqi <= 40 else "moderate" if aqi is not None and aqi <= 80 else "poor"
    return {"european_aqi": aqi, "pm2_5": data["current"].get("pm2_5"), "level": level, "source": "Open-Meteo Air Quality"}


def holidays(code: str, days: int = 90) -> list[dict]:
    rows = _get_json(HOLIDAYS_URL.format(code=code)) or []
    until = date.today() + timedelta(days=days)
    return [{"date": r["date"], "name": r["name"]} for r in rows if date.fromisoformat(r["date"]) <= until]


def city_intro(city_name: str) -> dict | None:
    data = _get_json(WIKI_URL.format(title=city_name.replace(" ", "_")))
    if not data or data.get("type") == "disambiguation":
        return None
    return {"summary": data.get("extract"), "image": (data.get("thumbnail") or {}).get("source"),
            "link": data.get("content_urls", {}).get("desktop", {}).get("page"), "source": "Wikipedia"}


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (math.sin(math.radians(lat2 - lat1) / 2) ** 2
         + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2)
    return round(12742 * math.asin(math.sqrt(a)), 2)


def essentials(db, university: University) -> dict:
    """The 3 nearest places of each kind within 3 km of campus."""
    saved = db.query(EssentialsCache).filter(EssentialsCache.university_id == university.id).first()
    if saved and _aware(saved.fetched_at) > now_utc() - ESSENTIALS_MAX_AGE:
        return json.loads(saved.data_json)

    lat, lon = university.latitude, university.longitude
    parts = "".join(f"nwr{tag}(around:3000,{lat},{lon});" for _, tag, _ in ESSENTIAL_TAGS)
    query = f"[out:json][timeout:60];({parts});out center tags;"
    elements = None
    for _ in range(2):  # the free server is sometimes busy: try twice
        try:
            response = httpx.post(OVERPASS_URL, data={"data": query}, headers=HEADERS, timeout=60.0)
            response.raise_for_status()
            elements = response.json()["elements"]
            break
        except (httpx.HTTPError, KeyError, ValueError):
            time.sleep(3)  # busy or rate-limited: wait a moment, then try again
    if elements is None:
        return json.loads(saved.data_json) if saved else {}

    groups: dict[str, list] = {key: [] for key, _, _ in ESSENTIAL_TAGS}
    for e in elements:
        tags = e.get("tags", {})
        plat = e.get("lat") or e.get("center", {}).get("lat")
        plon = e.get("lon") or e.get("center", {}).get("lon")
        if plat is None:
            continue
        for key, tag, _ in ESSENTIAL_TAGS:
            k, v = tag.strip('[]').replace('"', "").split("=")
            if tags.get(k) == v:
                groups[key].append({
                    "name": tags.get("name") or tags.get("brand") or "(no name)",
                    "opening_hours": tags.get("opening_hours"),
                    "distance_km": distance_km(lat, lon, plat, plon),
                    "map": f"https://www.openstreetmap.org/?mlat={plat}&mlon={plon}#map=18/{plat}/{plon}",
                })
    result = {
        key: {"label": label, "places": sorted(groups[key], key=lambda p: p["distance_km"])[:3]}
        for key, _, label in ESSENTIAL_TAGS
    }
    if saved is None:
        saved = EssentialsCache(university_id=university.id, data_json="{}")
        db.add(saved)
    saved.data_json = json.dumps(result)
    saved.fetched_at = now_utc()
    db.commit()
    return result
