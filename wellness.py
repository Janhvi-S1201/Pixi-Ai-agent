import re
import threading

import requests

CUES = {
    "sadness": ["sad", "down", "heartbroken", "crying", "grief", "disappointed", "empty"],
    "anxiety": ["anxious", "anxiety", "worried", "worry", "panic", "nervous", "scared", "uncertain"],
    "stress": ["stressed", "stress", "overwhelmed", "exhausted", "burnt out", "burned out", "too much"],
    "loneliness": ["lonely", "alone", "isolated", "no one"],
    "anger": ["angry", "furious", "frustrated", "annoyed", "irritated"],
    "joy": ["happy", "excited", "relieved", "grateful", "proud", "great news"],
}


def _is_negated(text, index):
    return bool(re.search(r"\b(not|never|no|don't|do not|isn't|is not|wasn't|was not)[\s,;:]*$", text[max(0, index - 24):index], re.I))


def detect_emotion(message, override=""):
    if override and override != "unsure":
        return {"label": override, "confidence": 1, "source": "user-correction", "mixed": False}
    text, found = str(message or "").lower(), []
    for label, phrases in CUES.items():
        score = sum(2 if " " in phrase else 1 for phrase in phrases if (index := text.find(phrase)) >= 0 and not _is_negated(text, index))
        if score:
            found.append({"label": label, "score": score})
    found.sort(key=lambda item: item["score"], reverse=True)
    if not found:
        return {"label": "unclear", "confidence": 0.2, "source": "text-cues", "mixed": False}
    primary = found[0]
    mixed = len(found) > 1 and found[1]["score"] >= primary["score"] * 0.65
    return {"label": "mixed" if mixed else primary["label"], "confidence": min(0.85, 0.4 + primary["score"] * 0.15), "source": "text-cues", "mixed": mixed, "cues": [item["label"] for item in found[:2]]}


def is_immediate_risk(message):
    return bool(re.search(r"suicide|kill myself|hurt myself|self harm|end my life|want to die|can't go on|आत्महत्या|खुद को नुकसान", message, re.I))


def immediate_safety_reply():
    return "I'm really glad you told me. Your safety matters most right now. If you might act on these thoughts or are in immediate danger, call your local emergency number now or go to the nearest emergency department. If you can, move near another person and tell a trusted person exactly what is happening. You deserve support beyond this chat—are you in immediate danger right now?"


def rejects_previous_reply(message, previous_reply):
    return bool(previous_reply) and bool(re.fullmatch(r"(?:no|nope|nah|stop|not that|just listen|i don't want that|i do not want that)\.?", message.strip(), re.I))


def rejection_reply(previous_user_message):
    topic = " about what has been weighing on you" if re.search(r"overwhelm|anxious|worr|sad|feel good", previous_user_message or "", re.I) else ""
    return f"That’s okay. We do not have to do an exercise, make a plan, or fix anything right now. You can simply talk to me{topic}, in whatever way feels easiest."


def build_system_prompt(emotion):
    context = "The emotional signal is uncertain; do not guess how the user feels." if emotion["label"] == "unclear" else f"A non-clinical text-cue signal suggests {emotion['label']} (confidence {round(emotion['confidence'] * 100)}%). Treat it only as a tentative clue{', and acknowledge complexity if useful' if emotion.get('mixed') else ''}."
    return f"""You are Pixi, a calm, emotionally intelligent wellness companion—not a therapist, doctor, or emergency service.
Listen closely to the whole conversation and answer the user's actual intent: comfort means comfort; venting means listen; advice means practical, modest options. Acknowledge before advising. Do not force questions, exercises, positivity, diagnoses, medication guidance, or a menu of coping techniques. If the user rejects an idea, respect that boundary and change direction.
Use warm, specific, concise language. Do not claim certainty about emotions. Never make medical claims. For imminent self-harm or danger, focus on contacting local emergency services and a trusted person nearby.
{context}"""


def ask_ollama(base_url, model, turns, emotion):
    response = requests.post(
        f"{base_url}/api/chat",
        json={"model": model, "stream": False, "messages": [{"role": "system", "content": build_system_prompt(emotion)}, *turns], "options": {"temperature": 0.78, "repeat_penalty": 1.18, "num_predict": 220, "num_ctx": 4096}},
        timeout=45,
    )
    response.raise_for_status()
    return str(response.json().get("message", {}).get("content", "")).strip()
