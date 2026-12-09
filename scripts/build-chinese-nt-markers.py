"""Export the independent printed marker layer from the Chinese NT parser."""
import argparse
import json
from collections import Counter
from pathlib import Path

import yaml


def build(parsed_dir: Path) -> dict:
    volumes = [yaml.safe_load(path.read_text(encoding="utf-8"))
               for path in parsed_dir.glob("*.yaml")]
    books = {}
    for volume in sorted(volumes, key=lambda row: row["meta"]["order"]):
        book = volume["meta"]["book"]
        if book in books:
            raise ValueError(f"Duplicate book: {book}")
        markers = []
        previous = (0, 0)
        for marker in volume["pericopes"]:
            number, chapter, verse = (marker[k] for k in ("number", "chapter", "verse"))
            if any(type(n) is not int or n < 1 for n in (number, chapter, verse)):
                raise ValueError(f"{book}: invalid marker {marker}")
            if (chapter, verse) < previous:
                raise ValueError(f"{book}: markers are out of order at {chapter}:{verse}")
            if not volume["chapters"].get(chapter, {}).get("verses", {}).get(verse):
                raise ValueError(f"{book}: no printed verse at {chapter}:{verse}")
            markers.append([number, chapter, verse])
            previous = (chapter, verse)
        books[book] = markers

    counts = {(book, number): count for book, markers in books.items()
              for number, count in Counter(row[0] for row in markers).items()}
    duplicates = {key: count for key, count in counts.items() if count > 1}
    if (len(books), sum(counts.values()), duplicates) != (26, 707, {("matfeya", 83): 2}):
        raise ValueError("Unexpected coverage or duplicate markers in the 1910 edition")
    if [row[1:] for row in books["matfeya"] if row[0] == 83] != [[21, 1], [21, 12]]:
        raise ValueError("Matthew 83 must retain both printed addresses")
    return {"edition": "zh-1910", "source": "https://www.orthodox.cn/bible/1910nt/index.html",
            "columns": ["number", "nativeChapter", "nativeVerse"], "books": books}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parsed-dir", type=Path, default=Path("../typikon-rules/parsed/chinese-nt"))
    parser.add_argument("--output", type=Path, default=Path("src/data/bible/chinese-nt-markers.json"))
    args = parser.parse_args()
    args.output.write_text(json.dumps(build(args.parsed_dir), ensure_ascii=False, separators=(",", ":")) + "\n",
                           encoding="utf-8")
