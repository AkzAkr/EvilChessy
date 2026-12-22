"""python scripts/build_data.py [folder data-raw]"""
import csv, io, json, random, sys
from pathlib import Path
import zstandard

ROOT = Path(__file__).resolve().parent.parent
RAW = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "data-raw"
OUT = ROOT / "public" / "data"
(OUT / "puzzles").mkdir(parents=True, exist_ok=True)

openings = []
for x in "abcde":
    with open(RAW / f"{x}.tsv", encoding="utf-8") as f:
        openings += list(csv.DictReader(f, delimiter="\t"))
(OUT / "openings.json").write_text(json.dumps(openings), encoding="utf-8")

THEMES = ["mateIn1", "mateIn2", "fork", "pin", "skewer", "hangingPiece"]
BANDS = [400, 800, 1200, 1600, 2000]
LIMIT = 1200  # per theme x band: at most 36k puzzles
random.seed(1)
keep, seen = {}, {}
with open(RAW / "lichess_db_puzzle.csv.zst", "rb") as f:
    text = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f), encoding="utf-8")
    for r in csv.DictReader(text):
        rating = int(r["Rating"])
        band = next((b for b in BANDS if b <= rating < b + 400), None)
        if band is None:
            continue
        for t in set(r["Themes"].split()) & set(THEMES):
            k = f"{t}_{band}"
            seen[k] = seen.get(k, 0) + 1
            row = [r["PuzzleId"], r["FEN"], r["Moves"], rating]
            pool = keep.setdefault(k, [])
            if len(pool) < LIMIT:
                pool.append(row)
            elif (i := random.randrange(seen[k])) < LIMIT:
                pool[i] = row
for k, rows in keep.items():
    (OUT / "puzzles" / f"{k}.json").write_text(json.dumps(rows), encoding="utf-8")
(OUT / "puzzles" / "index.json").write_text(json.dumps({k: len(v) for k, v in keep.items()}))
print(len(openings), "openings,", sum(map(len, keep.values())), "puzzle rows")
