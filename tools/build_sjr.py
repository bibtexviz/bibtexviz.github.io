#!/usr/bin/env python3
"""Reduce los CSV de SCImago (~11 MB por año) a lo que necesita BibTexViz.

Uso (desde la raíz del proyecto):  python3 tools/build_sjr.py
  1. Descarga el CSV del año desde https://www.scimagojr.com/journalrank.php
     y guárdalo en resources/scimago_sjr/ con su nombre original ("scimagojr 2025.csv").
  2. Ejecuta este script: genera resources/sjr_rankings/SJR<año>.js e index.js (años disponibles).

La salida es JavaScript (con el CSV reducido dentro) y no CSV para que también funcione al abrir
index.html directamente desde el disco, donde el navegador bloquea fetch().
"""
import csv
import html
import io
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "resources"
SRC, OUT = ROOT / "scimago_sjr", ROOT / "sjr_rankings"


def main():
    OUT.mkdir(exist_ok=True)
    for path in sorted(SRC.glob("*.csv")):
        match = re.search(r"(?:19|20)\d{2}", path.stem)
        if not match:
            print(f"Ignorado (sin año en el nombre): {path.name}")
            continue
        out, count = OUT / f"SJR{match[0]}.js", 0
        with path.open(encoding="utf-8-sig", newline="") as src:
            reduced = io.StringIO()
            writer = csv.writer(reduced, lineterminator="\n")
            writer.writerow(["issn", "title", "sjr", "quartile", "categories"])
            for row in csv.DictReader(src, delimiter=";"):
                if row["Type"] == "conference and proceedings":   # los congresos usan ICORE
                    continue
                issns = " ".join(re.findall(r"[0-9]{7}[0-9Xx]", row["Issn"])).upper()
                writer.writerow([issns, html.unescape(row["Title"]), row["SJR"].replace(",", "."),
                                 row["SJR Best Quartile"], html.unescape(row["Categories"])])
                count += 1
        out.write_text(f"(window.sjrData ??= {{}})[{match[0]}] = {json.dumps(reduced.getvalue(), ensure_ascii=False)};\n",
                       encoding="utf-8")
        print(f"{out.name}: {count} revistas, {out.stat().st_size / 1e6:.1f} MB")
    years = sorted((int(p.stem[3:]) for p in OUT.glob("SJR*.js")), reverse=True)
    (OUT / "index.js").write_text(f"(window.sjrData ??= {{}}).years = {json.dumps(years)};\n")


if __name__ == "__main__":
    main()
