"""Writes site/spielbetrieb/regelwerk/index.html from the eBook of the WO/AB(C) app.

The app shows one generated HTML file (eBookApp.html, from the TTVN DocumentGenerator). This script
keeps its text and structure, drops the app scripts, turns the video buttons into links and gives
every paragraph an anchor in the notation of the rules: #WO-H-2.1.2, #AB-A-14-j (letters of the AB
joined with dots, e.g. #AB-A-19.1-a.c). A paragraph that appears in several blocks gets --2, --3.
Rows of the AB are marked, because they apply in Lower Saxony only.

    python3 scripts/regelwerk.py [path/to/eBookApp.html]
"""
import html
import json
import re
import sys
from collections import Counter
from pathlib import Path

from bs4 import BeautifulSoup, NavigableString

ROOT = Path(__file__).resolve().parent.parent
SRC = Path.home() / "Development/Meine Projekte/TTVN_WOAB-C-Hybrid/android/src/main/assets/eBookApp.html"
TEMPLATE = Path(__file__).with_name("regelwerk.template.html")
OUT = ROOT / "site" / "spielbetrieb" / "regelwerk" / "index.html"
# appendices: slug and whether they are TTVN-only (Lower Saxony) or nationwide/international
APPENDIX = [
    (r"^Abkürzungsverzeichnis", "abkuerzungen", False),
    (r"^Liste der Definitionen", "definitionen", False),
    (r"^Gebührenordnung", "go", True),
    (r"^Altersklassen", "altersklassen", True),
    (r"^Rechts- und Disziplinarordnung", "rudo", True),
    (r"^Durchführungsbestimmungen", "db", True),
    (r"^Tischtennisregeln", "ittr", False),
]


def text(el):
    return re.sub(r"\s+", " ", el.get_text(" ", strip=True)).replace("\xa0", " ").strip()


def classes(el):
    return el.get("class") or []


def main(src):
    soup = BeautifulSoup(Path(src).read_text(encoding="utf-8"), "html.parser")
    body = soup.body
    for s in body.find_all(["script", "h1"]):
        s.decompose()
    for inp in body.select("input.btnControl"):
        inp.decompose()
    for label in body.select("label.btn"):
        icon = label.find("i")
        vid = icon.get("data") if icon else None
        a = soup.new_tag("a", attrs={"class": "video", "href": f"https://www.youtube.com/watch?v={vid}",
                                      "target": "_blank", "rel": "noopener"})
        a.string = "Video"
        label.replace_with(a)
    for el in body.find_all(True):
        for attr in ("name", "style"):
            el.attrs.pop(attr, None)

    seen = Counter()
    toc = []
    state = dict(part=None, abschnitt=None, nummer=None, ziffer=None, origin=None, letter=None)

    def anchor(row, origin, *parts):
        base = "-".join([origin, state["abschnitt"], *[p for p in parts if p]])
        seen[base] += 1
        row["id"] = base if seen[base] == 1 else f"{base}--{seen[base]}"
        return row["id"]

    def num_of(row):
        e = row.find("div", class_="spalteEins", recursive=False)
        return (text(e) if e else ""), bool(e and e.find("b"))

    for el in list(body.children):
        if isinstance(el, NavigableString):
            continue
        cls = classes(el)
        if el.name == "h2":
            title = text(el)
            slug, ab = "praeambel", False
            for pat, s, nds in APPENDIX:
                if re.search(pat, title):
                    slug, ab = s, nds
                    break
            seen[slug] += 1
            el["id"] = slug if seen[slug] == 1 else f"{slug}-{seen[slug]}"
            state.update(part="appendix", abschnitt=None)
            entry = {"id": el["id"], "label": title, "ab": ab, "children": []}
            if ab:
                el["class"] = ["nds"]
            toc.append(entry)
            continue
        if el.name != "div" or "row" not in cls:
            continue
        zwei = el.find("div", class_=re.compile("^spalteZwei"), recursive=False)
        zcls = classes(zwei) if zwei else []
        if "headerRow" in cls:                       # Abschnitt A..M
            letter, title = num_of(el)[0], text(zwei)
            state.update(part="woab", abschnitt=letter, nummer=None, ziffer=None, origin=None, letter=None)
            zwei.attrs.pop("id", None)
            el["id"] = f"WO-{letter}"
            toc.append({"id": el["id"], "label": f"{letter} {title}", "ab": False, "children": []})
            continue
        if "subheaderRow" in cls:
            num, title = num_of(el)[0], text(zwei)
            if state["part"] == "woab":
                origin = "AB" if "ttvnRowWOAB" in zcls else "WO"
                state.update(nummer=num, ziffer=None, origin=origin, letter=None)
                anchor(el, origin, num)
                if origin == "AB":
                    el["class"] = cls + ["ab"]
            elif toc:
                seen_id = f"{toc[-1]['id']}-{num}"
                seen[seen_id] += 1
                el["id"] = seen_id if seen[seen_id] == 1 else f"{seen_id}--{seen[seen_id]}"
            if toc:
                toc[-1]["children"].append({"id": el["id"], "label": f"{num} {title}"})
            continue
        if state["part"] != "woab" or not zwei:
            continue
        origin = "AB" if "ttvnRowWOAB" in zcls else "WO"
        if origin == "AB":
            el["class"] = cls + ["ab"]
        num, bold = num_of(el)
        z = lambda: state["ziffer"] or state["nummer"]
        if re.fullmatch(r"\d+(\.\d+)*\.?", num) and (bold or "." in num.rstrip(".")):
            state.update(ziffer=num.rstrip("."), origin=origin, letter=None)
            anchor(el, origin, z())
        elif re.fullmatch(r"([a-z]\.){1,2}", num) and origin == "AB":
            state.update(origin="AB", letter=num.rstrip("."))
            anchor(el, "AB", z(), state["letter"])
        elif state["origin"] != origin:
            state.update(origin=origin, letter=state["letter"] if origin == "AB" else None)
            anchor(el, origin, z(), state["letter"] if origin == "AB" else None)

    # the number of an anchored row links to itself (copy or share a paragraph)
    for row in body.select("div.row[id]"):
        e = row.find("div", class_="spalteEins", recursive=False)
        if e and text(e) and not e.find("a"):
            a = soup.new_tag("a", attrs={"class": "pin", "href": f"#{row['id']}"})
            for c in list(e.contents):
                a.append(c.extract())
            e.append(a)

    # Stand of WO and AB from the preamble
    stand = [text(d) for d in body.select("div.dttb_plain, div.ttvn_plain") if text(d).startswith("Stand der")][:2]
    dates = [m.group(0) for x in stand if (m := re.search(r"\d{1,2}\. \w+ \d{4}", x))]
    if len(dates) == 2 and dates[0] == dates[1]:
        stand = [f"Stand von WO und AB: {dates[0]}"]
    # paragraph texts for the MCP server: every anchored block of WO/AB up to the next anchor
    ziffern, cur = [], None
    for el in body.find_all(["h2", "div"], recursive=False):
        if el.name == "h2":
            cur = None
            continue
        if "row" not in classes(el):
            continue
        rid = el.get("id", "")
        if rid.startswith(("WO-", "AB-")):
            cur = {"id": rid, "ref": re.sub(r"--(\d+)$", r" (\1)", rid).replace("-", " "), "origin": rid[:2], "lines": []}
            ziffern.append(cur)
        if cur is None:
            continue
        e = el.find("div", class_="spalteEins", recursive=False)
        z = el.find("div", class_=re.compile("^spalteZwei"), recursive=False)
        if z and text(z):
            num = text(e) if e else ""
            cur["lines"].append(f"{num} {text(z)}" if num and not rid else text(z))
    for zf in ziffern:
        zf["text"] = "\n".join(zf.pop("lines"))
    (OUT.parent / "ziffern.json").write_text(json.dumps({"stand": " · ".join(stand), "ziffern": ziffern},
                                                        ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    content = re.sub(r">\s+<", "><", re.sub(r"[ \t\r\n]+", " ", body.decode_contents())).strip()

    def toc_html(items):
        out = []
        for t in items:
            badge = '<span class="nds-tag">NDS</span>' if t["ab"] else ""
            kids = "".join(f'<li><a href="#{c["id"]}">{html.escape(c["label"])}</a></li>' for c in t["children"])
            head = f'<a href="#{t["id"]}">{html.escape(t["label"])}</a>{badge}'
            out.append(f'<li><details><summary>{head}</summary><ol>{kids}</ol></details></li>' if kids else f"<li>{head}</li>")
        return "<ol>" + "".join(out) + "</ol>"

    page = TEMPLATE.read_text(encoding="utf-8")
    page = page.replace("{{TOC}}", toc_html(toc)).replace("{{CONTENT}}", content)
    page = page.replace("{{STAND}}", " · ".join(html.escape(s) for s in stand))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(page, encoding="utf-8")
    ids = [i for i in re.findall(r' id="([^"]+)"', content)]
    (OUT.parent / "anker.json").write_text(json.dumps(sorted(set(ids)), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size // 1024} KB, {len(ids)} Anker "
          f"({sum(i.startswith('WO-') for i in ids)} WO, {sum(i.startswith('AB-') for i in ids)} AB), "
          f"{len(toc)} Kapitel; {' | '.join(stand)}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else SRC)
