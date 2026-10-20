const path = require("path");
const bcrypt = require("bcryptjs");
const dotenv = require("dotenv");
const express = require("express");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const mongoose = require("mongoose");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;

const User = require("./models/User");
const MoodEntry = require("./models/MoodEntry");
const pixiService = require("./services/pixiService");

dotenv.config();

const app = express();

const PORT = Number(process.env.PORT || 3000);
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/pixi";
const SESSION_SECRET = process.env.SESSION_SECRET || "pixi-dev-secret";
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";
const GOOGLE_CALLBACK_URL =
  process.env.GOOGLE_CALLBACK_URL || `http://localhost:${PORT}/auth/google/callback`;

function publicUser(userDoc) {
  return {
    id: String(userDoc._id),
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role
  };
}

function ensureAuthenticated(req, res, next) {
  if (!req.user) {
    res.status(401).json({ error: "Please log in first." });
    return;
  }
  next();
}

function ensureAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    res.status(403).json({ error: "Admin access required." });
    return;
  }
  next();
}

passport.serializeUser((user, done) => {
  done(null, String(user._id));
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user || false);
  } catch (error) {
    done(error);
  }
});

if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: GOOGLE_CLIENT_ID,
        clientSecret: GOOGLE_CLIENT_SECRET,
        callbackURL: GOOGLE_CALLBACK_URL
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = (profile.emails?.[0]?.value || "").toLowerCase();
          if (!email) {
            return done(new Error("Google profile missing email"));
          }

          let user = await User.findOne({ email, role: "user" });
          if (!user) {
            user = await User.create({
              name: profile.displayName || "Pixi User",
              email,
              role: "user",
              provider: "google",
              googleId: profile.id
            });
          } else if (!user.googleId) {
            user.googleId = profile.id;
            user.provider = "google";
            await user.save();
          }

          done(null, user);
        } catch (error) {
          done(error);
        }
      }
    )
  );
}

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: MONGODB_URI }),
    cookie: {
      maxAge: 1000 * 60 * 60 * 24 * 7
    }
  })
);
app.use(passport.initialize());
app.use(passport.session());

app.use("/static", express.static(path.join(__dirname, "static")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "templates", "index.html"));
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    app: "Pixi",
    auth: Boolean(req.user),
    db: mongoose.connection.readyState === 1 ? "connected" : "connecting"
  });
});

app.get("/api/auth/session", (req, res) => {
  res.json({
    authenticated: Boolean(req.user),
    user: req.user ? publicUser(req.user) : null,
    googleEnabled: Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET)
  });
});

app.post("/api/auth/signup", async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const role = req.body.role === "admin" ? "admin" : "user";

    if (!name || !email || !password) {
      res.status(400).json({ error: "Name, email, and password are required." });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters." });
      return;
    }

    const existing = await User.findOne({ email, role });
    if (existing) {
      res.status(409).json({ error: "An account already exists for this email and role." });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      role,
      passwordHash,
      provider: "local"
    });

    req.login(user, (error) => {
      if (error) {
        res.status(500).json({ error: "Could not sign in after signup." });
        return;
      }
      res.status(201).json({ user: publicUser(user) });
    });
  } catch (error) {
    res.status(500).json({ error: "Signup failed." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const role = req.body.role === "admin" ? "admin" : "user";

    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }

    const user = await User.findOne({ email, role });
    if (!user || !user.passwordHash) {
      res.status(401).json({ error: "Invalid credentials." });
      return;
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: "Invalid credentials." });
      return;
    }

    req.login(user, (error) => {
      if (error) {
        res.status(500).json({ error: "Login failed." });
        return;
      }
      res.json({ user: publicUser(user) });
    });
  } catch (error) {
    res.status(500).json({ error: "Login failed." });
  }
});

app.post("/api/auth/logout", (req, res) => {
  req.logout(() => {
    req.session.destroy(() => {
      res.clearCookie("connect.sid");
      res.json({ success: true });
    });
  });
});

app.get("/auth/google", (req, res, next) => {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    res.status(400).send("Google OAuth is not configured.");
    return;
  }
  next();
}, passport.authenticate("google", { scope: ["profile", "email"] }));

app.get(
  "/auth/google/callback",
  passport.authenticate("google", { failureRedirect: "/?auth=failed" }),
  (req, res) => {
    res.redirect("/?auth=google_success");
  }
);

app.get("/api/admin/stats", ensureAuthenticated, ensureAdmin, async (req, res) => {
  const [users, moodEntries] = await Promise.all([
    User.countDocuments({}),
    MoodEntry.countDocuments({})
  ]);
  res.json({ users, moodEntries });
});

app.post("/api/chat", ensureAuthenticated, async (req, res) => {
  try {
    const message = String(req.body.message || "").trim();
    const preferredLanguage = String(req.body.language || "auto").toLowerCase();
    const source = String(req.body.source || "web");

    if (!message) {
      res.status(400).json({ error: "Message is required." });
      return;
    }

    req.user.memory = pixiService.extractMemory(message, req.user.memory || {});
    await req.user.save();

    const result = await pixiService.reply({
      message,
      preferredLanguage,
      user: {
        id: String(req.user._id),
        role: req.user.role,
        name: req.user.name,
        memory: req.user.memory
      }
    });

    await MoodEntry.create({
      userId: req.user._id,
      query: message,
      source,
      language: result.language,
      emotion: result.emotion,
      intensity: result.intensity,
      moodScore: result.moodScore,
      moodBucket: result.moodBucket
    });

    res.json({
      response: result.response,
      language: result.language,
      action: result.action || null
    });
  } catch (error) {
    res.status(500).json({ error: "Pixi could not process this message." });
  }
});

async function seedAdmin() {
  const existingAdmin = await User.findOne({ email: "admin@pixi.local", role: "admin" });
  if (existingAdmin) return;

  const hash = await bcrypt.hash("admin123", 10);
  await User.create({
    name: "Pixi Admin",
    email: "admin@pixi.local",
    role: "admin",
    passwordHash: hash,
    provider: "local"
  });
}

mongoose
  .connect(MONGODB_URI)
  .then(async () => {
    await seedAdmin();
    app.listen(PORT, () => {
      console.log(`Pixi server running on http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  });
