const authShell = document.getElementById("auth-shell");
const appShell = document.getElementById("app-shell");

const authForm = document.getElementById("auth-form");
const authSubmit = document.getElementById("auth-submit");
const authError = document.getElementById("auth-error");
const authMeta = document.getElementById("auth-meta");
const authTabs = document.querySelectorAll("[data-auth-mode]");
const roleTabs = document.querySelectorAll("[data-role]");
const nameFieldWrap = document.getElementById("name-field-wrap");
const googleLoginButton = document.getElementById("google-login");

const welcomeHeading = document.getElementById("welcome-heading");
const welcomeCopy = document.getElementById("welcome-copy");
const roleBadge = document.getElementById("role-badge");
const languageBadge = document.getElementById("language-badge");
const voiceStatusBadge = document.getElementById("voice-status-badge");
const themeBadge = document.getElementById("theme-badge");

const adminPanel = document.getElementById("admin-panel");
const adminStatus = document.getElementById("admin-status");
const healthCheckButton = document.getElementById("health-check-button");
const adminStatsButton = document.getElementById("admin-stats-button");

const languagePicker = document.getElementById("language-picker");
const languageButtons = languagePicker.querySelectorAll("[data-language]");
const themeToggle = document.getElementById("theme-toggle");
const logoutButton = document.getElementById("logout-button");

const chatForm = document.getElementById("chat-form");
const messageInput = document.getElementById("message-input");
const chatLog = document.getElementById("chat-log");
const quickPromptButtons = document.querySelectorAll("[data-prompt]");
const startBreathingButton = document.getElementById("start-breathing");

const micButton = document.getElementById("mic-button");
const voiceButton = document.getElementById("voice-button");
const composerHint = document.getElementById("composer-hint");

const breathingModal = document.getElementById("breathing-modal");
const breathingText = document.getElementById("breathing-text");
const breathingOrb = document.getElementById("breathing-orb");
const breathingStop = document.getElementById("breathing-stop");

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

const THEME_KEY = "pixi_theme";
const VOICE_KEY = "pixi_voice_enabled";
const LANGUAGE_KEY = "pixi_lang_pref";

let authMode = "login";
let roleMode = "user";
let currentUser = null;
let voiceEnabled = localStorage.getItem(VOICE_KEY) !== "off";
let languagePref = localStorage.getItem(LANGUAGE_KEY) || "auto";
let recognition = null;
let recording = false;
let voices = [];
let breathTimer = null;
let breathStage = 0;

function setHint(text) {
  composerHint.textContent = text;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function linkify(text) {
  return escapeHtml(text).replace(
    /(https?:\/\/[^\s]+)/g,
    '<a href="$1" target="_blank" rel="noreferrer">$1</a>'
  );
}

function appendMessage(role, text) {
  const article = document.createElement("article");
  article.className = `message message-${role}`;
  article.innerHTML = `
    <div class="message-role">${role === "user" ? "You" : "Pixi"}</div>
    <div class="message-bubble">${linkify(text)}</div>
  `;
  chatLog.appendChild(article);
  chatLog.scrollTop = chatLog.scrollHeight;
  return article;
}

function applyTheme(theme) {
  document.body.classList.toggle("light", theme === "light");
  document.body.classList.toggle("dark", theme !== "light");
  localStorage.setItem(THEME_KEY, theme);
  themeBadge.textContent = theme === "light" ? "Light" : "Dark";
}

function toggleTheme() {
  const next = document.body.classList.contains("light") ? "dark" : "light";
  applyTheme(next);
}

function updateVoiceUI() {
  voiceButton.classList.toggle("active", voiceEnabled);
  voiceButton.textContent = voiceEnabled ? "Voice On" : "Voice Off";
  voiceStatusBadge.textContent = voiceEnabled ? "On" : "Off";
}

function updateLanguageUI() {
  languageButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.language === languagePref);
  });
  languageBadge.textContent =
    languagePref === "auto" ? "Auto" : languagePref === "hindi" ? "Hindi" : "English";

  if (recognition) {
    recognition.lang = recognitionLocale();
  }
}

function recognitionLocale() {
  if (languagePref === "hindi") return "hi-IN";
  if (languagePref === "english") return "en-US";
  return "en-IN";
}

function preferredSpeechLocale(lang) {
  return lang === "hindi" ? "hi-IN" : "en-US";
}

function loadVoices() {
  if (!("speechSynthesis" in window)) return;
  voices = window.speechSynthesis.getVoices();
}

function pickVoice(language) {
  const locale = preferredSpeechLocale(language);
  return (
    voices.find((voice) => voice.lang === locale) ||
    voices.find((voice) => voice.lang.toLowerCase().startsWith(locale.slice(0, 2))) ||
    null
  );
}

function stopSpeaking() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

function speak(text, language) {
  if (!voiceEnabled || !("speechSynthesis" in window) || !text) return;
  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(text);
  const resolved = language === "hindi" ? "hindi" : "english";
  utterance.voice = pickVoice(resolved);
  utterance.lang = preferredSpeechLocale(resolved);
  utterance.rate = resolved === "hindi" ? 0.95 : 1.0;
  window.speechSynthesis.speak(utterance);
}

function setRecordingState(active) {
  recording = active;
  micButton.classList.toggle("recording", active);
  micButton.textContent = active ? "Listening..." : "Mic";
}

function initRecognition() {
  if (!SpeechRecognition) {
    micButton.disabled = true;
    setHint("Microphone is not supported in this browser. Typing still works.");
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = recognitionLocale();
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    setRecordingState(true);
    setHint("Listening... speak naturally in English or Hindi.");
  };

  recognition.onresult = async (event) => {
    const text = event.results?.[0]?.[0]?.transcript?.trim();
    if (!text) return;
    messageInput.value = text;
    autoResize();
    await sendMessage(text, "voice");
    messageInput.value = "";
    autoResize();
  };

  recognition.onerror = () => {
    setRecordingState(false);
    setHint("Mic input failed. Please check permission and try again.");
  };

  recognition.onend = () => {
    setRecordingState(false);
    setHint("Press Enter to send. Shift+Enter for new line.");
  };
}

function autoResize() {
  messageInput.style.height = "auto";
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 180)}px`;
}

function syncAuthUI() {
  authTabs.forEach((button) => {
    button.classList.toggle("active", button.dataset.authMode === authMode);
  });
  roleTabs.forEach((button) => {
    button.classList.toggle("active", button.dataset.role === roleMode);
  });
  const signingUp = authMode === "signup";
  nameFieldWrap.classList.toggle("hidden", !signingUp);
  authSubmit.textContent = signingUp ? "Create Account" : "Sign In";
  authMeta.textContent =
    roleMode === "admin"
      ? "Demo admin: admin@pixi.local / admin123"
      : "Create your user account to save mood and memory history.";
  authError.textContent = "";
}

function syncAppUI() {
  if (!currentUser) {
    authShell.classList.remove("hidden");
    appShell.classList.add("hidden");
    return;
  }

  authShell.classList.add("hidden");
  appShell.classList.remove("hidden");

  welcomeHeading.textContent = `Hi, ${currentUser.name}`;
  welcomeCopy.textContent =
    currentUser.role === "admin"
      ? "You are in admin mode with full dashboard control."
      : "Your dashboard is ready with all Pixi wellness tools.";
  roleBadge.textContent = currentUser.role === "admin" ? "Admin" : "User";
  adminPanel.classList.toggle("hidden", currentUser.role !== "admin");
}

async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

async function restoreSession() {
  try {
    const data = await request("/api/auth/session", { method: "GET" });
    currentUser = data.user || null;
    googleLoginButton.classList.toggle("hidden", !data.googleEnabled);
  } catch {
    currentUser = null;
  }
  syncAppUI();
}

async function submitAuth(payload) {
  const endpoint = authMode === "signup" ? "/api/auth/signup" : "/api/auth/login";
  return request(endpoint, { method: "POST", body: JSON.stringify(payload) });
}

async function sendMessage(text, source = "text") {
  if (!currentUser) return;

  appendMessage("user", text);
  const typing = appendMessage("assistant", "Pixi is thinking...");
  stopSpeaking();

  try {
    const data = await request("/api/chat", {
      method: "POST",
      body: JSON.stringify({
        message: text,
        language: languagePref,
        source
      })
    });
    typing.remove();
    appendMessage("assistant", data.response);
    speak(data.response, data.language);
    if (data.action === "breathing_animation") {
      openBreathingModal();
    }
  } catch (error) {
    typing.remove();
    appendMessage("assistant", error.message);
  }
}

function openBreathingModal() {
  breathingModal.classList.remove("hidden");
  breathStage = 0;
  runBreathingStep();
}

function runBreathingStep() {
  const stages = [
    { text: "Breathe In", expand: true, ms: 4000 },
    { text: "Hold", expand: true, ms: 3000 },
    { text: "Breathe Out", expand: false, ms: 5000 },
    { text: "Hold", expand: false, ms: 2000 }
  ];
  const stage = stages[breathStage % stages.length];
  breathingText.textContent = stage.text;
  breathingOrb.classList.toggle("expand", stage.expand);
  breathStage += 1;
  breathTimer = window.setTimeout(runBreathingStep, stage.ms);
}

function closeBreathingModal() {
  if (breathTimer) window.clearTimeout(breathTimer);
  breathTimer = null;
  breathingModal.classList.add("hidden");
}

authTabs.forEach((button) => {
  button.addEventListener("click", () => {
    authMode = button.dataset.authMode;
    syncAuthUI();
  });
});

roleTabs.forEach((button) => {
  button.addEventListener("click", () => {
    roleMode = button.dataset.role;
    syncAuthUI();
  });
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    name: document.getElementById("auth-name").value.trim(),
    email: document.getElementById("auth-email").value.trim(),
    password: document.getElementById("auth-password").value,
    role: roleMode
  };
  try {
    const data = await submitAuth(payload);
    currentUser = data.user;
    document.getElementById("auth-password").value = "";
    syncAppUI();
  } catch (error) {
    authError.textContent = error.message;
  }
});

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;
  messageInput.value = "";
  autoResize();
  await sendMessage(text, "text");
});

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

messageInput.addEventListener("input", autoResize);

themeToggle.addEventListener("click", toggleTheme);

logoutButton.addEventListener("click", async () => {
  try {
    await request("/api/auth/logout", { method: "POST" });
  } finally {
    stopSpeaking();
    currentUser = null;
    syncAppUI();
  }
});

voiceButton.addEventListener("click", () => {
  voiceEnabled = !voiceEnabled;
  localStorage.setItem(VOICE_KEY, voiceEnabled ? "on" : "off");
  updateVoiceUI();
  if (!voiceEnabled) stopSpeaking();
});

micButton.addEventListener("click", () => {
  if (!recognition) return;
  if (recording) {
    recognition.stop();
    return;
  }
  stopSpeaking();
  recognition.lang = recognitionLocale();
  recognition.start();
});

languageButtons.forEach((button) => {
  button.addEventListener("click", () => {
    languagePref = button.dataset.language;
    localStorage.setItem(LANGUAGE_KEY, languagePref);
    updateLanguageUI();
  });
});

quickPromptButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    await sendMessage(button.dataset.prompt, "web");
  });
});

startBreathingButton.addEventListener("click", openBreathingModal);
breathingStop.addEventListener("click", closeBreathingModal);
breathingModal.addEventListener("click", (event) => {
  if (event.target === breathingModal) closeBreathingModal();
});

healthCheckButton.addEventListener("click", async () => {
  adminStatus.textContent = "Checking health...";
  try {
    const data = await request("/api/health", { method: "GET" });
    adminStatus.textContent = `Health: ${data.status}, DB: ${data.db}`;
  } catch (error) {
    adminStatus.textContent = error.message;
  }
});

adminStatsButton.addEventListener("click", async () => {
  adminStatus.textContent = "Loading stats...";
  try {
    const data = await request("/api/admin/stats", { method: "GET" });
    adminStatus.textContent = `Users: ${data.users} | Mood entries: ${data.moodEntries}`;
  } catch (error) {
    adminStatus.textContent = error.message;
  }
});

function bootstrapFromQuery() {
  const params = new URLSearchParams(window.location.search);
  const auth = params.get("auth");
  if (auth) {
    window.history.replaceState({}, "", "/");
  }
}

function init() {
  const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
  applyTheme(savedTheme);
  updateVoiceUI();
  updateLanguageUI();
  loadVoices();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }
  initRecognition();
  syncAuthUI();
  bootstrapFromQuery();
  restoreSession();
  autoResize();
}

init();
