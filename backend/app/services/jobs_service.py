"""Part-time Job Finder & Earnings service (All Countries, Real-Time Free APIs).

Free, keyless live job feeds:
    - Arbeitnow  : European / Germany student & English-speaking jobs (Werkstudent, internships)
    - Jobicy     : Country-filtered & international remote jobs (Canada, UK, Australia, Europe, etc.)
    - Remotive   : Worldwide remote part-time, contract, freelance & internship jobs
Plus official government student job portals for every country.
"""

import re
import time
from html import unescape

import httpx

HEADERS = {"User-Agent": "UniMap-student-project/1.0"}
ARBEITNOW_URL = "https://www.arbeitnow.com/api/job-board-api"
REMOTIVE_URL = "https://remotive.com/api/remote-jobs"
JOBICY_URL = "https://jobicy.com/api/v2/remote-jobs"
CACHE_SECONDS = 1800  # cache live feeds in memory for 30 minutes

STUDENT_WORDS = re.compile(
    r"werkstudent|working student|student|teilzeit|part[- ]?time|minijob|aushilfe|"
    r"praktik|intern|tutor|hiwi|junior|entry|graduate|assistant|associate|trainee",
    re.IGNORECASE,
)
REMOTE_TYPES = {"part_time", "contract", "freelance", "internship"}

# Map country ISO code -> Jobicy geo slug & location matching terms
JOBICY_GEO_MAP = {
    "DE": "germany",
    "CA": "canada",
    "GB": "uk",
    "AU": "australia",
    "NL": "netherlands",
    "FR": "france",
    "US": "usa",
}

COUNTRY_LOCATION_HINTS = {
    "DE": ("germany", "deutschland", "berlin", "munich", "münchen", "aachen", "hamburg", "frankfurt", "europe", "emea"),
    "CA": ("canada", "toronto", "vancouver", "montreal", "ottawa", "north america", "americas"),
    "GB": ("uk", "united kingdom", "england", "london", "edinburgh", "manchester", "europe", "emea"),
    "AU": ("australia", "sydney", "melbourne", "brisbane", "apac", "oceania"),
    "NL": ("netherlands", "holland", "amsterdam", "delft", "rotterdam", "utrecht", "europe", "emea"),
    "FR": ("france", "paris", "lyon", "toulouse", "europe", "emea"),
    "US": ("usa", "united states", "us only", "north america", "americas"),
}

# Official national job portals across destination countries
OFFICIAL_PORTALS = {
    "DE": [
        ("Bundesagentur für Arbeit - Jobbörse", "https://www.arbeitsagentur.de/jobsuche/"),
        ("Make it in Germany - Job Listings", "https://www.make-it-in-germany.com/en/working-in-germany/job-listings"),
    ],
    "CA": [
        ("Job Bank (Government of Canada)", "https://www.jobbank.gc.ca/jobsearch/"),
    ],
    "NL": [
        ("Werk.nl (UWV Netherlands)", "https://www.werk.nl/werkzoekenden/vacatures/"),
    ],
    "AU": [
        ("Workforce Australia", "https://www.workforceaustralia.gov.au/individuals/jobs/search"),
    ],
    "GB": [
        ("Find a job (GOV.UK)", "https://findajob.dwp.gov.uk/"),
    ],
    "FR": [
        ("France Travail", "https://candidat.francetravail.fr/offres/recherche"),
    ],
    "US": [
        ("USAJOBS / CareerOneStop", "https://www.careeronestop.org/Toolkit/Jobs/find-jobs.aspx"),
    ],
}

_cache: dict[str, tuple[float, list]] = {}


def clean(html_text: str, limit: int = 220) -> str:
    text = re.sub(r"<[^>]+>", " ", html_text or "")
    text = re.sub(r"\s+", " ", unescape(text)).strip()
    return text[:limit] + ("…" if len(text) > limit else "")


def _cached(key: str, loader) -> list:
    saved = _cache.get(key)
    if saved and time.time() - saved[0] < CACHE_SECONDS:
        return saved[1]
    try:
        rows = loader()
    except (httpx.HTTPError, KeyError, ValueError):
        return saved[1] if saved else []
    _cache[key] = (time.time(), rows)
    return rows


def arbeitnow_jobs() -> list[dict]:
    def load():
        jobs = []
        for page in (1, 2):
            resp = httpx.get(ARBEITNOW_URL, params={"page": page}, headers=HEADERS, timeout=15.0)
            if resp.status_code != 200:
                continue
            for j in resp.json().get("data", []):
                jobs.append({
                    "source": "Arbeitnow",
                    "title": j.get("title") or "Untitled Role",
                    "company": j.get("company_name"),
                    "location": j.get("location") or ("Remote" if j.get("remote") else "Germany"),
                    "remote": bool(j.get("remote")),
                    "types": j.get("job_types") or [],
                    "tags": j.get("tags") or [],
                    "summary": clean(j.get("description", "")),
                    "salary": None,
                    "url": j["url"],
                    "posted": j.get("created_at"),
                })
        return jobs

    return _cached("arbeitnow", load)


def jobicy_jobs(geo: str | None = None) -> list[dict]:
    cache_key = f"jobicy:{geo or 'all'}"

    def load():
        params = {"count": 40}
        if geo:
            params["geo"] = geo
        resp = httpx.get(JOBICY_URL, params=params, headers=HEADERS, timeout=15.0, follow_redirects=True)
        if resp.status_code != 200:
            return []
        raw = resp.json().get("jobs", [])
        jobs = []
        for j in raw:
            salary_min = j.get("annualSalaryMin")
            salary_max = j.get("annualSalaryMax")
            curr = j.get("salaryCurrency") or ""
            salary_str = None
            if salary_min and salary_max:
                salary_str = f"{salary_min}-{salary_max} {curr}/yr".strip()
            j_types = j.get("jobType") or []
            if isinstance(j_types, str):
                j_types = [j_types]
            jobs.append({
                "source": "Jobicy",
                "title": j.get("jobTitle") or "Untitled Role",
                "company": j.get("companyName"),
                "location": j.get("jobGeo") or "Remote",
                "remote": True,
                "types": j_types,
                "tags": [j.get("jobLevel")] if j.get("jobLevel") else [],
                "summary": clean(j.get("jobExcerpt") or j.get("jobDescription") or ""),
                "salary": salary_str,
                "url": j["url"],
                "posted": j.get("pubDate"),
            })
        return jobs

    return _cached(cache_key, load)


def remotive_jobs() -> list[dict]:
    def load():
        resp = httpx.get(REMOTIVE_URL, params={"limit": 150}, headers=HEADERS, timeout=15.0)
        if resp.status_code != 200:
            return []
        data = resp.json().get("jobs", [])
        return [
            {
                "source": "Remotive",
                "title": j["title"],
                "company": j.get("company_name"),
                "location": f"Remote ({j.get('candidate_required_location') or 'Worldwide'})",
                "remote": True,
                "types": [j.get("job_type", "").replace("_", " ")],
                "tags": [j.get("category")] if j.get("category") else [],
                "summary": clean(j.get("description", "")),
                "salary": j.get("salary") or None,
                "url": j["url"],
                "posted": j.get("publication_date"),
            }
            for j in data
            if j.get("job_type") in REMOTE_TYPES
        ]

    return _cached("remotive", load)


def _matches_country_hint(job: dict, iso: str, country_name: str) -> bool:
    loc = (job.get("location") or "").lower()
    hints = COUNTRY_LOCATION_HINTS.get(iso, (country_name.lower(),))
    return any(h in loc for h in hints)


def _dedupe_by_url(items: list[dict]) -> list[dict]:
    seen: set[str] = set()
    out: list[dict] = []
    for item in items:
        u = item.get("url")
        if not u or u in seen:
            continue
        seen.add(u)
        out.append(item)
    return out


def search(
    country_iso: str,
    country_name: str,
    city: str | None,
    keyword: str | None,
    student_only: bool,
) -> dict:
    iso = country_iso.upper()
    geo = JOBICY_GEO_MAP.get(iso, country_name.lower())

    all_remotive = remotive_jobs()
    country_pool: list[dict] = []
    sources_used: list[str] = []

    if iso == "ALL":
        country_pool.extend(arbeitnow_jobs())
        country_pool.extend(jobicy_jobs(None))
        sources_used.extend(["Arbeitnow", "Jobicy"])
    else:
        if iso in ("DE", "NL", "FR", "GB"):
            an_jobs = arbeitnow_jobs()
            if iso == "DE":
                country_pool.extend(an_jobs)
            else:
                country_pool.extend([j for j in an_jobs if _matches_country_hint(j, iso, country_name)])
            sources_used.append("Arbeitnow")

        jc_jobs = jobicy_jobs(geo)
        if jc_jobs:
            country_pool.extend(jc_jobs)
            sources_used.append("Jobicy")

        rem_country = [j for j in all_remotive if _matches_country_hint(j, iso, country_name)]
        if rem_country:
            country_pool.extend(rem_country)
            if "Remotive" not in sources_used:
                sources_used.append("Remotive")

    country_pool = _dedupe_by_url(country_pool)

    def matches_filters(job: dict, enforce_student_words: bool) -> bool:
        text = f"{job['title']} {' '.join(str(t) for t in job.get('types', []))} {' '.join(str(t) for t in job.get('tags', []))}"
        if enforce_student_words and not STUDENT_WORDS.search(text):
            return False
        if city:
            c_low = city.strip().lower()
            if c_low not in (job.get("location") or "").lower() and not job.get("remote"):
                return False
        if keyword:
            k_low = keyword.strip().lower()
            hay = f"{job.get('title', '')} {job.get('company', '')} {job.get('summary', '')}".lower()
            if k_low not in hay:
                return False
        return True

    filtered_local = [j for j in country_pool if matches_filters(j, enforce_student_words=student_only)]
    # If strict student-keyword matching yields too few results for a country, broaden to part-time/country matches
    if student_only and len(filtered_local) < 5:
        broad = [j for j in country_pool if matches_filters(j, enforce_student_words=False)]
        filtered_local = _dedupe_by_url(filtered_local + broad)

    remote_pool = _dedupe_by_url(all_remotive + jobicy_jobs(None))
    filtered_remote = [
        j
        for j in remote_pool
        if not keyword
        or keyword.strip().lower() in f"{j.get('title', '')} {j.get('company', '')} {j.get('summary', '')}".lower()
    ]

    portals = [{"name": n, "url": u} for n, u in OFFICIAL_PORTALS.get(iso, [])]
    if not portals and iso != "ALL":
        portals = [
            {
                "name": f"Search Part-Time Student Jobs in {country_name}",
                "url": f"https://www.google.com/search?q=part+time+student+jobs+in+{country_name.replace(' ', '+')}",
            }
        ]

    label = "Global" if iso == "ALL" else country_name
    return {
        "local_jobs": filtered_local[:35],
        "local_source": f"{' + '.join(sources_used)} ({label})" if sources_used else None,
        "remote_jobs": filtered_remote[:20],
        "official_portals": portals,
    }
