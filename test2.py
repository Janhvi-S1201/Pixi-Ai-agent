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
HINDI_AFFIRMATIONS = [
    "आप सुरक्षित हैं।",
    "यह भावना गुजर जाएगी।",
    "आप मजबूत हैं।",
    "सब ठीक हो जाएगा।"
]

HINDI_BREATHING = [
    "धीरे सांस अंदर लें… और बाहर छोड़ें।",
    "चार सेकंड सांस लें, चार सेकंड रोकें, चार सेकंड छोड़ें।"
]

HINDI_GROUNDING = [
    "अपने आसपास पाँच चीज़ें देखें।",
    "अपने पैरों को जमीन पर महसूस करें।"
]


# ---------------- SPEECH (BLOCKING) ----------------
# def say(text):
#     if text:
#         subprocess.run(["say", text])  # BLOCKING – no overlap
def say(text):
    if not text:
        return

    if LANG == "hi":
        # macOS Hindi voice (if available)
        subprocess.run(["say", "-v", "Lekha", text])
    else:
        subprocess.run(["say", text])


# ---------------- INPUT (VOICE OR TEXT) ----------------
def takeCommand():
    """
    One input at a time.
    Supports Hindi and English speech recognition.
    """
    r = sr.Recognizer()

    print("\n👉 Press Enter to speak OR type your message:")
    user_input = input("Input: ").strip()

    # -------- TEXT INPUT --------
    if user_input:
        print(f"⌨️ You typed: {user_input}\n")
        return user_input.lower(), "text"

    # -------- VOICE INPUT --------
    with sr.Microphone() as source:
        r.adjust_for_ambient_noise(source, duration=0.4)
        print("Listening...")

        try:
            audio = r.listen(source, timeout=5, phrase_time_limit=8)

            # LANGUAGE SWITCH
            if LANG == "hi":
                query = r.recognize_google(audio, language="hi-IN").lower()
            else:
                query = r.recognize_google(audio, language="en-IN").lower()

            print(f"🗣️ You said: {query}\n")
            return query, "voice"

        except sr.WaitTimeoutError:
            print("⚠️ No voice detected.")
        except sr.UnknownValueError:
            print("⚠️ Could not understand voice.")
        except Exception as e:
            print(f"⚠️ Voice error: {e}")

    return "", "none"


# ---------------- MODEL ----------------
model = GPT4All("mistral-7b-instruct-v0.1.Q4_0.gguf")


QUICK_RESPONSES = {
    "panic": "I'm here with you. You're safe. Let's breathe slowly.",
    "anxious": "I hear you. Let's take this one step at a time.",
    "stressed": "You're doing your best. Let's slow things down.",
    "scared": "You're not alone. I'm right here.",
    "overwhelmed": "Let's break things down together.",
    "breath": "Focus on breathing. In through your nose, out through your mouth."
}


def emergency_mode():
    if LANG == "hi":
        say("मैं आपके साथ हूँ। आप सुरक्षित हैं।")
        time.sleep(1)
        say("चार तक गिनते हुए सांस अंदर लें।")
        time.sleep(4)
        say("रोकें।")
        time.sleep(3)
        say("धीरे-धीरे सांस बाहर छोड़ें।")
        time.sleep(6)
        say("बहुत अच्छा।")
    else:
        say("I'm here. You're safe.")
        time.sleep(1)
        say("Breathe in for four.")
        time.sleep(4)
        say("Hold.")
        time.sleep(3)
        say("Breathe out slowly.")
        time.sleep(6)
        say("You're doing well.")



def play_calming_sound():
    sounds = [
        "https://www.youtube.com/watch?v=lTRiuFIWV54",
        "https://www.youtube.com/watch?v=eKFTSSKCzWA",
    ]
    webbrowser.open(random.choice(sounds))
    say("Playing calming sounds.")


def mood_check():
    if LANG == "hi":
        say("एक से दस के बीच, आप कैसा महसूस कर रहे हैं?")
    else:
        say("On a scale of 1 to 10, how are you feeling?")

    response, _ = takeCommand()

    if any(x in response for x in ["1", "2", "3", "bad", "बुरा"]):
        if LANG == "hi":
            say("मैं समझ रही हूँ। हम साथ मिलकर इसे बेहतर करेंगे।")
        else:
            say("I hear you. Let's take care of you.")
        return "low"

    elif any(x in response for x in ["4", "5", "6"]):
        if LANG == "hi":
            say("धन्यवाद साझा करने के लिए। हम इसे बेहतर करेंगे।")
        else:
            say("Thanks for sharing. Let's improve this together.")
        return "medium"

    else:
        if LANG == "hi":
            say("अच्छा है। अपना ध्यान रखें।")
        else:
            say("I'm glad you're okay.")
        return "high"



def log_mood(mood, note=""):
    timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    with open("pixi_mood_log.txt", "a") as f:
        f.write(f"{timestamp} | Mood: {mood} | Note: {note}\n")


# ---------------- MAIN ----------------
if __name__ == "__main__":
    # ---------------- LANGUAGE SELECTION ----------------
    print("Choose language / भाषा चुनें:")
    print("1. English")
    print("2. Hindi")

    lang_choice = input("Enter 1 or 2: ").strip()

    LANG = "en"
    if lang_choice == "2":
        LANG = "hi"

    if LANG == "hi":
        say("नमस्ते, मैं पिक्सी हूँ। मैं आपकी मदद के लिए यहाँ हूँ।")
    else:
        say("Hi, I'm Pixi, your mental wellness companion. I'm here to support you.")


    print("\nPixi Mental Wellness Assistant")
    print("Commands: panic, breathe, ground, affirmation, calm sounds,")
    print("mood check, resources, journal, open youtube, exit")

if LANG == "hi":
    system_prompt = """
    आप Pixi हैं, एक दयालु मानसिक स्वास्थ्य सहायक।
    हमेशा हिंदी में जवाब दें।
    जवाब छोटे, सहायक और गर्मजोशी भरे हों।
    कोई चिकित्सा निदान न दें।
    """
else:
    system_prompt = """
    You are Pixi, a compassionate mental health support assistant.
    Give warm, brief, supportive responses.
    Never diagnose.
    """


    with model.chat_session(system_prompt=system_prompt) as session:
        while True:
            query, source = takeCommand()

            if not query:
                say("Sorry, I wasn’t able to hear you. Would you like to type instead?")
                continue

            # -------- COMMAND HANDLING --------
            if any(x in query for x in ["panic", "help me", "can't breathe", "मदद", "घबराहट"]):
                emergency_mode()
                continue


            if "breathe" in query or "सांस" in query:
                if LANG == "hi":
                    say(random.choice(HINDI_BREATHING))
                else:
                    say(random.choice(BREATHING_EXERCISES))
                continue


            if "ground" in query or "ग्राउंड" in query:
                if LANG == "hi":
                    say(random.choice(HINDI_GROUNDING))
                else:
                    say(random.choice(GROUNDING_TECHNIQUES))
                continue


            if "affirmation" in query or "हिम्मत" in query:
                if LANG == "hi":
                    say(random.choice(HINDI_AFFIRMATIONS))
                else:
                    say(random.choice(AFFIRMATIONS))
                continue


            if "calm sound" in query:
                play_calming_sound()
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

            if "open youtube" in query:
                webbrowser.open("https://www.youtube.com")
                say("Opening YouTube.")
                continue

            if "time" in query:
                say(datetime.datetime.now().strftime("It's %H:%M"))
                continue

            if "date" in query:
                say(datetime.datetime.now().strftime("Today is %B %d, %Y"))
                continue

            if any(x in query for x in ["exit", "bye", "stop"]):
                say("Take care of yourself. Goodbye.")
                break

            # -------- GPT RESPONSE (NON-STREAMING) --------
if LANG == "hi":
    query = "कृपया हिंदी में जवाब दें: " + query

response = session.generate(query,

                max_tokens=120,
                temp=0.4,
                top_k=30,
                top_p=0.85
            ).strip()

            # If response seems cut off, ask model to finish
if response and response[-1] not in ".!?":
    continuation = session.generate(
        "Please finish the previous sentence briefly.",
        max_tokens=40,
        temp=0.3,
        top_k=30,
        top_p=0.85
    ).strip()
    response = response + " " + continuation

# Final cleanup
response = response.strip()
if response and response[-1] not in ".!?":
    response += "."

print(f"Pixi: {response}\n")
say(response)
