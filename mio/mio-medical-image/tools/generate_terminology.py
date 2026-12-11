"""
Generates model/terminology.json of medunited.mio.medicalimage from the ePA IG ig-medical-image.json
(classCode, eventCodeList = DICOM CID 29 "Acquisition Modality", mimeType).

Usage (from the repository root):
    python3 -I mio/mio-medical-image/tools/generate_terminology.py \
        api-xds/src/main/resources/ig-schema/ig-medical-image.json \
        mio/mio-medical-image/src/main/ui5/medunited/mio/medicalimage/model/terminology.json
"""
import json
import sys


def main(ig_path, target):
    with open(ig_path, encoding="utf-8") as f:
        ig = json.load(f)
    result = {"igVersion": ig.get("igVersion", ""), "classCode": None, "modalities": [], "mimeTypes": []}
    for element in ig.get("elements", []):
        for metadata in element.get("metadata", []):
            name, value = metadata.get("name"), metadata.get("value")
            if name == "documentEntry.classCode":
                result["classCode"] = {"code": value["code"], "system": value["codeSystem"], "display": value["displayName"]}
            elif name == "documentEntry.eventCodeList":
                result["modalities"] = [{"code": v["code"], "system": v["codeSystem"], "display": v["displayName"]} for v in value]
            elif name == "documentEntry.mimeType":
                result["mimeTypes"] = list(value)
    with open(target, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent="\t")
        f.write("\n")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
