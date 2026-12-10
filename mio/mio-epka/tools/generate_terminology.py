#!/usr/bin/env python3
"""
Generates src/main/ui5/medunited/mio/epka/model/terminology.json from the KBV FHIR package
kbv.mio.patientenkurzakte 1.0.0 (https://packages.simplifier.net/kbv.mio.patientenkurzakte/1.0.0, unpacked).

  python3 -I tools/generate_terminology.py <unpacked>/package src/main/ui5/medunited/mio/epka/model/terminology.json

Content (used by the create mode of the Object Page):
- reactions: KBV_VS_MIO_NFD_Reaction_Allergy (SNOMED CT) with the German display of KBV_CM_MIO_NFD_Reaction_Allergy_German
  (AllergyIntolerance.reaction.manifestation),
- personInstitution: KBV_VS_MIO_NFD_Person_Institution with KBV_CM_MIO_NFD_Person_Institution_German
  (PractitionerRole.code of the author).
"""
import json
import os
import sys

pkg, out = sys.argv[1], sys.argv[2]


def load(name):
    with open(os.path.join(pkg, name), encoding="utf-8") as f:
        return json.load(f)


def coded(value_set, concept_map):
    include = load(value_set)["compose"]["include"][0]
    german = {}
    for group in load(concept_map)["group"]:
        for e in group["element"]:
            german[e["code"]] = e["target"][0]["display"]
    return [{
        "system": include["system"],
        "version": include.get("version", ""),
        "code": c["code"],
        "display": c["display"],
        "german": german.get(c["code"], c["display"])
    } for c in include["concept"]]


reactions = sorted(coded("KBVVSMIONFDReactionAllergy.json", "KBVCMMIONFDReactionAllergyGerman.json"),
                   key=lambda c: c["german"].lower())
person_institution = coded("KBVVSMIONFDPersonInstitution.json", "KBVCMMIONFDPersonInstitutionGerman.json")
with open(out, "w", encoding="utf-8") as f:
    json.dump({
        "source": "kbv.mio.patientenkurzakte 1.0.0 (ValueSets KBV_VS_MIO_NFD_Reaction_Allergy, KBV_VS_MIO_NFD_Person_Institution "
                  "with the German ConceptMaps)",
        "reactions": reactions,
        "personInstitution": person_institution
    }, f, ensure_ascii=False, indent=1)
print(len(reactions), "reactions,", len(person_institution), "person/institution codes")
