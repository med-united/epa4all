#!/usr/bin/env python3
"""
Generates src/main/ui5/medunited/mio/laborbefund/model/terminology.json for the create mode of medunited.mio.laborbefund.

Sources (downloaded once, not needed by the build):
  catalog      Katalog_priorisierter_Untersuchungsgruppen_u_Analysen_1.0.0.xlsx
               (https://gemspec.gematik.de/ig/fhir/mio-lab/1.0.0/de/downloads.html)
  terminology  package folder of de.gematik.ti.terminology 1.1.0
               (https://gemspec.gematik.de/ig/fhir/terminology/1.1.0/package.tgz, folder "package")

Usage:
  python3 -I tools/generate_terminology.py <catalog.xlsx> <terminology/package> \
      src/main/ui5/medunited/mio/laborbefund/model/terminology.json

Needs openpyxl. The output is deterministic (sorted as in the catalog).
"""
import json
import os
import sys

import openpyxl

LOINC_VERSION = "2.83"
SNOMED_VERSION = "http://snomed.info/sct/11000274103/version/20261115"
TEST_PROFILE_SYSTEM = "https://gematik.de/fhir/terminology/CodeSystem/laboratory-test-profile"

# LOINC study type (Observation.category:studyType) per group of the catalog; German display as in the IG example
STUDY_TYPES = {
    "haemato": ("18723-7", "Hämatologie"),
    "hemostas": ("18720-3", "Gerinnungsdiagnostik"),
    "uridiag": ("18729-4", "Urindiagnostik"),
}
CHEMISTRY = ("18719-5", "Klinische Chemie")

# LOINC system axis of the catalog → specimen type (SNOMED CT, German edition 20261115, value set specimen-type)
SPECIMEN_TYPES = {
    "Bld": ("445295009", "Blood specimen with EDTA", "EDTA-Blut"),
    "RBC": ("445295009", "Blood specimen with EDTA", "EDTA-Blut"),
    "Retic": ("445295009", "Blood specimen with EDTA", "EDTA-Blut"),
    "Ser/Plas": ("122590004", "Serum specimen from patient", "Serum/Plasma"),
    "Ser": ("122590004", "Serum specimen from patient", "Serum/Plasma"),
    "Ser/Plas/Bld": ("122590004", "Serum specimen from patient", "Serum/Plasma"),
    "PPP": ("119361006", "Plasma specimen", "Citratplasma"),
    "Urine": ("122575003", "Urine specimen from patient", "Urin"),
}

# HL7 v3 ObservationInterpretation (version as in the IG example)
INTERPRETATIONS = [
    ("N", "Normal", "Normal", "None"),
    ("L", "Low", "Erniedrigt", "Warning"),
    ("H", "High", "Erhöht", "Warning"),
    ("LL", "Critical low", "Kritisch erniedrigt", "Error"),
    ("HH", "Critical high", "Kritisch erhöht", "Error"),
    ("A", "Abnormal", "Auffällig", "Warning"),
    ("POS", "Positive", "Positiv", "Warning"),
    ("NEG", "Negative", "Negativ", "None"),
]

# qualitative results (value set laboratory-study-value)
QUALITATIVE = ["260385009", "10828004", "260415000", "260373001", "260347006", "260348001", "260349009"]


def load(folder, name):
    with open(os.path.join(folder, name), encoding="utf-8") as f:
        return json.load(f)


def clean(value):
    return value.replace("\xa0", " ").strip() if isinstance(value, str) else value


def main(catalog, terminology, output):
    groups_vs = load(terminology, "ValueSet-laboruntersuchungsgruppe.json")["expansion"]["contains"]
    group_codes = {c["display"]: c["code"] for c in groups_vs}
    study_value = load(terminology, "ValueSet-laboratory-study-value.json")
    german_value = {c["code"]: c.get("display") for c in study_value.get("expansion", {}).get("contains", [])}
    english_value = {c["code"]: c["display"] for i in study_value["compose"]["include"] for c in i.get("concept", [])}

    sheet = openpyxl.load_workbook(catalog, read_only=True)["Katalog"]
    groups, analyses, group = [], [], None
    for row in sheet.iter_rows(min_row=2, values_only=True):
        row = [clean(v) for v in row]
        name, sort, code, unit, system, display, display_en = row[:7]
        if not name or sort is None:
            continue
        if not code:
            if name not in group_codes:
                continue  # heading "Basisanalytik" without sorting group of its own
            code_group = group_codes[name]
            study = STUDY_TYPES.get(code_group, CHEMISTRY)
            group = {"code": code_group, "display": name, "sort": sort,
                     "studyType": {"code": study[0], "display": study[1]}}
            groups.append(group)
            continue
        alt = None
        if row[7] and row[7] != "-" and row[8] and row[8] != "-":
            alt = {"code": row[7], "unit": row[8], "display": row[9] or display, "displayEn": row[10] or display_en}
        unit = (unit or "").split(";")[0].strip()
        specimen = SPECIMEN_TYPES[system]
        analyses.append({
            "key": "%s|%s" % (code, unit),
            "sort": sort,
            "name": name,
            "code": code,
            "display": display,
            "displayEn": display_en,
            "unit": unit,
            "qualitative": not unit,
            "material": system,
            "specimenType": specimen[0],
            "group": group["code"],
            "alternative": alt,
        })

    result = {
        "_source": "Katalog priorisierter Untersuchungsgruppen und Analysen 1.0.0 (gematik), de.gematik.ti.terminology 1.1.0",
        "loincVersion": LOINC_VERSION,
        "snomedVersion": SNOMED_VERSION,
        "testProfileSystem": TEST_PROFILE_SYSTEM,
        "groups": groups,
        "analyses": analyses,
        "specimenTypes": [{"code": c, "display": d, "text": t} for c, d, t in
                          sorted(set(SPECIMEN_TYPES.values()), key=lambda s: s[2])],
        "interpretations": [{"code": c, "display": d, "text": t, "state": s} for c, d, t, s in INTERPRETATIONS],
        "qualitativeValues": [{"code": c, "display": english_value[c], "text": german_value.get(c) or english_value[c]}
                              for c in QUALITATIVE],
    }
    with open(output, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent="\t")
        f.write("\n")
    print("%d groups, %d analyses → %s" % (len(groups), len(analyses), output))


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
