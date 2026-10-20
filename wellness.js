const CUES = {
  sadness: ["sad", "down", "heartbroken", "crying", "grief", "disappointed", "empty"],
  anxiety: ["anxious", "anxiety", "worried", "worry", "panic", "nervous", "scared", "uncertain"],
  stress: ["stressed", "stress", "overwhelmed", "exhausted", "burnt out", "burned out", "too much"],
  loneliness: ["lonely", "alone", "isolated", "no one"],
  anger: ["angry", "furious", "frustrated", "annoyed", "irritated"],
  joy: ["happy", "excited", "relieved", "grateful", "proud", "great news"]
};

function isNegated(text, index) {
  return /\b(not|never|no|don't|do not|isn't|is not|wasn't|was not)\s*$/i.test(text.slice(Math.max(0, index - 24), index));
}

function detectEmotion(message, override = "") {
  if (override && override !== "unsure") return { label: override, confidence: 1, source: "user-correction", mixed: false };
  const text = String(message || "").toLowerCase(), found = [];
  for (const [label, phrases] of Object.entries(CUES)) {
    let score = 0;
    for (const phrase of phrases) { const index = text.indexOf(phrase); if (index >= 0 && !isNegated(text, index)) score += phrase.includes(" ") ? 2 : 1; }
    if (score) found.push({ label, score });
  }
  found.sort((a, b) => b.score - a.score);
  if (!found.length) return { label: "unclear", confidence: 0.2, source: "text-cues", mixed: false };
  const primary = found[0], mixed = found.length > 1 && found[1].score >= primary.score * 0.65;
  return { label: mixed ? "mixed" : primary.label, confidence: Math.min(0.85, 0.4 + primary.score * 0.15), source: "text-cues", mixed, cues: found.slice(0, 2).map((item) => item.label) };
}

function isImmediateRisk(message) {
  return /(suicide|kill myself|hurt myself|self harm|end my life|want to die|can't go on|आत्महत्या|खुद को नुकसान)/i.test(message);
}

function immediateSafetyReply() {
  return "I'm really glad you told me. Your safety matters most right now. If you might act on these thoughts or are in immediate danger, call your local emergency number now or go to the nearest emergency department. If you can, move near another person and tell a trusted person exactly what is happening. You deserve support beyond this chat—are you in immediate danger right now?";
}

function rejectsPreviousReply(message, previousReply) {
  return Boolean(previousReply) && /^(?:no|nope|nah|stop|not that|just listen|i don't want that|i do not want that)\.?$/i.test(message.trim());
}

function rejectionReply(previousUserMessage) {
  const topic = /overwhelm|anxious|worr|sad|feel good/i.test(previousUserMessage || "") ? " about what has been weighing on you" : "";
  return `That’s okay. We do not have to do an exercise, make a plan, or fix anything right now. You can simply talk to me${topic}, in whatever way feels easiest.`;
}

function buildSystemPrompt(emotion) {
  const context = emotion.label === "unclear" ? "The emotional signal is uncertain; do not guess how the user feels." : `A non-clinical text-cue signal suggests ${emotion.label} (confidence ${Math.round(emotion.confidence * 100)}%). Treat it only as a tentative clue${emotion.mixed ? ", and acknowledge complexity if useful" : ""}.`;
  return `You are Pixi, a calm, emotionally intelligent wellness companion—not a therapist, doctor, or emergency service.
Listen closely to the whole conversation and answer the user's actual intent: comfort means comfort; venting means listen; advice means practical, modest options. Acknowledge before advising. Do not force questions, exercises, positivity, diagnoses, medication guidance, or a menu of coping techniques. If the user rejects an idea, respect that boundary and change direction.
Use warm, specific, concise language. Do not claim certainty about emotions. Never make medical claims. For imminent self-harm or danger, focus on contacting local emergency services and a trusted person nearby.
${context}`;
}

async function askOllama({ baseUrl, model, turns, emotion }) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch(`${baseUrl}/api/chat`, { method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model, stream: false, messages: [{ role: "system", content: buildSystemPrompt(emotion) }, ...turns], options: { temperature: 0.78, repeat_penalty: 1.18, num_predict: 220, num_ctx: 4096 } }) });
    if (!response.ok) throw new Error(`Ollama returned ${response.status}`);
    const data = await response.json();
    return String(data.message?.content || "").trim();
  } finally { clearTimeout(timer); }
}

module.exports = { detectEmotion, isImmediateRisk, immediateSafetyReply, rejectsPreviousReply, rejectionReply, askOllama };
