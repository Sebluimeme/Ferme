#!/usr/bin/env python3
"""Check the delivered Home Assistant protection conditions without actuator calls."""
from pathlib import Path
import unittest
import jinja2
import yaml

root = Path(__file__).resolve().parents[1]
actions = yaml.safe_load((root / "integrations/home-assistant/ferme_room_d.yaml").read_text())["automation"][0]["actions"]
reading_template = actions[0]["variables"]["reading_ok"]
cut_template = actions[1]["choose"][0]["conditions"][0]["value_template"]
resume_template = actions[1]["choose"][1]["conditions"][0]["value_template"]
render = jinja2.Environment().from_string

def decision(enabled=True, reading_ok=True, limits_ok=True, temp_a=65, cut=False, stop=61, resume=63):
    variables = locals()
    return (render(cut_template).render(**variables).strip() == "True",
            render(resume_template).render(**variables).strip() == "True")

class ProtectionTests(unittest.TestCase):
    def test_missing_sensor_holds_on_and_off(self):
        self.assertEqual(decision(reading_ok=False, cut=False), (False, False))
        self.assertEqual(decision(reading_ok=False, cut=True), (False, False))

    def test_valid_low_temperature_cuts_immediately(self):
        self.assertEqual(decision(temp_a=60), (True, False))
        self.assertEqual(decision(temp_a=62, cut=True), (True, False))

    def test_valid_recovery_restores_only_previous_cut(self):
        self.assertEqual(decision(temp_a=63, cut=True), (False, True))
        self.assertEqual(decision(temp_a=63, cut=False), (False, False))

    def test_invalid_limits_hold_previous_decision(self):
        self.assertEqual(decision(limits_ok=False, cut=False), (False, False))
        self.assertEqual(decision(limits_ok=False, cut=True), (False, False))

    def test_disabled_protection_can_release_existing_cut(self):
        self.assertEqual(decision(enabled=False, reading_ok=False, cut=True), (False, True))

    def test_freshness_is_explicit(self):
        self.assertIn("last_reported", reading_template)
        self.assertIn("<= 900", reading_template)

if __name__ == "__main__": unittest.main()
