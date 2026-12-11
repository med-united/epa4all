#!/usr/bin/env python3
"""
Generates src/main/ui5/medunited/mio/dentalrecord/model/terminology.json from the KBV FHIR package
kbv.mio.zaeb 1.1.0 (https://packages.simplifier.net/kbv.mio.zaeb/1.1.0, unpacked).

  python3 -I tools/generate_terminology.py <unpacked>/package src/main/ui5/medunited/mio/dentalrecord/model/terminology.json

Content: the kinds of preventive check-up of KBV_VS_MIO_ZAEB_Preventive_Check_Up_Type (SNOMED CT) with the German
display of KBV_CM_MIO_ZAEB_Preventive_Check_Up_German, the SNOMED CT version the profile examples use, and the
fixed texts of the gapless documentation (Observation.code.text, KBV_EX_MIO_ZAEB_Disclaimer). Used by the create
mode of the Object Page.
"""
import json
import os
import sys

pkg, out = sys.argv[1], sys.argv[2]


def load(name):
    with open(os.path.join(pkg, name), encoding="utf-8") as f:
        return json.load(f)


value_set = load("KBV_VS_MIO_ZAEB_Preventive_Check_Up_Type.json")
german = {}
for group in load("KBV_CM_MIO_ZAEB_Preventive_Check_Up_German.json")["group"]:
    for e in group["element"]:
        german[e["code"]] = e["target"][0]["display"]

# SNOMED CT version: the profile fixes none for the check-up, the official example uses the one of the Composition type
version = next(e["fixedString"] for e in load("KBV_PR_MIO_ZAEB_Composition.json")["differential"]["element"]
               if e["id"] == "Composition.type.coding.version")

check_up_types = []
for include in value_set["compose"]["include"]:
    for c in include["concept"]:
        check_up_types.append({
            "system": include["system"],
            "version": version,
            "code": c["code"],
            "display": c["display"],
            "german": german.get(c["code"], c["display"])
        })

gapless = load("KBV_PR_MIO_ZAEB_Observation_Gapless_Documentation.json")["differential"]["element"]
disclaimer = load("KBV_EX_MIO_ZAEB_Disclaimer.json")["differential"]["element"]

with open(out, "w", encoding="utf-8") as f:
    json.dump({
        "source": "kbv.mio.zaeb 1.1.0 (ValueSet KBV_VS_MIO_ZAEB_Preventive_Check_Up_Type, "
                  "ConceptMap KBV_CM_MIO_ZAEB_Preventive_Check_Up_German, Observation_Gapless_Documentation, EX_Disclaimer)",
        "checkUpTypes": check_up_types,
        "gaplessDocumentationCodeText": next(e["fixedString"] for e in gapless if e["id"] == "Observation.code.text"),
        "disclaimer": next(e["fixedString"] for e in disclaimer if e["id"] == "Extension.value[x]")
    }, f, ensure_ascii=False, indent=1)
    f.write("\n")
