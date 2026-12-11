#!/usr/bin/env python3
"""
Generates src/main/ui5/medunited/mio/vaccination/model/terminology.json from the KBV FHIR package
kbv.mio.impfpass 1.1.0 (https://packages.simplifier.net/kbv.mio.impfpass/1.1.0, unpacked).

  python3 -I tools/generate_terminology.py <unpacked>/package src/main/ui5/medunited/mio/vaccination/model/terminology.json

Content: vaccines of KBV_VS_MIO_Vaccination_Vaccine_List (SNOMED CT) with German display
(KBV_CM_MIO_Vaccination_Vaccine_German), ATC (KBV_CM_MIO_Vaccination_Vaccine_ATC_Snomed) and the
target diseases (reverse of KBV_CM_MIO_Vaccination_Vaccine_Targetdisease, German text from the Alpha-ID target),
all target diseases of KBV_VS_MIO_Vaccination_TargetDisease and the author specialities of
KBV_VS_MIO_Vaccination_IHEXDS_AuthorSpeciality_Restricted. Used by the create mode of the Object Page.
"""
import json
import os
import sys

pkg, out = sys.argv[1], sys.argv[2]


def load(name):
    with open(os.path.join(pkg, name), encoding="utf-8") as f:
        return json.load(f)


vaccine_list = load("KBVVSMIOVaccinationVaccineList.json")["compose"]["include"][0]["concept"]
german = {}
for group in load("KBVCMMIOVaccinationVaccineGerman.json")["group"]:
    if group["source"] == "http://snomed.info/sct":
        for e in group["element"]:
            german[e["code"]] = e["target"][0]["display"]
atc = {}
for group in load("KBVCMMIOVaccinationVaccineATCSnomed.json")["group"]:
    for e in group["element"]:
        atc[e["code"]] = {"code": e["target"][0]["code"], "display": e["target"][0].get("display", "")}

target_cm = load("KBVCMMIOVaccinationVaccineTargetdisease.json")["group"]
disease_german = {}
diseases_by_vaccine = {}
for group in target_cm:
    for e in group["element"]:
        if group["target"].endswith("alpha-id"):
            disease_german[e["code"]] = e["target"][0]["display"]
        else:
            for t in e.get("target", []):
                diseases_by_vaccine.setdefault(t["code"], []).append(e["code"])
disease_display = {c["code"]: c["display"] for c in
                   load("KBVVSMIOVaccinationTargetDisease.json")["compose"]["include"][0]["concept"]}

vaccines = []
for c in vaccine_list:
    code = c["code"]
    vaccines.append({
        "code": code,
        "display": c["display"],
        "german": german.get(code, c["display"]),
        "atc": atc.get(code),
        "targetDiseases": [
            {"code": d, "display": disease_display.get(d, ""), "german": disease_german.get(d, disease_display.get(d, ""))}
            for d in diseases_by_vaccine.get(code, [])
        ]
    })
vaccines.sort(key=lambda v: v["german"].lower())

# all target diseases (for diseases the vaccine maps do not cover, e.g. combination vaccines)
target_diseases = sorted(
    ({"code": c, "display": d, "german": disease_german.get(c, d)} for c, d in disease_display.items()),
    key=lambda d: d["german"].lower())

# author specialities (Practitioner.qualification is 1..*), KBV_VS_MIO_Vaccination_IHEXDS_AuthorSpeciality_Restricted
specialities = []
for include in load("KBVVSMIOVaccinationIHEXDSAuthorSpecialityRestricted.json")["compose"]["include"]:
    for c in include.get("concept", []):
        specialities.append({"system": include["system"], "code": c["code"], "display": c["display"]})
with open(out, "w", encoding="utf-8") as f:
    json.dump({
        "source": "kbv.mio.impfpass 1.1.0 (ValueSet KBV_VS_MIO_Vaccination_Vaccine_List, ConceptMaps Vaccine_German, Vaccine_ATC_Snomed, Vaccine_Targetdisease)",
        "vaccineCodes": vaccines,
        "targetDiseases": target_diseases,
        "qualifications": specialities
    }, f, ensure_ascii=False, indent=1)
print(len(vaccines), "vaccines,", sum(1 for v in vaccines if v["targetDiseases"]), "with target diseases,", sum(1 for v in vaccines if v["atc"]), "with ATC")
