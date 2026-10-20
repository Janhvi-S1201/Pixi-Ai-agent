const MoodEntry = require("../models/MoodEntry");

const BREATHING_EXERCISES = [
  "Let's do 4-7-8 breathing. In for 4, hold for 7, out for 8.",
  "Try box breathing: inhale 4, hold 4, exhale 4, hold 4.",
  "Deep belly breath: inhale slowly for 5 seconds, exhale for 6."
];

const GROUNDING = [
  "Try 5-4-3-2-1 grounding and name one thing that feels safe right now.",
  "Press your feet into the floor and gently relax your shoulders.",
  "Hold something cold and notice five details around you."
];

const AFFIRMATIONS = [
  "You are safe in this moment.",
  "This feeling is real, and it can pass.",
  "You are doing better than you think.",
  "Small steps still count."
];

const SELF_CARE = [
  "Drink a glass of water and stretch your shoulders for 30 seconds.",
  "Step outside for two minutes and take slow breaths.",
  "Write one kind sentence to yourself.",
  "Take a short break and unclench your jaw."
];

const THERAPY_TOOLS = {
  cbt: [
    "What thought is bothering you most right now?",
    "What evidence supports this thought and what challenges it?",
    "What would you tell a friend in this same situation?"
  ],
  journaling: [
    "What happened today that affected your mood the most?",
    "What do you need right now: rest, reassurance, space, or action?",
    "What is one kind next step you can take in 10 minutes?"
  ],
  grounding: [
    "Name three sounds around you right now.",
    "Place one hand on your chest and match your breath to a slow rhythm.",
    "Relax your jaw, shoulders, and hands."
  ]
};

const EMOTIONS = {
  sad: { words: ["sad", "depressed", "down", "lonely", "empty"], score: -3 },
  anxiety: { words: ["anxious", "panic", "worried", "uneasy", "nervous"], score: -2 },
  anger: { words: ["angry", "frustrated", "mad", "irritated"], score: -2 },
  tired: { words: ["tired", "burnt out", "exhausted", "drained"], score: -2 },
  happy: { words: ["happy", "better", "calm", "hopeful", "grateful"], score: 2 }
};

const HIGH_RISK = ["suicide", "kill myself", "hurt myself", "self harm", "end my life"];

function moodBucket(score) {
  if (score <= -4) return "very low";
  if (score <= -1) return "low";
  if (score === 0) return "steady";
  if (score <= 3) return "good";
  return "great";
}

function detectLanguage(text, preferred = "auto") {
  if (preferred === "english" || preferred === "hindi") return preferred;
  if (/[\u0900-\u097F]/.test(text)) return "hindi";
  const lowered = text.toLowerCase();
  if (["namaste", "kaise", "dhanyavaad"].some((w) => lowered.includes(w))) return "hindi";
  return "english";
}

function localized(language, english, hindi) {
  return language === "hindi" ? hindi : english;
}

function detectEmotion(text) {
  const lowered = text.toLowerCase();
  let moodScore = 0;
  const counts = {};
  Object.keys(EMOTIONS).forEach((emotion) => {
    counts[emotion] = 0;
  });

  for (const [emotion, meta] of Object.entries(EMOTIONS)) {
    for (const word of meta.words) {
      if (lowered.includes(word)) {
        counts[emotion] += 1;
        moodScore += meta.score;
      }
    }
  }

  let dominant = "neutral";
  if (Object.values(counts).some((n) => n > 0)) {
    dominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  }

  const strength = counts[dominant] || 0;
  const intensity = strength >= 3 ? "high" : strength >= 2 ? "medium" : "low";
  const highRisk = HIGH_RISK.some((w) => lowered.includes(w));

  return { emotion: dominant, moodScore, intensity, highRisk };
}

function extractMemory(text, memory) {
  const lowered = text.toLowerCase();
  const next = {
    preferences: Array.isArray(memory?.preferences) ? [...memory.preferences] : [],
    comfortItems: Array.isArray(memory?.comfortItems) ? [...memory.comfortItems] : [],
    stressors: Array.isArray(memory?.stressors) ? [...memory.stressors] : [],
    goals: Array.isArray(memory?.goals) ? [...memory.goals] : [],
    notes: Array.isArray(memory?.notes) ? [...memory.notes] : []
  };
  const append = (key, value) => {
    const clean = value.trim();
    if (!clean) return;
    if (!next[key].includes(clean)) next[key].push(clean);
  };

  const pref = lowered.match(/\bi like ([^.!,]+)/i);
  if (pref) append("preferences", pref[1]);

  const comfort = lowered.match(/\bi feel better when ([^.!,]+)/i);
  if (comfort) append("comfortItems", comfort[1]);

  const stress = lowered.match(/\bi am stressed about ([^.!,]+)/i);
  if (stress) append("stressors", stress[1]);

  const goal = lowered.match(/\bmy goal is to ([^.!,]+)/i);
  if (goal) append("goals", goal[1]);

  if (lowered.includes("remember that")) {
    append("notes", lowered.replace("remember that", "").trim());
  }

  return next;
}

function buildTherapyTool(language, memory, emotion) {
  const chosen = emotion === "anxiety" ? "grounding" : emotion === "sad" ? "journaling" : "cbt";
  const base = THERAPY_TOOLS[chosen];
  const lines = [
    localized(language, `Therapy tool: ${chosen.toUpperCase()}`, `सहायक अभ्यास: ${chosen.toUpperCase()}`)
  ];
  base.forEach((entry) => lines.push(`- ${entry}`));
  if (memory.comfortItems?.length) {
    lines.push(
      localized(
        language,
        `Personal reminder: ${memory.comfortItems[memory.comfortItems.length - 1]}`,
        `व्यक्तिगत सहायक संकेत: ${memory.comfortItems[memory.comfortItems.length - 1]}`
      )
    );
  }
  return lines.join("\n");
}

async function moodAnalytics(userId, language) {
  const rows = await MoodEntry.find({ userId }).sort({ createdAt: -1 }).limit(10).lean();
  if (!rows.length) {
    return localized(
      language,
      "I need a little more check-in history before I can show mood analytics.",
      "मूड एनालिटिक्स दिखाने के लिए मुझे थोड़ी और हिस्ट्री चाहिए।"
    );
  }

  const scores = rows.map((r) => r.moodScore);
  const avg = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100;
  const latest = rows[0];
  const oldest = rows[rows.length - 1];
  const trend = latest.moodScore > oldest.moodScore ? "improving" : latest.moodScore < oldest.moodScore ? "getting heavier" : "steady";
  const commonEmotion = rows
    .map((r) => r.emotion)
    .reduce((acc, cur) => {
      acc[cur] = (acc[cur] || 0) + 1;
      return acc;
    }, {});
  const topEmotion = Object.entries(commonEmotion).sort((a, b) => b[1] - a[1])[0][0];

  return localized(
    language,
    `Entries analyzed: ${rows.length}\nAverage mood score: ${avg}\nDominant emotion: ${topEmotion}\nTrend: ${trend}`,
    `विश्लेषण एंट्री: ${rows.length}\nऔसत मूड स्कोर: ${avg}\nमुख्य भावना: ${topEmotion}\nट्रेंड: ${trend}`
  );
}

async function moodHistory(userId, language) {
  const rows = await MoodEntry.find({ userId }).sort({ createdAt: -1 }).limit(5).lean();
  if (!rows.length) {
    return localized(language, "No mood history yet.", "अभी कोई मूड हिस्ट्री उपलब्ध नहीं है।");
  }
  return rows
    .reverse()
    .map((r) => `${new Date(r.createdAt).toLocaleString()} | ${r.moodBucket} | ${r.emotion}`)
    .join("\n");
}

function defaultResponse({ language, emotion, memory }) {
  if (emotion === "anxiety") {
    return localized(
      language,
      "I hear the anxiety. Let's do one slow breath in, one slower breath out, and then pick one small next step.",
      "मैं आपकी चिंता समझ रही हूँ। एक धीमी सांस लें, उससे भी धीरे छोड़ें, फिर एक छोटा अगला कदम चुनें।"
    );
  }

  if (emotion === "sad") {
    return localized(
      language,
      "That sounds heavy. Be gentle with yourself. Would you like a grounding prompt or a short journaling step?",
      "यह थोड़ा भारी लग रहा है। अपने साथ नरमी रखें। क्या आप ग्राउंडिंग प्रॉम्प्ट या छोटा जर्नलिंग स्टेप चाहेंगे?"
    );
  }

  if (memory.comfortItems?.length) {
    return localized(
      language,
      `You can try what helped before: ${memory.comfortItems[memory.comfortItems.length - 1]}. I can also guide a breathing round now.`,
      `पहले जो आपके लिए मददगार रहा है, उसे आज़मा सकते हैं: ${memory.comfortItems[memory.comfortItems.length - 1]}। चाहें तो मैं अभी ब्रीदिंग गाइड कर सकती हूँ।`
    );
  }

  return localized(
    language,
    "I'm here with you. Tell me what feels most important right now and we can work through it step by step.",
    "मैं आपके साथ हूँ। अभी जो सबसे महत्वपूर्ण लग रहा है वह बताइए, हम इसे एक-एक कदम में संभालेंगे।"
  );
}

const responseCache = new Map();

async function reply({ message, preferredLanguage, user }) {
  const language = detectLanguage(message, preferredLanguage);
  const emotionData = detectEmotion(message);
  const normalized = message.toLowerCase();
  const cacheKey = `${user.id}:${language}:${normalized}`;

  let action = null;
  let response = null;

  if (responseCache.has(cacheKey)) {
    response = responseCache.get(cacheKey);
  } else if (emotionData.highRisk) {
    response = localized(
      language,
      "I am really glad you told me. Please contact emergency support or someone you trust right now. If you want, I can stay with you while you do that.",
      "आपने यह बताया, इसके लिए धन्यवाद। कृपया अभी इमरजेंसी सहायता या किसी भरोसेमंद व्यक्ति से संपर्क करें। चाहें तो मैं आपके साथ रह सकती हूँ।"
    );
  } else if (
    normalized.includes("panic") ||
    normalized.includes("breathe") ||
    normalized.includes("breath") ||
    normalized.includes("सांस")
  ) {
    action = "breathing_animation";
    response = localized(language, BREATHING_EXERCISES[0], "चलो 4-7-8 ब्रीदिंग करते हैं। 4 तक सांस लें, 7 तक रोकें, 8 तक छोड़ें।");
  } else if (normalized.includes("ground")) {
    response = localized(language, GROUNDING[Math.floor(Math.random() * GROUNDING.length)], "अपने पैरों को जमीन पर महसूस करें और तीन चीजें बताएं जो आप देख सकते हैं।");
  } else if (normalized.includes("affirmation")) {
    response = localized(language, AFFIRMATIONS[Math.floor(Math.random() * AFFIRMATIONS.length)], "आप अभी सुरक्षित हैं। यह भावना स्थायी नहीं है।");
  } else if (normalized.includes("self care")) {
    response = localized(language, SELF_CARE[Math.floor(Math.random() * SELF_CARE.length)], "थोड़ा पानी पिएं और अपने लिए 5 मिनट निकालें।");
  } else if (normalized.includes("therapy")) {
    response = buildTherapyTool(language, user.memory, emotionData.emotion);
  } else if (normalized.includes("mood analytics") || normalized.includes("analytics") || normalized.includes("मूड एनालिटिक्स")) {
    response = await moodAnalytics(user.id, language);
  } else if (normalized.includes("mood history") || normalized.includes("मूड हिस्ट्री")) {
    response = await moodHistory(user.id, language);
  } else if (normalized.includes("mood check") || normalized.includes("मूड चेक")) {
    const ratingMatch = normalized.match(/\b([1-9]|10)\b/);
    if (ratingMatch) {
      const rating = Number(ratingMatch[1]);
      const level = rating <= 3 ? localized(language, "low", "कम") : rating <= 6 ? localized(language, "medium", "मध्यम") : localized(language, "high", "अच्छा");
      response = localized(
        language,
        `Thanks for checking in. Your mood looks ${level} right now. Want a breathing round, grounding, or journaling prompt?`,
        `चेक-इन के लिए धन्यवाद। आपका मूड अभी ${level} लग रहा है। क्या आप ब्रीदिंग, ग्राउंडिंग या जर्नलिंग चाहेंगे?`
      );
    } else {
      response = localized(
        language,
        "On a scale of 1 to 10, how are you feeling right now? Example: mood check 6",
        "1 से 10 के पैमाने पर आप अभी कैसा महसूस कर रहे हैं? उदाहरण: मूड चेक 6"
      );
    }
  } else if (normalized.includes("memory")) {
    response = localized(
      language,
      `Saved memory:\nPreferences: ${user.memory.preferences.join(", ") || "-"}\nComfort items: ${user.memory.comfortItems.join(", ") || "-"}\nStressors: ${user.memory.stressors.join(", ") || "-"}\nGoals: ${user.memory.goals.join(", ") || "-"}`,
      `सेव्ड मेमोरी:\nपसंद: ${user.memory.preferences.join(", ") || "-"}\nआराम देने वाली चीजें: ${user.memory.comfortItems.join(", ") || "-"}\nतनाव के कारण: ${user.memory.stressors.join(", ") || "-"}\nलक्ष्य: ${user.memory.goals.join(", ") || "-"}`
    );
  } else {
    response = defaultResponse({ language, emotion: emotionData.emotion, memory: user.memory });
  }

  responseCache.set(cacheKey, response);
  if (responseCache.size > 200) {
    const first = responseCache.keys().next().value;
    responseCache.delete(first);
  }

  return {
    response,
    language,
    emotion: emotionData.emotion,
    intensity: emotionData.intensity,
    moodScore: emotionData.moodScore,
    moodBucket: moodBucket(emotionData.moodScore),
    action
  };
}

module.exports = {
  detectLanguage,
  detectEmotion,
  moodBucket,
  extractMemory,
  reply
};
