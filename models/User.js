const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: "" },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    provider: { type: String, enum: ["local", "google"], default: "local" },
    googleId: { type: String, default: "" },
    memory: {
      preferences: { type: [String], default: [] },
      comfortItems: { type: [String], default: [] },
      stressors: { type: [String], default: [] },
      goals: { type: [String], default: [] },
      notes: { type: [String], default: [] }
    }
  },
  { timestamps: true }
);

userSchema.index({ email: 1, role: 1 }, { unique: true });

module.exports = mongoose.model("User", userSchema);
