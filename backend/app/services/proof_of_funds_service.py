"""Visa proof-of-funds scoring.

Compares a student's declared funding with one admin-verified destination
rule. Foreign-currency amounts are converted with Frankfurter (ECB) rates,
then reduced by the rule's depreciation buffer. A stress test can apply an
extra currency fall and a living-cost rise on top of that baseline.

The score is guidance. It is not a visa decision.
"""

from __future__ import annotations

import re
import time
from datetime import date, datetime, timezone

import httpx

FRANKFURTER_BASE = "https://api.frankfurter.app"
RATE_TTL_SECONDS = 60 * 60
CURRENCY_TTL_SECONDS = 6 * 60 * 60
GUIDANCE_DISCLAIMER = (
    "This Financial Compliance Score is guidance based on admin-verified reference "
    "rules and live Frankfurter exchange rates. It is not a visa decision and does "
    "not guarantee approval. Check the official source and the last-verified date "
    "before you apply."
)

SOURCE_LABELS = {
    "savings": "Savings",
    "loan": "Education loan",
    "sponsor": "Sponsor",
    "scholarship": "Scholarship",
}

FALLBACK_CURRENCIES = [
    "AUD", "CAD", "CHF", "CNY", "DKK", "EUR", "GBP", "HKD",
    "INR", "JPY", "NOK", "NZD", "SEK", "SGD", "USD", "ZAR",
]

# key (base, quote) -> (rate, rate_date, expires_at)
_rate_cache: dict[tuple[str, str], tuple[float, str, float]] = {}
_currency_cache: tuple[float, set[str]] | None = None


class ProofOfFundsError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def money(value: float) -> float:
    return round(float(value) + 1e-9, 2)


def _singular(token: str) -> str:
    if token.endswith("s") and not token.endswith("ss") and len(token) > 3:
        return token[:-1]
    return token


def sponsor_is_accepted(sponsor_name: str, accepted_sponsors: str | None) -> bool:
    """Match a declared sponsor against the admin's comma-separated list."""
    name = re.sub(r"\s+", " ", (sponsor_name or "").strip().lower())
    if not name or not accepted_sponsors:
        return False

    tokens: list[str] = []
    for part in re.split(r"[,;/|]", accepted_sponsors):
        cleaned = re.sub(r"\(.*?\)", "", part).strip().lower()
        cleaned = re.sub(r"\s+", " ", cleaned)
        if cleaned:
            tokens.append(cleaned)

    for token in tokens:
        if name == token or _singular(name) == _singular(token):
            return True
        if re.search(rf"(?<!\w){re.escape(token)}(?!\w)", name):
            return True
        if re.search(rf"(?<!\w){re.escape(name)}(?!\w)", token):
            return True
    return False


def _source_counts(source: dict, rule, holding_months: int) -> tuple[bool, str | None]:
    source_type = source["source_type"]
    held = int(source.get("holding_period_months") or 0)

    if source_type == "scholarship":
        return True, None

    if source_type == "loan":
        if not rule.loan_accepted:
            return False, "Loans are not accepted toward this destination's proof of funds."
        return True, None

    holding_ok = held >= holding_months
    if source_type == "savings":
        if holding_ok:
            return True, None
        return False, (
            f"Held for {held} month{'s' if held != 1 else ''}; "
            f"this destination requires {holding_months}."
        )

    accepted = sponsor_is_accepted(source.get("sponsor_name") or "", rule.accepted_sponsors)
    reasons = []
    if not accepted:
        listed = (rule.accepted_sponsors or "").strip() or "none listed"
        reasons.append(f"sponsor is not accepted (accepted: {listed})")
    if not holding_ok:
        reasons.append(
            f"held for {held} month{'s' if held != 1 else ''}, "
            f"but {holding_months} are required"
        )
    if reasons:
        return False, "; ".join(reasons).capitalize() + "."
    return True, None


def _format_amount(amount: float, currency: str) -> str:
    return f"{money(amount):,.2f} {currency}"


def evaluate_scenario(
    rule,
    sources: list[dict],
    *,
    uses_blocked_account: bool,
    rates: dict[tuple[str, str], tuple[float, str]],
    currency_fall_percent: float = 0,
    living_cost_rise_percent: float = 0,
) -> dict:
    """Score one scenario. `rates` maps (from, to) to (rate, rate_date)."""
    target = (rule.currency or "").upper()
    buffer_percent = float(rule.depreciation_buffer_percent or 0)
    holding_months = int(rule.holding_period_months or 0)
    required = money(float(rule.min_funds_amount) * (1 + living_cost_rise_percent / 100))

    breakdown = []
    eligible = 0.0
    holding_failures: list[str] = []
    sponsor_failures: list[str] = []
    loan_failures: list[str] = []

    for source in sources:
        origin = source["currency"].upper()
        label = source.get("label") or SOURCE_LABELS[source["source_type"]]
        if source["source_type"] == "sponsor" and source.get("sponsor_name"):
            label = f"{label} ({source['sponsor_name']})"

        if origin == target:
            rate, rate_date = 1.0, date.today().isoformat()
            foreign = False
        else:
            cached = rates.get((origin, target))
            if not cached:
                raise ProofOfFundsError(
                    f"No exchange rate is available for {origin} to {target}."
                )
            rate, rate_date = cached
            foreign = True

        converted = float(source["amount"]) * rate
        buffered = converted * (1 - buffer_percent / 100) if foreign else converted
        recognized = buffered * (1 - currency_fall_percent / 100) if foreign else buffered
        counts, exclusion = _source_counts(source, rule, holding_months)

        if source["source_type"] in {"savings", "sponsor"}:
            held = int(source.get("holding_period_months") or 0)
            if held < holding_months:
                holding_failures.append(
                    f"{label}: held {held} month{'s' if held != 1 else ''}, "
                    f"need {holding_months}."
                )
        if source["source_type"] == "sponsor" and not sponsor_is_accepted(
            source.get("sponsor_name") or "", rule.accepted_sponsors
        ):
            sponsor_failures.append(f"{label} is not an accepted sponsor.")
        if source["source_type"] == "loan" and not rule.loan_accepted:
            loan_failures.append(
                f"{label} of {_format_amount(recognized, target)} cannot be counted."
            )

        if counts:
            eligible += recognized

        breakdown.append({
            "source_type": source["source_type"],
            "label": label,
            "sponsor_name": source.get("sponsor_name"),
            "amount": money(source["amount"]),
            "currency": origin,
            "holding_period_months": int(source.get("holding_period_months") or 0),
            "rate": round(rate, 6),
            "rate_date": rate_date,
            "converted_amount": money(converted),
            "buffered_amount": money(buffered),
            "recognized_amount": money(recognized),
            "counts_toward_minimum": counts,
            "exclusion_reason": exclusion,
        })

    eligible = money(eligible)
    shortfall = money(max(0, required - eligible))
    surplus = money(max(0, eligible - required))
    minimum_passed = eligible + 1e-9 >= required

    verified_at = rule.last_verified_at
    if isinstance(verified_at, datetime) and verified_at.tzinfo is None:
        verified_at = verified_at.replace(tzinfo=timezone.utc)
    source_url = rule.official_source_url

    if minimum_passed:
        minimum_detail = (
            f"Eligible funds of {_format_amount(eligible, target)} meet the verified "
            f"minimum of {_format_amount(required, target)} after live conversion"
        )
    else:
        minimum_detail = (
            f"Eligible funds are {_format_amount(eligible, target)}. The verified minimum "
            f"is {_format_amount(required, target)}. Shortfall: {_format_amount(shortfall, target)}"
        )
    if buffer_percent > 0:
        minimum_detail += (
            f". A {buffer_percent:g}% depreciation buffer was applied to amounts "
            f"not already in {target}"
        )
    if currency_fall_percent > 0:
        minimum_detail += (
            f". Stress test: an extra {currency_fall_percent:g}% fall was applied "
            f"to foreign-currency funds"
        )
    if living_cost_rise_percent > 0:
        minimum_detail += (
            f". Stress test: the required amount was raised "
            f"{living_cost_rise_percent:g}% for higher living costs"
        )
    minimum_detail += "."

    if holding_months <= 0:
        holding_passed = True
        holding_detail = (
            "This destination does not require a minimum holding period. "
            "Declared savings and sponsor funds pass this check."
        )
    elif not holding_failures:
        holding_passed = True
        holding_detail = (
            f"Every savings and sponsor source has been held for at least "
            f"{holding_months} month{'s' if holding_months != 1 else ''}. "
            "Loans and scholarships are not held to this rule."
        )
    else:
        holding_passed = False
        holding_detail = " ".join(holding_failures)

    if not sponsor_failures:
        sponsor_passed = True
        if any(item["source_type"] == "sponsor" for item in breakdown):
            sponsor_detail = "Every declared sponsor is on the accepted-sponsor list."
        else:
            sponsor_detail = "No sponsor funds were declared, so this rule is satisfied."
    else:
        sponsor_passed = False
        sponsor_detail = " ".join(sponsor_failures)

    if not loan_failures:
        loan_passed = True
        if any(item["source_type"] == "loan" for item in breakdown):
            loan_detail = "Education loans are accepted and were counted toward the minimum."
        elif rule.loan_accepted:
            loan_detail = "Education loans are accepted. None were declared."
        else:
            loan_detail = (
                "This destination does not accept loans, and no loan was declared."
            )
    else:
        loan_passed = False
        loan_detail = " ".join(loan_failures)

    if not rule.blocked_account_required:
        blocked_passed = True
        blocked_detail = "This destination does not require a blocked account."
    elif uses_blocked_account:
        blocked_passed = True
        blocked_detail = "You confirmed an approved blocked account will hold the required funds."
    else:
        blocked_passed = False
        blocked_detail = (
            "This destination requires a blocked account. Confirm that the required "
            "amount will be deposited in an approved blocked account before you apply."
        )

    def pack(code: str, label: str, passed: bool, detail: str, shortfall_amount: float | None = None) -> dict:
        return {
            "code": code,
            "label": label,
            "passed": passed,
            "detail": detail,
            "shortfall_amount": shortfall_amount,
            "shortfall_currency": target if shortfall_amount is not None else None,
            "last_verified_at": verified_at,
            "official_source_url": source_url,
        }

    rules = [
        pack("minimum_funds", "Minimum funds", minimum_passed, minimum_detail, shortfall),
        pack("holding_period", "Holding period", holding_passed, holding_detail),
        pack("accepted_sponsors", "Accepted sponsors", sponsor_passed, sponsor_detail),
        pack("loan_acceptance", "Loan acceptance", loan_passed, loan_detail),
        pack("blocked_account", "Blocked account", blocked_passed, blocked_detail),
    ]
    satisfied = sum(1 for item in rules if item["passed"])
    total = len(rules)
    failed = [item for item in rules if not item["passed"]]

    return {
        "required_amount": required,
        "currency": target,
        "eligible_amount": eligible,
        "shortfall_amount": shortfall,
        "surplus_amount": surplus,
        "depreciation_buffer_percent": buffer_percent,
        "currency_fall_percent": currency_fall_percent,
        "living_cost_rise_percent": living_cost_rise_percent,
        "rules": rules,
        "rules_satisfied": satisfied,
        "rules_total": total,
        "compliance_score": round(100 * satisfied / total, 1) if total else 0,
        "failed_rules": failed,
        "sources": breakdown,
    }


def _fetch_json(url: str) -> dict | list:
    try:
        response = httpx.get(url, timeout=10.0, follow_redirects=True)
    except httpx.HTTPError as exc:
        raise ProofOfFundsError(
            "Live exchange rates are unavailable right now. Try again in a moment.",
            status_code=503,
        ) from exc
    if response.status_code == 404:
        raise ProofOfFundsError(
            "Frankfurter does not publish that currency. Use a listed code such as USD, EUR, GBP, CAD, AUD, or INR.",
            status_code=400,
        )
    if response.status_code >= 400:
        raise ProofOfFundsError(
            "The exchange-rate service rejected this currency pair.",
            status_code=502,
        )
    return response.json()


def supported_currency_codes() -> tuple[set[str], str]:
    """Return Frankfurter currency codes and whether they came from the live feed."""
    global _currency_cache
    now = time.time()
    if _currency_cache and _currency_cache[0] > now:
        return _currency_cache[1], "frankfurter"

    try:
        payload = _fetch_json(f"{FRANKFURTER_BASE}/currencies")
    except ProofOfFundsError:
        return set(FALLBACK_CURRENCIES), "fallback"

    if not isinstance(payload, dict) or not payload:
        return set(FALLBACK_CURRENCIES), "fallback"

    codes = {code.upper() for code in payload.keys()}
    _currency_cache = (now + CURRENCY_TTL_SECONDS, codes)
    return codes, "frankfurter"


def load_rates(pairs: set[tuple[str, str]]) -> dict[tuple[str, str], tuple[float, str]]:
    """Fetch missing Frankfurter rates. Same-currency pairs are not requested."""
    now = time.time()
    resolved: dict[tuple[str, str], tuple[float, str]] = {}
    missing: list[tuple[str, str]] = []

    for pair in pairs:
        base, quote = pair
        if base == quote:
            resolved[pair] = (1.0, date.today().isoformat())
            continue
        cached = _rate_cache.get(pair)
        if cached and cached[2] > now:
            resolved[pair] = (cached[0], cached[1])
        else:
            missing.append(pair)

    grouped: dict[str, list[str]] = {}
    for base, quote in missing:
        grouped.setdefault(base, [])
        if quote not in grouped[base]:
            grouped[base].append(quote)

    for base, quotes in grouped.items():
        url = f"{FRANKFURTER_BASE}/latest?from={base}&to={','.join(quotes)}"
        payload = _fetch_json(url)
        if not isinstance(payload, dict):
            raise ProofOfFundsError("The exchange-rate service returned an unexpected response.", 502)
        rate_date = str(payload.get("date") or date.today().isoformat())
        rate_map = payload.get("rates") or {}
        for quote in quotes:
            raw = rate_map.get(quote)
            if raw is None:
                raise ProofOfFundsError(
                    f"{base} to {quote} is not available from Frankfurter. "
                    "Use a currency from the list, such as USD, EUR, GBP, CAD, AUD, or INR."
                )
            rate = float(raw)
            _rate_cache[(base, quote)] = (rate, rate_date, now + RATE_TTL_SECONDS)
            resolved[(base, quote)] = (rate, rate_date)

    return resolved


def prepare_rates(sources: list[dict], target_currency: str) -> dict[tuple[str, str], tuple[float, str]]:
    target = target_currency.upper()
    codes, source_name = supported_currency_codes()
    needed: set[str] = {target}
    pairs: set[tuple[str, str]] = set()
    for source in sources:
        origin = source["currency"].upper()
        needed.add(origin)
        if origin != target:
            pairs.add((origin, target))

    unknown = sorted(code for code in needed if code not in codes)
    if unknown and source_name == "frankfurter":
        readable = ", ".join(unknown)
        raise ProofOfFundsError(
            f"{readable} is not in the Frankfurter (ECB) currency list. "
            "Enter that funding in a listed currency such as USD, EUR, GBP, or INR. "
            "Bangladeshi taka (BDT) is not published by this feed."
        )

    if not pairs:
        return {}
    return load_rates(pairs)


def select_rule(rules: list):
    if not rules:
        return None

    def sort_key(rule):
        verified = getattr(rule, "last_verified_at", None)
        stamp = verified.timestamp() if isinstance(verified, datetime) else 0
        return (stamp, rule.id)

    return max(rules, key=sort_key)
