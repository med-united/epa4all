#!/usr/bin/env python3
"""
Generates src/main/ui5/medunited/mio/diga/model/terminology.json from the KBV FHIR package
kbv.mio.diga 1.1.0 (https://packages.simplifier.net/kbv.mio.diga/1.1.0, unpacked).

  python3 -I tools/generate_terminology.py <unpacked>/package src/main/ui5/medunited/mio/diga/model/terminology.json

Content:
  german    "system|code" -> German display, from the ConceptMap KBV_CM_MIO_DIGA_Overview
            (status codes of Appointment, CarePlan, Condition, Goal, Device, problem types, severities, ...).
            Used by the display mode for coded values that the documents carry with English displays.
  sections  the Composition sections of KBV_PR_MIO_DIGA_Composition (slice name, fixed title, code),
            in the order of the profile. Used to show the sections a document contains.
  vitalSigns the Observation profiles allowed in the section "Vitalzeichen und Koerpermasse"
            (canonical URL and profile title).
"""
import json
import os
import sys

pkg, out = sys.argv[1], sys.argv[2]


def load(name):
    with open(os.path.join(pkg, name), encoding="utf-8") as f:
        return json.load(f)


german = {}
overview = load("KBV_CM_MIO_DIGA_Overview_German.json")
for group in overview["group"]:
    for element in group["element"]:
        target = element.get("target") or [{}]
        if target[0].get("display"):
            german[group["source"] + "|" + element["code"]] = target[0]["display"]

composition = load("KBVPRMIODIGAComposition.json")
by_id = {e["id"]: e for e in composition["differential"]["element"]}
sections = []
vital_signs = []
for e in composition["differential"]["element"]:
    path = e["id"]
    if e.get("sliceName") and path.count(":") >= 1 and path.endswith(":" + e["sliceName"]) and ".section:" in path:
        title = by_id.get(path + ".title", {}).get("fixedString", "")
        coding = (by_id.get(path + ".code", {}).get("patternCodeableConcept", {}).get("coding") or [{}])[0]
        sections.append({
            "name": e["sliceName"],
            "nested": path.count(".section:") > 1,
            "title": title,
            "system": coding.get("system", ""),
            "code": coding.get("code", ""),
            "display": coding.get("display", "")
        })
        if e["sliceName"] == "vitalzeichenUndKoerpermasse":
            for t in by_id.get(path + ".entry", {}).get("type", []):
                vital_signs.extend(t.get("targetProfile", []))

titles = {}
for name in os.listdir(pkg):
    if name.startswith("KBVPRMIODIGAObservation") and name.endswith(".json"):
        d = load(name)
        titles[d["url"] + "|" + d["version"]] = d.get("title") or d.get("name")

result = {
    "source": "kbv.mio.diga 1.1.0 (ConceptMap KBV_CM_MIO_DIGA_Overview, StructureDefinition KBV_PR_MIO_DIGA_Composition)",
    "german": dict(sorted(german.items())),
    "sections": sections,
    "vitalSigns": [{"profile": p, "title": titles.get(p, p.split("/")[-1])} for p in vital_signs]
}
with open(out, "w", encoding="utf-8") as f:
    json.dump(result, f, ensure_ascii=False, indent=1)
    f.write("\n")
print("german: %d, sections: %d, vitalSigns: %d" % (len(german), len(sections), len(vital_signs)))
