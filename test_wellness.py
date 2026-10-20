import unittest

from wellness import detect_emotion, is_immediate_risk, rejects_previous_reply


class WellnessTests(unittest.TestCase):
    def test_emotion_signals_are_tentative_and_account_for_negation(self):
        self.assertEqual(detect_emotion("I am not sad, just tired")["label"], "unclear")
        self.assertEqual(detect_emotion("I am overwhelmed and anxious about exams")["label"], "mixed")
        self.assertEqual(detect_emotion("I feel frustrated", "stress")["source"], "user-correction")

    def test_safety_and_boundary_checks_remain_deterministic(self):
        self.assertTrue(is_immediate_risk("I want to hurt myself"))
        self.assertFalse(is_immediate_risk("I had a hard day"))
        self.assertTrue(rejects_previous_reply("no", "Try a breathing exercise"))


if __name__ == "__main__":
    unittest.main()
