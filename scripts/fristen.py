"""Copies the WO/AB deadline calendars into the hub and writes site/spielbetrieb/fristen.json.

The calendars come from the WO/AB knowledge graph (woabgraph, extract_claude/fristen.py), which reads
the deadlines of the Wettspielordnung (DTTB) and the Ausführungsbestimmungen of the TTVN
(Tischtennis-Verband Niedersachsen, so they only apply in Lower Saxony) into yearly
recurring all-day events. This script only converts them for the /spielbetrieb/ page:

    python3 scripts/fristen.py ~/Development/woabgraph/Graph_Augmented_RAG/vis/ics
"""
import json
import re
import shutil
import sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "spielbetrieb"
FIELDS = {"Frist laut Text": "frist", "Folge bei Verstoß": "folge", "Zuständig": "zustaendig",
          "Wenn": "wenn", "Fundstelle": "fundstelle"}
# addressees grouped for the filter on the page
GROUPS = {"Verein": "verein", "Heimverein": "verein", "Verband": "verband", "Bezirksverband": "verband",
          "Mitgliedsverband": "verband", "Deutscher Tischtennis-Bund (DTTB)": "verband",
          "Veranstalter": "veranstalter", "Hinweis": "hinweis"}


def unescape(v):
    return v.replace("\\n", "\n").replace("\\,", ",").replace("\;", ";").replace("\\\\", "\\")


def events(path):
    text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    text = re.sub(r"\n[ \t]", "", text)                       # unfold lines
    for block in re.findall(r"BEGIN:VEVENT\n(.*?)END:VEVENT", text, re.S):
        block = re.sub(r"BEGIN:VALARM.*?END:VALARM\n?", "", block, flags=re.S)
        props = {}
        for line in block.splitlines():
            if ":" in line:
                key, value = line.split(":", 1)
                props.setdefault(key.split(";")[0], value)
        yield props


def day(v):
    return date(int(v[:4]), int(v[4:6]), int(v[6:8]))


def convert(e):
    role, _, title = unescape(e["SUMMARY"]).partition(": ")
    lines = unescape(e["DESCRIPTION"]).split("\n")
    out = {"id": e["UID"].split("@")[0], "rolle": role, "gruppe": GROUPS.get(role, "hinweis"),
           "titel": lines[0] if lines else title}
    for line in lines[1:]:
        key, _, value = line.partition(": ")
        if key in FIELDS:
            out[FIELDS[key]] = value
        elif line.startswith("Automatisch"):
            out["stand"] = re.search(r"Stand (\d{4}-\d{2}-\d{2})", line).group(1)
    start, end = day(e["DTSTART"]), day(e["DTEND"]) - timedelta(days=1)
    if "RDATE" in e:                                          # movable date (Karfreitag): explicit days
        out["termine"] = [start.isoformat()] + [day(d).isoformat() for d in e["RDATE"].split(",")]
    else:                                                     # yearly: month-day, maybe a range
        out["von"] = start.strftime("%m-%d")
        if end != start:
            out["bis"] = end.strftime("%m-%d")
    return out


def main(src):
    src = Path(src).expanduser()
    index = json.loads((src / "index.json").read_text(encoding="utf-8"))
    for item in index:
        # The AB are those of Lower Saxony: say so in the calendar name people see in their app.
        ics = (src / item["file"]).read_bytes().decode("utf-8")      # keep CRLF line ends
        ics = re.sub(r"X-WR-CALNAME:WO/AB-Fristen(: )?", lambda m: "X-WR-CALNAME:TTVN-Fristen Niedersachsen" + (" – " if m.group(1) else ""), ics)
        ics = ics.replace("PRODID:-//WOAB Wissensnetz//Fristen//DE", "PRODID:-//TT-Hub//Fristen TTVN Niedersachsen//DE")
        (OUT / "ics" / item["file"]).write_bytes(ics.encode("utf-8"))
    items = [convert(e) for e in events(src / "fristen-alle.ics")]
    data = {"stand": max(i.get("stand", "") for i in items), "kalender": index, "fristen": items}
    (OUT / "fristen.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(items)} Fristen, {len(index)} Kalender, Stand {data['stand']}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "~/Development/woabgraph/Graph_Augmented_RAG/vis/ics")
