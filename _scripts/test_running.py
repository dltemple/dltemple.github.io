import unittest
from datetime import date, datetime
from unittest.mock import patch

import running


def run(day, meters):
    return {"start_date_local": day + "T23:00:00Z", "distance": meters, "moving_time": 60, "total_elevation_gain": 0, "visibility": "everyone"}


class MarathonTests(unittest.TestCase):
    def sync(self, instant, log, runs, since):
        with patch.object(running, "datetime") as clock, patch.object(running, "runs_since", return_value=runs) as fetch:
            clock.now.side_effect = datetime.fromisoformat(instant).astimezone
            result, past = running.sync(log, {}, None)
        fetch.assert_called_once_with(date.fromisoformat(since), None)
        return result, past

    def test_only_public_runs_contribute_to_training_weeks(self):
        log = {"through": "2026-12-27", "months": []}
        public = run("2026-12-27", 100)
        runs = [public, dict(public, private=True), dict(public, visibility="only_me"), dict(public, visibility="followers_only")]
        runs.append({k: v for k, v in public.items() if k != "visibility"})
        result, _ = self.sync("2026-12-28T04:30+00:00", log, runs, "2026-12-01")
        self.assertEqual(result["marathon"]["meters"][0], 100)
        self.assertEqual(result["months"][-1]["meters"], 500)

    def test_first_sync_on_rest_day(self):
        log = {"through": "2026-12-26", "months": []}
        result, _ = self.sync("2026-12-28T04:30+00:00", log, [], "2026-12-01")
        self.assertEqual(result["marathon"], {"through": "2026-12-27", "meters": [0] * 14})
        self.assertEqual(result["through"], "2026-12-26")

    def test_sunday_boundary_and_local_sync_cutoff(self):
        log = {"through": "2026-12-26", "months": []}
        runs = [run("2026-12-26", 9), run("2026-12-27", 0.1), run("2027-01-02", 0.2), run("2027-01-03", 4), run("2027-01-04", 8)]
        result, past = self.sync("2027-01-04T03:00+00:00", log, runs, "2026-12-01")
        self.assertEqual(result["marathon"], {"through": "2027-01-03", "meters": [0.3, 4] + [0] * 12})
        self.assertEqual(past["2026"][11]["meters"], 9.1)
        self.assertEqual(result["months"][0]["meters"], 12.2)

    def test_late_corrections_then_freeze(self):
        log = {"through": "2027-04-03", "months": [], "marathon": {"through": "2027-04-03", "meters": [1] * 14}}
        runs = [run("2026-12-27", 2), run("2027-04-03", 3), run("2027-04-04", 4)]
        result, past = self.sync("2027-04-11T03:59+00:00", log, runs, "2026-12-27")
        expected = {"through": "2027-04-03", "meters": [2] + [0] * 12 + [3]}
        self.assertEqual(result["marathon"], expected)
        self.assertEqual(past, {})
        self.assertEqual(result["months"][3]["meters"], 7)
        frozen, _ = self.sync("2027-04-11T04:00+00:00", result, [run("2027-04-03", 5)], "2027-03-01")
        self.assertEqual(frozen["marathon"], expected)
        self.assertEqual(frozen["months"][3]["meters"], 5)
