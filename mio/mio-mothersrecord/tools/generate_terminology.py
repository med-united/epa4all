#!/usr/bin/env python3
"""
Generates src/main/ui5/medunited/mio/mothersrecord/model/terminology.json from the KBV FHIR package
kbv.mio.mutterpass 1.1.0 (https://packages.simplifier.net/kbv.mio.mutterpass/1.1.0, unpacked).

  python3 -I tools/generate_terminology.py <unpacked>/package src/main/ui5/medunited/mio/mothersrecord/model/terminology.json

Content (used by the create mode of the Object Page, SPEC.md chapter 5):
- specialFindings: KBV_VS_MIO_MR_Special_Findings (Katalog B, ClinicalImpression_Pregnancy_Chart_Entry.finding)
  with the German text of KBV_CM_MIO_MR_Special_Findings_German,
- qualifications: KBV_VS_MIO_MR_Practitioner_Function (= IHEXDS_AuthorSpeciality_Restricted + Practitioner_Function_Addendum,
  Practitioner.qualification) with the German text of KBV_CM_MIO_MR_Practitioner_Function_German where it exists.
"""
import json
import os
import sys

pkg, out = sys.argv[1], sys.argv[2]


def load(name):
    with open(os.path.join(pkg, name), encoding="utf-8") as f:
        return json.load(f)


def german(concept_map):
    result = {}
    for group in load(concept_map)["group"]:
        for e in group["element"]:
            if e.get("target"):
                result[(group["source"], e["code"])] = e["target"][0]["display"]
    return result


def expand(value_set, seen=None):
    """Concepts of a ValueSet with enumerated includes (and includes of other ValueSets of the package)."""
    concepts = []
    for include in load(value_set)["compose"]["include"]:
        for vs in include.get("valueSet", []):
            concepts += expand(vs.split("/")[-1].split("|")[0] + ".json")
        for c in include.get("concept", []):
            concepts.append({"system": include["system"], "version": include.get("version", ""),
                             "code": c["code"], "display": c["display"]})
    return concepts


findings_german = german("KBV_CM_MIO_MR_Special_Findings_German.json")
special_findings = [dict(c, german=findings_german.get((c["system"], c["code"]), c["display"]))
                    for c in expand("KBV_VS_MIO_MR_Special_Findings.json")]

function_german = german("KBV_CM_MIO_MR_Practitioner_Function_German.json")
qualifications = []
for c in expand("KBV_VS_MIO_MR_Practitioner_Function.json"):
    entry = {"system": c["system"], "code": c["code"], "display": c["display"]}
    if (c["system"], c["code"]) in function_german:
        entry["german"] = function_german[(c["system"], c["code"])]
    qualifications.append(entry)
qualifications.sort(key=lambda q: q.get("german", q["display"]).lower())

with open(out, "w", encoding="utf-8") as f:
    json.dump({
        "source": "kbv.mio.mutterpass 1.1.0 (ValueSets KBV_VS_MIO_MR_Special_Findings, KBV_VS_MIO_MR_Practitioner_Function; "
                  "ConceptMaps Special_Findings_German, Practitioner_Function_German)",
        "specialFindings": special_findings,
        "qualifications": qualifications
    }, f, ensure_ascii=False, indent=1)
print(len(special_findings), "special findings,", len(qualifications), "qualifications")
