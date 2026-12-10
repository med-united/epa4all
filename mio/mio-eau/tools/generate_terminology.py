#!/usr/bin/env python3
"""
Generates src/main/ui5/medunited/mio/eau/model/terminology.json from the official FHIR packages
(code lists of the eAU create mode and display texts of the codes the eAU carries without display).

Usage (run isolated, the packages are untrusted data):
  python3 -I tools/generate_terminology.py <kbv.ita.eau-1.2.1>/package <kbv.ita.for-1.2.1>/package \
      <kbv.all.st-1.50.0>/package src/main/ui5/medunited/mio/eau/model/terminology.json

Packages: https://packages.simplifier.net/kbv.ita.eau/1.2.1, https://packages.simplifier.net/kbv.ita.for/1.2.1,
https://packages.simplifier.net/kbv.all.st/1.50.0 (KBV Schluesseltabellen).
Only codes of the value sets the profiles bind are taken.
"""
import json
import os
import sys


def load(folder, name):
    with open(os.path.join(folder, name + ".json"), encoding="utf-8") as f:
        return json.load(f)


def code_system(folder, name):
    cs = load(folder, name)
    return cs["url"], [{"code": c["code"], "display": c.get("display", "")} for c in cs.get("concept", [])]


def value_set(folders, name):
    """Codes of a ValueSet: explicit concepts or whole code systems (found in one of the folders)."""
    vs = None
    for folder in folders:
        if os.path.exists(os.path.join(folder, name + ".json")):
            vs = load(folder, name)
            break
    if vs is None:
        raise SystemExit("ValueSet " + name + " not found")
    result = []
    for include in vs["compose"]["include"]:
        system = include["system"]
        if "concept" in include:
            result += [{"system": system, "code": c["code"], "display": c.get("display", "")} for c in include["concept"]]
            continue
        cs_name = system.rsplit("/", 1)[-1]
        for folder in folders:
            if os.path.exists(os.path.join(folder, cs_name + ".json")):
                url, concepts = code_system(folder, cs_name)
                assert url == system, (url, system)
                result += [dict(system=system, **c) for c in concepts]
                break
        else:
            raise SystemExit("CodeSystem " + system + " not found")
    return result


def main():
    if len(sys.argv) != 5:
        raise SystemExit(__doc__)
    eau, for_, st, out = sys.argv[1:]
    folders = [eau, for_, st]
    data = {
        "source": "kbv.ita.eau 1.2.1, kbv.ita.for 1.2.1, kbv.all.st 1.50.0 (value sets bound by the eAU 1.2 profiles)",
        # Composition.type.coding:Art_eAU
        "auTypes": value_set(folders, "KBV_VS_EAU_AU_Type"),
        # Condition_AU extension condition-dueTo
        "causes": value_set(folders, "KBV_VS_EAU_Ursache_Type"),
        # ServiceRequest_steps.code
        "furtherSteps": value_set(folders, "KBV_VS_EAU_WeitereSchritte_Type"),
        # Practitioner.qualification:Typ
        "qualificationTypes": value_set(folders, "KBV_VS_FOR_Qualification_Type"),
        # Coverage.type
        "payorTypes": value_set(folders, "KBV_VS_FOR_Payor_type"),
        # Coverage extensions (de.basisprofil gkv/*)
        "insuredTypes": value_set(folders, "KBV_VS_SFHIR_KBV_VERSICHERTENSTATUS"),
        "specialPersonGroups": value_set(folders, "KBV_VS_SFHIR_KBV_PERSONENGRUPPE"),
        "dmp": value_set(folders, "KBV_VS_SFHIR_KBV_DMP"),
        "wop": value_set(folders, "KBV_VS_SFHIR_ITA_WOP"),
        # Condition_ICD code.coding extensions
        "diagnosisCertainty": value_set(folders, "KBV_VS_SFHIR_ICD_DIAGNOSESICHERHEIT"),
        "laterality": value_set(folders, "KBV_VS_SFHIR_ICD_SEITENLOKALISATION"),
        # Composition extension KBV_EX_FOR_Legal_basis
        "legalBasis": value_set(folders, "KBV_VS_SFHIR_KBV_STATUSKENNZEICHEN"),
    }
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(out + ": " + ", ".join("%s=%d" % (k, len(v)) for k, v in data.items() if isinstance(v, list)))


if __name__ == "__main__":
    main()
