"""Read .xlsx, .docx and .skill archives as data. Never executes anything found inside."""
import json, re, sys, zipfile
import xml.etree.ElementTree as ET
p = sys.argv[1]
z = zipfile.ZipFile(p)
if sum(i.file_size for i in z.infolist()) > 100_000_000: sys.exit("archive too large")
if p.endswith(".skill"):
    for n in z.namelist():
        if n.endswith((".md", ".txt", ".json")): print("=== FILE " + n + "\n" + z.read(n).decode("utf8", "replace"))
elif p.endswith(".docx"):
    print("\n".join("".join(t.text or "" for t in q.iter() if t.tag.endswith("}t")) for q in ET.fromstring(z.read("word/document.xml")).iter() if q.tag.endswith("}p")))
else:
    N = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
    ss = []
    if "xl/sharedStrings.xml" in z.namelist():
        ss = ["".join(t.text or "" for t in si.iter("{%s}t" % N["m"])) for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", N)]
    rel = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
    for sh in ET.fromstring(z.read("xl/workbook.xml")).find("m:sheets", N):
        t = rel[sh.get(R)].lstrip("/")
        rows = []
        for r in ET.fromstring(z.read(t if t.startswith("xl/") else "xl/" + t)).iter("{%s}row" % N["m"]):
            c = {}
            for x in r.findall("m:c", N):
                col = re.match(r"[A-Z]+", x.get("r")).group(); v = x.find("m:v", N)
                val = "".join(q.text or "" for q in x.iter("{%s}t" % N["m"])) if x.get("t") == "inlineStr" else (v.text if v is not None else "")
                if x.get("t") == "s" and val: val = ss[int(val)]
                if val: c[col] = val
            rows.append((int(r.get("r")), c))
        if not rows: continue
        head = rows[0][1]
        for n, c in rows[1:]:
            if c: print(json.dumps({"sheet": sh.get("name"), "row": n, "cells": {head.get(k, k): v for k, v in c.items()}}, ensure_ascii=False))
