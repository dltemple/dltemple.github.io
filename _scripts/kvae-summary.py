import csv
import json
from pathlib import Path
from statistics import mean

site = Path(__file__).resolve().parents[1]
with (site / "assets/data/kvae.csv").open() as source:
    rows = list(csv.DictReader(source))
clips = json.loads((site / "_data/clips.json").read_text())["clips"]
assert [int(row["clip"]) for row in rows] == list(range(1, 1001))
assert len(clips) == 4


def overlap(truth, prediction):
    a, b = set(truth), set(prediction)
    return len(a & b) / len(a | b)


for setting, replay, expected, expected_wins in [
    ("first_four", "forecast", [56.8, 74.4], 210),
    ("with_last", "gap", [67.6, 93.1], 29),
]:
    columns = []
    for model in ("kvae", "box"):
        scores = [float(row[f"{setting}_{model}"]) for row in rows]
        assert all(0 <= score <= 1 for score in scores)
        for clip, score in zip(clips, scores):
            frames = clip[replay][model]
            measured = mean(overlap(clip["truth"][i], frames[i]) for i in range(4, 19))
            assert round(measured, 8) == score
        columns.append(scores)
    averages = [round(100 * mean(scores), 1) for scores in columns]
    assert averages == expected
    wins = sum(kvae > box for kvae, box in zip(*columns))
    assert wins == expected_wins
    print(
        f"{setting}: KVAE {averages[0]}%, box {averages[1]}%, KVAE higher on {wins}/1000"
    )
print("All four replays match the CSV.")
