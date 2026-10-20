# Pixi

Pixi is a local, multimodal wellness companion powered directly by Ollama. It includes a public landing page, local email/password sign-up and sign-in, a protected personal dashboard, contextual chat, mood notes, optional browser speech input, and optional spoken responses.

## Run

```bash
cd /Users/janhvi/Pixi2
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
ollama pull llama3.2:3b
ollama serve
python3 app.py
```

Run the automated safety and emotion-signal checks with:

```bash
python3 -m unittest -v test_wellness.py
```

Open [http://localhost:3000](http://localhost:3000).

Pixi defaults to `llama3.2:3b`. Override it in `.env` if needed:

```env
OLLAMA_MODEL=llama3.2:3b
OLLAMA_URL=http://127.0.0.1:11434
PORT=3000
```

## Architecture

- `app.py` — Flask application, local authentication, JSON persistence, and the unified conversation endpoint.
- `wellness.py` — Ollama client, emotion-cue, safety, and conversation-policy helpers.
- `public/` — the browser UI. Its small JavaScript file is retained only for browser-only interaction, microphone transcription, and speech playback.
- `data/` — created at runtime for local conversation and mood records; it is intentionally not committed.

## Technology decisions

| Need | Selected implementation | Why / limits |
| --- | --- | --- |
| LLM | Ollama `/api/chat` with `llama3.2:3b` | Keeps model traffic on the local machine and produces the actual response dynamically. It requires Ollama and the selected model to be running. |
| Speech to text | Browser Web Speech `SpeechRecognition` | No API key or server audio upload; interim/final transcript stays editable in the composer. Recognition is not supported in every browser and may use the browser vendor's recognition service. Pixi never receives raw audio. |
| Speech output | Browser `speechSynthesis` | Uses the device's installed voice and supports play, pause/resume, stop, and mute. Voice quality varies by operating system and installed voices. |
| Emotion context | Privacy-first local cue detector | Avoids downloading a large third-party classifier or sending sensitive text to another provider. It recognizes only tentative cues, handles simple negation/mixed cues, and supports an explicit correction. It is not speech-emotion analysis and is not clinical assessment. |

The Python implementation deliberately uses an explainable local cue layer instead of downloading a large third-party classifier. A production deployment that needs higher-quality classification can add an opt-in, pinned Python model after evaluating latency, bias, and retention.

## Privacy and safety

- No raw microphone audio is uploaded to or saved by Pixi. Before using recognition, check your browser's own recognition/privacy behavior.
- Conversations and mood notes are stored in `data/pixi.json` on the machine running Pixi. **New conversation** deletes that signed-in user's stored turns and mood notes.
- Pixi is not a crisis service, therapist, or medical professional. It presents an immediate-support response for self-harm language, but a production release still needs region-aware crisis resources and a formal safety review.
- The app retains only the 24 most recent turns (12 exchanges) to bound context. It intentionally does not create long-term psychological profiles or persistent inferred emotion history.

## Manual validation checklist

1. Sign up, type a message, and confirm that the dashboard returns an Ollama-generated response.
2. Use the microphone button in a supporting browser, permit access, correct the transcript if needed, then send it. The same `/api/chat` pipeline is used.
3. Turn **Voice on** or use **Play voice** on a Pixi response. Pause/resume and Stop should control the exact displayed response without overlapping audio.
4. Try “I am overwhelmed and anxious about exams”, then select a different optional feeling before sending; the correction is passed as context, not saved as a diagnosis.
5. Try an immediate-risk statement and verify the dedicated safety response. Verify that `New conversation` clears the account's local history.
