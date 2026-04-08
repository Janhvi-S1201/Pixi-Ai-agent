import subprocess
import sys
import os
import webbrowser
import datetime
import time
import random
import threading
import speech_recognition as sr
from gpt4all import GPT4All
import json

# ---------------- DATA ----------------
EMERGENCY_RESOURCES = {
    "helpline": "National Mental Health Helpline: 1-800-273-8255",
    "crisis": "Crisis Text Line: Text HOME to 741741",
    "emergency": "Emergency Services: 911"
}

BREATHING_EXERCISES = [
    "Let's do 4-7-8 breathing. Breathe in for 4, hold for 7, out for 8.",
    "Box breathing: In for 4, hold for 4, out for 4, hold for 4.",
    "Deep belly breathing: Breathe in for 5 seconds, exhale slowly."
]

GROUNDING_TECHNIQUES = [
    "Try 5-4-3-2-1. Name 5 things you see, 4 you touch, 3 you hear, 2 you smell, 1 you taste.",
    "Press your feet into the ground. Feel the support beneath you.",
    "Splash cold water on your face and focus on the sensation."
]

AFFIRMATIONS = [
    "You are safe right now.",
    "This feeling will pass.",
    "Your feelings are valid.",
    "You are stronger than you think.",
    "It's okay to feel anxious."
]

SELF_CARE = [
    "Try stepping outside for a short walk.",
    "Drink some water and stretch your body.",
    "Write down three things you are grateful for.",
    "Take a 5 minute break and breathe slowly."
]

CALM_PLAYLIST = [
    "https://www.youtube.com/watch?v=1ZYbU82GVz4",
    "https://www.youtube.com/watch?v=2OEL4P1Rz04"
]

# -------- Emotion Detection --------
EMOTION_KEYWORDS = {
    "sad": ["sad", "depressed", "down", "lonely"],
    "anxiety": ["anxious", "nervous", "worried"],
    "anger": ["angry", "frustrated", "mad"],
    "fear": ["scared", "afraid"],
    "tired": ["exhausted", "burnt out", "tired"]
}

conversation_history = []

# ---------------- SPEECH ----------------
def say(text):
    if text:
        subprocess.run(["say", text])


# ---------------- INPUT ----------------
def takeCommand():
    r = sr.Recognizer()

    print("\n👉 Press Enter to speak OR type your message:")
    user_input = input("💬 Input: ").strip()

    if user_input:
        print(f"⌨️ You typed: {user_input}\n")
        return user_input.lower(), "text"

    with sr.Microphone() as source:
        r.adjust_for_ambient_noise(source, duration=0.4)
        print("🎤 Listening...")

        try:
            audio = r.listen(source, timeout=5, phrase_time_limit=8)
            query = r.recognize_google(audio, language="en-in").lower()
            print(f"🗣️ You said: {query}\n")
            return query, "voice"

        except:
            print("⚠️ Voice input failed.")
            return "", "none"


# ---------------- MODEL ----------------
model = GPT4All("mistral-7b-instruct-v0.1.Q4_0.gguf")


# -------- Emotion Detection Function --------
def detect_emotion(text):
    for emotion, words in EMOTION_KEYWORDS.items():
        for w in words:
            if w in text:
                return emotion
    return "neutral"


# -------- Self Care Tip --------
def self_care_tip():
    tip = random.choice(SELF_CARE)
    print("🌿 Self-Care Tip:", tip)
    say(tip)


# -------- Mood History --------
def show_mood_history():
    if not os.path.exists("pixi_mood_log.txt"):
        say("No mood history yet.")
        return

    print("\n📊 Recent Mood History:")
    with open("pixi_mood_log.txt") as f:
        lines = f.readlines()

    for line in lines[-5:]:
        print(line)


# -------- Music Therapy --------
def play_music():
    webbrowser.open(random.choice(CALM_PLAYLIST))
    say("Playing relaxing music.")


# -------- Breathing Animation --------
def breathing_animation():
    say("Follow the breathing animation.")
    for i in range(3):
        print("\nBreathing in")
        for j in range(1,6):
            print("●"*j)
            time.sleep(1)

        print("Hold...")
        time.sleep(3)

        print("Breathing out")
        for j in range(5,0,-1):
            print("●"*j)
            time.sleep(1)


# -------- Mood Log --------
def log_mood(mood, note=""):
    timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    with open("pixi_mood_log.txt", "a") as f:
        f.write(f"{timestamp} | Mood: {mood} | Note: {note}\n")


# -------- Mood Check --------
def mood_check():
    say("On a scale of 1 to 10, how are you feeling?")
    response, _ = takeCommand()

    if any(x in response for x in ["1","2","3","bad"]):
        say("I hear you. Let's take care of you.")
        return "low"

    elif any(x in response for x in ["4","5","6"]):
        say("Thanks for sharing. Let's improve this together.")
        return "medium"

    else:
        say("I'm glad you're okay.")
        return "high"


# ---------------- MAIN ----------------
if __name__ == "__main__":

    say("Hi, I'm Pixi, your mental wellness companion.")

    print("\n🌸 Pixi Mental Wellness Assistant")
    print("Commands:")
    print("panic, breathe, ground, affirmation")
    print("self care, mood check, mood history")
    print("music, breathing animation")
    print("resources, journal, exit")

    system_prompt = """
    You are Pixi, a compassionate mental health assistant.
    Respond briefly and warmly.
    Never diagnose medical conditions.
    """

    with model.chat_session(system_prompt=system_prompt) as session:

        while True:

            query, source = takeCommand()

            if not query:
                continue

            # -------- Conversation Memory --------
            conversation_history.append(query)

            emotion = detect_emotion(query)

            if emotion == "sad":
                say("I'm really sorry you're feeling this way. I'm here with you.")

            if emotion == "anxiety":
                say("I hear that you're feeling anxious. Let's slow down together.")

            # -------- Commands --------
            if "panic" in query:
                breathing_animation()
                continue

            if "breathe" in query:
                say(random.choice(BREATHING_EXERCISES))
                breathing_animation()
                continue

            if "ground" in query:
                say(random.choice(GROUNDING_TECHNIQUES))
                continue

            if "affirmation" in query:
                say(random.choice(AFFIRMATIONS))
                continue

            if "self care" in query:
                self_care_tip()
                continue

            if "music" in query:
                play_music()
                continue

            if "mood history" in query:
                show_mood_history()
                continue

            if "mood check" in query:
                mood = mood_check()
                log_mood(mood, query)
                continue

            if "resources" in query:
                for r in EMERGENCY_RESOURCES.values():
                    print(r)
                    say(r)
                continue

            if "journal" in query:
                say("Tell me how you're feeling.")
                entry, _ = takeCommand()
                if entry:
                    log_mood("journaled", entry)
                    say("Thank you for sharing.")
                continue

            if "exit" in query:
                say("Take care of yourself. Goodbye.")
                break

            # -------- GPT Response --------
            response = session.generate(
                query,
                max_tokens=120,
                temp=0.4
            ).strip()

            print(f"🤖 Pixi: {response}\n")
            say(response)