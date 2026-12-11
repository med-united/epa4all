#!/usr/bin/env python3
"""
Builds the example documents of mio-epka (src/main/resources/mio/epka/examples/*.xml) from the official examples of
the KBV FHIR package kbv.mio.patientenkurzakte 1.0.0 (https://packages.simplifier.net/kbv.mio.patientenkurzakte/1.0.0,
unpacked, folder package/examples):

  python3 -I tools/build_examples.py <unpacked>/package/examples src/main/resources/mio/epka/examples

Changes against the KBV examples (documented in SPEC.md, chapter 7):
- the insured person is the test patient of the ITs (KVNR X110485291, Erika Musterfrau-Test, 1987-11-23, female),
- Bundle.identifier.type gets the system and a code of KBV_VS_MIO_NFDxDPE_Bundle_Type (the KBV examples carry
  the code without system, the DPE examples the German display instead of the code),
- epka-nfd-full.xml additionally has the sections Schwangerschaft and Behandelnde Person / Einrichtung,
- epka-nfd-minimal.xml keeps only the consent, two diagnoses and one medication of the NFD example.
Output is FHIR XML (element order as in the JSON, which follows the StructureDefinitions).
"""
import copy
import json
import os
import sys
from xml.sax.saxutils import quoteattr

src, out = sys.argv[1], sys.argv[2]
KBV = "https://fhir.kbv.de/StructureDefinition/"
SCT_VERSION = "http://snomed.info/sct/900000000000207008/version/20210731"
BUNDLE_TYPE = "https://fhir.kbv.de/CodeSystem/KBV_CS_MIO_NFDxDPE_Bundle_Type"
GERMAN = "https://fhir.kbv.de/StructureDefinition/KBV_EX_Base_Terminology_German"


def load(name):
    with open(os.path.join(src, name), encoding="utf-8") as f:
        return json.load(f)


def german(text):
    return {"extension": [{"url": GERMAN, "extension": [{"url": "content", "valueString": text}]}]}


# ---- JSON -> XML ----

def to_xml(resource):
    lines = []
    write_resource(resource, lines, 0, root=True)
    return "\n".join(lines) + "\n"


def write_resource(resource, lines, depth, root=False):
    name = resource["resourceType"]
    ns = ' xmlns="http://hl7.org/fhir"' if root else ""
    lines.append("  " * depth + "<" + name + ns + ">")
    write_members(resource, lines, depth + 1)
    lines.append("  " * depth + "</" + name + ">")


def write_members(obj, lines, depth):
    for key, value in obj.items():
        if key in ("resourceType", "url") and not key.startswith("_"):
            if key == "url":
                continue  # attribute of extension, written by the caller
            continue
        if key.startswith("_"):
            if key[1:] not in obj:  # primitive with extension only
                write_primitive(key[1:], None, value, lines, depth)
            continue
        ext = obj.get("_" + key)
        if isinstance(value, list):
            for i, v in enumerate(value):
                write_value(key, v, (ext[i] if ext and i < len(ext) else None), lines, depth)
        else:
            write_value(key, value, ext, lines, depth)


def write_value(key, value, ext, lines, depth):
    pad = "  " * depth
    if isinstance(value, dict):
        if "resourceType" in value:
            lines.append(pad + "<" + key + ">")
            write_resource(value, lines, depth + 1)
            lines.append(pad + "</" + key + ">")
            return
        attr = " url=" + quoteattr(value["url"]) if "url" in value else ""
        inner = {k: v for k, v in value.items() if k != "url"}
        if not inner:
            lines.append(pad + "<" + key + attr + "/>")
            return
        lines.append(pad + "<" + key + attr + ">")
        # FHIR XML: id and extension come first
        ordered = {k: inner[k] for k in ("id", "extension", "modifierExtension") if k in inner}
        ordered.update({k: v for k, v in inner.items() if k not in ordered})
        write_members(ordered, lines, depth + 1)
        lines.append(pad + "</" + key + ">")
    else:
        write_primitive(key, value, ext, lines, depth)


def write_primitive(key, value, ext, lines, depth):
    pad = "  " * depth
    if isinstance(value, bool):
        value = "true" if value else "false"
    attr = "" if value is None else " value=" + quoteattr(str(value))
    if ext:
        lines.append(pad + "<" + key + attr + ">")
        write_members(ext, lines, depth + 1)
        lines.append(pad + "</" + key + ">")
    else:
        lines.append(pad + "<" + key + attr + "/>")


def resources(bundle, type_name=None):
    return [e["resource"] for e in bundle["entry"] if type_name is None or e["resource"]["resourceType"] == type_name]


def test_patient(bundle):
    for patient in resources(bundle, "Patient"):
        patient["identifier"][0]["value"] = "X110485291"
        patient["name"] = [{
            "use": "official",
            "text": "Erika Musterfrau-Test",
            "family": "Musterfrau-Test",
            "_family": {"extension": [{"url": "http://hl7.org/fhir/StructureDefinition/humanname-own-name",
                                       "valueString": "Musterfrau-Test"}]},
            "given": ["Erika"]
        }]
        patient["gender"] = "female"
        patient["birthDate"] = "1987-11-23"


def bundle_type(bundle, code):
    bundle["identifier"]["type"] = {"coding": [{"system": BUNDLE_TYPE, "code": code}]}


def section(composition, code):
    return next(s for s in composition["section"] if s["code"]["coding"][0]["code"] == code)


def write(name, origin, bundle):
    xml = to_xml(bundle)
    header = '<?xml version="1.0" encoding="UTF-8"?>\n<!--\n  ' + origin.replace("\n", "\n  ") + \
             "\n  Generated by tools/build_examples.py; fictitious persons only (test patient X110485291).\n-->\n"
    with open(os.path.join(out, name), "w", encoding="utf-8") as f:
        f.write(header + xml)
    print(name, len(bundle["entry"]), "entries")


# ---- NFD full ----
nfd = load("NFD_Bundle.json")
test_patient(nfd)
bundle_type(nfd, "NFD")
full = copy.deepcopy(nfd)
composition = full["entry"][0]["resource"]
patient_ref = composition["subject"]["reference"]
author_ref = composition["author"][0]["reference"]
pregnancy = {
    "fullUrl": "urn:uuid:6f1c2d4e-3b5a-4c7d-8e9f-0a1b2c3d4e51",
    "resource": {
        "resourceType": "Observation", "id": "6f1c2d4e-3b5a-4c7d-8e9f-0a1b2c3d4e51",
        "meta": {"profile": [KBV + "KBV_PR_MIO_NFD_Observation_Pregnancy_Status|1.0.0"]},
        "status": "final",
        "code": {"coding": [{"system": "http://loinc.org", "version": "2.71", "code": "82810-3",
                             "display": "Pregnancy status", "_display": german("Aktueller Schwangerschaftsstatus")}]},
        "subject": {"reference": patient_ref},
        "effectiveDateTime": "2021-08-02",
        "valueCodeableConcept": {"coding": [{"system": "http://loinc.org", "version": "2.71", "code": "LA15173-0",
                                             "display": "Pregnant", "_display": german("schwanger")}]}
    }
}
delivery = {
    "fullUrl": "urn:uuid:6f1c2d4e-3b5a-4c7d-8e9f-0a1b2c3d4e52",
    "resource": {
        "resourceType": "Observation", "id": "6f1c2d4e-3b5a-4c7d-8e9f-0a1b2c3d4e52",
        "meta": {"profile": [KBV + "KBV_PR_MIO_NFD_Observation_Pregnancy_Calculated_Delivery_Date|1.0.0"]},
        "status": "final",
        "code": {"coding": [{"system": "http://snomed.info/sct", "version": SCT_VERSION, "code": "161714006",
                             "display": "Estimated date of delivery (observable entity)",
                             "_display": german("Errechneter Entbindungstermin")}]},
        "subject": {"reference": patient_ref},
        "effectiveDateTime": "2021-08-02",
        "valueDateTime": "2022-01-15"
    }
}
treating_role = {
    "fullUrl": "urn:uuid:6f1c2d4e-3b5a-4c7d-8e9f-0a1b2c3d4e53",
    "resource": {
        "resourceType": "PractitionerRole", "id": "6f1c2d4e-3b5a-4c7d-8e9f-0a1b2c3d4e53",
        "meta": {"profile": [KBV + "KBV_PR_MIO_NFD_Practitioner_Role|1.0.0"]},
        "practitioner": {"reference": author_ref},
        "organization": {"display": "Hausarztpraxis Dr. T. Hausarzt"},
        "code": [{"coding": [{"system": "http://snomed.info/sct", "version": SCT_VERSION, "code": "158965000",
                              "display": "Medical practitioner (occupation)", "_display": german("Behandelnde Person")}]}]
    }
}
full["entry"][1:1] = [pregnancy, delivery, treating_role]
composition["section"].insert(0, {
    "title": "Schwangerschaft",
    "code": {"coding": [{"system": "http://loinc.org", "version": "2.71", "code": "90767-5",
                         "display": "Pregnancy summary Document"}]},
    "entry": [{"reference": pregnancy["fullUrl"]}, {"reference": delivery["fullUrl"]}]
})
composition["section"].append({
    "title": "Behandelnde Person / Einrichtung",
    "code": {"coding": [{"code": "behandelnde_person_einrichtung", "display": "Behandelnde Person / Einrichtung"}]},
    "entry": [{"reference": treating_role["fullUrl"]}]
})
write("epka-nfd-full.xml",
      "Patientenkurzakte (ePKA) - Notfalldatensatz, all sections.\n"
      "Origin: KBV kbv.mio.patientenkurzakte 1.0.0, package/examples/NFD_Bundle.json (converted to XML), patient\n"
      "replaced by the test patient, Bundle.identifier.type with system, added sections Schwangerschaft and\n"
      "Behandelnde Person / Einrichtung.", full)

# ---- NFD minimal: consent, two diagnoses, one medication ----
minimal = copy.deepcopy(nfd)
composition = minimal["entry"][0]["resource"]
keep_sections = {"57016-8": None, "29548-5": 2, "736378000": 1}
composition["section"] = [s for s in composition["section"] if s["code"]["coding"][0]["code"] in keep_sections]
for s in composition["section"]:
    limit = keep_sections[s["code"]["coding"][0]["code"]]
    if limit:
        s["entry"] = s["entry"][:limit]
referenced = {e["reference"] for s in composition["section"] for e in s["entry"]}
referenced.add(composition["subject"]["reference"])
referenced.add(composition["author"][0]["reference"])
for e in minimal["entry"]:
    r = e["resource"]
    if e["fullUrl"] in referenced and r["resourceType"] == "MedicationStatement":
        referenced.add(r["medicationReference"]["reference"])
minimal["entry"] = [minimal["entry"][0]] + [e for e in minimal["entry"][1:] if e["fullUrl"] in referenced]
write("epka-nfd-minimal.xml",
      "Patientenkurzakte (ePKA) - Notfalldatensatz, minimal variant.\n"
      "Origin: KBV kbv.mio.patientenkurzakte 1.0.0, package/examples/NFD_Bundle.json, reduced to the consent,\n"
      "two diagnoses and one medication; patient replaced by the test patient.", minimal)

# ---- DPE ----
for source, name, code in [("DPE_Bundle_1.json", "epka-dpe-organspende.xml", "DPE_Gewebe_Organspendeerklaerung"),
                           ("DPE_Bundle_3.json", "epka-dpe-vorsorgevollmacht.xml", "DPE_Vorsorgevollmacht")]:
    dpe = load(source)
    test_patient(dpe)
    bundle_type(dpe, code)
    write(name,
          "Patientenkurzakte (ePKA) - Datensatz persoenliche Erklaerungen (DPE), " + code + ".\n"
          "Origin: KBV kbv.mio.patientenkurzakte 1.0.0, package/examples/" + source + " (converted to XML), patient\n"
          "replaced by the test patient, Bundle.identifier.type with system and code of KBV_VS_MIO_NFDxDPE_Bundle_Type.",
          dpe)
