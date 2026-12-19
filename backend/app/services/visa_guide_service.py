"""Visa Pathway Guide (leftover feature 1).

One page with everything about the student visa, so the student never has to
search: our admin's visa steps + live data from free APIs:

    Passport Index dataset (GitHub)  - do I need a visa? (visa required / e-visa / visa free ...)
    Nominatim (OpenStreetMap)        - turn "Bangladesh" into the code "BD"
    Overpass (OpenStreetMap)         - the destination's embassy/consulate in my country:
                                       address, phone, website, map point
    Nager.Date                       - public holidays (embassy closed) in my country
    Wikipedia                        - short summary of the destination's visa policy
"""

import csv
import io
import json
import time
from datetime import date, datetime, timedelta, timezone

import httpx
from sqlalchemy.orm import Session

from app.models_visa_guide import EmbassyCache

HEADERS = {"User-Agent": "UniMap-student-project/1.0"}
PASSPORT_CSV = "https://raw.githubusercontent.com/ilyankou/passport-index-dataset/master/passport-index-tidy-iso2.csv"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
OVERPASS_URL = "https://overpass-api.de/api/interpreter"
HOLIDAYS_URL = "https://date.nager.at/api/v3/NextPublicHolidays/{code}"
WIKI_URL = "https://en.wikipedia.org/api/rest_v1/page/summary/{title}"

EMBASSY_MAX_AGE = timedelta(days=30)
PASSPORT_MAX_AGE = timedelta(days=7)

# Kept in memory while the server runs (small, changes rarely)
_passport: dict = {"rows": {}, "loaded_at": None}
_country_codes: dict[str, str] = {}

# What each Passport Index value means for a student
REQUIREMENT_TEXT = {
    "visa required": "You need a visa before you travel. A student visa is applied for at the embassy or online.",
    "e-visa": "You can apply for the visa online (e-visa). A student visa may still need extra steps.",
    "eta": "You need an electronic travel authorisation (ETA) to visit. Study still needs a student visa.",
    "visa on arrival": "Tourists get a visa on arrival. Study still needs a student visa.",
    "visa free": "No visa needed for short visits. Study usually still needs a residence permit.",
    "no admission": "Entry is currently not allowed with this passport.",
}


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


# ---------------------------------------------------------------------------
# Home country code (e.g. "Bangladesh" -> "BD")
# ---------------------------------------------------------------------------
def country_code(name: str | None) -> str | None:
    if not name:
        return None
    if len(name) == 2:
        return name.upper()
    if name in _country_codes:
        return _country_codes[name]
    try:
        response = httpx.get(NOMINATIM_URL, params={"country": name, "format": "json", "addressdetails": 1, "limit": 1},
                             headers=HEADERS, timeout=10.0)
        code = response.json()[0]["address"]["country_code"].upper()
    except (httpx.HTTPError, IndexError, KeyError, ValueError):
        return None
    _country_codes[name] = code
    return code


# ---------------------------------------------------------------------------
# Passport Index: do I need a visa?
# ---------------------------------------------------------------------------
def visa_requirement(home: str, destination: str) -> dict:
    old = _passport["loaded_at"] is None or now_utc() - _passport["loaded_at"] > PASSPORT_MAX_AGE
    if old:
        try:
            response = httpx.get(PASSPORT_CSV, headers=HEADERS, timeout=20.0)
            response.raise_for_status()
            rows = csv.DictReader(io.StringIO(response.text))
            _passport["rows"] = {(r["Passport"], r["Destination"]): r["Requirement"] for r in rows}
            _passport["loaded_at"] = now_utc()
        except httpx.HTTPError:
            pass  # keep the old copy (may be empty when offline)

    value = _passport["rows"].get((home, destination))
    if value is None:
        return {"requirement": "unknown", "explanation": "Visa data is not available right now.", "source": "Passport Index"}
    if value.isdigit():  # a number = visa-free days
        return {"requirement": f"visa free for {value} days",
                "explanation": f"Visits up to {value} days need no visa. Study still needs a student visa or residence permit.",
                "source": "Passport Index (github.com/ilyankou/passport-index-dataset)"}
    return {"requirement": value, "explanation": REQUIREMENT_TEXT.get(value, value),
            "source": "Passport Index (github.com/ilyankou/passport-index-dataset)"}


# ---------------------------------------------------------------------------
# Overpass: the destination's embassy / consulate in my country
# ---------------------------------------------------------------------------
def embassies(db: Session, home: str, destination: str, destination_name: str) -> list[dict]:
    saved = (
        db.query(EmbassyCache)
        .filter(EmbassyCache.home_code == home, EmbassyCache.destination_code == destination)
        .first()
    )
    if saved and _aware(saved.fetched_at) > now_utc() - EMBASSY_MAX_AGE:
        return json.loads(saved.data_json)

    query = (
        "[out:json][timeout:60];"
        f'area["ISO3166-1"="{home}"][admin_level=2]->.home;'
        f'(nwr["office"="diplomatic"]["country"="{destination}"](area.home);'
        f'nwr["amenity"="embassy"]["country"="{destination}"](area.home););'
        "out center tags;"
    )
    elements = None
    for _ in range(2):  # the free Overpass server is sometimes busy: try twice
        try:
            response = httpx.post(OVERPASS_URL, data={"data": query}, headers=HEADERS, timeout=60.0)
            response.raise_for_status()
            elements = response.json()["elements"]
            break
        except (httpx.HTTPError, KeyError, ValueError):
            time.sleep(3)  # busy or rate-limited: wait a moment, then try again
    if elements is None:
        return json.loads(saved.data_json) if saved else []

    result = []
    for e in elements:
        tags = e.get("tags", {})
        lat = e.get("lat") or e.get("center", {}).get("lat")
        lon = e.get("lon") or e.get("center", {}).get("lon")
        address = ", ".join(x for x in [tags.get("addr:housenumber"), tags.get("addr:street"), tags.get("addr:city")] if x)
        kind = tags.get("diplomatic", "embassy").replace("_", " ")
        result.append({
            "title": f"{kind.title()} of {destination_name}",  # readable even if the name is in Bengali
            "name": tags.get("name:en") or tags.get("official_name:en") or tags.get("name") or "",
            "type": kind,
            "address": address or None,
            "phone": tags.get("phone") or tags.get("contact:phone"),
            "website": tags.get("website") or tags.get("contact:website"),
            "opening_hours": tags.get("opening_hours"),
            "map": f"https://www.openstreetmap.org/?mlat={lat}&mlon={lon}#map=17/{lat}/{lon}" if lat else None,
        })

    if saved is None:
        saved = EmbassyCache(home_code=home, destination_code=destination, data_json="[]")
        db.add(saved)
    saved.data_json = json.dumps(result)
    saved.fetched_at = now_utc()
    db.commit()
    return result


# ---------------------------------------------------------------------------
# Nager.Date: upcoming public holidays (embassies and offices are closed)
# ---------------------------------------------------------------------------
def holidays(code: str, days: int = 90) -> list[dict]:
    try:
        response = httpx.get(HOLIDAYS_URL.format(code=code), timeout=10.0)
        rows = response.json() if response.status_code == 200 else []
    except (httpx.HTTPError, ValueError):
        return []
    until = date.today() + timedelta(days=days)
    return [{"date": r["date"], "name": r["name"]} for r in rows if date.fromisoformat(r["date"]) <= until]


# ---------------------------------------------------------------------------
# Wikipedia: summary of the destination's visa policy
# ---------------------------------------------------------------------------
def visa_policy_summary(country_name: str) -> dict | None:
    title = f"Visa_policy_of_{country_name.replace(' ', '_')}"
    try:
        response = httpx.get(WIKI_URL.format(title=title), headers=HEADERS, timeout=10.0, follow_redirects=True)
        if response.status_code != 200:
            return None
        data = response.json()
    except (httpx.HTTPError, ValueError):
        return None
    return {
        "title": data.get("title"),
        "summary": data.get("extract"),
        "link": data.get("content_urls", {}).get("desktop", {}).get("page"),
        "source": "Wikipedia",
    }
