const mongoose = require("mongoose");

const moodEntrySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    query: { type: String, required: true, trim: true },
    source: { type: String, enum: ["web", "voice", "text"], default: "web" },
    language: { type: String, enum: ["english", "hindi"], default: "english" },
    emotion: { type: String, default: "neutral" },
    intensity: { type: String, enum: ["low", "medium", "high"], default: "low" },
    moodScore: { type: Number, default: 0 },
    moodBucket: { type: String, default: "steady" }
  },
  { timestamps: true }
);

module.exports = mongoose.model("MoodEntry", moodEntrySchema);
