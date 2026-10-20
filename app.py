import json
import os
import re
import secrets
import time
from datetime import datetime, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile
from functools import wraps

import bcrypt
import requests
from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory, session

from wellness import ask_ollama, detect_emotion, immediate_safety_reply, is_immediate_risk, rejection_reply, rejects_previous_reply

load_dotenv()
ROOT = Path(__file__).parent
DATA_FILE = ROOT / "data" / "pixi.json"
PORT = int(os.getenv("PORT", "3000"))
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2:3b")

app = Flask(__name__, static_folder="public", static_url_path="")
app.secret_key = os.getenv("SESSION_SECRET", "pixi-local-development-secret")
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax", PERMANENT_SESSION_LIFETIME=604800)


def read_store():
    try:
        with DATA_FILE.open(encoding="utf-8") as file:
            return json.load(file)
    except FileNotFoundError:
        return {"users": [], "sessions": {}}


def write_store(store):
    DATA_FILE.parent.mkdir(exist_ok=True)
    with NamedTemporaryFile("w", encoding="utf-8", dir=DATA_FILE.parent, delete=False) as file:
        json.dump(store, file, indent=2)
        temporary_path = file.name
    os.replace(temporary_path, DATA_FILE)


def public_user(user):
    return {"id": user["id"], "name": user["name"], "email": user["email"]}


def require_auth(handler):
    @wraps(handler)
    def wrapped(*args, **kwargs):
        if not session.get("user"):
            return jsonify(error="Please sign in to continue."), 401
        return handler(*args, **kwargs)
    return wrapped


def classify_mood(message):
    text = message.lower()
    rating = re.fullmatch(r"(?:mood\s*(?:check)?\s*)?([1-9](?:\.\d+)?|10(?:\.0+)?)", text, re.I)
    if rating:
        return {"rating": round(float(rating.group(1))), "label": "check-in"}
    if re.search(r"suicide|kill myself|hurt myself|self harm|end my life", text):
        return {"rating": 1, "label": "urgent"}
    if re.search(r"panic|anxious|worried|overwhelmed|sad|empty|lonely|angry|stressed|don't feel good|do not feel good", text):
        return {"rating": 3, "label": "low"}
    if re.search(r"happy|calm|hopeful|grateful", text):
        return {"rating": 7, "label": "good"}
    return {"rating": None, "label": "note"}


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/health")
def health():
    try:
        response = requests.get(f"{OLLAMA_URL}/api/tags", timeout=3)
        return jsonify(status="ok" if response.ok else "degraded", model=OLLAMA_MODEL, ollama=response.ok)
    except requests.RequestException:
        return jsonify(status="degraded", model=OLLAMA_MODEL, ollama=False)


@app.get("/api/auth/session")
def auth_session():
    return jsonify(authenticated=bool(session.get("user")), user=session.get("user"))


@app.post("/api/auth/signup")
def signup():
    payload = request.get_json(silent=True) or {}
    name, email, password = str(payload.get("name", "")).strip(), str(payload.get("email", "")).strip().lower(), str(payload.get("password", ""))
    if not name or not email or len(password) < 6:
        return jsonify(error="Name, email, and a password of at least 6 characters are required."), 400
    store = read_store()
    if any(user["email"] == email for user in store.get("users", [])):
        return jsonify(error="An account with that email already exists."), 409
    user = {"id": secrets.token_hex(16), "name": name, "email": email, "passwordHash": bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=12)).decode()}
    store.setdefault("users", []).append(user)
    write_store(store)
    session.permanent = True
    session["user"] = public_user(user)
    return jsonify(user=session["user"]), 201


@app.post("/api/auth/login")
def login():
    payload = request.get_json(silent=True) or {}
    email, password = str(payload.get("email", "")).strip().lower(), str(payload.get("password", ""))
    store = read_store()
    user = next((entry for entry in store.get("users", []) if entry["email"] == email), None)
    if not user or not bcrypt.checkpw(password.encode(), user["passwordHash"].encode()):
        return jsonify(error="Email or password is incorrect."), 401
    session.permanent = True
    session["user"] = public_user(user)
    return jsonify(user=session["user"])


@app.post("/api/auth/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@app.get("/api/mood")
@require_auth
def mood_history():
    user_session = read_store().get("sessions", {}).get(session["user"]["id"], {"moods": []})
    return jsonify(moods=list(reversed(user_session.get("moods", [])[-14:])))


@app.post("/api/chat")
@require_auth
def chat():
    payload = request.get_json(silent=True) or {}
    message = str(payload.get("message", "")).strip()
    if not message:
        return jsonify(error="Write a message first."), 400
    if len(message) > 6000:
        return jsonify(error="Please keep each message under 6,000 characters."), 400
    started = time.perf_counter()
    try:
        store, user_id = read_store(), session["user"]["id"]
        user_session = store.setdefault("sessions", {}).setdefault(user_id, {"turns": [], "moods": []})
        source = "voice" if payload.get("source") == "voice" else "text"
        emotion = detect_emotion(message, str(payload.get("emotionOverride", "")).strip().lower())
        mood, user_turn = classify_mood(message), {"role": "user", "content": message, "source": source}
        prior_assistant = next((turn for turn in reversed(user_session["turns"]) if turn["role"] == "assistant"), None)
        prior_user = next((turn for turn in reversed(user_session["turns"]) if turn["role"] == "user"), None)
        provider = "ollama"
        if is_immediate_risk(message):
            reply, provider = immediate_safety_reply(), "safety"
        elif rejects_previous_reply(message, prior_assistant and prior_assistant["content"]):
            reply, provider = rejection_reply(prior_user and prior_user["content"]), "policy"
        else:
            reply = ask_ollama(OLLAMA_URL, OLLAMA_MODEL, [*user_session["turns"][-12:], user_turn], emotion)
            if not reply:
                raise RuntimeError("Ollama returned an empty response")
        user_session["turns"] = [*user_session["turns"], user_turn, {"role": "assistant", "content": reply}][-24:]
        user_session["moods"] = [*user_session["moods"], {**mood, "message": message, "createdAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")}][-100:]
        write_store(store)
        return jsonify(response=reply, mood=mood, emotion=emotion, latencyMs=round((time.perf_counter() - started) * 1000), provider=provider)
    except Exception as error:
        app.logger.error("chat failed: %s", error)
        return jsonify(error="Pixi cannot reach Ollama right now. Make sure `ollama serve` is running."), 503


@app.post("/api/reset")
@require_auth
def reset():
    store = read_store()
    store.setdefault("sessions", {}).pop(session["user"]["id"], None)
    write_store(store)
    return jsonify(ok=True)


if __name__ == "__main__":
    print(f"Pixi is running at http://localhost:{PORT} using {OLLAMA_MODEL}")
    app.run(host="0.0.0.0", port=PORT, debug=False)
