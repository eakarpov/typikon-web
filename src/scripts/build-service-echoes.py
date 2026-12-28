"""Build the web lookup from the same address resolver as the .ordo assembler."""
import argparse
import hashlib
import json
from pathlib import Path
import sqlite3
import sys

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("--rules", type=Path, default=root.parent / "typikon-rules")
parser.add_argument("--db", type=Path)
parser.add_argument("--output", type=Path, default=root / "src/data/service-echoes.json")
args = parser.parse_args()
src = args.rules / "src"
sys.path.insert(0, str(src))
import address
import parallel

db = (args.db or src / "data.db").resolve()
con = sqlite3.connect(db.as_uri() + "?mode=ro", uri=True)
places = {}
for uri, rows in parallel.index_of(con).items():
    for table, rid, edition, lang in rows:
        if edition and lang:
            places[table, rid] = (uri, edition, lang)

# Detect ambiguous keys even if only one of the duplicates has citations.
seen = {}
for iid, gid, cid, ode, num, text, lang, certain in con.execute("""
    SELECT item_id, group_id, canon_id, ode, item_index, text, language,
           EXISTS(SELECT 1 FROM scripture_citations s WHERE s.item_id=i.item_id
                  AND s.confidence='certain' AND s.words>=5)
      FROM content_items i
     WHERE text IS NOT NULL AND language IN
       (SELECT DISTINCT canon_id_lang.language FROM content_items canon_id_lang
        JOIN scripture_citations sc USING(item_id) WHERE sc.confidence='certain')
"""):
    place = places.get(("groups", gid) if gid else ("canons", cid))
    if not place or place[2] != lang or not text:
        continue
    uri, edition, _ = place
    line = address.line(uri, num, ode if cid else None)
    key = hashlib.sha256("\0".join((line, edition, lang, text)).encode()).hexdigest()
    seen[key] = iid if certain and key not in seen else None
con.close()
index = {k: v for k, v in seen.items() if v}
if not index:
    raise SystemExit("Нет адресуемых совпадений, проверьте корпус")
args.output.write_text(json.dumps(index, sort_keys=True, indent=1) + "\n", encoding="utf-8")
print(len(index), "строк с совпадениями от пяти слов")
