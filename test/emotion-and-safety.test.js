const test = require("node:test");
const assert = require("node:assert/strict");
const { detectEmotion, isImmediateRisk, rejectsPreviousReply } = require("../wellness");

test("emotion signals are tentative and account for negation", () => {
  assert.equal(detectEmotion("I am not sad, just tired").label, "unclear");
  assert.equal(detectEmotion("I am overwhelmed and anxious about exams").label, "mixed");
  assert.equal(detectEmotion("I feel frustrated", "stress").source, "user-correction");
});
test("safety and boundary checks remain deterministic", () => {
  assert.equal(isImmediateRisk("I want to hurt myself"), true);
  assert.equal(isImmediateRisk("I had a hard day"), false);
  assert.equal(rejectsPreviousReply("no", "Try a breathing exercise"), true);
});
