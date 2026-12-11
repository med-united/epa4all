#!/usr/bin/env python3
"""
Prepares the example documents of mio-mothersrecord from the official KBV examples of the FHIR packages
kbv.mio.mutterpass 1.0.0 and 1.1.0 (https://packages.simplifier.net/kbv.mio.mutterpass/<version>, unpacked).
Writes FHIR JSON; tools/JsonToXml.java turns it into the XML examples (canonical element order, HAPI).

  python3 -I tools/prepare_examples.py <kbv.mio.mutterpass-1.0.0>/package <kbv.mio.mutterpass-1.1.0>/package <out-dir>

Changes against the KBV examples (see SPEC.md, chapter 7):
- all documents: the mother is the test patient Erika Musterfrau-Test (KVNR X110485291, born 1987-11-23),
  Observation_Age follows her birth date; double encoded UTF-8 ("ErgÃ¤nzende") is repaired;
  Composition section entries without a resource in the Bundle are removed.
- mothersrecord-v110-full: the "all elements" example Bundle.json of package 1.0.0 is a pre-release of 1.1.0
  (it is labelled |1.1.0). It is aligned to the released 1.1.0 profiles: SNOMED CT version 20210731,
  LOINC 2.71, codes fixed by the 1.1.0 profiles (non-sliced paths), Patient_Child in the 1.1.0 form,
  ClinicalImpression_First_Examination_After_Childbirth split into _Mother and _Child.
"""
import copy
import glob
import json
import os
import re
import sys

pkg100, pkg110, out = sys.argv[1], sys.argv[2], sys.argv[3]

SNOMED = "http://snomed.info/sct"
SNOMED_110 = "http://snomed.info/sct/900000000000207008/version/20210731"
KBV = "https://fhir.kbv.de/StructureDefinition/"
OWN_NAME = "http://hl7.org/fhir/StructureDefinition/humanname-own-name"
MOTHER = {"kvid10": "X110485291", "given": "Erika", "family": "Musterfrau-Test", "birthDate": "1987-11-23"}


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def walk(node, fn):
    """Calls fn(dict) for every object of the tree."""
    if isinstance(node, dict):
        fn(node)
        for v in list(node.values()):
            walk(v, fn)
    elif isinstance(node, list):
        for v in node:
            walk(v, fn)


MOJIBAKE = re.compile("[\u00c2-\u00f4][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc"
                      "\u2013\u2014\u2018-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]+")


def repair_mojibake(match):
    for codec in ("latin-1", "cp1252"):
        try:
            return match.group(0).encode(codec).decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
    return match.group(0)


def repair_encoding(node):
    """UTF-8 read as Latin-1/Windows-1252 ("ErgÃ¤nzende", "KörpergröÃŸe") back to UTF-8."""
    if isinstance(node, dict):
        return {k: repair_encoding(v) for k, v in node.items()}
    if isinstance(node, list):
        return [repair_encoding(v) for v in node]
    if isinstance(node, str):
        return MOJIBAKE.sub(repair_mojibake, node)
    return node


def profile(resource):
    return resource.get("meta", {}).get("profile", [""])[0]


def resources(bundle, name):
    return [e["resource"] for e in bundle["entry"] if ("_MR_" + name + "|") in profile(e["resource"])]


def age(birth, date):
    years = int(date[0:4]) - int(birth[0:4])
    if date[5:10] < birth[5:10]:
        years -= 1
    return years


def test_patient(bundle):
    for patient in resources(bundle, "Patient_Mother"):
        for identifier in patient.get("identifier", []):
            if identifier.get("system") == "http://fhir.de/NamingSystem/gkv/kvid-10":
                identifier["value"] = MOTHER["kvid10"]
        patient["name"] = [{
            "use": "official",
            "family": MOTHER["family"],
            "_family": {"extension": [{"url": OWN_NAME, "valueString": MOTHER["family"]}]},
            "given": [MOTHER["given"]]
        }]
        patient["birthDate"] = MOTHER["birthDate"]
        for address in patient.get("address", []):
            # keep street, postal code and city of the example; drop the second line (precinct) of the full example
            if len(address.get("line", [])) > 1:
                address["line"] = address["line"][:1]
                if "_line" in address:
                    address["_line"] = address["_line"][:1]
    for observation in resources(bundle, "Observation_Age"):
        date = observation.get("effectiveDateTime", bundle["timestamp"])
        observation["valueQuantity"]["value"] = age(MOTHER["birthDate"], date)


def drop_dangling_references(bundle):
    known = {e["fullUrl"] for e in bundle["entry"]}

    def clean(sections):
        for section in sections:
            if "entry" in section:
                section["entry"] = [r for r in section["entry"] if r["reference"] in known]
                if not section["entry"]:
                    del section["entry"]
            clean(section.get("section", []))
    clean(bundle["entry"][0]["resource"].get("section", []))


# ---- alignment of the pre-release "all elements" example to the released 1.1.0 profiles ----

def structure_definitions(pkg):
    result = {}
    for f in glob.glob(os.path.join(pkg, "*.json")):
        d = load(f)
        if d.get("resourceType") == "StructureDefinition":
            result[d["url"]] = d
    return result


def concept_displays(pkg):
    """code -> English display from the ValueSets/CodeSystems/ConceptMaps of the package (for codes that changed)."""
    displays = {}
    for f in glob.glob(os.path.join(pkg, "*.json")):
        d = load(f)
        walk(d, lambda o: displays.setdefault(o["code"], o["display"])
             if isinstance(o.get("code"), str) and isinstance(o.get("display"), str) else None)
    return displays


def apply_fixed(resource, sds, displays):
    """Sets values fixed by the profile on non-sliced paths that exist in the resource."""
    sd = sds.get(profile(resource).split("|")[0])
    if not sd:
        return
    for element in sd["differential"]["element"]:
        if ":" in element["id"]:
            continue
        fixed = [v for k, v in element.items() if k.startswith("fixed")]
        if not fixed or isinstance(fixed[0], (dict, list)):
            continue
        parts = element["id"].split(".")[1:]

        def set_value(node, rest):
            if isinstance(node, list):
                for n in node:
                    set_value(n, rest)
                return
            if not isinstance(node, dict) or rest[0] not in node:
                return
            if len(rest) == 1:
                if node[rest[0]] != fixed[0] and not isinstance(node[rest[0]], (dict, list)):
                    node[rest[0]] = fixed[0]
                    if rest[0] == "code" and fixed[0] in displays:
                        node["display"] = displays[fixed[0]]
                return
            set_value(node[rest[0]], rest[1:])
        set_value(resource, parts)


def align_full_example(bundle, sds, displays):
    def versions(o):
        if o.get("system") == SNOMED and "version" in o:
            o["version"] = SNOMED_110
        if o.get("system") == "http://loinc.org" and o.get("version") == "2.69":
            o["version"] = "2.71"
    walk(bundle, versions)
    for e in bundle["entry"]:
        apply_fixed(e["resource"], sds, displays)

    # the source lists an investigation item of the second examination after childbirth that is not in the Bundle
    urls = {e["fullUrl"] for e in bundle["entry"]}
    for e in bundle["entry"]:
        for investigation in e["resource"].get("investigation", []):
            if "item" in investigation:
                investigation["item"] = [i for i in investigation["item"] if i.get("reference") in urls]

    # 1.1.0 counts gravida and para as UCUM quantities (pre-release: valueInteger)
    for observation in resources(bundle, "Observation_Gravida") + resources(bundle, "Observation_Para"):
        if "valueInteger" in observation:
            value = observation.pop("valueInteger")
            observation["valueQuantity"] = {"value": value, "system": "http://unitsofmeasure.org", "code": "1"}

    # Patient_Child as in the 1.1.0 examples: record number, unknown name, birth date = delivery
    for child in resources(bundle, "Patient_Child"):
        child.pop("identifier", None)
        child["identifier"] = [{
            "type": {"coding": [{"system": "http://terminology.hl7.org/CodeSystem/v2-0203", "code": "MR",
                                 "display": "Medical record number"}]},
            "system": "urn:ietf:rfc:3986", "value": "urn:uuid:" + child["id"]}]
        child["name"] = [{"extension": [{"url": "http://hl7.org/fhir/StructureDefinition/data-absent-reason",
                                         "valueCode": "unknown"}], "use": "temp"}]
        child["birthDate"] = "2020-01-02"
        child["extension"] = [{"url": KBV + "KBV_EX_Base_Additional_Comment", "valueString": "Kind 1 von 1"}]

    # 1.1.0 splits the first examination after childbirth into mother and child
    by_url = {e["fullUrl"]: e for e in bundle["entry"]}
    for i, e in enumerate(list(bundle["entry"])):
        r = e["resource"]
        if "_MR_ClinicalImpression_First_Examination_After_Childbirth|" not in profile(r):
            continue
        child_items = [x for x in r["investigation"][0]["item"]
                       if re.search(r"_(Blood_Group_Serology_Child|Direct_Coombstest)\|",
                                    profile(by_url.get(x["reference"], {"resource": {}})["resource"]))]
        mother_items = [x for x in r["investigation"][0]["item"] if x not in child_items]
        mother = copy.deepcopy(r)
        mother["meta"]["profile"] = [KBV + "KBV_PR_MIO_MR_ClinicalImpression_First_Examination_After_Childbirth_Mother|1.1.0"]
        mother.pop("extension", None)  # transfer/discharge dates belong to the child
        mother["investigation"][0]["item"] = mother_items
        child = copy.deepcopy(r)
        child["id"] = "5e0c3e5c-3f1e-4a59-9d1b-6b0f6b1c2a10"
        child["meta"]["profile"] = [KBV + "KBV_PR_MIO_MR_ClinicalImpression_First_Examination_After_Childbirth_Child|1.1.0"]
        child["code"]["coding"][0]["code"] = "133906008:363702006=118188004"
        child["code"]["coding"][0]["display"] = "Postpartum care (regime/therapy) : Has focus (attribute) = Finding of neonate (finding)"
        child["investigation"][0]["item"] = child_items
        child.pop("note", None)
        for ext in child.get("extension", []):
            ext["url"] = KBV + "KBV_EX_MIO_MR_Date"
        e["resource"] = mother
        apply_fixed(mother, sds, displays)
        apply_fixed(child, sds, displays)
        child_url = "urn:uuid:" + child["id"]
        bundle["entry"].insert(i + 1, {"fullUrl": child_url, "resource": child})

        # the Composition: the child's examination heads the subsection "Angaben zum Kind"
        def link(sections):
            for s in sections:
                if s.get("title") == "Erste Untersuchung nach Entbindung (Wochenbett)":
                    for sub in s.get("section", []):
                        if sub.get("title") == "Angaben zum Kind":
                            sub["entry"] = [{"reference": child_url}] + sub.get("entry", [])
                link(s.get("section", []))
        link(bundle["entry"][0]["resource"].get("section", []))


def write(bundle, name):
    with open(os.path.join(out, name + ".json"), "w", encoding="utf-8") as f:
        json.dump(bundle, f, ensure_ascii=False, indent=1)
    print(name, len(bundle["entry"]), "entries")


os.makedirs(out, exist_ok=True)
sds110 = structure_definitions(pkg110)
displays110 = concept_displays(pkg110)

for source, name, align in [
    (os.path.join(pkg100, "examples", "Bundle.json"), "mothersrecord-v110-full", True),
    (os.path.join(pkg110, "examples", "KBV_PR_MIO_MR_Bundle_Example.json"), "mothersrecord-v110-birth", False),
    (os.path.join(pkg100, "examples", "REAL_EXAMPLE_1_Bundle.json"), "mothersrecord-v100-laboratory", False),
    (os.path.join(pkg100, "examples", "REAL_EXAMPLE_2_Bundle.json"), "mothersrecord-v100-chart", False),
]:
    doc = repair_encoding(load(source))
    if align:
        align_full_example(doc, sds110, displays110)
    test_patient(doc)
    drop_dangling_references(doc)
    write(doc, name)
