import datetime
import json
import os
import random
import re
import statistics
import subprocess
import time
import webbrowser
from copy import deepcopy

try:
    import speech_recognition as sr
except ImportError:
    sr = None

try:
    import tkinter as tk
except ImportError:
    tk = None

try:
    from gpt4all import GPT4All
except ImportError:
    GPT4All = None


BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MOOD_LOG_PATH = os.path.join(BASE_DIR, "pixi_mood_log.jsonl")
MEMORY_PATH = os.path.join(BASE_DIR, "pixi_memory.json")


EMERGENCY_RESOURCES = {
    "helpline": "National Mental Health Helpline: 1-800-273-8255",
    "crisis": "Crisis Text Line: Text HOME to 741741",
    "emergency": "Emergency Services: 911",
}

BREATHING_EXERCISES = [
    "Let's do 4-7-8 breathing. Breathe in for 4, hold for 7, out for 8.",
    "Box breathing: In for 4, hold for 4, out for 4, hold for 4.",
    "Deep belly breathing: Breathe in for 5 seconds, exhale slowly.",
]

GROUNDING_TECHNIQUES = [
    "Try 5-4-3-2-1 grounding. Name 5 things you see, 4 you feel, 3 you hear, 2 you smell, and 1 you taste.",
    "Press your feet into the ground and notice the chair or floor supporting you.",
    "Splash cold water on your face and take three slow breaths.",
]

AFFIRMATIONS = [
    "You are safe right now.",
    "This feeling will pass.",
    "Your feelings are valid.",
    "You are stronger than you think.",
    "It's okay to feel anxious.",
]

SELF_CARE = [
    "Try stepping outside for a short walk.",
    "Drink some water and stretch your body.",
    "Write down three things you are grateful for.",
    "Take a 5 minute break and breathe slowly.",
]

CALM_PLAYLIST = [
    "https://www.youtube.com/watch?v=1ZYbU82GVz4",
    "https://www.youtube.com/watch?v=2OEL4P1Rz04",
]

THERAPY_TOOLS = {
    "cbt": [
        "What thought is bothering you most right now?",
        "What evidence supports that thought, and what evidence challenges it?",
        "If a close friend said this about themselves, what would you tell them?",
    ],
    "journaling": [
        "What happened today that affected your mood the most?",
        "What do you need right now: rest, reassurance, space, or action?",
        "What is one small kind thing you can do for yourself tonight?",
    ],
    "grounding": [
        "Look around and name one color you can see in three different places.",
        "Relax your shoulders and unclench your jaw.",
        "Place one hand on your chest and one on your stomach and follow your breath.",
    ],
    "coping_plan": [
        "Step 1: pause and breathe for 30 seconds.",
        "Step 2: message or call one trusted person.",
        "Step 3: choose one calming action: water, music, or a short walk.",
    ],
}

EMOTION_KEYWORDS = {
    "sad": {
        "words": ["sad", "depressed", "down", "lonely", "empty", "hopeless", "hurt"],
        "score": -3,
    },
    "anxiety": {
        "words": ["anxious", "nervous", "worried", "panic", "overthinking", "uneasy"],
        "score": -2,
    },
    "anger": {
        "words": ["angry", "frustrated", "mad", "annoyed", "irritated"],
        "score": -2,
    },
    "fear": {
        "words": ["scared", "afraid", "fearful", "unsafe"],
        "score": -3,
    },
    "tired": {
        "words": ["exhausted", "burnt out", "tired", "drained", "fatigued"],
        "score": -2,
    },
    "happy": {
        "words": ["happy", "good", "better", "calm", "grateful", "relaxed", "hopeful"],
        "score": 2,
    },
}

INTENSIFIERS = ["very", "really", "so", "extremely", "super", "deeply"]
HIGH_RISK_WORDS = ["suicide", "kill myself", "self harm", "hurt myself", "end my life"]

DEFAULT_MEMORY = {
    "name": "",
    "preferences": [],
    "comfort_items": [],
    "stressors": [],
    "goals": [],
    "important_people": [],
    "notes": [],
}

HINDI_HINTS = [
    "मूड",
    "मदद",
    "सांस",
    "मैं",
    "तुम",
    "धन्यवाद",
    "चिंता",
    "शांत",
]


def load_memory():
    if not os.path.exists(MEMORY_PATH):
        return deepcopy(DEFAULT_MEMORY)

    try:
        with open(MEMORY_PATH, "r", encoding="utf-8") as file:
            data = json.load(file)
    except (json.JSONDecodeError, OSError):
        return deepcopy(DEFAULT_MEMORY)

    memory = deepcopy(DEFAULT_MEMORY)
    for key, value in data.items():
        if key in memory:
            memory[key] = value
    return memory


def save_memory(memory):
    with open(MEMORY_PATH, "w", encoding="utf-8") as file:
        json.dump(memory, file, indent=2)


def append_unique(memory, key, value):
    clean_value = value.strip()
    if not clean_value:
        return False

    if clean_value not in memory[key]:
        memory[key].append(clean_value)
        return True
    return False


def load_mood_entries():
    if not os.path.exists(MOOD_LOG_PATH):
        return []

    entries = []
    with open(MOOD_LOG_PATH, "r", encoding="utf-8") as file:
        for line in file:
            line = line.strip()
            if not line:
                continue
            try:
                entries.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return entries


def save_mood_entry(entry):
    with open(MOOD_LOG_PATH, "a", encoding="utf-8") as file:
        file.write(json.dumps(entry) + "\n")


def voice_rate_for_emotion(emotion):
    if emotion in {"anxiety", "fear"}:
        return "165"
    if emotion in {"sad", "tired"}:
        return "155"
    if emotion == "happy":
        return "180"
    return "170"


def take_command():
    if sr is None:
        user_input = input("Input: ").strip()
        if user_input:
            return user_input.lower(), "text"
        return "", "none"

    recognizer = sr.Recognizer()

    print("\nPress Enter to speak or type your message.")
    user_input = input("Input: ").strip()

    if user_input:
        print("You typed:", user_input)
        return user_input.lower(), "text"

    with sr.Microphone() as source:
        recognizer.adjust_for_ambient_noise(source, duration=0.4)
        print("Listening...")

        try:
            audio = recognizer.listen(source, timeout=5, phrase_time_limit=8)
            query = recognizer.recognize_google(audio, language="en-in").lower()
            print("You said:", query)
            return query, "voice"
        except Exception:
            print("Voice input failed")
            return "", "none"


def breathing_animation_gui():
    if tk is None:
        print("Breathing animation is unavailable because tkinter is not installed.")
        return

    root = tk.Tk()
    root.title("Pixi Breathing Exercise")
    root.geometry("400x400")

    canvas = tk.Canvas(root, width=400, height=400)
    canvas.pack()

    circle = canvas.create_oval(150, 150, 250, 250, fill="skyblue")
    text = canvas.create_text(200, 50, text="Breathe In", font=("Arial", 18))

    def expand():
        canvas.itemconfig(text, text="Breathe In")
        for _ in range(30):
            canvas.scale(circle, 200, 200, 1.02, 1.02)
            root.update()
            time.sleep(0.05)

    def hold():
        canvas.itemconfig(text, text="Hold")
        root.update()
        time.sleep(2)

    def contract():
        canvas.itemconfig(text, text="Breathe Out")
        for _ in range(30):
            canvas.scale(circle, 200, 200, 0.98, 0.98)
            root.update()
            time.sleep(0.05)

    for _ in range(3):
        expand()
        hold()
        contract()
        time.sleep(1)

    root.destroy()


class PixiAgent:
    def __init__(self, enable_voice=True):
        self.enable_voice = enable_voice
        self.memory = load_memory()
        self.model = None
        self.chat_manager = None
        self.session = None
        self.conversation_history = []
        self.response_cache = {}

        if GPT4All is not None:
            self.model = GPT4All("mistral-7b-instruct-v0.1.Q4_0.gguf")
            self.chat_manager = self.model.chat_session(system_prompt=self.build_system_prompt())
            self.session = self.chat_manager.__enter__()

    def build_system_prompt(self):
        return f"""
        You are Pixi, a compassionate mental wellness assistant with voice support.

        Be supportive, warm, practical, and concise.
        Keep a calm, minimal, reassuring tone.
        Use the user's memory when it helps them feel understood.
        Offer coping ideas, reflection prompts, and gentle encouragement.
        Never diagnose medical conditions.
        Never claim to be a therapist.
        If the user sounds high risk, urge real-world support immediately.

        Saved memory:
        {self.memory_summary()}
        """

    def close(self):
        if getattr(self, "chat_manager", None) is not None:
            self.chat_manager.__exit__(None, None, None)
            self.chat_manager = None

    def say(self, text, emotion="neutral"):
        if not self.enable_voice or not text:
            return

        try:
            subprocess.run(
                ["say", "-r", voice_rate_for_emotion(emotion), text],
                check=False,
            )
        except FileNotFoundError:
            pass

    def detect_emotion_details(self, text):
        lowered = text.lower()
        emotion_scores = {emotion: 0 for emotion in EMOTION_KEYWORDS}
        mood_score = 0

        for emotion, meta in EMOTION_KEYWORDS.items():
            for word in meta["words"]:
                if word in lowered:
                    emotion_scores[emotion] += 1
                    mood_score += meta["score"]

        intensifier_bonus = sum(1 for word in INTENSIFIERS if f"{word} " in lowered)

        primary_emotion = "neutral"
        if any(emotion_scores.values()):
            primary_emotion = max(emotion_scores, key=emotion_scores.get)

        intensity = "low"
        strongest_signal = emotion_scores.get(primary_emotion, 0) + intensifier_bonus
        if strongest_signal >= 3:
            intensity = "high"
        elif strongest_signal >= 2:
            intensity = "medium"

        risk_detected = any(phrase in lowered for phrase in HIGH_RISK_WORDS)

        if primary_emotion == "neutral" and mood_score > 0:
            primary_emotion = "happy"

        return {
            "emotion": primary_emotion,
            "intensity": intensity,
            "mood_score": mood_score,
            "risk_detected": risk_detected,
        }

    def detect_language(self, text, preferred_language="auto"):
        preferred = (preferred_language or "auto").lower()
        if preferred in {"english", "hindi"}:
            return preferred

        if re.search(r"[\u0900-\u097F]", text):
            return "hindi"

        lowered = text.lower()
        if any(word in text for word in HINDI_HINTS) or any(word in lowered for word in ["namaste", "kaise", "dhanyavaad"]):
            return "hindi"

        return "english"

    def localized(self, language, english, hindi):
        return hindi if language == "hindi" else english

    def mood_bucket_from_score(self, score):
        if score <= -4:
            return "very low"
        if score <= -1:
            return "low"
        if score == 0:
            return "steady"
        if score <= 3:
            return "good"
        return "great"

    def log_mood(self, query, source, analysis, note=""):
        entry = {
            "timestamp": datetime.datetime.now().isoformat(timespec="minutes"),
            "source": source,
            "query": query,
            "emotion": analysis["emotion"],
            "intensity": analysis["intensity"],
            "mood_score": analysis["mood_score"],
            "mood_bucket": self.mood_bucket_from_score(analysis["mood_score"]),
            "note": note,
        }
        save_mood_entry(entry)

    def extract_memory_facts(self, text):
        updated = False
        patterns = [
            (r"\bmy name is ([a-zA-Z]+)\b", "name"),
            (r"\bi like ([^.!,]+)", "preferences"),
            (r"\bi love ([^.!,]+)", "preferences"),
            (r"\bmy favorite ([a-z ]+) is ([^.!,]+)", "preferences"),
            (r"\bi feel better when ([^.!,]+)", "comfort_items"),
            (r"\bwhat helps me is ([^.!,]+)", "comfort_items"),
            (r"\bi am stressed about ([^.!,]+)", "stressors"),
            (r"\bi'm stressed about ([^.!,]+)", "stressors"),
            (r"\bi want to work on ([^.!,]+)", "goals"),
            (r"\bmy goal is to ([^.!,]+)", "goals"),
            (r"\bi trust ([^.!,]+)", "important_people"),
        ]

        for pattern, key in patterns:
            match = re.search(pattern, text, flags=re.IGNORECASE)
            if not match:
                continue

            if key == "name":
                new_name = match.group(1).strip().title()
                if new_name != self.memory["name"]:
                    self.memory["name"] = new_name
                    updated = True
            else:
                captured = match.groups()[-1].strip(" .!?")
                updated = append_unique(self.memory, key, captured) or updated

        if len(text.split()) > 5 and any(
            phrase in text.lower() for phrase in ["remember that", "please remember", "don't forget"]
        ):
            cleaned = re.sub(
                r"^(remember that|please remember|don't forget)\s*",
                "",
                text,
                flags=re.IGNORECASE,
            )
            updated = append_unique(self.memory, "notes", cleaned.strip(" .!?")) or updated

        if updated:
            save_memory(self.memory)

        return updated

    def memory_summary(self):
        parts = []
        if self.memory["name"]:
            parts.append(f"User name: {self.memory['name']}.")
        if self.memory["preferences"]:
            parts.append(f"Preferences: {', '.join(self.memory['preferences'][-3:])}.")
        if self.memory["comfort_items"]:
            parts.append(f"What helps: {', '.join(self.memory['comfort_items'][-3:])}.")
        if self.memory["stressors"]:
            parts.append(f"Stressors: {', '.join(self.memory['stressors'][-3:])}.")
        if self.memory["goals"]:
            parts.append(f"Goals: {', '.join(self.memory['goals'][-3:])}.")
        if self.memory["important_people"]:
            parts.append(f"Trusted people: {', '.join(self.memory['important_people'][-3:])}.")
        if self.memory["notes"]:
            parts.append(f"Notes: {', '.join(self.memory['notes'][-2:])}.")
        return " ".join(parts) if parts else "No saved personal memory yet."

    def has_saved_memory(self):
        return any(
            [
                self.memory["name"],
                self.memory["preferences"],
                self.memory["comfort_items"],
                self.memory["stressors"],
                self.memory["goals"],
                self.memory["important_people"],
                self.memory["notes"],
            ]
        )

    def formatted_mood_history(self):
        entries = load_mood_entries()
        if not entries:
            return "No mood history yet."

        lines = []
        for entry in entries[-5:]:
            lines.append(
                f"{entry['timestamp']} | {entry['mood_bucket']} | "
                f"{entry['emotion']} ({entry['intensity']}) | {entry['query']}"
            )
        return "\n".join(lines)

    def formatted_mood_analytics(self):
        entries = load_mood_entries()
        if not entries:
            return "I need a little more check-in history before I can show mood analytics."

        recent_entries = entries[-10:]
        scores = [entry["mood_score"] for entry in recent_entries]
        emotions = [entry["emotion"] for entry in recent_entries]
        avg_score = round(statistics.mean(scores), 2)
        dominant_emotion = max(set(emotions), key=emotions.count)

        trend = "steady"
        if len(scores) >= 2:
            if scores[-1] > scores[0]:
                trend = "improving"
            elif scores[-1] < scores[0]:
                trend = "getting heavier"

        recent_buckets = ", ".join(entry["mood_bucket"] for entry in recent_entries[-5:])
        return (
            f"Entries analyzed: {len(recent_entries)}\n"
            f"Average mood score: {avg_score}\n"
            f"Dominant emotion: {dominant_emotion}\n"
            f"Trend: {trend}\n"
            f"Recent buckets: {recent_buckets}"
        )

    def formatted_memory(self):
        if not self.has_saved_memory():
            return (
                "I have not learned much about you yet. "
                "Tell me your preferences, goals, stressors, or what helps when stress shows up."
            )

        lines = ["Saved memory:"]
        if self.memory["name"]:
            lines.append(f"Name: {self.memory['name']}")
        if self.memory["preferences"]:
            lines.append(f"Preferences: {', '.join(self.memory['preferences'])}")
        if self.memory["comfort_items"]:
            lines.append(f"Comfort items: {', '.join(self.memory['comfort_items'])}")
        if self.memory["stressors"]:
            lines.append(f"Stressors: {', '.join(self.memory['stressors'])}")
        if self.memory["goals"]:
            lines.append(f"Goals: {', '.join(self.memory['goals'])}")
        if self.memory["important_people"]:
            lines.append(f"Important people: {', '.join(self.memory['important_people'])}")
        if self.memory["notes"]:
            lines.append(f"Notes: {', '.join(self.memory['notes'])}")
        return "\n".join(lines)

    def therapy_toolkit(self, detected_emotion, language):
        if detected_emotion in {"anxiety", "fear"}:
            tool = "grounding"
        elif detected_emotion in {"sad", "tired"}:
            tool = "journaling"
        else:
            tool = random.choice(list(THERAPY_TOOLS.keys()))

        title = self.localized(language, f"Therapy tool: {tool.upper()}", f"सहायक अभ्यास: {tool.upper()}")
        lines = [title]
        for item in THERAPY_TOOLS[tool]:
            lines.append(f"- {item}")

        if self.memory["comfort_items"]:
            reminder = self.localized(
                language,
                f"Personal reminder: {self.memory['comfort_items'][-1]}",
                f"आपके लिए मददगार चीज: {self.memory['comfort_items'][-1]}",
            )
            lines.append(reminder)

        return "\n".join(lines)

    def safety_response(self, language):
        english = (
            "I'm really glad you told me. Please reach out to emergency support or a trusted person right now.\n"
            f"{EMERGENCY_RESOURCES['helpline']}\n"
            f"{EMERGENCY_RESOURCES['crisis']}\n"
            f"{EMERGENCY_RESOURCES['emergency']}"
        )
        hindi = (
            "आपने यह साझा किया, उसके लिए धन्यवाद। कृपया अभी किसी भरोसेमंद व्यक्ति या इमरजेंसी सहायता से तुरंत संपर्क करें।\n"
            f"{EMERGENCY_RESOURCES['helpline']}\n"
            f"{EMERGENCY_RESOURCES['crisis']}\n"
            f"{EMERGENCY_RESOURCES['emergency']}"
        )
        return self.localized(language, english, hindi)

    def command_response(self, query, emotion, language):
        normalized = query.lower()

        if "panic" in normalized or "घबराहट" in query:
            return {
                "response": self.localized(
                    language,
                    "Let's breathe together. Open the breathing exercise and slow your exhale.",
                    "चलो साथ में सांस लेते हैं। ब्रीदिंग एक्सरसाइज खोलें और धीरे-धीरे सांस छोड़ें।",
                ),
                "action": "breathing_animation",
            }

        if "breathe" in normalized or "सांस" in query:
            return {
                "response": self.localized(
                    language,
                    random.choice(BREATHING_EXERCISES),
                    "चलो 4-4 की धीमी सांस से शुरू करते हैं। चार तक गिनकर सांस लें और चार तक गिनकर छोड़ें।",
                ),
                "action": "breathing_animation",
            }

        if "breathing animation" in normalized:
            return {
                "response": self.localized(language, "Opening the breathing animation now.", "ब्रीदिंग एनीमेशन खोला जा रहा है।"),
                "action": "breathing_animation",
            }

        if "ground" in normalized or "शांत" in query:
            return {
                "response": self.localized(
                    language,
                    random.choice(GROUNDING_TECHNIQUES),
                    "अपने पैरों को जमीन पर महसूस करें और आसपास तीन चीजों के नाम लें जो आप देख सकते हैं।",
                ),
                "action": None,
            }

        if "affirmation" in normalized:
            return {
                "response": self.localized(language, random.choice(AFFIRMATIONS), "आप अभी सुरक्षित हैं। यह भावना धीरे-धीरे गुजर जाएगी।"),
                "action": None,
            }

        if "self care" in normalized:
            return {
                "response": self.localized(language, random.choice(SELF_CARE), "थोड़ा पानी पिएं, गहरी सांस लें और अपने लिए पांच मिनट निकालें।"),
                "action": None,
            }

        if "music" in normalized:
            return {
                "response": self.localized(
                    language,
                    f"Here is a calming track for you: {random.choice(CALM_PLAYLIST)}",
                    f"आपके लिए एक शांत संगीत ट्रैक: {random.choice(CALM_PLAYLIST)}",
                ),
                "action": "play_music",
            }

        if "mood history" in normalized or "मूड हिस्ट्री" in query:
            return {"response": self.formatted_mood_history(), "action": None}

        if "mood analytics" in normalized or "analytics" in normalized or "मूड" in query:
            return {"response": self.formatted_mood_analytics(), "action": None}

        if "therapy tools" in normalized or "therapy tool" in normalized or "toolkit" in normalized:
            return {"response": self.therapy_toolkit(emotion, language), "action": None}

        if "memory" in normalized or "मेमोरी" in query:
            return {"response": self.formatted_memory(), "action": None}

        if "resources" in normalized or "सहायता" in query:
            return {
                "response": "\n".join(EMERGENCY_RESOURCES.values()),
                "action": None,
            }

        if "journal" in normalized or "जर्नल" in query:
            return {
                "response": self.localized(
                    language,
                    (
                        "Journal prompt:\n"
                        "- What happened today that affected your mood the most?\n"
                        "- What do you need right now?\n"
                        "- What is one kind next step for yourself?"
                    ),
                    (
                        "जर्नल प्रॉम्प्ट:\n"
                        "- आज किस बात ने आपके मूड को सबसे ज्यादा प्रभावित किया?\n"
                        "- आपको अभी किस चीज की जरूरत है?\n"
                        "- अपने लिए एक दयालु अगला कदम क्या हो सकता है?"
                    ),
                ),
                "action": None,
            }

        if "mood check" in normalized or "मूड चेक" in query:
            rating_match = re.search(r"\b([1-9]|10)\b", normalized)
            if rating_match:
                rating = int(rating_match.group(1))
                if rating <= 3:
                    level = "low"
                elif rating <= 6:
                    level = "medium"
                else:
                    level = "high"

                return {
                    "response": self.localized(
                        language,
                        f"Thanks for checking in. That sounds like a {level} mood right now. What feels most supportive in this moment?",
                        f"चेक-इन के लिए धन्यवाद। अभी आपका मूड {level} जैसा लग रहा है। इस समय आपके लिए सबसे सहायक क्या होगा?",
                    ),
                    "action": None,
                }

            return {
                "response": self.localized(
                    language,
                    "On a scale of 1 to 10, how are you feeling right now? You can reply with something like 'mood check 6'.",
                    "1 से 10 के पैमाने पर आप अभी कैसा महसूस कर रहे हैं? आप 'मूड चेक 6' जैसा जवाब दे सकते हैं।",
                ),
                "action": None,
            }

        return None

    def generate_model_response(self, query, analysis, language, user_profile):
        cache_key = (language, query.strip().lower())
        cached = self.response_cache.get(cache_key)
        if cached:
            return cached

        if self.session is None:
            response = self.fallback_response(query, analysis, language, user_profile)
            self.response_cache[cache_key] = response
            return response

        persona = f"Logged in user: {user_profile.get('name', 'Guest')} ({user_profile.get('role', 'user')})."
        language_instruction = "Respond in Hindi." if language == "hindi" else "Respond in English."
        recent_context = "\n".join(self.conversation_history[-4:])

        prompt = f"""
        User message: {query}
        Detected emotion: {analysis['emotion']}
        Emotion intensity: {analysis['intensity']}
        Mood score: {analysis['mood_score']}
        Saved memory: {self.memory_summary()}
        Recent context: {recent_context}
        {persona}
        {language_instruction}

        Respond as Pixi with emotional awareness and one practical next step when useful.
        """

        response = self.session.generate(
            prompt,
            max_tokens=128,
            temp=0.35,
        ).strip()
        self.response_cache[cache_key] = response
        if len(self.response_cache) > 80:
            first_key = next(iter(self.response_cache))
            self.response_cache.pop(first_key, None)
        return response

    def fallback_response(self, query, analysis, language, user_profile):
        memory_hint = ""
        if self.memory["comfort_items"]:
            memory_hint = self.localized(
                language,
                f" You have said {self.memory['comfort_items'][-1]} helps.",
                f" आपने कहा है कि {self.memory['comfort_items'][-1]} मदद करता है।",
            )

        if analysis["emotion"] in {"anxiety", "fear"}:
            return self.localized(
                language,
                "It sounds like your mind is carrying a lot right now. "
                "Try one slow breath in, one slower breath out, and name one thing that feels steady around you."
                f"{memory_hint}",
                "ऐसा लग रहा है कि इस समय आपके मन पर बहुत कुछ है। एक धीमी सांस लें, उससे भी धीरे छोड़ें, और अपने आसपास किसी एक स्थिर चीज़ का नाम लें।"
                f"{memory_hint}",
            )
        if analysis["emotion"] in {"sad", "tired"}:
            return self.localized(
                language,
                "That sounds heavy. Please be gentle with yourself and focus on one small next step, like water, rest, or a short check-in with someone you trust."
                f"{memory_hint}",
                "यह थोड़ा भारी लग रहा है। अपने साथ नरमी रखें और एक छोटे अगले कदम पर ध्यान दें, जैसे पानी पीना, थोड़ा आराम, या किसी भरोसेमंद व्यक्ति से बात करना।"
                f"{memory_hint}",
            )
        if analysis["emotion"] == "anger":
            return self.localized(
                language,
                "That frustration makes sense. Before reacting, give yourself a pause and let the intensity come down a little."
                f"{memory_hint}",
                "यह झुंझलाहट समझ में आती है। प्रतिक्रिया देने से पहले खुद को थोड़ा विराम दें और तीव्रता को थोड़ा कम होने दें।"
                f"{memory_hint}",
            )
        return self.localized(
            language,
            "I'm here with you. Tell me a little more about what feels most important right now, and I will help you sort through it."
            f"{memory_hint}",
            "मैं आपके साथ हूँ। अभी जो बात सबसे महत्वपूर्ण लग रही है, उसके बारे में थोड़ा और बताइए, मैं उसे समझने में आपकी मदद करूँगी।"
            f"{memory_hint}",
        )

    def handle_message(self, query, source="web", preferred_language="auto", user_profile=None):
        cleaned_query = query.strip()
        user_profile = user_profile or {}
        if not cleaned_query:
            return {
                "response": "Tell me what is on your mind, and I will stay with you.",
                "emotion": "neutral",
                "action": None,
                "language": "english",
            }

        language = self.detect_language(cleaned_query, preferred_language)
        user_name = user_profile.get("name", "").strip()
        if user_name and not self.memory["name"]:
            self.memory["name"] = user_name
            save_memory(self.memory)

        self.conversation_history.append(cleaned_query)
        self.conversation_history = self.conversation_history[-12:]
        self.extract_memory_facts(cleaned_query)

        analysis = self.detect_emotion_details(cleaned_query)
        self.log_mood(cleaned_query, source, analysis)

        if analysis["risk_detected"]:
            response = self.safety_response(language)
            self.say(response, analysis["emotion"])
            return {
                "response": response,
                "emotion": analysis["emotion"],
                "action": None,
                "language": language,
            }

        command_result = self.command_response(cleaned_query, analysis["emotion"], language)
        if command_result is not None:
            response = command_result["response"]
            self.say(response, analysis["emotion"])
            return {
                "response": response,
                "emotion": analysis["emotion"],
                "action": command_result["action"],
                "language": language,
            }

        response = self.generate_model_response(cleaned_query, analysis, language, user_profile)
        self.say(response, analysis["emotion"])
        return {
            "response": response,
            "emotion": analysis["emotion"],
            "action": None,
            "language": language,
        }


def run_cli():
    agent = PixiAgent(enable_voice=True)

    greeting_name = f" {agent.memory['name']}" if agent.memory["name"] else ""
    agent.say(f"Hi{greeting_name}, I am Pixi, your voice wellness companion.")

    print("\nPixi Mental Wellness Assistant")
    print("Commands:")
    print("panic, breathe, ground, affirmation")
    print("self care, mood check, mood history, mood analytics")
    print("music, breathing animation, therapy tools")
    print("memory, resources, journal, exit")

    try:
        while True:
            query, source = take_command()

            if not query:
                continue

            if query.strip().lower() == "exit":
                agent.say("Take care of yourself. Goodbye.")
                break

            result = agent.handle_message(query, source=source)
            print("Pixi:", result["response"])

            if result["action"] == "breathing_animation":
                breathing_animation_gui()
            elif result["action"] == "play_music":
                webbrowser.open(random.choice(CALM_PLAYLIST))
    finally:
        agent.close()


if __name__ == "__main__":
    run_cli()
