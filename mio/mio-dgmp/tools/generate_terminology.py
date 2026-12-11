#!/usr/bin/env python3
"""Generates src/main/ui5/medunited/mio/dgmp/model/terminology.json (mio/SPECIFICATION.md 5.5: codes only from the
code systems the profiles bind).

Sources (KBV Schluesseltabellen on simplifier.net, the canonical URLs are not resolvable as FHIR JSON):
  - KBV_CS_SFHIR_BMP_DOSIEREINHEIT   (DosageDgMP doseQuantity, binding KBV_VS_SFHIR_BMP_DOSIEREINHEIT)
  - KBV_CS_SFHIR_KBV_DARREICHUNGSFORM (EPAMedication.form.coding:kbvDarreichungsform, required binding)

Usage: generate_terminology.py [DOSIEREINHEIT.json DARREICHUNGSFORM.json]  (without arguments: download)
"""
import json
import pathlib
import sys
import urllib.request

SOURCES = {
    "doseUnit": "https://simplifier.net/kbvschluesseltabellen/kbv-cs-sfhir-bmp-dosiereinheit/$download?format=json",
    "doseForm": "https://simplifier.net/kbvschluesseltabellen/kbv-cs-sfhir-kbv-darreichungsform/$download?format=json",
}
TARGET = pathlib.Path(__file__).resolve().parent.parent / "src/main/ui5/medunited/mio/dgmp/model/terminology.json"


def load(key, path):
    if path:
        return json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    with urllib.request.urlopen(SOURCES[key], timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))


def concepts(code_system):
    return [{"code": c["code"], "display": c.get("display", c["code"])} for c in code_system["concept"]]


def main(args):
    unit_cs = load("doseUnit", args[0] if len(args) > 0 else None)
    form_cs = load("doseForm", args[1] if len(args) > 1 else None)
    terminology = {
        "doseUnit": {"system": unit_cs["url"], "version": unit_cs.get("version"), "concept": concepts(unit_cs)},
        "doseForm": {"system": form_cs["url"], "version": form_cs.get("version"), "concept": concepts(form_cs)},
        # ValueSet emp-medicationrequest-status-vs / epa-medication-statement-status-vs (de.gematik.epa.medication 1.3.0)
        "empStatus": [
            {"code": "active", "display": "aktiv"},
            {"code": "on-hold", "display": "pausiert"},
            {"code": "completed", "display": "beendet"},
            {"code": "stopped", "display": "abgebrochen"},
            {"code": "entered-in-error", "display": "inkorrekt"}
        ],
        "statementStatus": [
            {"code": "intended", "display": "geplant"},
            {"code": "unknown", "display": "offen"},
            {"code": "entered-in-error", "display": "inkorrekt"}
        ]
    }
    TARGET.write_text(json.dumps(terminology, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{TARGET}: {len(terminology['doseUnit']['concept'])} dose units, {len(terminology['doseForm']['concept'])} dose forms")


if __name__ == "__main__":
    main(sys.argv[1:])
