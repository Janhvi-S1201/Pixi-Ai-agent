const express = require("express");
const fs = require("fs/promises");
const path = require("path");
const bcrypt = require("bcryptjs");
const session = require("express-session");
const { detectEmotion, isImmediateRisk, immediateSafetyReply, rejectsPreviousReply, rejectionReply, askOllama } = require("./wellness");

require("dotenv").config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const OLLAMA_URL = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.2:3b";
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "pixi.json");
const SESSION_SECRET = process.env.SESSION_SECRET || "pixi-local-development-secret";

app.use(express.json({ limit: "32kb" }));
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", maxAge: 1000 * 60 * 60 * 24 * 7 }
}));
app.use(express.static(path.join(__dirname, "public")));

async function readStore() {
  try { return JSON.parse(await fs.readFile(DATA_FILE, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return { users: [], sessions: {} }; throw error; }
}

async function writeStore(store) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const temp = `${DATA_FILE}.tmp`;
  await fs.writeFile(temp, JSON.stringify(store, null, 2));
  await fs.rename(temp, DATA_FILE);
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: "Please sign in to continue." });
  next();
}

function classifyMood(message) {
  const text = message.toLowerCase();
  const rating = text.match(/^(?:mood\s*(?:check)?\s*)?([1-9](?:\.\d+)?|10(?:\.0+)?)$/i);
  if (rating) return { rating: Math.round(Number(rating[1])), label: "check-in" };
  if (/(suicide|kill myself|hurt myself|self harm|end my life)/.test(text)) return { rating: 1, label: "urgent" };
  if (/(panic|anxious|worried|overwhelmed|sad|empty|lonely|angry|stressed|don't feel good|do not feel good)/.test(text)) return { rating: 3, label: "low" };
  if (/(happy|calm|hopeful|grateful)/.test(text)) return { rating: 7, label: "good" };
  return { rating: null, label: "note" };
}

app.get("/api/health", async (_req, res) => {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(3000) });
    res.json({ status: response.ok ? "ok" : "degraded", model: OLLAMA_MODEL, ollama: response.ok });
  } catch { res.json({ status: "degraded", model: OLLAMA_MODEL, ollama: false }); }
});

app.get("/api/auth/session", (req, res) => {
  res.json({ authenticated: Boolean(req.session.user), user: req.session.user || null });
});

app.post("/api/auth/signup", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  if (!name || !email || password.length < 6) return res.status(400).json({ error: "Name, email, and a password of at least 6 characters are required." });
  try {
    const store = await readStore();
    store.users ||= [];
    if (store.users.some((user) => user.email === email)) return res.status(409).json({ error: "An account with that email already exists." });
    const user = { id: crypto.randomUUID(), name, email, passwordHash: await bcrypt.hash(password, 12) };
    store.users.push(user);
    await writeStore(store);
    req.session.user = publicUser(user);
    res.status(201).json({ user: req.session.user });
  } catch (error) { res.status(500).json({ error: "Could not create your account." }); }
});

app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  try {
    const store = await readStore();
    const user = (store.users || []).find((entry) => entry.email === email);
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: "Email or password is incorrect." });
    req.session.user = publicUser(user);
    res.json({ user: req.session.user });
  } catch (error) { res.status(500).json({ error: "Could not sign you in." }); }
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy(() => { res.clearCookie("connect.sid"); res.json({ ok: true }); });
});

app.get("/api/mood", requireAuth, async (req, res) => {
  try {
    const store = await readStore();
    const userSession = store.sessions[req.session.user.id] || { moods: [] };
    res.json({ moods: userSession.moods.slice(-14).reverse() });
  } catch { res.status(500).json({ error: "Could not load mood history." }); }
});

app.post("/api/chat", requireAuth, async (req, res) => {
  const message = String(req.body.message || "").trim();
  const source = req.body.source === "voice" ? "voice" : "text";
  const emotionOverride = String(req.body.emotionOverride || "").trim().toLowerCase();
  const id = req.session.user.id;
  if (!message) return res.status(400).json({ error: "Write a message first." });
  if (message.length > 6000) return res.status(400).json({ error: "Please keep each message under 6,000 characters." });

  const started = performance.now();
  try {
    const store = await readStore();
    const userSession = store.sessions[id] || { turns: [], moods: [] };
    const mood = classifyMood(message);
    const emotion = detectEmotion(message, emotionOverride);
    const userTurn = { role: "user", content: message, source };
    const previousAssistantTurn = [...userSession.turns].reverse().find((turn) => turn.role === "assistant");
    const previousUserTurn = [...userSession.turns].reverse().find((turn) => turn.role === "user");
    let reply;
    let provider = "ollama";

    if (isImmediateRisk(message)) {
      reply = immediateSafetyReply();
      provider = "safety";
    } else if (rejectsPreviousReply(message, previousAssistantTurn?.content)) {
      // Rejection is interaction state, not a fresh wellness request. Enforce a
      // listening response so a model cannot recycle the declined intervention.
      reply = rejectionReply(previousUserTurn?.content);
      provider = "policy";
    } else {
      reply = await askOllama({ baseUrl: OLLAMA_URL, model: OLLAMA_MODEL, turns: [...userSession.turns.slice(-12), userTurn], emotion });
      if (!reply) throw new Error("Ollama returned an empty response");
    }

    userSession.turns.push(userTurn, { role: "assistant", content: reply });
    userSession.turns = userSession.turns.slice(-24);
    userSession.moods.push({ ...mood, message, createdAt: new Date().toISOString() });
    userSession.moods = userSession.moods.slice(-100);
    store.sessions[id] = userSession;
    await writeStore(store);

    res.json({ response: reply, mood, emotion, latencyMs: Math.round(performance.now() - started), provider });
  } catch (error) {
    console.error("[Pixi] chat failed:", error.message);
    res.status(503).json({ error: "Pixi cannot reach Ollama right now. Make sure `ollama serve` is running." });
  }
});

app.post("/api/reset", requireAuth, async (req, res) => {
  const store = await readStore();
  delete store.sessions[req.session.user.id];
  await writeStore(store);
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`Pixi is running at http://localhost:${PORT} using ${OLLAMA_MODEL}`));
