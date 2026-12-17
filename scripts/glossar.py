"""Writes site/spielbetrieb/glossar.json from the WO/AB knowledge graph (woabgraph).

Every concept with its own short explanation (written by the model that built the graph, not the
official text), aliases, kind, origin (WO = DTTB, nationwide; AB = TTVN, Lower Saxony only), the
paragraphs it appears in and its relations to other concepts. Official definitions and the evidence
quotes of the graph are left out on purpose: the hub publishes no rule text.

    python3 scripts/glossar.py ~/Development/woabgraph/Graph_Augmented_RAG/extract_claude/out/graph.json
"""
import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "spielbetrieb" / "glossar.json"
MAX_PARAGRAPHS = 8
# relation types of the graph, read from the concept's side: (outgoing, incoming)
RELATIONS = {
    "ist_ein": ("ist eine Form von", "Formen"),
    "teil_von": ("ist Teil von", "besteht aus"),
    "erfordert": ("setzt voraus", "ist Voraussetzung für"),
    "schliesst_aus": ("schließt aus", "wird ausgeschlossen durch"),
    "ausnahme_von": ("ist Ausnahme zu", "Ausnahmen"),
    "fuehrt_zu": ("führt zu", "folgt aus"),
    "zustaendig_fuer": ("ist zuständig für", "zuständig"),
    "gilt_fuer": ("gilt für", "betroffen von"),
    "ab_konkretisiert": ("konkretisiert in Niedersachsen", "in Niedersachsen konkretisiert durch"),
    "verwandt": ("verwandt mit", "verwandt mit"),
}


def slug(text):
    text = unicodedata.normalize("NFKD", text.replace("ß", "ss")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def main(src):
    graph = json.loads(Path(src).expanduser().read_text(encoding="utf-8"))
    ids = {n["id"]: slug(n["id"]) for n in graph["nodes"]}
    related = defaultdict(lambda: defaultdict(list))
    for e in graph["edges"]:
        if e["source"] not in ids or e["target"] not in ids or e["type"] not in RELATIONS:
            continue
        out_label, in_label = RELATIONS[e["type"]]
        related[e["source"]][out_label].append(ids[e["target"]])
        related[e["target"]][in_label].append(ids[e["source"]])
    terms = []
    for n in graph["nodes"]:
        text = n.get("llm_definition") or ""
        if not text:
            continue
        terms.append({
            "id": ids[n["id"]], "begriff": n["id"], "art": n["kind"], "herkunft": n.get("origin") or "WO",
            "aliase": [a for a in n.get("aliases", []) if a != n["id"]][:8],
            "erklaerung": text,
            "fundstellen": n.get("paragraphs", [])[:MAX_PARAGRAPHS],
            "beziehungen": {k: sorted(set(v))[:12] for k, v in related[n["id"]].items()},
        })
    terms.sort(key=lambda t: t["begriff"].lower())
    meta = graph.get("meta", {})
    data = {"stand": meta.get("source", {}).get("date", ""), "terms": terms}
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(terms)} Begriffe ({sum(t['herkunft'] == 'AB' for t in terms)} nur AB), "
          f"{sum(len(v) for t in terms for v in t['beziehungen'].values())} Verweise, Stand {data['stand']}, "
          f"{OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "~/Development/woabgraph/Graph_Augmented_RAG/extract_claude/out/graph.json")
