import hashlib
import json
import os

from flask import Flask, jsonify, render_template, request

from pixi import PixiAgent


app = Flask(__name__)
agent = None
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
USERS_PATH = os.path.join(BASE_DIR, "pixi_users.json")


def hash_password(password):
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def ensure_user_store():
    if os.path.exists(USERS_PATH):
        return

    default_users = {
        "users": [
            {
                "name": "Pixi Admin",
                "email": "admin@pixi.local",
                "password_hash": hash_password("admin123"),
                "role": "admin",
            }
        ]
    }
    with open(USERS_PATH, "w", encoding="utf-8") as file:
        json.dump(default_users, file, indent=2)


def load_users():
    ensure_user_store()
    with open(USERS_PATH, "r", encoding="utf-8") as file:
        return json.load(file)


def save_users(data):
    with open(USERS_PATH, "w", encoding="utf-8") as file:
        json.dump(data, file, indent=2)


def public_user(user):
    return {
        "name": user["name"],
        "email": user["email"],
        "role": user["role"],
    }


def get_agent():
    global agent
    if agent is None:
        agent = PixiAgent(enable_voice=False)
    return agent


@app.get("/")
def index():
    return render_template("index.html")


@app.post("/api/chat")
def chat():
    payload = request.get_json(silent=True) or {}
    message = (payload.get("message") or "").strip()
    preferred_language = payload.get("language") or "auto"
    user_profile = payload.get("user") or {}

    if not message:
        return jsonify({"error": "Message is required."}), 400

    result = get_agent().handle_message(
        message,
        source="web",
        preferred_language=preferred_language,
        user_profile=user_profile,
    )
    return jsonify(result)


@app.post("/api/auth/signup")
def signup():
    payload = request.get_json(silent=True) or {}
    name = (payload.get("name") or "").strip()
    email = (payload.get("email") or "").strip().lower()
    password = payload.get("password") or ""
    role = (payload.get("role") or "user").strip().lower()

    if not name:
        return jsonify({"error": "Name is required."}), 400
    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400
    if role not in {"user", "admin"}:
        return jsonify({"error": "Invalid role."}), 400

    data = load_users()
    if any(user["email"] == email and user["role"] == role for user in data["users"]):
        return jsonify({"error": "An account already exists for this email and role."}), 409

    user = {
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "role": role,
    }
    data["users"].append(user)
    save_users(data)
    return jsonify({"user": public_user(user)}), 201


@app.post("/api/auth/login")
def login():
    payload = request.get_json(silent=True) or {}
    email = (payload.get("email") or "").strip().lower()
    password = payload.get("password") or ""
    role = (payload.get("role") or "user").strip().lower()

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    data = load_users()
    password_hash = hash_password(password)
    user = next(
        (
            item
            for item in data["users"]
            if item["email"] == email and item["role"] == role and item["password_hash"] == password_hash
        ),
        None,
    )

    if user is None:
        return jsonify({"error": "Invalid credentials."}), 401

    return jsonify({"user": public_user(user)})


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "agent": "Pixi"})


if __name__ == "__main__":
    try:
        app.run(debug=True, use_reloader=False)
    finally:
        if agent is not None:
            agent.close()
