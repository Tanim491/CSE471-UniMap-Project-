"""Research Supervisor Finder (leftover feature 4).

OpenAlex (free, open catalogue of 250M+ research papers) answers:
"Who at this university is actively publishing on my topic?"

    1. find the university in OpenAlex             /institutions?search=...
    2. recent papers (3 years) on the topic there  /works?filter=institutions.id:...&search=...
    3. count papers per researcher of that university, then load their profiles
       in one call                                 /authors?filter=openalex_id:A1|A2|...
    4. rank: most papers on the topic first, then h-index
"""

import json
import os
from datetime import date, datetime, timedelta, timezone

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models_supervisors import OpenAlexCache

API = "https://api.openalex.org"
HEADERS = {"User-Agent": "UniMap-student-project/1.0"}
CACHE_AGE = timedelta(days=7)
SENIOR_H_INDEX = 20  # h-index 20+ usually means a professor or group leader


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def openalex(db: Session, path: str, params: dict) -> dict:
    """GET an OpenAlex URL, using a saved answer when it is less than 7 days old."""
    key = f"{path}?{json.dumps(params, sort_keys=True)}"[:300]
    saved = db.query(OpenAlexCache).filter(OpenAlexCache.cache_key == key).first()
    if saved and _aware(saved.fetched_at) > now_utc() - CACHE_AGE:
        return json.loads(saved.data_json)

    query = dict(params)
    if os.getenv("OPENALEX_API_KEY"):  # optional free key = bigger daily limit
        query["api_key"] = os.getenv("OPENALEX_API_KEY")
    try:
        response = httpx.get(f"{API}{path}", params=query, headers=HEADERS, timeout=25.0)
        response.raise_for_status()
        data = response.json()
    except (httpx.HTTPError, ValueError):
        if saved:
            return json.loads(saved.data_json)
        raise HTTPException(status_code=503, detail="OpenAlex is unreachable or the daily free limit is used up. Try later.")

    if saved is None:
        saved = OpenAlexCache(cache_key=key, data_json="{}")
        db.add(saved)
    saved.data_json = json.dumps(data)
    saved.fetched_at = now_utc()
    db.commit()
    return data


def find_institution(db: Session, university_name: str) -> dict:
    data = openalex(db, "/institutions", {"search": university_name, "per-page": 1,
                                         "select": "id,display_name,country_code,works_count,cited_by_count"})
    if not data.get("results"):
        raise HTTPException(status_code=404, detail=f"{university_name} was not found in OpenAlex")
    return data["results"][0]


def short_id(openalex_url: str) -> str:
    return openalex_url.rsplit("/", 1)[-1]  # "https://openalex.org/I62916508" -> "I62916508"


def find_supervisors(db: Session, university_name: str, topic: str, limit: int = 12) -> dict:
    institution = find_institution(db, university_name)
    inst_id = short_id(institution["id"])
    since = (date.today() - timedelta(days=3 * 365)).isoformat()

    works = openalex(db, "/works", {
        "filter": f"institutions.id:{inst_id},from_publication_date:{since}",
        "search": topic,
        "per-page": 100,
        "select": "id,title,publication_year,cited_by_count,doi,authorships",
    })

    # Count, for each researcher of THIS university, their recent papers on the topic
    people: dict[str, dict] = {}
    for work in works.get("results", []):
        for authorship in work.get("authorships", []):
            at_this_university = any(short_id(i["id"]) == inst_id for i in authorship.get("institutions", []))
            author = authorship.get("author") or {}
            if not at_this_university or not author.get("id"):
                continue
            person = people.setdefault(short_id(author["id"]), {"papers": []})
            person["papers"].append({
                "title": work.get("title"),
                "year": work.get("publication_year"),
                "cited_by": work.get("cited_by_count"),
                "link": work.get("doi") or work.get("id"),
            })

    top_ids = sorted(people, key=lambda a: len(people[a]["papers"]), reverse=True)[:30]
    profiles = {}
    if top_ids:  # one call for all profiles
        data = openalex(db, "/authors", {
            "filter": "openalex_id:" + "|".join(top_ids),
            "per-page": 50,
            "select": "id,display_name,orcid,works_count,cited_by_count,summary_stats,topics",
        })
        profiles = {short_id(a["id"]): a for a in data.get("results", [])}

    result = []
    for author_id in top_ids:
        profile = profiles.get(author_id)
        if profile is None:
            continue
        h_index = (profile.get("summary_stats") or {}).get("h_index", 0)
        papers = sorted(people[author_id]["papers"], key=lambda p: p["cited_by"] or 0, reverse=True)
        result.append({
            "openalex_id": author_id,
            "name": profile["display_name"],
            "orcid": profile.get("orcid"),
            "h_index": h_index,
            "senior": h_index >= SENIOR_H_INDEX,
            "works_count": profile.get("works_count"),
            "cited_by_count": profile.get("cited_by_count"),
            "research_topics": [t["display_name"] for t in (profile.get("topics") or [])[:3]],
            "papers_on_topic": len(papers),
            "top_papers": papers[:2],
            "profile": f"https://openalex.org/{author_id}",
        })
    result.sort(key=lambda r: (r["papers_on_topic"], r["h_index"]), reverse=True)
    return {
        "university": institution["display_name"],
        "topic": topic,
        "papers_found": works.get("meta", {}).get("count", 0),
        "supervisors": result[:limit],
        "source": "OpenAlex (openalex.org), papers from the last 3 years",
    }


def email_draft(name: str, university: str, topic: str, paper_title: str | None, student_name: str) -> str:
    """A plain template (no AI): the student edits it before sending."""
    surname = name.split()[-1]
    paper_line = (f'I read your recent paper "{paper_title}" and it is very close to what I want to work on.\n'
                  if paper_title else "")
    return (
        f"Subject: Prospective master's/PhD student interested in {topic}\n\n"
        f"Dear Prof. {surname},\n\n"
        f"My name is {student_name}. I am planning to apply to {university} and I am interested in {topic}.\n"
        f"{paper_line}"
        "Could you tell me whether you are taking new students, and which program you would recommend?\n"
        "I have attached my CV and transcript.\n\n"
        f"Kind regards,\n{student_name}"
    )
