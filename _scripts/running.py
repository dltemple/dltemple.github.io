"""Update monthly running totals and marathon training weeks from Strava."""

import json
import os
import subprocess
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

os.chdir(Path(__file__).resolve().parents[1])
LOG = Path("_data/running.json")
PAST = Path("_data/running_history.json")
TOKEN = Path(".github/strava-token.gpg")
# Earlier months were added up by hand and stay as they are.
FIRST = (2026, 12)
MARATHON_START = date(2026, 12, 27)
MARATHON_WEEKS = 14
MARATHON_END = MARATHON_START + timedelta(weeks=MARATHON_WEEKS, days=-1)


def gpg(*args, data):
    command = ["gpg", "--batch", "--quiet", "--pinentry-mode", "loopback", "--passphrase", os.environ["STRAVA_TOKEN_KEY"]]
    return subprocess.run([*command, *args], input=data, stdout=subprocess.PIPE, check=True).stdout


def request(url, data=None, token=None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    body = urllib.parse.urlencode(data).encode() if data else None
    with urllib.request.urlopen(urllib.request.Request(url, body, headers), timeout=30) as response:
        return json.load(response)


def sign_in():
    """Trade the saved key for a six-hour one. Strava may replace the saved key, and then the old one stops working."""
    saved = gpg("--decrypt", data=TOKEN.read_bytes()).decode()
    grant = request(
        "https://www.strava.com/oauth/token",
        {
            "client_id": os.environ["STRAVA_CLIENT_ID"],
            "client_secret": os.environ["STRAVA_CLIENT_SECRET"],
            "grant_type": "refresh_token",
            "refresh_token": saved,
        },
    )
    if grant["refresh_token"] != saved:
        TOKEN.write_bytes(gpg("--symmetric", "--cipher-algo", "AES256", data=grant["refresh_token"].encode()))
    return grant["access_token"]


def runs_since(day, token):
    after = int(datetime(day.year, day.month, day.day, tzinfo=timezone.utc).timestamp()) - 86400
    runs, page = [], 1
    while True:
        query = urllib.parse.urlencode({"after": after, "per_page": 200, "page": page})
        batch = request(f"https://www.strava.com/api/v3/athlete/activities?{query}", token=token)
        runs += [activity for activity in batch if activity["sport_type"].endswith("Run")]
        if len(batch) < 200:
            return runs
        page += 1


def window(log):
    """The month before the last one on the page, because runs can be added or edited late."""
    year, month, _ = map(int, log["through"].split("-"))
    return max(FIRST, (year, month - 1) if month > 1 else (year - 1, 12))


def update(log, past, runs):
    """Replace the months from window(log) on with Strava's totals. A new year moves the old one into the past years."""
    start = window(log)
    months = defaultdict(list)
    for run in runs:
        day = date.fromisoformat(run["start_date_local"][:10])
        if (day.year, day.month) >= start:
            months[day.year, day.month].append(run)

    year = int(log["through"][:4])
    years = {int(key): rows for key, rows in past.items()} | {year: log["months"]}
    for key, rows in years.items():
        for index, row in enumerate(rows, 1):
            if (key, index) >= start and row["runs"] and not months[key, index]:
                raise SystemExit(f"Strava returned no runs for {key}-{index:02}, which has {row['runs']} on the page. Nothing was changed.")

    through = max([log["through"], *(run["start_date_local"][:10] for run in runs)])
    for (key, month), group in months.items():
        rows = years.setdefault(key, [])
        while len(rows) < month:
            rows.append({"runs": 0, "meters": 0, "seconds": 0, "feet": 0, "graded": 0})
        outside = [run for run in group if not run.get("trainer")]
        rows[month - 1] = {
            "runs": len(group),
            "meters": round(sum(run["distance"] for run in group), 2),
            "seconds": sum(run["moving_time"] for run in group),
            "feet": round(sum(run["total_elevation_gain"] for run in outside) * 3.28084),
            "graded": round(sum(run["distance"] for run in outside), 2),
        }
    year = int(through[:4])
    return {"through": through, "months": years.pop(year)}, {str(key): years[key] for key in sorted(years)}


def sync(log, past, token):
    today = datetime.now(ZoneInfo("America/New_York")).date()
    refresh = MARATHON_START <= today <= MARATHON_END + timedelta(days=7)
    since = date(*window(log), 1)
    runs = runs_since(min(since, MARATHON_START) if refresh else since, token)
    new_log, new_past = update(log, past, runs)
    if refresh:
        through = min(today, MARATHON_END)
        meters = [0.0] * MARATHON_WEEKS
        for run in runs:
            if run.get("visibility") != "everyone" or run.get("private"):
                continue
            day = date.fromisoformat(run["start_date_local"][:10])
            if MARATHON_START <= day <= through:
                meters[(day - MARATHON_START).days // 7] += run["distance"]
        new_log["marathon"] = {"through": through.isoformat(), "meters": [round(total, 2) for total in meters]}
    elif "marathon" in log:
        new_log["marathon"] = log["marathon"]
    return new_log, new_past


def main():
    log, past = json.loads(LOG.read_text()), json.loads(PAST.read_text())
    token = sign_in()
    new_log, new_past = sync(log, past, token)
    for path, data in ((LOG, new_log), (PAST, new_past)):
        path.write_text(json.dumps(data, indent=2) + "\n")
    miles = new_log["months"][-1]["meters"] / 1609.344
    print(f"Through {new_log['through']}: {new_log['months'][-1]['runs']} runs and {miles:.1f} miles this month")


if __name__ == "__main__":
    main()
