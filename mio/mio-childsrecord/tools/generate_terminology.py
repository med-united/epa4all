#!/usr/bin/env python3
"""
Generates src/main/ui5/medunited/mio/childsrecord/model/terminology.json from the KBV FHIR package
kbv.mio.u-heft 1.0.1 (https://packages.simplifier.net/kbv.mio.u-heft/1.0.1, unpacked).

  python3 -I tools/generate_terminology.py <unpacked>/package src/main/ui5/medunited/mio/childsrecord/model/terminology.json

Content (used by the create mode of the Object Page):
- examinations: the U-examinations U4 ... U9 the create mode offers. Per examination the SNOMED code of
  KBV_VS_MIO_CMR_Examination_Number with the German display of KBV_CM_MIO_CMR_Examination_Number_German, the
  Composition profile (KBV_PR_MIO_CMR_Composition_U<n>), its fixed parent information text (extension u<n>Einleitung)
  and the profiles of the body measures the "Ergebnisse" section allows (U2_U6: weight in g and head circumference,
  U7_U9: weight in kg and BMI). The script checks that the required sections of every Composition profile are
  exactly the sections of templates/cmr-examination.xml.
- qualifications: Practitioner.qualification of KBV_VS_MIO_CMR_Practitioner_Speciality (SNOMED CT and
  KBV_CS_SFHIR_BAR2_WBO) with the German display of KBV_CM_MIO_CMR_Practitioner_Speciality_German.
  Coding.version is required by KBV_PR_MIO_CMR_Practitioner; the value set names no version for BAR2_WBO, the
  version "1.15" is the one of the KBV example KBV_PR_MIO_CMR_Bundle_U2. The OID code systems of the value set
  (no version known) are left out.
"""
import json
import os
import sys

pkg, out = sys.argv[1], sys.argv[2]
SD = "https://fhir.kbv.de/StructureDefinition/"
VERSION = "1.0.1"
BAR2_WBO = "https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_BAR2_WBO"
BAR2_WBO_VERSION = "1.15"
CREATE = ["U4", "U5", "U6", "U7", "U7a", "U8", "U9"]
# sections of templates/cmr-examination.xml (slice name -> SNOMED code of section.code)
TEMPLATE_SECTIONS = {
    "aktuelleAnamneseDesKindes": "423374008",
    "sozialanamnese": "281575007",
    "untersuchung": "425044008",
    "beratung": "409066002",
    "ergebnisse": "423100009",
    "orientierendeBeurteilungDerEntwicklung": "406207000",
}


def load(name):
    with open(os.path.join(pkg, name + ".json"), encoding="utf-8") as f:
        return json.load(f)


examination_vs = load("KBV_VS_MIO_CMR_Examination_Number")["compose"]["include"][0]
german = {}
for group in load("KBV_CM_MIO_CMR_Examination_Number_German")["group"]:
    for e in group["element"]:
        german[e["code"]] = e["target"][0]["display"]
display = {c["code"]: c["display"] for c in examination_vs["concept"]}

examinations = []
for title in CREATE:
    sd = load("KBV_PR_MIO_CMR_Composition_" + title)
    elements = {e["id"]: e for e in sd["differential"]["element"]}
    code = elements["Composition.type.coding.code"]["fixedCode"]
    assert elements["Composition.title"]["fixedString"] == title, title
    parent_information = next(e["fixedString"] for e in sd["differential"]["element"]
                              if e["id"].startswith("Composition.extension:") and "fixedString" in e)
    required = {}
    for e in sd["differential"]["element"]:
        name = e["id"][len("Composition.section:"):]
        if e["id"].startswith("Composition.section:") and "." not in name and e.get("min", 0) >= 1:
            required[name] = elements[e["id"] + ".code.coding.code"]["fixedCode"]
    assert required == TEMPLATE_SECTIONS, (title, required)
    results = [p.split("|")[0].split("/")[-1] for t in elements["Composition.section:ergebnisse.entry"]["type"]
               for p in t["targetProfile"]]
    body = "U2_U6" if "KBV_PR_MIO_CMR_Diagnostic_Report_U2_U6_Body_Measures" in results else "U7_U9"
    assert "KBV_PR_MIO_CMR_Diagnostic_Report_" + body + "_Body_Measures" in results, title
    sub = [p.split("|")[0].split("/")[-1] for t in elements["Composition.section:ergebnisse.section.entry"]["type"]
           for p in t["targetProfile"]]
    assert sub == ["KBV_PR_MIO_CMR_Observation_U4_U9_Status_Of_Immunization"], (title, sub)
    examinations.append({
        "title": title,
        "code": code,
        "display": display[code],
        "german": german[code],
        "compositionProfile": SD + "KBV_PR_MIO_CMR_Composition_" + title + "|" + VERSION,
        "parentInformation": parent_information,
        "bodyMeasures": body,
        "bodyMeasuresProfile": SD + "KBV_PR_MIO_CMR_Diagnostic_Report_" + body + "_Body_Measures|" + VERSION,
        "bodyWeightProfile": SD + "KBV_PR_MIO_CMR_Observation_" + body + "_Body_Weight|" + VERSION,
        "bodyWeightUnit": "g" if body == "U2_U6" else "kg",
        "bodyWeightGerman": "Körpergewicht in g" if body == "U2_U6" else "Körpergewicht in kg",
        "headCircumference": body == "U2_U6",
        "bmi": body == "U7_U9"
    })

speciality_german = {}
for group in load("KBV_CM_MIO_CMR_Practitioner_Speciality_German")["group"]:
    for e in group["element"]:
        speciality_german[(group["source"], e["code"])] = e["target"][0]["display"]
qualifications = []
for include in load("KBV_VS_MIO_CMR_Practitioner_Speciality")["compose"]["include"]:
    version = include.get("version") or (BAR2_WBO_VERSION if include["system"] == BAR2_WBO else None)
    if not version:
        continue
    for c in include.get("concept", []):
        qualifications.append({
            "system": include["system"], "version": version, "code": c["code"], "display": c["display"],
            "german": speciality_german.get((include["system"], c["code"]), c["display"])
        })
qualifications.sort(key=lambda q: q["german"].lower())

with open(out, "w", encoding="utf-8") as f:
    json.dump({
        "source": "kbv.mio.u-heft 1.0.1 (ValueSets KBV_VS_MIO_CMR_Examination_Number, KBV_VS_MIO_CMR_Practitioner_Speciality, "
                  "ConceptMaps Examination_Number_German, Practitioner_Speciality_German, Profiles KBV_PR_MIO_CMR_Composition_U4..U9)",
        "examinations": examinations,
        "qualifications": qualifications
    }, f, ensure_ascii=False, indent=1)
    f.write("\n")
print("examinations", len(examinations), "qualifications", len(qualifications))
