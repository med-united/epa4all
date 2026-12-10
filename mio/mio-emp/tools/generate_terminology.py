#!/usr/bin/env python3
"""Generates model/terminology.json of medunited.mio.emp from the KBV key tables (Schluesseltabellen) of the
bundeseinheitlicher Medikationsplan, which the eMP/AMTS data model (gemSpec_Info_AMTS, AMTS_Document_v1_6.xsd)
references by OID:

  S_BMP_ZWISCHENUEBERSCHRIFT  1.2.276.0.76.3.1.1.5.2.42  MP/S/@c   (headings of a block)
  S_BMP_DARREICHUNGSFORM      1.2.276.0.76.3.1.1.5.2.40  MP/S/M/@f (dose form, IFA code)
  S_BMP_DOSIEREINHEIT         1.2.276.0.76.3.1.1.5.2.41  MP/S/M/@du (dose unit)

Download the XML files from https://applications.kbv.de/keytabs/ita/schluesseltabellen.asp
(https://applications.kbv.de/xml/<name>_V<version>.xml) into one folder and run, without executing anything
from that folder:

  python3 -I tools/generate_terminology.py <folder> src/main/ui5/medunited/mio/emp/model/terminology.json
"""
import glob
import json
import os
import sys
import xml.etree.ElementTree as ET

NS = "{urn:ehd/001}"
TABLES = {
    "S_BMP_ZWISCHENUEBERSCHRIFT": "headings",
    "S_BMP_DARREICHUNGSFORM": "doseForms",
    "S_BMP_DOSIEREINHEIT": "doseUnits",
}


def read(path):
    keytab = ET.parse(path).getroot().find(NS + "keytab")
    return keytab.get("SN"), keytab.get("SV"), keytab.get("S"), keytab.findall(NS + "key")


def main(folder, target):
    result = {"source": {}}
    for path in sorted(glob.glob(os.path.join(folder, "*.xml"))):
        name, version, oid, keys = read(path)
        if name not in TABLES:
            continue
        entries = {}
        for key in keys:
            if name == "S_BMP_DARREICHUNGSFORM":
                # DN: patient-friendly abbreviation printed on the plan, bezeichnungIFA: full IFA name
                entries[key.get("V")] = {"print": key.get("DN"), "name": key.get("bezeichnungIFA")}
            else:
                entries[key.get("V")] = key.get("DN")
        result[TABLES[name]] = entries
        result["source"][TABLES[name]] = {"table": name, "version": version, "oid": oid}
    missing = [t for t in TABLES if TABLES[t] not in result]
    if missing:
        sys.exit("missing key tables: " + ", ".join(missing))
    with open(target, "w", encoding="utf-8") as out:
        json.dump(result, out, ensure_ascii=False, indent="\t", sort_keys=False)
        out.write("\n")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
