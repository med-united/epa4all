#!/usr/bin/env python3
"""
Builds the example documents of mio-laborbefund (src/main/resources/mio/laborbefund/examples).

  laborbefund-full.xml      official example Bundle-ex1-1 of the IG (de.gematik.mio.lab 1.0.0, examples.xml.zip), changed:
                            KVNR of the test insured person and a real PDF in
                            DiagnosticReport.presentedForm (the IG example carries the placeholder "test")
  laborbefund-minimal.xml   practice laboratory (Praxislabor), diabetes control: one group, HbA1c and glucose
                            (LOINC pair with alternative result), one specimen
  laborbefund-urine.xml     urine test strip with qualitative (valueCodeableConcept) and semi-quantitative results,
                            comparator, report status "preliminary"

The PDF is laid out like the one the create mode writes (pdf/ReportPdf.js and LaborbefundObjectPage.controller.js
#_pdfLines): Courier, A4, one line per result.

Usage:
  python3 -I tools/build_examples.py <examples.xml.zip folder>/Bundle-Bundle-ex1-1.xml src/main/resources/mio/laborbefund/examples
"""
import base64
import re
import sys
import uuid
import xml.etree.ElementTree as ET

NS = "http://hl7.org/fhir"
F = "{%s}" % NS
TEST_KVNR = "X110485291"
ET.register_namespace("", NS)
ET.register_namespace("xhtml", "http://www.w3.org/1999/xhtml")


# ---------------------------------------------------------------------------------------------------- PDF


def pdf_escape(text):
    out = []
    for ch in text:
        try:
            b = ch.encode("cp1252")
        except UnicodeEncodeError:
            b = b"?"
        c = b.decode("latin-1")
        out.append("\\" + c if c in "\\()" else c)
    return "".join(out)


def make_pdf(title, lines):
    """lines: [(text, bold, size)] → PDF bytes (A4, Courier/Courier-Bold, WinAnsiEncoding)."""
    pages, current, y = [], [], 800
    for text, bold, size in lines:
        step = size + 3
        if y - step < 50:
            pages.append(current)
            current, y = [], 800
        y -= step
        current.append("BT /%s %d Tf 50 %d Td (%s) Tj ET" % ("F2" if bold else "F1", size, y, pdf_escape(text)))
    pages.append(current)
    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [%s] /Count %d >>" % (" ".join("%d 0 R" % (6 + 2 * i) for i in range(len(pages))), len(pages)),
        "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>",
        "<< /Title (%s) /Producer (epa4all medunited.mio.laborbefund) >>" % pdf_escape(title),
    ]
    for i, page in enumerate(pages):
        stream = "\n".join(page)
        objects.append("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> "
                       "/Contents %d 0 R >>" % (7 + 2 * i))
        objects.append("<< /Length %d >>\nstream\n%s\nendstream" % (len(stream.encode("latin-1")), stream))
    out = "%PDF-1.4\n"
    offsets = []
    for i, obj in enumerate(objects):
        offsets.append(len(out.encode("latin-1")))
        out += "%d 0 obj\n%s\nendobj\n" % (i + 1, obj)
    xref = len(out.encode("latin-1"))
    out += "xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += "".join("%010d 00000 n \n" % o for o in offsets)
    out += "trailer\n<< /Size %d /Root 1 0 R /Info 5 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)
    return out.encode("latin-1")


# ---------------------------------------------------------------------------------------------------- reading


def val(el, path):
    if el is None:
        return ""
    t = el.find("/".join(F + p for p in path.split("/")))
    return t.get("value", "") if t is not None else ""


def resources(bundle):
    for entry in bundle.findall(F + "entry"):
        res = entry.find(F + "resource")
        yield entry.find(F + "fullUrl").get("value"), list(res)[0]


def resolve(bundle, ref):
    for full_url, r in resources(bundle):
        if full_url == ref or ref == "%s/%s" % (r.tag[len(F):], val(r, "id")):
            return r
    return None


def first(bundle, typ):
    return next((r for _, r in resources(bundle) if r.tag == F + typ), None)


def date_time(v):
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?", v or "")
    if not m:
        return ""
    return "%s.%s.%s" % (m.group(3), m.group(2), m.group(1)) + (" %s:%s" % (m.group(4), m.group(5)) if m.group(4) else "")


def number(v):
    return (v or "").replace(".", ",")


def person(r):
    if r is None:
        return ""
    if r.tag == F + "PractitionerRole":
        return ", ".join(filter(None, [person(resolve_doc(val(r, "practitioner/reference"))),
                                       person(resolve_doc(val(r, "organization/reference")))]))
    name = r.find(F + "name")
    if name is not None and name.get("value"):
        return name.get("value")
    return val(r, "name/text") or " ".join(filter(None, [val(r, "name/prefix"), val(r, "name/given"), val(r, "name/family")]))


_DOC = None


def resolve_doc(ref):
    return resolve(_DOC, ref) if ref else None


def quantity_text(q):
    return " ".join(filter(None, [val(q, "comparator"), number(val(q, "value"))])) if q is not None else ""


def result_cells(o):
    q = o.find(F + "valueQuantity")
    if q is not None:
        value, unit = quantity_text(q), val(q, "unit") or val(q, "code")
    elif o.find(F + "valueCodeableConcept") is not None:
        value, unit = val(o, "valueCodeableConcept/text") or val(o, "valueCodeableConcept/coding/display"), ""
    else:
        value, unit = val(o, "valueString"), ""
    rr = o.find(F + "referenceRange")
    rng = ""
    if rr is not None:
        low, high = number(val(rr, "low/value")), number(val(rr, "high/value"))
        rng = val(rr, "text") or ("%s \u2013 %s" % (low, high) if low and high else (">= " + low if low else ("<= " + high if high else "")))
    flag = val(o, "interpretation/coding/code")
    return [val(o, "code/text") or val(o, "code/coding/display"), value, unit, rng, "" if flag in ("", "N") else flag]


def pdf_lines(bundle):
    global _DOC
    _DOC = bundle
    report = first(bundle, "DiagnosticReport")
    patient = first(bundle, "Patient")
    request = first(bundle, "ServiceRequest")
    lines = [("Laborbefund", True, 14), ("", False, 9)]
    lines.append(("Patient:       %s, geb. %s, KVNR %s" % (person(patient), date_time(val(patient, "birthDate")),
                                                         val(patient, "identifier/value")), False, 9))
    lines.append(("Labor:         %s" % person(resolve_doc(val(report, "performer/reference"))), False, 9))
    lines.append(("Einsender:     %s" % person(resolve_doc(val(request, "requester/reference"))), False, 9))
    lines.append(("Auftrag:       %s" % val(request, "identifier/value"), False, 9))
    lines.append(("Befunddatum:   %s (Status %s)" % (date_time(val(report, "issued")), val(report, "status")), False, 9))
    for result in report.findall(F + "result"):
        group = resolve_doc(val(result, "reference"))
        if group is None:
            continue
        lines.append(("", False, 9))
        lines.append((val(group, "extension/valueCodeableConcept/text") or val(group, "category/text")
                      or "Laboruntersuchungen", True, 9))
        lines.append(("%-34s %-12s %-14s %-16s %s" % ("Analyse", "Ergebnis", "Einheit", "Referenzbereich", ""), True, 9))
        for member in group.findall(F + "hasMember"):
            o = resolve_doc(val(member, "reference"))
            if o is not None:
                c = result_cells(o)
                lines.append(("%-34s %-12s %-14s %-16s %s" % (c[0][:34], c[1][:12], c[2][:14], c[3][:16], c[4]), False, 9))
    lines.append(("", False, 9))
    lines.append(("Untersuchungsmaterial", True, 9))
    for ref in report.findall(F + "specimen"):
        s = resolve_doc(val(ref, "reference"))
        if s is not None:
            lines.append(("%s, entnommen %s, Eingang %s" % (val(s, "type/text") or val(s, "type/coding/display"),
                                                             date_time(val(s, "collection/collectedDateTime")),
                                                             date_time(val(s, "receivedTime"))), False, 9))
    conclusion = val(report, "conclusion")
    if conclusion:
        lines.append(("", False, 9))
        lines.append(("Befundbericht", True, 9))
        for paragraph in conclusion.split("\n"):
            while paragraph:
                cut = len(paragraph) if len(paragraph) <= 90 else (paragraph.rfind(" ", 0, 90) if paragraph.rfind(" ", 0, 90) > 0 else 90)
                lines.append((paragraph[:cut].strip(), False, 9))
                paragraph = paragraph[cut:].strip()
    return lines


def set_pdf(bundle, title):
    report = first(bundle, "DiagnosticReport")
    form = report.find(F + "presentedForm")
    form.find(F + "data").set("value", base64.b64encode(make_pdf(title, pdf_lines(bundle))).decode("ascii"))
    form.find(F + "title").set("value", title)


def write(bundle, path, comment):
    xml = ET.tostring(bundle, encoding="unicode")
    # narrative: XHTML in its default namespace (ElementTree writes a prefix)
    xml = xml.replace(' xmlns:xhtml="http://www.w3.org/1999/xhtml"', "")
    xml = xml.replace("<xhtml:div", '<div xmlns="http://www.w3.org/1999/xhtml"', ).replace("<xhtml:", "<").replace("</xhtml:", "</")
    with open(path, "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<!--\n%s\n-->\n%s\n' % (comment, xml))
    print("wrote", path)


# ---------------------------------------------------------------------------------------------------- full


def full(source, folder):
    bundle = ET.parse(source).getroot()
    for el in bundle.iter():
        if el.get("value") == "A123456789":
            el.set("value", TEST_KVNR)
    set_pdf(bundle, "Laborbefund Günther Hansen 16.11.2026")
    write(bundle, folder + "/laborbefund-full.xml",
          "  MIO Laborbefund, complete example. Source: official example Bundle-ex1-1 of the gematik IG MIO Laborbefund 1.0.0\n"
          "  (https://gemspec.gematik.de/ig/fhir/mio-lab/1.0.0/de/Bundle-Bundle-ex1-1.html, examples.xml.zip).\n"
          "  Changed: KVNR A123456789 -> X110485291 (test insured person); DiagnosticReport.presentedForm carries a real PDF\n"
          "  (tools/build_examples.py) instead of the placeholder \"test\". Narratives as in the IG example.")


# ---------------------------------------------------------------------------------------------------- small examples


def E(tag, value=None, **attrs):
    el = ET.Element(F + tag, attrs)
    if value is not None:
        el.set("value", value)
    return el


def sub(parent, tag, value=None, **attrs):
    el = E(tag, value, **attrs)
    parent.append(el)
    return el


def coding(parent, system, code, display, version=None):
    c = sub(parent, "coding")
    sub(c, "system", system)
    if version:
        sub(c, "version", version)
    sub(c, "code", code)
    if display:
        sub(c, "display", display)
    return c


def kvid_ref(parent, tag, ref):
    s = sub(parent, tag)
    sub(s, "reference", ref)
    i = sub(s, "identifier")
    coding(sub(i, "type"), "http://fhir.de/CodeSystem/identifier-type-de-basis", "KVZ10", "Krankenversichertennummer")
    sub(i, "system", "http://fhir.de/sid/gkv/kvid-10")
    sub(i, "value", TEST_KVNR)


def ref(parent, tag, reference):
    s = sub(parent, tag)
    sub(s, "reference", reference)
    return s


def profile(res, name, ti=False):
    m = sub(res, "meta")
    sub(m, "profile", ("https://gematik.de/fhir/ti/StructureDefinition/" if ti else
                       "https://gematik.de/fhir/mio-lab/StructureDefinition/") + name)


def quantity(parent, tag, value, unit, comparator=None):
    q = sub(parent, tag)
    sub(q, "value", value)
    if comparator:
        sub(q, "comparator", comparator)
    sub(q, "unit", unit)
    sub(q, "system", "http://unitsofmeasure.org")
    sub(q, "code", unit)
    return q


class Doc:
    def __init__(self, ts):
        self.ts = ts
        self.bundle = E("Bundle")
        self.ids = {}

    def url(self, name):
        if name not in self.ids:
            self.ids[name] = str(uuid.uuid5(uuid.NAMESPACE_URL, "epa4all/mio-laborbefund/" + self.ts + "/" + name))
        return "urn:uuid:" + self.ids[name]

    def entry(self, name, typ):
        e = sub(self.bundle, "entry")
        sub(e, "fullUrl", self.url(name))
        r = sub(sub(e, "resource"), typ)
        sub(r, "id", self.ids[name])
        return r


def small(folder, file_name, ts, order, conclusion, status, groups, specimens, comment, patient_name, request_reason):
    d = Doc(ts)
    b = d.bundle
    sub(b, "id", d.url("bundle")[9:])
    profile(b, "mio-lab-bundle")
    i = sub(b, "identifier")
    sub(i, "system", "urn:ietf:rfc:3986")
    sub(i, "value", d.url("bundleIdentifier"))
    sub(b, "type", "document")
    sub(b, "timestamp", ts)
    report_id = d.url("report")

    def ri(parent):
        i = sub(parent, "identifier")
        coding(sub(i, "type"), "http://terminology.hl7.org/CodeSystem/v2-0203", "RI", "Resource Identifier", "5.0.0")
        sub(i, "system", "urn:ietf:rfc:3986")
        sub(i, "value", report_id)

    c = d.entry("composition", "Composition")
    profile(c, "mio-lab-composition")
    x = sub(c, "extension", url="http://hl7.org/fhir/5.0/StructureDefinition/extension-Composition.version")
    sub(x, "valueString", "1")
    x = sub(c, "extension", url="http://hl7.eu/fhir/StructureDefinition/composition-basedOn-order-or-requisition")
    ref(x, "valueReference", d.url("serviceRequest"))
    x = sub(c, "extension", url="http://hl7.eu/fhir/StructureDefinition/information-recipient")
    ref(x, "valueReference", d.url("practitioner"))
    ri(c)
    sub(c, "status", "final")
    t = sub(c, "type")
    coding(t, "http://snomed.info/sct", "4241000179101", "Laboratory report (record artifact)", "http://snomed.info/sct/11000274103/version/20261115")
    coding(t, "http://loinc.org", "11502-2", "Laborbericht", "2.83")
    kvid_ref(c, "subject", d.url("patient"))
    sub(c, "date", ts)
    ref(c, "author", d.url("practitionerRole"))
    sub(c, "title", "Laboratory Report")
    a = sub(c, "attester")
    sub(a, "mode", "legal")
    sub(a, "time", ts)
    ref(a, "party", d.url("practitionerRole"))
    s = sub(c, "section")
    sub(s, "title", "Laborgesamtbefund")
    coding(sub(s, "code"), "http://loinc.org", "11502-2", "Laborbericht", "2.83")
    text = sub(s, "text")
    sub(text, "status", "generated")
    div = ET.SubElement(text, "{http://www.w3.org/1999/xhtml}div")
    div.text = "Laborgesamtbefund %s vom %s" % (patient_name[0] + " " + patient_name[1], date_time(ts)[:10])
    ref(s, "entry", d.url("diagnosticReport"))

    r = d.entry("diagnosticReport", "DiagnosticReport")
    profile(r, "mio-lab-diagnostic-report")
    x = sub(r, "extension", url="http://hl7.org/fhir/5.0/StructureDefinition/extension-DiagnosticReport.composition")
    ref(x, "valueReference", d.url("composition"))
    ri(r)
    ref(r, "basedOn", d.url("serviceRequest"))
    sub(r, "status", status)
    coding(sub(r, "code"), "http://loinc.org", "11502-2", "Laborbericht", "2.83")
    kvid_ref(r, "subject", d.url("patient"))
    sub(r, "issued", ts)
    ref(r, "performer", d.url("practitionerRole"))
    for sp in specimens:
        ref(r, "specimen", d.url(sp["name"]))
    for n, g in enumerate(groups):
        res = sub(r, "result")
        x = sub(res, "extension", url="https://gematik.de/fhir/ti/StructureDefinition/sorting-number-extension")
        sub(x, "valuePositiveInt", str(n + 1))
        sub(res, "reference", d.url(g["name"]))
    if conclusion:
        sub(r, "conclusion", conclusion)
    pf = sub(r, "presentedForm")
    sub(pf, "contentType", "application/pdf")
    sub(pf, "data", "")
    sub(pf, "title", "")
    sub(pf, "creation", ts)

    p = d.entry("patient", "Patient")
    profile(p, "ti-patient", True)
    i = sub(p, "identifier")
    coding(sub(i, "type"), "http://fhir.de/CodeSystem/identifier-type-de-basis", "KVZ10", "Krankenversichertennummer")
    sub(i, "system", "http://fhir.de/sid/gkv/kvid-10")
    sub(i, "value", TEST_KVNR)
    n = sub(p, "name")
    sub(n, "use", "official")
    sub(n, "text", patient_name[0] + " " + patient_name[1])
    sub(n, "family", patient_name[1])
    sub(n, "given", patient_name[0])
    sub(p, "gender", "female")
    sub(p, "birthDate", "1987-11-23")

    sr = d.entry("serviceRequest", "ServiceRequest")
    profile(sr, "mio-lab-service-request")
    i = sub(sr, "identifier")
    coding(sub(i, "type"), "https://gematik.de/fhir/terminology/CodeSystem/laboratory-identificator", "AE",
           "Auftragsnummer des Einsenders", "1.1.0")
    sub(i, "value", order)
    sub(sr, "status", "completed")
    sub(sr, "intent", "order")
    sub(sr, "priority", "routine")
    coding(sub(sr, "code"), "http://snomed.info/sct", "721965002", "Laboratory order", "http://snomed.info/sct/11000274103/version/20261115")
    kvid_ref(sr, "subject", d.url("patient"))
    sub(sr, "authoredOn", ts[:10])
    ref(sr, "requester", d.url("practitioner"))
    rc = sub(sr, "reasonCode")
    x = sub(rc, "extension", url="https://gematik.de/fhir/ti/StructureDefinition/reason-type-laboratory-extension")
    sub(x, "valueString", "Anlass")
    sub(rc, "text", request_reason)

    pr = d.entry("practitionerRole", "PractitionerRole")
    profile(pr, "ti-practitioner-role", True)
    ref(pr, "practitioner", d.url("practitioner"))
    ref(pr, "organization", d.url("organization"))

    pt = d.entry("practitioner", "Practitioner")
    profile(pt, "ti-practitioner", True)
    i = sub(pt, "identifier")
    coding(sub(i, "type"), "http://terminology.hl7.org/CodeSystem/v2-0203", "PRN", "Provider number", "5.0.0")
    sub(i, "system", "https://gematik.de/fhir/sid/telematik-id")
    sub(i, "value", "1-20014600000000000000-TEST")
    n = sub(pt, "name")
    sub(n, "use", "official")
    sub(n, "text", "Dr. med. Hans Topp-Glücklich")
    sub(n, "family", "Topp-Glücklich")
    sub(n, "given", "Hans")
    pre = sub(n, "prefix", "Dr. med.")
    x = sub(pre, "extension", url="http://hl7.org/fhir/StructureDefinition/iso21090-EN-qualifier")
    sub(x, "valueCode", "AC")
    tel = sub(pt, "telecom")
    sub(tel, "system", "phone")
    sub(tel, "value", "06151 1234567")

    o = d.entry("organization", "Organization")
    profile(o, "ti-organization", True)
    i = sub(o, "identifier")
    coding(sub(i, "type"), "http://terminology.hl7.org/CodeSystem/v2-0203", "PRN", None, "5.0.0")
    sub(i, "system", "https://gematik.de/fhir/sid/telematik-id")
    sub(i, "value", "1-2-ARZTPRAXIS-TEST01")
    sub(o, "name", "Praxis Dr. med. Hans Topp-Glücklich")
    tel = sub(o, "telecom")
    sub(tel, "system", "phone")
    sub(tel, "value", "06151 1234567")
    ad = sub(o, "address")
    sub(ad, "type", "both")
    sub(ad, "line", "Musterstr. 1")
    sub(ad, "city", "Darmstadt")
    sub(ad, "postalCode", "64283")
    sub(ad, "country", "DE")

    observations = []
    for g in groups:
        go = d.entry(g["name"], "Observation")
        profile(go, "mio-lab-observation-laboratory-study-group")
        tp = sub(go, "extension", url="https://gematik.de/fhir/ti/StructureDefinition/test-profile-laboratory-extension")
        cc = sub(tp, "valueCodeableConcept")
        coding(cc, "https://gematik.de/fhir/terminology/CodeSystem/laboratory-test-profile", g["code"], g["display"], "1.1.0")
        sub(cc, "text", g["display"])
        sub(go, "status", "final")
        coding(sub(go, "category"), "http://terminology.hl7.org/CodeSystem/observation-category", "laboratory", "Laboratory", "2.0.0")
        cat = sub(go, "category")
        coding(cat, "http://loinc.org", g["studyType"][0], g["studyType"][1], "2.83")
        sub(cat, "text", g["studyType"][1])
        coding(sub(go, "code"), "https://gematik.de/fhir/terminology/CodeSystem/laboratory-study-group",
               "laboruntersuchungsgruppe", "Laboruntersuchungsgruppe", "1.1.0")
        kvid_ref(go, "subject", d.url("patient"))
        eff = sub(go, "effectiveDateTime")
        x = sub(eff, "extension", url="http://hl7.org/fhir/StructureDefinition/data-absent-reason")
        sub(x, "valueCode", "not-permitted")
        ref(go, "performer", d.url("practitionerRole"))
        for k, res in enumerate(g["results"]):
            hm = sub(go, "hasMember")
            x = sub(hm, "extension", url="https://gematik.de/fhir/ti/StructureDefinition/sorting-number-extension")
            sub(x, "valuePositiveInt", str(k + 1))
            sub(hm, "reference", d.url(res["name"]))
            observations.append((g, res))

    for g, res in observations:
        ob = d.entry(res["name"], "Observation")
        profile(ob, "mio-lab-observation-laboratory-study")
        tp = sub(ob, "extension", url="https://gematik.de/fhir/ti/StructureDefinition/test-profile-laboratory-extension")
        cc = sub(tp, "valueCodeableConcept")
        coding(cc, "https://gematik.de/fhir/terminology/CodeSystem/laboratory-test-profile", g["code"], g["display"], "1.1.0")
        sub(cc, "text", g["display"])
        if res.get("alternative"):
            alt = res["alternative"]
            ar = sub(ob, "extension", url="https://gematik.de/fhir/ti/StructureDefinition/alternative-result-laboratory-extension")
            x = sub(ar, "extension", url="code")
            coding(sub(x, "valueCodeableConcept"), "http://loinc.org", alt["code"], alt["display"], "2.83")
            x = sub(ar, "extension", url="value")
            quantity(x, "valueQuantity", alt["value"], alt["unit"])
            x = sub(ar, "extension", url="referenceRange")
            quantity(sub(x, "extension", url="low"), "valueQuantity", alt["low"], alt["unit"])
            quantity(sub(x, "extension", url="high"), "valueQuantity", alt["high"], alt["unit"])
        i = sub(ob, "identifier")
        coding(sub(i, "type"), "http://terminology.hl7.org/CodeSystem/v2-0203", "OBI", "Observation Instance Identifier", "5.0.0")
        sub(i, "value", "%s-%s" % (order, res["code"]))
        sub(ob, "status", res.get("status", "final"))
        coding(sub(ob, "category"), "http://terminology.hl7.org/CodeSystem/observation-category", "laboratory", "Laboratory", "2.0.0")
        cat = sub(ob, "category")
        coding(cat, "http://loinc.org", g["studyType"][0], g["studyType"][1], "2.83")
        sub(cat, "text", g["studyType"][1])
        code = sub(ob, "code")
        coding(code, "http://loinc.org", res["code"], res["display"], "2.83")
        sub(code, "text", res["text"])
        kvid_ref(ob, "subject", d.url("patient"))
        sp = next(s for s in specimens if s["name"] == res["specimen"])
        sub(ob, "effectiveDateTime", sp["collected"])
        sub(ob, "issued", ts)
        ref(ob, "performer", d.url("practitionerRole"))
        if "quantity" in res:
            quantity(ob, "valueQuantity", res["quantity"][0], res["quantity"][1], res.get("comparator"))
        elif "coded" in res:
            cc = sub(ob, "valueCodeableConcept")
            coding(cc, "http://snomed.info/sct", res["coded"][0], res["coded"][1], "http://snomed.info/sct/11000274103/version/20261115")
            sub(cc, "text", res["coded"][2])
        if res.get("interpretation"):
            it = sub(ob, "interpretation")
            coding(it, "http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation", res["interpretation"][0],
                   res["interpretation"][1], "4.0.0")
            sub(it, "text", res["interpretation"][2])
        if res.get("note"):
            sub(sub(ob, "note"), "text", res["note"])
        ref(ob, "specimen", d.url(res["specimen"]))
        if res.get("range"):
            rr = sub(ob, "referenceRange")
            if res["range"][0]:
                quantity(rr, "low", res["range"][0], res["quantity"][1])
            if res["range"][1]:
                quantity(rr, "high", res["range"][1], res["quantity"][1])
            coding(sub(rr, "type"), "http://terminology.hl7.org/CodeSystem/referencerange-meaning", "normal", "Normal Range")
        elif res.get("rangeText"):
            rr = sub(ob, "referenceRange")
            coding(sub(rr, "type"), "http://terminology.hl7.org/CodeSystem/referencerange-meaning", "normal", "Normal Range")
            sub(rr, "text", res["rangeText"])

    for sp in specimens:
        s = d.entry(sp["name"], "Specimen")
        profile(s, "mio-lab-specimen")
        sub(sub(s, "identifier"), "value", sp["identifier"])
        sub(s, "status", "available")
        t = sub(s, "type")
        coding(t, "http://snomed.info/sct", sp["type"][0], sp["type"][1], "http://snomed.info/sct/11000274103/version/20261115")
        sub(t, "text", sp["type"][2])
        kvid_ref(s, "subject", d.url("patient"))
        sub(s, "receivedTime", sp["received"])
        sub(sub(s, "collection"), "collectedDateTime", sp["collected"])

    pv = d.entry("provenance", "Provenance")
    profile(pv, "mio-lab-provenance")
    for _, res in observations:
        ref(pv, "target", d.url(res["name"]))
    sub(pv, "occurredDateTime", ts)
    sub(pv, "recorded", ts)
    coding(sub(pv, "activity"), "http://terminology.hl7.org/CodeSystem/v3-ParticipationType", "VRF", "verifier", "7.0.0")
    ref(sub(pv, "agent"), "who", d.url("practitioner"))

    set_pdf(b, "Laborbefund %s %s %s" % (patient_name[0], patient_name[1], date_time(ts)[:10]))
    write(b, folder + "/" + file_name, comment)


def minimal(folder):
    ts = "2026-12-03T10:42:00+01:00"
    small(folder, "laborbefund-minimal.xml", ts, "20261203-0815",
          "HbA1c im Zielbereich, Nüchternglucose leicht erhöht. Kontrolle in 3 Monaten.", "final",
          [{"name": "groupDiabetes", "code": "diabdiag", "display": "Diabetesdiagnostik", "studyType": ("18719-5", "Klinische Chemie"),
            "results": [
                {"name": "glucose", "code": "14749-6", "display": "Glucose [Mol/Volumen] in Serum oder Plasma", "text": "Glucose (nüchtern)",
                 "quantity": ("6.4", "mmol/L"), "range": ("3.9", "5.6"), "interpretation": ("H", "High", "Erhöht"),
                 "specimen": "serum",
                 "alternative": {"code": "2345-7", "display": "Glucose [Masse/Volumen] in Serum oder Plasma", "value": "115",
                                 "unit": "mg/dL", "low": "70", "high": "100"}},
                {"name": "hba1c", "code": "4548-4", "display": "Hämoglobin A1c/Hämoglobin.gesamt in Blut", "text": "Hämoglobin A1c (HbA1c)",
                 "quantity": ("48", "mmol/mol{hb}"), "range": ("20", "53"), "interpretation": ("N", "Normal", "Normal"),
                 "specimen": "edta"},
            ]}],
          [{"name": "serum", "identifier": "20261203-0815-1", "type": ("122590004", "Serum specimen from patient", "Serum/Plasma"),
            "collected": "2026-12-03T08:15:00+01:00", "received": "2026-12-03T08:20:00+01:00"},
           {"name": "edta", "identifier": "20261203-0815-2", "type": ("445295009", "Blood specimen with EDTA", "EDTA-Blut"),
            "collected": "2026-12-03T08:15:00+01:00", "received": "2026-12-03T08:20:00+01:00"}],
          "  MIO Laborbefund, minimal example: practice laboratory (Praxislabor) of a general practice, diabetes control.\n"
          "  One group (Diabetesdiagnostik), glucose with the alternative result in mg/dL (LOINC pair of the catalog of\n"
          "  prioritized analyses) and HbA1c, two specimens. Built by tools/build_examples.py, fictitious persons.",
          ("Erika", "Musterfrau-Test"), "Diabetes mellitus Typ 2, Verlaufskontrolle")


def urine(folder):
    ts = "2026-12-04T11:05:00+01:00"
    sp = "urine"
    small(folder, "laborbefund-urine.xml", ts, "20261204-0930", None, "preliminary",
          [{"name": "groupUrine", "code": "uridiag", "display": "Urindiagnostik", "studyType": ("18729-4", "Urindiagnostik"),
            "results": [
                {"name": "ph", "code": "50560-2", "display": "pH von Urin mittels automatisiertem Teststreifen", "text": "pH",
                 "quantity": ("6", "[pH]"), "range": ("5", "7"), "interpretation": ("N", "Normal", "Normal"), "specimen": sp},
                {"name": "leukocyteEsterase", "code": "60026-2",
                 "display": "Leukozytenesterase [Nachweis] in Urin mittels automatisiertem Teststreifen", "text": "Leukozyten (Teststreifen)",
                 "coded": ("10828004", "Positive", "Positiv"), "interpretation": ("A", "Abnormal", "Auffällig"),
                 "rangeText": "negativ", "specimen": sp},
                {"name": "nitrite", "code": "50558-6", "display": "Nitrit [Nachweis] in Urin mittels automatisiertem Teststreifen",
                 "text": "Nitrit", "coded": ("260385009", "Negative", "Negativ"), "interpretation": ("N", "Normal", "Normal"),
                 "rangeText": "negativ", "specimen": sp},
                {"name": "leukocytes", "code": "58805-3", "display": "Leukozyten [#/Volumen] in Urin mittels automatisiertem Teststreifen",
                 "text": "Leukozyten", "quantity": ("75", "/uL"), "range": (None, "25"), "interpretation": ("H", "High", "Erhöht"),
                 "specimen": sp, "note": "Teststreifen; Sediment folgt."},
                {"name": "glucoseUrine", "code": "59156-0", "display": "Glucose [Mol/Volumen] in Urin mittels automatisiertem Teststreifen",
                 "text": "Glucose", "quantity": ("2.8", "mmol/L"), "comparator": "<", "range": (None, "2.8"),
                 "interpretation": ("N", "Normal", "Normal"), "specimen": sp, "status": "preliminary"},
            ]}],
          [{"name": sp, "identifier": "20261204-0930-1", "type": ("122575003", "Urine specimen from patient", "Mittelstrahlurin"),
            "collected": "2026-12-04T09:30:00+01:00", "received": "2026-12-04T09:35:00+01:00"}],
          "  MIO Laborbefund, urine test strip of a practice laboratory (Praxislabor): preliminary report (DiagnosticReport.status\n"
          "  preliminary) with qualitative results (valueCodeableConcept, SNOMED CT from value set laboratory-study-value),\n"
          "  a comparator (\"<\"), an upper limit only, a note and no conclusion. Built by tools/build_examples.py, fictitious persons.",
          ("Erika", "Musterfrau-Test"), "Dysurie")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    full(sys.argv[1], sys.argv[2])
    minimal(sys.argv[2])
    urine(sys.argv[2])
