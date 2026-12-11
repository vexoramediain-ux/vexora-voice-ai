import re
from typing import Dict, List, Optional

DEFAULT_PRONUNCIATION_DICT: Dict[str, str] = {
    "VEXORA": "Vexora",
    "AI": "A I",
    "BBC": "B B C",
    "URL": "U R L",
    "API": "A P I",
    "CEO": "C E O",
    "ISRO": "Isro",
    "NASA": "Nasa",
}

_ONES = [
    "", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
    "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
    "seventeen", "eighteen", "nineteen",
]
_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]


def _int_to_english(n: int) -> str:
    if n == 0:
        return "zero"
    if n < 0:
        return "minus " + _int_to_english(-n)
    parts = []
    if n >= 1_000_000:
        parts.append(_int_to_english(n // 1_000_000) + " million")
        n %= 1_000_000
    if n >= 1000:
        parts.append(_int_to_english(n // 1000) + " thousand")
        n %= 1000
    if n >= 100:
        parts.append(_ONES[n // 100] + " hundred")
        n %= 100
    if n >= 20:
        parts.append(_TENS[n // 10] + (" " + _ONES[n % 10] if n % 10 else ""))
    elif n > 0:
        parts.append(_ONES[n])
    return " ".join(parts).strip()


def normalize_text_for_tts(
    text: str,
    language: str = "English",
    pronunciation_dict: Optional[Dict[str, str]] = None,
) -> str:
    """
    Normalize text for natural TTS delivery:
    - Clean whitespace & smart quotes
    - Normalize Hindi danda & Devanagari spacing around Latin/English words (Hinglish)
    - Expand common symbols (%, ₹, $, &) and years/numbers where appropriate
    - Apply pronunciation dictionary replacements
    """
    t = text.strip()
    t = t.replace("“", '"').replace("”", '"').replace("‘", "'").replace("’", "'")
    t = t.replace("...", "…")
    # Convert ASCII pipe used as Hindi danda to proper Devanagari danda
    if language.lower() in ("hindi", "hi", "hinglish"):
        t = re.sub(r"(?<=[\u0900-\u097F\s])\|", "।", t)

    # Ensure clean space between Devanagari/Gurmukhi and Latin scripts (Hinglish)
    t = re.sub(r"([\u0900-\u097F\u0A00-\u0A7F])([A-Za-z0-9])", r"\1 \2", t)
    t = re.sub(r"([A-Za-z0-9])([\u0900-\u097F\u0A00-\u0A7F])", r"\1 \2", t)

    # Apply pronunciation dictionary (whole-word case-sensitive or uppercase acronyms)
    merged_dict = {**DEFAULT_PRONUNCIATION_DICT, **(pronunciation_dict or {})}
    for key, val in merged_dict.items():
        t = re.sub(rf"\b{re.escape(key)}\b", val, t)

    # Currency & symbols
    is_hindi = language.lower() in ("hindi", "hi", "punjabi", "pa")
    t = re.sub(r"₹\s*(\d+)", lambda m: f"{m.group(1)} {'रुपये' if is_hindi else 'rupees'}", t)
    t = re.sub(r"\$\s*(\d+)", lambda m: f"{m.group(1)} {'डॉलर' if is_hindi else 'dollars'}", t)
    t = re.sub(r"(\d+)\s*%", lambda m: f"{m.group(1)} {'प्रतिशत' if is_hindi else 'percent'}", t)

    if not is_hindi:
        # Expand 4-digit years like 1922 -> nineteen twenty two, 2026 -> twenty twenty six
        def _year_repl(m: re.Match) -> str:
            y = int(m.group(0))
            if 1100 <= y <= 2099 and (y % 100 != 0):
                hi, lo = y // 100, y % 100
                if hi == 20 and lo < 10:
                    return f"two thousand {_int_to_english(lo)}"
                return f"{_int_to_english(hi)} {_int_to_english(lo)}"
            return _int_to_english(y)

        t = re.sub(r"\b(1[1-9]\d{2}|20\d{2})\b", _year_repl, t)

    t = re.sub(r"\s+", " ", t).strip()
    return t


def split_into_sentences(text: str) -> List[str]:
    """Split text into natural sentences across Latin, Devanagari (।), Gurmukhi, Arabic (۔), CJK (。)."""
    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return []
    sentences = re.split(r"(?<=[.!?।۔。…])\s+", cleaned)
    return [s.strip() for s in sentences if s.strip()]


def smart_chunk_text(text: str, max_chars: int = 380) -> List[str]:
    """Group sentences into balanced chunks under max_chars without cutting words or sentences."""
    sentences = split_into_sentences(text)
    if not sentences:
        return []

    chunks: List[str] = []
    current = ""

    for sent in sentences:
        if len(sent) > max_chars:
            parts = re.split(r"(?<=[,;:])\s+", sent)
            for part in parts:
                if len(part) > max_chars:
                    words = part.split(" ")
                    for w in words:
                        if len(current) + len(w) + 1 <= max_chars:
                            current = f"{current} {w}".strip()
                        else:
                            if current:
                                chunks.append(current)
                            current = w
                elif len(current) + len(part) + 1 <= max_chars:
                    current = f"{current} {part}".strip()
                else:
                    if current:
                        chunks.append(current)
                    current = part
        elif len(current) + len(sent) + 1 <= max_chars:
            current = f"{current} {sent}".strip()
        else:
            if current:
                chunks.append(current)
            current = sent

    if current:
        chunks.append(current)
    return chunks


_STYLE_TAG_MAP: Dict[str, Dict[str, float]] = {
    "सस्पेंस": {"speed_mult": 0.86, "pitch_delta": -5, "volume_db": -1.5, "pause_after_ms": 500},
    "suspense": {"speed_mult": 0.86, "pitch_delta": -5, "volume_db": -1.5, "pause_after_ms": 500},
    "जोश": {"speed_mult": 1.10, "pitch_delta": 5, "volume_db": 2.0, "pause_after_ms": 200},
    "excited": {"speed_mult": 1.10, "pitch_delta": 5, "volume_db": 2.0, "pause_after_ms": 200},
    "धीमी आवाज": {"speed_mult": 0.85, "pitch_delta": -3, "volume_db": -3.0, "pause_after_ms": 450},
    "whisper": {"speed_mult": 0.85, "pitch_delta": -3, "volume_db": -3.0, "pause_after_ms": 450},
    "गंभीर": {"speed_mult": 0.90, "pitch_delta": -5, "volume_db": 0.5, "pause_after_ms": 400},
    "serious": {"speed_mult": 0.90, "pitch_delta": -5, "volume_db": 0.5, "pause_after_ms": 400},
    "pause": {"speed_mult": 1.0, "pitch_delta": 0, "volume_db": 0.0, "pause_after_ms": 950},
}


def detect_script_emotion(text: str) -> str:
    lower = text.lower()
    if any(k in lower for k in ["[सस्पेंस]", "रहस्य", "खतरनाक", "अंधेरी", "mystery", "secret", "suspense"]):
        return "intense_suspense"
    if text.count("!") >= 2 or any(k in lower for k in ["[जोश]", "कमाल", "धमाका", "viral", "shocking"]):
        return "high_energy_viral"
    if any(k in lower for k in ["[धीमी आवाज]", "खामोश", "दिल", "याद", "आंसू", "emotional"]):
        return "calm_emotional"
    if "…" in text or "..." in text or "[गंभीर]" in lower:
        return "documentary_deep"
    return "auto"


def parse_expressive_segments(
    text: str,
    language: str = "Hindi",
    pronunciation_dict: Optional[Dict[str, str]] = None,
    base_pause_ms: int = 250,
    stability: float = 0.55,
    max_chars: int = 380,
) -> List[Dict[str, object]]:
    """
    Parse script into expressive segments with dynamic pause_after_ms, speed_mult,
    pitch_delta, and volume_db based on punctuation (…, !, ?) and inline [style] tags.
    Bracketed tags are stripped so they are never spoken aloud.
    """
    normalized = normalize_text_for_tts(text, language=language, pronunciation_dict=pronunciation_dict)
    # Split around inline bracket tags like [सस्पेंस], [जोश], [धीमी आवाज], [गंभीर]
    tag_pattern = re.compile(r"\[([^\[\]]{1,30})\]")
    tokens = tag_pattern.split(normalized)

    # tokens alternates: [text, tag, text, tag, ...]
    raw_blocks: List[Dict[str, object]] = []
    active_style: Dict[str, float] = {"speed_mult": 1.0, "pitch_delta": 0.0, "volume_db": 0.0}

    for idx, tok in enumerate(tokens):
        if idx % 2 == 1:
            tag_key = tok.strip().lower()
            if tag_key in _STYLE_TAG_MAP:
                style = _STYLE_TAG_MAP[tag_key]
                active_style = {
                    "speed_mult": style["speed_mult"],
                    "pitch_delta": style["pitch_delta"],
                    "volume_db": style["volume_db"],
                }
            # Unrecognized bracket tags are also stripped so they aren't spoken
            continue

        part = tok.strip()
        if not part:
            continue

        # Split at ellipsis (…) or sentence endings (!, ?, ., ।) while keeping punctuation
        sub_sentences = re.split(r"(?<=[.!?।۔。…])\s+", part)
        for s in sub_sentences:
            s = s.strip()
            if not s:
                continue
            for sub_chunk in smart_chunk_text(s, max_chars=max_chars):
                raw_blocks.append({"text": sub_chunk, "style": dict(active_style)})

    # Expressiveness factor: lower stability -> stronger prosody variation
    expr = max(0.25, min(1.5, 1.35 - stability * 0.85))
    segments: List[Dict[str, object]] = []

    for block in raw_blocks:
        seg_text = str(block["text"]).strip()
        style = block["style"]  # type: ignore[assignment]
        speed_mult = float(style["speed_mult"])
        pitch_delta = float(style["pitch_delta"]) * expr
        volume_db = float(style["volume_db"])
        pause_after = base_pause_ms

        if seg_text.endswith("…") or seg_text.endswith("..."):
            pause_after = max(base_pause_ms, 950)
            seg_text = seg_text.rstrip("….").strip()
            if not seg_text:
                continue
        elif seg_text.endswith("!"):
            pitch_delta += 4.0 * expr
            speed_mult *= 1.0 + (0.04 * expr)
            volume_db += 1.2 * expr
            pause_after = max(base_pause_ms, 300)
        elif seg_text.endswith("?") or seg_text.endswith("؟"):
            pitch_delta += 3.0 * expr
            pause_after = max(base_pause_ms, 420)

        segments.append(
            {
                "text": seg_text,
                "speed_mult": round(speed_mult, 3),
                "pitch_delta": int(round(pitch_delta)),
                "volume_db": round(volume_db, 2),
                "pause_after_ms": int(pause_after),
            }
        )

    return segments
