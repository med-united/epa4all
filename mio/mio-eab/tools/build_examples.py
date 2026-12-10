#!/usr/bin/env python3
"""
Builds the example documents of mio-eab (src/main/resources/mio/eab/examples/*.xml).

An eArztbrief in the ePA is a gematik DischargeLetterContainer (PHR_Common.xsd, namespace
http://ws.gematik.de/fa/phr/v1.1, IG "eab"): the signed PDF/A letter and the VHitG 1.50 CDA, both base64.
For every tools/source/<name>.cda.xml this script
  1. renders the letter as HTML (header data and the CDA sections, or tools/source/<name>.letter.html when the CDA
     carries no medical content),
  2. converts it to PDF/A-2b with LibreOffice (soffice --headless),
  3. writes the container with the origin comment of the CDA source; the CDA level is the global attribute
     phr:level of PHR_Common.xsd (namespace-qualified, as the schema declares it with ref).

Usage (from the module folder mio/mio-eab):
  python3 -I tools/build_examples.py tools/source src/main/resources/mio/eab/examples

Only reads the files in the source folder; needs soffice on the PATH. The QES signature the Richtlinie eArztbrief
requires is not part of the examples (the PDF is unsigned).
"""
import base64
import html
import os
import re
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

V3 = "urn:hl7-org:v3"
PHR = "http://ws.gematik.de/fa/phr/v1.1"
NS = {"h": V3}


def q(name):
    return "{%s}%s" % (V3, name)


def text(element, path):
    found = element.find(path, NS) if element is not None else None
    return " ".join("".join(found.itertext()).split()) if found is not None else ""


def name(element):
    if element is None:
        return ""
    return " ".join(filter(None, [text(element, "h:prefix"), text(element, "h:given"), text(element, "h:family")]))


def address(element):
    if element is None:
        return ""
    street = text(element, "h:streetAddressLine") or " ".join(filter(None, [text(element, "h:streetName"), text(element, "h:houseNumber")]))
    return ", ".join(filter(None, [street, " ".join(filter(None, [text(element, "h:postalCode"), text(element, "h:city")]))]))


def ts(value):
    m = re.match(r"(\d{4})(\d{2})(\d{2})", value or "")
    return "%s.%s.%s" % (m.group(3), m.group(2), m.group(1)) if m else ""


def narrative(element):
    """CDA narrative block -> HTML (same mapping as cda/Narrative.js of the library)."""
    tags = {"paragraph": "p", "list": "ul", "item": "li", "table": "table", "thead": "thead", "tbody": "tbody",
            "tfoot": "tfoot", "tr": "tr", "th": "th", "td": "td", "caption": "caption", "sub": "sub", "sup": "sup",
            "br": "br", "content": "span"}
    out = [html.escape(element.text or "")]
    for child in element:
        local = child.tag.split("}")[1]
        tag = tags.get(local, "span")
        if local == "list" and child.get("listType") == "ordered":
            tag = "ol"
        style = child.get("styleCode") or ""
        attrs = ' border="1" cellpadding="3"' if tag == "table" else ""
        inner = narrative(child)
        if "Bold" in style:
            inner = "<strong>%s</strong>" % inner
        if "Italics" in style:
            inner = "<em>%s</em>" % inner
        out.append("<br/>" if tag == "br" else "<%s%s>%s</%s>" % (tag, attrs, inner, tag))
        out.append(html.escape(child.tail or ""))
    return "".join(out)


def letter_html(cda, letter):
    patient = cda.find("h:recordTarget/h:patientRole", NS)
    author = cda.find("h:author/h:assignedAuthor", NS)
    parts = ["<html><head><meta charset='utf-8'><title>%s</title>"
             "<style>body{font-family:'Liberation Sans',sans-serif;font-size:10pt} h1{font-size:14pt}"
             " h2{font-size:11pt;margin-top:12pt} table{border-collapse:collapse}</style></head><body>"
             % html.escape(text(cda, "h:title"))]
    parts.append("<p>%s<br/>%s</p>" % (html.escape(text(author, "h:representedOrganization/h:name")),
                                       html.escape(address(author.find("h:representedOrganization/h:addr", NS)))))
    for recipient in cda.findall("h:informationRecipient/h:intendedRecipient", NS):
        parts.append("<p>%s<br/>%s<br/>%s</p>" % (
            html.escape(name(recipient.find("h:informationRecipient/h:name", NS))),
            html.escape(text(recipient, "h:receivedOrganization/h:name")),
            html.escape(address(recipient.find("h:receivedOrganization/h:addr", NS)))))
    parts.append("<h1>%s</h1>" % html.escape(text(cda, "h:title")))
    parts.append("<p>Patientin/Patient: %s, geb. %s, KVNR %s<br/>Datum: %s</p>" % (
        html.escape(name(patient.find("h:patient/h:name", NS))),
        ts(patient.find("h:patient/h:birthTime", NS).get("value")),
        html.escape(next((i.get("extension") for i in patient.findall("h:id", NS)
                          if i.get("root") in ("1.2.276.0.76.4.8", "1.2.276.0.76.4.1")), "")),
        ts(cda.find("h:effectiveTime", NS).get("value"))))
    if letter:
        parts.append(letter)
    for section in cda.findall("h:component/h:structuredBody/h:component/h:section", NS):
        parts.append("<h2>%s</h2>" % html.escape(text(section, "h:title")))
        body = section.find("h:text", NS)
        if body is not None:
            parts.append("<div>%s</div>" % narrative(body))
    parts.append("<p>%s</p></body></html>" % html.escape(name(author.find("h:assignedPerson/h:name", NS))))
    return "".join(parts)


def level(cda):
    body = cda.find("h:component/h:structuredBody", NS)
    if body is None:
        return "1"
    return "3" if body.find(".//h:entry", NS) is not None else "2"


def to_pdf(html_text, work):
    source = os.path.join(work, "letter.html")
    with open(source, "w", encoding="utf-8") as f:
        f.write(html_text)
    subprocess.run(["soffice", "-env:UserInstallation=file://" + os.path.join(work, "profile"), "--headless",
                    "--convert-to", 'pdf:writer_web_pdf_Export:{"SelectPdfVersion":{"type":"long","value":"2"}}',
                    "--outdir", work, source], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with open(os.path.join(work, "letter.pdf"), "rb") as f:
        return f.read()


def wrap(data):
    encoded = base64.b64encode(data).decode("ascii")
    return "\n".join(encoded[i:i + 76] for i in range(0, len(encoded), 76))


def main(source_dir, target_dir):
    for file in sorted(os.listdir(source_dir)):
        if not file.endswith(".cda.xml"):
            continue
        base = file[:-len(".cda.xml")]
        with open(os.path.join(source_dir, file), "rb") as f:
            cda_bytes = f.read()
        cda = ET.fromstring(cda_bytes)
        comment = re.search(rb"<!--(.*?)-->", cda_bytes, re.S).group(1).decode("utf-8")
        letter_file = os.path.join(source_dir, base + ".letter.html")
        letter = open(letter_file, encoding="utf-8").read() if os.path.exists(letter_file) else ""
        work = tempfile.mkdtemp(prefix="eab-")
        try:
            pdf = to_pdf(letter_html(cda, letter), work)
        finally:
            shutil.rmtree(work, ignore_errors=True)
        container = ('<?xml version="1.0" encoding="UTF-8"?>\n<!--%s\n  Container: gematik DischargeLetterContainer (PHR_Common.xsd), PDF = the letter as PDF/A-2b\n'
                     '  (rendered by tools/build_examples.py, unsigned), CDA = tools/source/%s (base64).\n-->\n'
                     '<DischargeLetterContainer xmlns="%s" xmlns:phr="%s">\n<PDF>%s</PDF>\n<CDA phr:level="%s">%s</CDA>\n'
                     '</DischargeLetterContainer>\n'
                     % (comment.rstrip(), file, PHR, PHR, wrap(pdf), level(cda), wrap(cda_bytes)))
        with open(os.path.join(target_dir, base + ".xml"), "w", encoding="utf-8") as f:
            f.write(container)
        print("%s: CDA level %s, PDF %d bytes" % (base + ".xml", level(cda), len(pdf)))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
