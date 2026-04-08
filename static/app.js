const authShell = document.getElementById("auth-shell");
const appShell = document.getElementById("app-shell");
const authForm = document.getElementById("auth-form");
const authSubmit = document.getElementById("auth-submit");
const authError = document.getElementById("auth-error");
const authMeta = document.getElementById("auth-meta");
const nameFieldWrap = document.getElementById("name-field-wrap");
const authTabs = document.querySelectorAll("[data-auth-mode]");
const roleButtons = document.querySelectorAll("[data-role]");

const chatForm = document.getElementById("chat-form");
const messageInput = document.getElementById("message-input");
const chatLog = document.getElementById("chat-log");
const themeToggle = document.getElementById("theme-toggle");
const logoutButton = document.getElementById("logout-button");
const healthCheckButton = document.getElementById("health-check-button");
const quickActions = document.querySelectorAll("[data-prompt]");
const micButton = document.getElementById("mic-button");
const voiceButton = document.getElementById("voice-button");
const composerHint = document.getElementById("composer-hint");
const languagePicker = document.getElementById("language-picker");
const languageButtons = languagePicker.querySelectorAll("[data-language]");
const welcomeHeading = document.getElementById("welcome-heading");
const welcomeCopy = document.getElementById("welcome-copy");
const roleBadge = document.getElementById("role-badge");
const languageBadge = document.getElementById("language-badge");
const voiceStatusBadge = document.getElementById("voice-status-badge");
const themeBadge = document.getElementById("theme-badge");
const adminPanel = document.getElementById("admin-panel");
const adminStatus = document.getElementById("admin-status");

const THEME_KEY = "pixi-theme";
const VOICE_KEY = "pixi-voice-enabled";
const LANGUAGE_KEY = "pixi-language";
const SESSION_KEY = "pixi-session";
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

let authMode = "login";
let authRole = "user";
let recognition = null;
let isRecording = false;
let voiceEnabled = localStorage.getItem(VOICE_KEY) !== "off";
let preferredLanguage = localStorage.getItem(LANGUAGE_KEY) || "auto";
let currentSession = loadSession();
let availableVoices = [];

function loadSession() {
  try {
    const stored = localStorage.getItem(SESSION_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

function saveSession(session) {
  currentSession = session;
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function clearSession() {
  currentSession = null;
  localStorage.removeItem(SESSION_KEY);
}

function applyTheme(theme) {
  document.body.classList.toggle("dark", theme === "dark");
  localStorage.setItem(THEME_KEY, theme);
  themeBadge.textContent = theme === "dark" ? "Dark" : "Light";
}

function getStoredTheme() {
  return localStorage.getItem(THEME_KEY) || "light";
}

function autoResize() {
  messageInput.style.height = "auto";
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 220)}px`;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function linkify(text) {
  const escaped = escapeHtml(text);
  return escaped.replace(
    /(https?:\/\/[^\s]+)/g,
    '<a href="$1" target="_blank" rel="noreferrer">$1</a>',
  );
}

function setHint(text) {
  composerHint.textContent = text;
}

function updateVoiceButton() {
  voiceButton.classList.toggle("active", voiceEnabled);
  voiceButton.textContent = voiceEnabled ? "Voice On" : "Voice Off";
  voiceStatusBadge.textContent = voiceEnabled ? "On" : "Off";
}

function updateLanguageUI() {
  languageButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.language === preferredLanguage);
  });

  const badgeMap = {
    auto: "Auto",
    english: "English",
    hindi: "Hindi",
  };
  languageBadge.textContent = badgeMap[preferredLanguage] || "Auto";

  if (recognition) {
    recognition.lang = recognitionLocaleFor(preferredLanguage);
  }
}

function stopSpeaking() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

function updateVoiceList() {
  if ("speechSynthesis" in window) {
    availableVoices = window.speechSynthesis.getVoices();
  }
}

function preferredSpeechLocale(language) {
  if (language === "hindi") {
    return "hi-IN";
  }
  return "en-US";
}

function recognitionLocaleFor(language) {
  if (language === "hindi") {
    return "hi-IN";
  }
  if (language === "english") {
    return "en-US";
  }
  return "en-IN";
}

function pickVoice(language) {
  const target = preferredSpeechLocale(language);
  const exact = availableVoices.find((voice) => voice.lang === target);
  if (exact) {
    return exact;
  }

  const partial = availableVoices.find((voice) => voice.lang.toLowerCase().startsWith(target.slice(0, 2)));
  return partial || null;
}

function speakText(text, language) {
  if (!voiceEnabled || !("speechSynthesis" in window) || !text) {
    return;
  }

  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(text);
  const speechLanguage = language === "hindi" ? "hindi" : "english";
  const voice = pickVoice(speechLanguage);
  utterance.voice = voice;
  utterance.lang = preferredSpeechLocale(speechLanguage);
  utterance.rate = speechLanguage === "hindi" ? 0.94 : 1;
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
}

function appendMessage(role, text, extraClass = "") {
  const article = document.createElement("article");
  article.className = `message message-${role} ${extraClass}`.trim();

  const roleLabel = document.createElement("div");
  roleLabel.className = "message-role";
  roleLabel.textContent = role === "user" ? "You" : "Pixi";

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.innerHTML = linkify(text);

  article.append(roleLabel, bubble);
  chatLog.appendChild(article);
  chatLog.scrollTop = chatLog.scrollHeight;
  return article;
}

function setRecordingState(recording) {
  isRecording = recording;
  micButton.classList.toggle("recording", recording);
  micButton.classList.toggle("active", recording);
  micButton.textContent = recording ? "Listening..." : "Mic";
}

function initRecognition() {
  if (!SpeechRecognition) {
    micButton.disabled = true;
    setHint("Voice input is not supported in this browser. Typing still works.");
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = recognitionLocaleFor(preferredLanguage);
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    setRecordingState(true);
    setHint("Listening... speak in English or Hindi and Pixi will send it.");
  };

  recognition.onresult = async (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript?.trim();
    if (!transcript) {
      return;
    }

    messageInput.value = transcript;
    autoResize();
    await sendMessage(transcript);
    messageInput.value = "";
    autoResize();
  };

  recognition.onerror = () => {
    setRecordingState(false);
    setHint("Microphone input failed. Check browser permission and try again.");
  };

  recognition.onend = () => {
    setRecordingState(false);
    setHint("Press Enter to send. Shift + Enter for a new line. Use Mic to speak with Pixi.");
  };
}

function syncAuthUI() {
  authTabs.forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.authMode === authMode);
  });

  roleButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.role === authRole);
  });

  const signingUp = authMode === "signup";
  nameFieldWrap.classList.toggle("hidden", !signingUp);
  authSubmit.textContent = signingUp ? "Create Account" : "Sign In";
  authError.textContent = "";
  authMeta.textContent =
    authRole === "admin"
      ? "Demo admin account: admin@pixi.local / admin123"
      : "Create a user account to save your role and personalized entry.";
}

function syncAppSessionUI() {
  if (!currentSession) {
    authShell.classList.remove("hidden");
    appShell.classList.add("hidden");
    return;
  }

  authShell.classList.add("hidden");
  appShell.classList.remove("hidden");

  welcomeHeading.textContent = `Hi, ${currentSession.name}!`;
  welcomeCopy.textContent =
    currentSession.role === "admin"
      ? "You’re in operator mode. Monitor the system while still talking to Pixi."
      : "Pixi is ready for a calmer, smarter conversation with you.";
  roleBadge.textContent = currentSession.role === "admin" ? "Admin" : "User";
  adminPanel.classList.toggle("hidden", currentSession.role !== "admin");
}

async function submitAuth(payload) {
  const endpoint = authMode === "signup" ? "/api/auth/signup" : "/api/auth/login";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Authentication failed.");
  }
  return data;
}

async function sendMessage(message) {
  if (!currentSession) {
    authShell.classList.remove("hidden");
    appShell.classList.add("hidden");
    return;
  }

  appendMessage("user", message);
  const typingNode = appendMessage("assistant", "Pixi is thinking...", "typing");
  stopSpeaking();

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        language: preferredLanguage,
        user: currentSession,
      }),
    });

    const data = await response.json();
    typingNode.remove();

    if (!response.ok) {
      appendMessage("assistant", data.error || "Something went wrong.");
      return;
    }

    appendMessage("assistant", data.response);
    speakText(data.response, data.language || preferredLanguage);
  } catch (error) {
    typingNode.remove();
    appendMessage("assistant", "I couldn't reach Pixi right now. Please try again.");
  }
}

authTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    authMode = tab.dataset.authMode;
    syncAuthUI();
  });
});

roleButtons.forEach((button) => {
  button.addEventListener("click", () => {
    authRole = button.dataset.role;
    syncAuthUI();
  });
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authError.textContent = "";

  const payload = {
    name: document.getElementById("auth-name").value.trim(),
    email: document.getElementById("auth-email").value.trim(),
    password: document.getElementById("auth-password").value,
    role: authRole,
  };

  try {
    const data = await submitAuth(payload);
    saveSession(data.user);
    syncAppSessionUI();
    document.getElementById("auth-password").value = "";
  } catch (error) {
    authError.textContent = error.message;
  }
});

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = messageInput.value.trim();
  if (!message) {
    return;
  }

  messageInput.value = "";
  autoResize();
  await sendMessage(message);
});

messageInput.addEventListener("input", autoResize);

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

themeToggle.addEventListener("click", () => {
  const nextTheme = document.body.classList.contains("dark") ? "light" : "dark";
  applyTheme(nextTheme);
});

logoutButton.addEventListener("click", () => {
  clearSession();
  stopSpeaking();
  syncAppSessionUI();
});

voiceButton.addEventListener("click", () => {
  voiceEnabled = !voiceEnabled;
  localStorage.setItem(VOICE_KEY, voiceEnabled ? "on" : "off");
  updateVoiceButton();
  if (!voiceEnabled) {
    stopSpeaking();
  }
});

micButton.addEventListener("click", () => {
  if (!recognition) {
    return;
  }

  if (isRecording) {
    recognition.stop();
    return;
  }

  stopSpeaking();
  recognition.lang = recognitionLocaleFor(preferredLanguage);
  recognition.start();
});

languageButtons.forEach((button) => {
  button.addEventListener("click", () => {
    preferredLanguage = button.dataset.language;
    localStorage.setItem(LANGUAGE_KEY, preferredLanguage);
    updateLanguageUI();
  });
});

quickActions.forEach((button) => {
  button.addEventListener("click", async () => {
    const prompt = button.dataset.prompt;
    await sendMessage(prompt);
  });
});

healthCheckButton?.addEventListener("click", async () => {
  adminStatus.textContent = "Checking...";
  adminStatus.classList.remove("status-good", "status-bad");

  try {
    const response = await fetch("/api/health");
    const data = await response.json();
    adminStatus.textContent = `${data.agent} API is ${data.status}.`;
    adminStatus.classList.add("status-good");
  } catch {
    adminStatus.textContent = "Health check failed.";
    adminStatus.classList.add("status-bad");
  }
});

if ("speechSynthesis" in window) {
  updateVoiceList();
  window.speechSynthesis.onvoiceschanged = updateVoiceList;
}

applyTheme(getStoredTheme());
updateVoiceButton();
updateLanguageUI();
initRecognition();
syncAuthUI();
syncAppSessionUI();
autoResize();
