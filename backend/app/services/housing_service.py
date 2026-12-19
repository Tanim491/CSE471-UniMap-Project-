"""Student Housing & Commute service (All Countries, Real-Time Free APIs).

Free, keyless APIs:
    - Overpass (OpenStreetMap)        : student dorms and university residences near campus
    - Nominatim (OpenStreetMap)       : turn any typed address into map coordinates
    - routing.openstreetmap.de (OSRM) : real walking, cycling, and driving commute times
Plus typical city rents from UniMap's City table with live Frankfurter conversion.
"""

import json
import math
import time
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models import University
from app.models_housing import HousingCache

HEADERS = {"User-Agent": "UniMap-student-project/1.0"}
OVERPASS_URLS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
ROUTE_URL = "https://routing.openstreetmap.de/routed-{mode}/route/v1/driving/{from_lon},{from_lat};{to_lon},{to_lat}"
HOUSING_MAX_AGE = timedelta(days=14)
SEARCH_RADIUS_M = 3000


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Straight-line haversine distance in kilometers."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 2)


def campus(db: Session, university_id: int) -> University:
    university = db.get(University, university_id)
    if university is None:
        raise HTTPException(status_code=404, detail="University not found")
    if university.latitude is None or university.longitude is None:
        raise HTTPException(status_code=400, detail="This university has no map location yet")
    return university


def _nominatim_housing_near(university: University) -> list[dict]:
    """Fast OpenStreetMap Nominatim fallback when Overpass is slow or returns no tags."""
    lat, lon = university.latitude, university.longitude
    viewbox = f"{lon - 0.04},{lat + 0.03},{lon + 0.04},{lat - 0.03}"
    places, seen = [], set()

    for term in ("student residence", "student housing", "studentenheim", "hall of residence", "hostel"):
        try:
            resp = httpx.get(
                NOMINATIM_URL,
                params={
                    "q": term,
                    "format": "json",
                    "bounded": 1,
                    "viewbox": viewbox,
                    "limit": 10,
                    "extratags": 1,
                },
                headers=HEADERS,
                timeout=8.0,
            )
            if resp.status_code != 200:
                continue
            rows = resp.json()
        except (httpx.HTTPError, ValueError):
            continue

        for row in rows:
            display = row.get("display_name") or ""
            name = display.split(",")[0].strip()
            if not name or name in seen:
                continue
            p_lat = float(row["lat"])
            p_lon = float(row["lon"])
            dist = distance_km(lat, lon, p_lat, p_lon)
            if dist > 6.0:
                continue
            seen.add(name)
            extratags = row.get("extratags") or {}
            parts = [p.strip() for p in display.split(",")[1:3] if p.strip()]
            places.append({
                "name": name,
                "operator": extratags.get("operator"),
                "address": ", ".join(parts) or None,
                "website": extratags.get("website") or extratags.get("contact:website"),
                "latitude": p_lat,
                "longitude": p_lon,
                "distance_km": dist,
                "map": f"https://www.openstreetmap.org/?mlat={p_lat}&mlon={p_lon}#map=18/{p_lat}/{p_lon}",
            })
        if len(places) >= 12 and term != "hostel":
            break
    return places


def housing_near(db: Session, university: University) -> list[dict]:
    """Fetch student dormitories & residences near campus via Overpass + Nominatim (cached 14 days)."""
    saved = db.query(HousingCache).filter(HousingCache.university_id == university.id).first()
    if saved and _aware(saved.fetched_at) > now_utc() - HOUSING_MAX_AGE:
        cached_list = json.loads(saved.data_json)
        if cached_list:
            return cached_list

    around = f"(around:{SEARCH_RADIUS_M},{university.latitude},{university.longitude})"
    query = (
        "[out:json][timeout:10];("
        f'nwr["building"="dormitory"]{around};'
        f'nwr["amenity"="dormitory"]{around};'
        f'nwr["residential"="university"]{around};'
        ");out center tags;"
    )

    elements = None
    try:
        response = httpx.post(OVERPASS_URLS[0], data={"data": query}, headers=HEADERS, timeout=10.0)
        response.raise_for_status()
        elements = response.json()["elements"]
    except (httpx.HTTPError, KeyError, ValueError):
        elements = None

    places, seen = [], set()
    if elements:
        for e in elements:
            tags = e.get("tags", {})
            lat = e.get("lat") or e.get("center", {}).get("lat")
            lon = e.get("lon") or e.get("center", {}).get("lon")
            street = tags.get("addr:street")
            name = tags.get("name") or (f"Student housing, {street}" if street else None)
            if not name or lat is None or lon is None or name in seen:
                continue
            seen.add(name)
            address = " ".join(x for x in [street, tags.get("addr:housenumber")] if x)
            places.append({
                "name": name,
                "operator": tags.get("operator"),
                "address": address or None,
                "website": tags.get("website") or tags.get("contact:website"),
                "latitude": lat,
                "longitude": lon,
                "distance_km": distance_km(university.latitude, university.longitude, lat, lon),
                "map": f"https://www.openstreetmap.org/?mlat={lat}&mlon={lon}#map=18/{lat}/{lon}",
            })

    if not places:
        places = _nominatim_housing_near(university)

    places.sort(key=lambda p: p["distance_km"])
    places = places[:25]

    if places:
        if saved is None:
            saved = HousingCache(university_id=university.id, data_json="[]")
            db.add(saved)
        saved.data_json = json.dumps(places)
        saved.fetched_at = now_utc()
        db.commit()
    return places


def geocode(address: str, university: University) -> dict:
    """Turn any address into map coordinates, scoped to the university's country."""
    country = university.country.name
    try:
        response = httpx.get(
            NOMINATIM_URL,
            params={"q": f"{address}, {country}", "format": "json", "limit": 1},
            headers=HEADERS,
            timeout=10.0,
        )
        response.raise_for_status()
        rows = response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(status_code=503, detail="Address search is unreachable right now")
    if not rows:
        raise HTTPException(status_code=404, detail=f"Address not found in {country}")
    return {
        "name": rows[0]["display_name"],
        "latitude": float(rows[0]["lat"]),
        "longitude": float(rows[0]["lon"]),
    }


def commute(lat: float, lon: float, university: University) -> dict:
    """Calculate real walk, bike, and car travel times to campus via OSRM."""
    result = {}
    for label, mode in (("walk", "foot"), ("bike", "bike"), ("car", "car")):
        url = ROUTE_URL.format(
            mode=mode,
            from_lon=lon,
            from_lat=lat,
            to_lon=university.longitude,
            to_lat=university.latitude,
        )
        try:
            route = httpx.get(url, params={"overview": "false"}, headers=HEADERS, timeout=15.0).json()["routes"][0]
            result[label] = {
                "minutes": max(1, round(route["duration"] / 60)),
                "km": round(route["distance"] / 1000, 1),
            }
        except (httpx.HTTPError, KeyError, IndexError, ValueError):
            result[label] = None
    return result
