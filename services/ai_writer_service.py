from collections import deque
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
from fastapi import HTTPException
import schemas

AI_RATE_LIMIT_MAX = int(os.getenv("AI_RATE_LIMIT_PER_MIN", "24"))
AI_RATE_LIMIT_WINDOW_SEC = 60

_RATE_LOCK = threading.Lock()
_REQUEST_LOG: dict[int, deque[float]] = {}

COMMON_TYPOS = {
    "recieve": "receive",
    "experince": "experience",
    "expereince": "experience",
    "performence": "performance",
    "audince": "audience",
    "audiance": "audience",
    "availble": "available",
    "avaliable": "available",
    "unforgetable": "unforgettable",
    "celebrtion": "celebration",
    "accomodation": "accommodation",
    "seprate": "separate",
    "definately": "definitely",
    "occurence": "occurrence",
    "tommorow": "tomorrow",
    "tonite": "tonight",
    "organizor": "organizer",
    "schedulle": "schedule",
    "ticktes": "tickets",
    "tickts": "tickets",
    "concrt": "concert",
    "festval": "festival",
    "gonna": "going to",
    "wanna": "want to",
}

CATEGORY_OPENERS = {
    "concerts": "Experience an unforgettable live musical evening",
    "music": "Experience an unforgettable live musical evening",
    "comedy": "Get ready for a night packed with sharp punchlines and nonstop laughter",
    "festivals": "Step into a vibrant celebration of live culture, music, and community",
    "food": "Savor signature flavors, curated culinary stalls, and lively evening vibes",
    "cultural": "Celebrate rich artistic heritage and captivating live performances",
    "theatre": "Immerse yourself in a powerful live theatrical production",
    "workshops": "Join an interactive, hands-on creative session designed for all skill levels",
    "conference": "Connect with industry leaders, insightful sessions, and live discussions",
    "sports": "Feel the electric stadium atmosphere with high-stakes live action",
    "nightlife": "Dance into the night with high-energy sets and curated lighting",
}


def check_ai_rate_limit(user_id: int) -> None:
    now = time.monotonic()
    with _RATE_LOCK:
        bucket = _REQUEST_LOG.setdefault(user_id, deque())
        cutoff = now - AI_RATE_LIMIT_WINDOW_SEC
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= AI_RATE_LIMIT_MAX:
            raise HTTPException(
                status_code=429,
                detail="AI writing assistant rate limit reached. Please wait a minute and try again.",
            )
        bucket.append(now)


def _fix_grammar(text: str) -> tuple[str, list[str]]:
    notes: list[str] = []
    cleaned = re.sub(r"[ \t]+", " ", text).strip()
    cleaned = re.sub(r"\s+([,.;!?])", r"\1", cleaned)
    cleaned = re.sub(r"([,.;!?])([A-Za-z])", r"\1 \2", cleaned)

    def _replace_typo(match: re.Match[str]) -> str:
        word = match.group(0)
        replacement = COMMON_TYPOS.get(word.lower())
        if not replacement:
            return word
        if word[0].isupper():
            replacement = replacement[0].upper() + replacement[1:]
        notes.append(f'Fixed spelling "{word}" -> "{replacement}"')
        return replacement

    pattern = re.compile(r"\b(" + "|".join(re.escape(k) for k in COMMON_TYPOS) + r")\b", re.IGNORECASE)
    cleaned = pattern.sub(_replace_typo, cleaned)

    # Collapse accidental repeated words ("the the")
    deduped = re.sub(r"\b(\w+)\s+\1\b", r"\1", cleaned, flags=re.IGNORECASE)
    if deduped != cleaned:
        notes.append("Removed repeated adjacent words")
        cleaned = deduped

    # Fix standalone lowercase " i "
    cleaned_i = re.sub(r"\bi\b", "I", cleaned)
    if cleaned_i != cleaned:
        notes.append('Capitalized pronoun "I"')
        cleaned = cleaned_i

    # Capitalize start of text and sentence starts
    def _cap_sentence(match: re.Match[str]) -> str:
        return match.group(1) + match.group(2).upper()

    capped = re.sub(r"(^|[.!?]\s+)([a-z])", _cap_sentence, cleaned)
    if capped != cleaned:
        notes.append("Capitalized sentence openings")
        cleaned = capped

    if cleaned and cleaned[-1] not in ".!?":
        cleaned += "."
        notes.append("Added closing punctuation")

    return cleaned, notes


def _generate_builtin_suggestions(
    data: schemas.EventDescriptionAssistIn,
) -> schemas.EventDescriptionAssistOut:
    raw = (data.description or "").strip()
    title = (data.title or "").strip()
    category = (data.category or "").strip()
    venue = (data.venue or "").strip()
    city = (data.city or "").strip()
    artist = (data.artist or "").strip()

    grammar_text, grammar_notes = _fix_grammar(raw)
    base_clean = grammar_text if grammar_text else raw

    location_bits = ", ".join(p for p in [venue, city] if p)
    context_subject = title or "this upcoming event"
    host_phrase = f" featuring {artist}" if artist else ""
    place_phrase = f" at {location_bits}" if location_bits else ""

    # 1. Grammar & Mechanics
    grammar_reason = (
        "; ".join(grammar_notes[:3]) + "."
        if grammar_notes
        else "Polished punctuation, spacing, and sentence structure for clean readability."
    )
    grammar_suggestion = schemas.DescriptionSuggestionItem(
        id="grammar",
        type="grammar",
        title="Grammar & Polish",
        reason=grammar_reason,
        suggested_text=grammar_text,
    )

    # 2. Clarity & Professional Structure
    trimmed_body = base_clean.rstrip(".!?")
    if len(trimmed_body) < 85 and (venue or city or artist):
        clarity_text = (
            f"{trimmed_body}. Hosted{host_phrase}{place_phrase}, this {category.lower() or 'live'} "
            "gathering offers tiered seating and instant digital QR entry."
        )
        clarity_reason = (
            "Adds clear venue, artist, and entry details so guests know what to expect before booking."
        )
    else:
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", base_clean) if s.strip()]
        if len(sentences) == 1 and len(trimmed_body) > 110:
            # Break a long single-sentence draft into clean professional phrasing
            clarity_text = (
                f"{trimmed_body}. Doors open ahead of the showcase{place_phrase}—"
                "reserve preferred seats early for smooth QR check-in."
            )
            clarity_reason = "Breaks up a dense draft and adds a clear arrival & booking note."
        else:
            clarity_text = (
                f"{trimmed_body}. Arrive early{place_phrase} for seamless entry and curated "
                f"{category.lower() or 'live'} programming."
            )
            clarity_reason = "Tightens sentence flow and gives attendees practical booking guidance."

    clarity_suggestion = schemas.DescriptionSuggestionItem(
        id="clarity",
        type="clarity",
        title="Clarity & Structure",
        reason=clarity_reason,
        suggested_text=clarity_text.replace("  ", " ").strip(),
    )

    # 3. Engaging Event Hook
    opener = CATEGORY_OPENERS.get(
        category.lower(),
        "Join us for an unforgettable live experience",
    )
    lead_detail = f" with {context_subject}{host_phrase}{place_phrase}" if title or place_phrase else ""
    body_lower_safe = base_clean
    if body_lower_safe.lower().startswith(("join us", "experience ", "get ready")):
        engaging_text = f"{body_lower_safe.rstrip('.!?')}. Book your preferred seats now for instant QR access!"
    else:
        engaging_text = f"{opener}{lead_detail}. {body_lower_safe}"

    engaging_suggestion = schemas.DescriptionSuggestionItem(
        id="engaging",
        type="engaging",
        title="Make It More Engaging",
        reason=f"Leads with a stronger {category or 'event'}-focused hook tailored to {context_subject}.",
        suggested_text=re.sub(r"\s+", " ", engaging_text).strip(),
    )

    all_items = {
        "grammar": grammar_suggestion,
        "clarity": clarity_suggestion,
        "engaging": engaging_suggestion,
    }
    if data.mode == "auto":
        ordered = [grammar_suggestion, clarity_suggestion, engaging_suggestion]
    else:
        ordered = [all_items[data.mode]]

    return schemas.EventDescriptionAssistOut(source="builtin", suggestions=ordered)


def _call_external_llm(data: schemas.EventDescriptionAssistIn) -> schemas.EventDescriptionAssistOut | None:
    provider_pref = os.getenv("AI_PROVIDER", "auto").strip().lower()
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()

    if provider_pref == "builtin":
        return None

    mode_instruction = (
        "Return 3 distinct suggestions (types: grammar, clarity, engaging)."
        if data.mode == "auto"
        else f"Return 1 focused suggestion for mode '{data.mode}'."
    )
    prompt = (
        "You are a concise copywriting assistant for an event ticketing platform named Evently. "
        "Help the organizer improve their event description without inventing fake dates, guests, or discounts. "
        f"{mode_instruction}\n"
        f"Event Title: {data.title or 'N/A'}\n"
        f"Category: {data.category or 'N/A'}\n"
        f"Artist/Host: {data.artist or 'N/A'}\n"
        f"Venue/City: {data.venue or ''}, {data.city or ''}\n"
        f"Current Description Draft:\n\"\"\"{data.description}\"\"\"\n\n"
        "Respond strictly with valid JSON matching: "
        '{"suggestions":[{"id":"grammar|clarity|engaging","type":"grammar|clarity|engaging","title":"short label","reason":"1 short sentence explaining improvement","suggested_text":"clean improved description under 600 chars"}]}'
    )

    # Try Gemini if selected or available first
    if gemini_key and provider_pref in ("auto", "gemini"):
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"gemini-2.0-flash:generateContent?key={gemini_key}"
        )
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.45,
                "responseMimeType": "application/json",
            },
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:
                raw_json = json.loads(resp.read().decode("utf-8"))
                text = raw_json["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text)
                items = [
                    schemas.DescriptionSuggestionItem(**item)
                    for item in (parsed.get("suggestions") or [])[:3]
                ]
                if items:
                    return schemas.EventDescriptionAssistOut(source="gemini", suggestions=items)
        except Exception:
            pass

    # Try OpenAI if selected or available
    if openai_key and provider_pref in ("auto", "openai"):
        payload = {
            "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
            "temperature": 0.45,
            "response_format": {"type": "json_object"},
            "messages": [{"role": "user", "content": prompt}],
        }
        req = urllib.request.Request(
            "https://api.openai.com/v1/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {openai_key}",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:
                raw_json = json.loads(resp.read().decode("utf-8"))
                text = raw_json["choices"][0]["message"]["content"]
                parsed = json.loads(text)
                items = [
                    schemas.DescriptionSuggestionItem(**item)
                    for item in (parsed.get("suggestions") or [])[:3]
                ]
                if items:
                    return schemas.EventDescriptionAssistOut(source="openai", suggestions=items)
        except Exception:
            pass

    return None


def suggest_event_description(
    user_id: int,
    data: schemas.EventDescriptionAssistIn,
) -> schemas.EventDescriptionAssistOut:
    check_ai_rate_limit(user_id)
    external = _call_external_llm(data)
    if external:
        return external
    return _generate_builtin_suggestions(data)
