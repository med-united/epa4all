#!/usr/bin/env python3
"""
Generates the field definitions (model/terminology.json) and the create template (templates/dmp-copd.xml) of
medunited.mio.dmpcopd from the XML schemas of the KBV interface package eDMP COPD:

  https://update.kbv.de/ita-update/Medizinische-Dokumentationen/COPD/Schnittstelle_COPD_V4.07.zip

  python3 -I tools/generate_terminology.py <unzipped>/Schema src/main/ui5/medunited/mio/dmpcopd

The schemas give the paragraph captions (DMP_COPD.xsd), the document type codes, the parameter names per paragraph
(ParameterCOPD.xsd), the allowed result texts (ErgebnistexteCOPD.xsd) and the units (DMP_COPD_SSUS.xsd). Which result
texts and units belong to which parameter, single or multiple choice, EE/EV and required fields are not in the
schema: they are taken from the KBV Schnittstellenbeschreibung (KBV_ITA_VGEX_Schnittstelle_eDMP_COPD.pdf, V4.07) and
the plausibility rules (EXT_ITA_VGEX_Plausi_eDMP_COPD.pdf V3.1, EXT_ITA_VGEX_Plausi_eDMP_Uebergreifend.pdf for the
fields of the indication-spanning part) and written down in FIELDS below. Every name and value of FIELDS is checked
against the schema; the script fails if one is unknown.

Copied from mio-dmp-dm2/tools/generate_terminology.py; only the block "indication specific" (and with it the
KBV-Prüfnummer placeholder PRUEFNUMMER of the template) differs.
"""
import json
import os
import sys
import xml.etree.ElementTree as ET
from xml.sax.saxutils import quoteattr

# ---------------------------------------------------------------- indication specific ----
SOURCE = "KBV Schnittstelle eDMP COPD V4.07 (Schnittstelle_COPD_V4.07.zip)"
MAIN_XSD = "DMP_COPD.xsd"
PARAMETER_XSD = "ParameterCOPD.xsd"
RESULT_XSD = "ErgebnistexteCOPD.xsd"
SSUS_XSD = "DMP_COPD_SSUS.xsd"
TEMPLATE = "templates/dmp-copd.xml"
# document_type_cd: code → DN as in the KBV examples; the first one is the default of the create mode
DOCUMENT_TYPES = [
    ("EDMP_COPD_EE", "Erstmalige Dokumentation COPD"),
    ("EDMP_COPD_EV", "Verlaufsdokumentation COPD"),
]
# software SSU: name and version of the schema (fixed values of DMP_COPD_software_ssu.xsd)
XSD_SOFTWARE = ("XSD_ECOPD", "4.07")
# placeholder KBV-Prüfnummer matching kbv-software-pruefnummer-typ of DMP_COPD_software_ssu.xsd ([XYZV]/105/...)
PRUEFNUMMER = "X/105/0001/00/000"
# DMP_Kennzeichnung (1.2.276.0.76.5.223) default = documentEntry.eventCodeList of ig-dmp_copd_V_4.json
DMP_INDICATOR = "06"

EE, EV = ["EE"], ["EV"]


def text(parameter, values, multiple=False, required=True, kinds=None):
    return dict(parameter=parameter, kind="text", values=values, multiple=multiple, required=required, documentKinds=kinds)


def value(parameter, units, required=True, kinds=None, values=None):
    return dict(parameter=parameter, kind="value", units=units, required=required, documentKinds=kinds, values=values)


def unit(name, decimals, minimum, maximum, pad=None):
    u = dict(unit=name, decimals=decimals, min=minimum, max=maximum)
    if pad:
        u["pad"] = pad
    return u


def group(parameter, children, values, required=True, kinds=None):
    return dict(parameter=parameter, kind="group", children=children, values=values, required=required, documentKinds=kinds)


MEDICATION = "KurzwirksameAnticholinergikaundoderBeta2Sympathomimetika"

# (caption, simpleType of ParameterCOPD.xsd, parameters); values: simpleType of ErgebnistexteCOPD.xsd.
# required: "Pflichtfeld" of the plausibility rules; conditional fields ("bedingtes Pflichtfeld" depending on other
# answers, e.g. smoker = yes) are optional here, the KBV Prüfmodul checks them. EE/EV-only fields ("Angabe im Rahmen
# einer Erst-/Folgedokumentation nicht zulässig") carry documentKinds. The paragraph "Relevante Ereignisse" has EV
# fields only and is left out of an EE (Schnittstellenbeschreibung 6.1.6).
FIELDS = [
    ("Administrative Daten", "AdministrativeDaten", [
        text("Einschreibung wegen", "Einschreibungwegen", multiple=True),
    ]),
    ("Anamnese- und Befunddaten", "Anamnese", [
        value("Körpergröße", [unit("m", 2, 0, 2.5)]),
        value("Körpergewicht", [unit("kg", 0, 0, 500, pad=3)]),
        value("Blutdruck systolisch", [unit("mmHg", 0, 50, 300)]),
        value("Blutdruck diastolisch", [unit("mmHg", 0, 30, 180)]),
        text("Raucher", "Raucher"),
        text("Begleiterkrankungen", "Begleiterkrankungen", multiple=True),
        # Plausi COPD no. 1: three digits before and one after the decimal separator, 001,0 – 299,9
        value("Aktueller FEV1-Wert (alle sechs bis zwölf Monate)", [unit("Prozent des Soll-Wertes", 1, 1, 299.9, pad=3)],
              values="AktuellerFEV1Wert"),
        text("Klinische Einschätzung des Osteoporoserisikos durchgeführt", "KlinischeEinschätzungDesOsteoporoserisikosDurchgeführt"),
    ]),
    ("Relevante Ereignisse", "RelevanteEreignisse", [
        value("Häufigkeit von Exazerbationen seit der letzten Dokumentation", [unit("Anzahl", 0, 0, 99)], kinds=EV),
        value("Ungeplante, auch notfallmäßige (ambulant und stationär) ärztliche Behandlung wegen COPD seit der letzten "
              "Dokumentation", [unit("Anzahl", 0, 0, 99)], kinds=EV),
    ]),
    ("Medikamente", "Medikamente", [
        text("Kurz wirksame Beta-2-Sympathomimetika und/oder Anticholinergika", MEDICATION, multiple=True),
        text("Lang wirksame Beta-2-Sympathomimetika", "LangwirksameBeta2Sympathomimetika", multiple=True),
        text("Lang wirksame Anticholinergika", "LangwirksameAnticholinergika", multiple=True),
        text("Inhalationstechnik überprüft", "Inhalationstechniküberprüft"),
        text("Sonstige diagnosespezifische Medikation", "sonstigeDiagnosespezifischeMedikation", multiple=True),
    ]),
    ("Schulung", "Schulung", [
        text("COPD-Schulung empfohlen (bei aktueller Dokumentation)", "COPDSchulungempfohlen"),
        text("Schulung schon vor der Einschreibung in DMP bereits wahrgenommen",
             "SchulungSchonVorDerEinschreibungInDMPbereitsWahrgenommen", kinds=EE),
        text("Empfohlene Schulung wahrgenommen", "EmpfohleneCOPDSchulungwahrgenommen", kinds=EV),
    ]),
    ("Behandlungsplanung", "Behandlungsplanung", [
        text("Vom Patienten gewünschte Informationsangebote der Krankenkasse", "VomPatientgewuenschteInfo", multiple=True,
             required=False),
        text("Dokumentationsintervall", "Dokumentationsintervall"),
        text("Empfehlung zum Tabakverzicht ausgesprochen", "EmpfehlungZumTabakverzichtAusgesprochen", required=False),
        text("Empfehlung zur Teilnahme an Tabakentwöhnungsprogramm ausgesprochen",
             "EmpfehlungZurTeilnahmeAnTabakentwöhnungsprogrammAusgesprochen", required=False),
        text("An einem Tabakentwöhnungsprogramm seit der letzten Empfehlung teilgenommen",
             "AnEinemTabakentwöhnungsprogrammSeitDerLetztenEmpfehlungTeilgenommen", required=False, kinds=EV),
        text("Empfehlung zum körperlichen Training ausgesprochen", "EmpfehlungZumKörperlichenTrainingAusgesprochen"),
    ]),
]
# ----------------------------------------------------------- end of indication specific ----

XS = "{http://www.w3.org/2001/XMLSchema}"


def enumerations(path):
    """simpleType name → enumeration values (in schema order)"""
    result = {}
    for simple in ET.parse(path).getroot().iter(XS + "simpleType"):
        name = simple.get("name")
        values = [e.get("value") for e in simple.iter(XS + "enumeration")]
        if name and values:
            result[name] = values
    return result


def fail(message):
    sys.exit("generate_terminology: " + message)


schema, library = sys.argv[1], sys.argv[2]
main = enumerations(os.path.join(schema, MAIN_XSD))
parameters = enumerations(os.path.join(schema, PARAMETER_XSD))
results = enumerations(os.path.join(schema, RESULT_XSD))
ssus = ET.parse(os.path.join(schema, SSUS_XSD)).getroot()
units = [e.get("value") for a in ssus.iter(XS + "attribute") if a.get("name") == "U" for e in a.iter(XS + "enumeration")]

captions = main["paragraph-caption-v-typ"]
codes = [e.get("value") for e in ET.parse(os.path.join(schema, MAIN_XSD)).getroot().iter(XS + "enumeration")]
for code, _ in DOCUMENT_TYPES:
    if code not in codes:
        fail("document type " + code + " not in " + MAIN_XSD)

paragraphs = []
for caption, parameter_type, fields in FIELDS:
    if caption not in captions:
        fail("paragraph " + caption + " not in " + MAIN_XSD)
    out = []
    for field in fields:
        f = {k: v for k, v in field.items() if v is not None}
        if f["parameter"] not in parameters[parameter_type]:
            fail("parameter " + f["parameter"] + " not in " + parameter_type)
        if "values" in f:
            if f["values"] not in results:
                fail("result texts " + f["values"] + " not in " + RESULT_XSD)
            f["values"] = results[f["values"]]
        for child in f.get("children", []):
            if child not in parameters[parameter_type]:
                fail("parameter " + child + " not in " + parameter_type)
        for u in f.get("units", []):
            if u["unit"] not in units:
                fail("unit " + u["unit"] + " not in " + SSUS_XSD)
        if not f.get("multiple"):
            f.pop("multiple", None)
        out.append(f)
    paragraphs.append(dict(caption=caption, parameters=out))
if len(paragraphs) != len(captions):
    fail("FIELDS must list every paragraph of " + MAIN_XSD)

terminology = dict(
    source=SOURCE,
    documentTypes=[dict(code=c, display=d, kind=c.split("_")[-1]) for c, d in DOCUMENT_TYPES],
    paragraphs=paragraphs)
with open(os.path.join(library, "model/terminology.json"), "w", encoding="utf-8") as f:
    json.dump(terminology, f, ensure_ascii=False, indent="\t")
    f.write("\n")

# ---- create template: the KBV header with placeholders (FhirXml.fill, mio/SPECIFICATION.md 5.7) + every field empty ----


def observation(f, indent):
    t = "\t" * indent
    lines = [t + "<sciphox:Beobachtung>", t + "\t<sciphox:Parameter DN=" + quoteattr(f["parameter"]) + "/>"]
    if f["kind"] == "group":
        lines.append(t + "\t<sciphox:Beobachtungen>")
        for child in f["children"]:
            lines += [t + "\t\t<sciphox:Beobachtung>", t + "\t\t\t<sciphox:Parameter DN=" + quoteattr(child) + "/>",
                      t + "\t\t\t<sciphox:Ergebnistext V=\"\"/>", t + "\t\t</sciphox:Beobachtung>"]
        lines.append(t + "\t</sciphox:Beobachtungen>")
    elif f["kind"] == "value":
        if f.get("values"):
            lines.append(t + "\t<sciphox:Ergebnistext V=\"\"/>")
        lines.append(t + "\t<sciphox:Ergebniswert V=\"\" U=" + quoteattr(f["units"][0]["unit"]) + "/>")
    elif f["kind"] == "date":
        lines.append(t + "\t<sciphox:Zeitpunkt_dttm V=\"\"/>")
    else:
        lines.append(t + "\t<sciphox:Ergebnistext V=\"\"/>")
    lines.append(t + "</sciphox:Beobachtung>")
    return lines


def default(key, fallback):
    return "{{#%s}}{{%s}}{{/%s}}{{^%s}}%s{{/%s}}" % (key, key, key, key, fallback, key)


body = []
for p in paragraphs:
    body += ["\t\t\t<paragraph>", "\t\t\t\t<caption>", "\t\t\t\t\t<caption_cd DN=" + quoteattr(p["caption"]) + "/>",
             "\t\t\t\t</caption>", "\t\t\t\t<content>", "\t\t\t\t\t<local_markup ignore=\"all\" descriptor=\"sciphox\">",
             "\t\t\t\t\t\t<sciphox:sciphox-ssu type=\"observation\" country=\"de\" version=\"v1\">",
             "\t\t\t\t\t\t\t<sciphox:Beobachtungen>"]
    for f in p["parameters"]:
        body += observation(f, 8)
    body += ["\t\t\t\t\t\t\t</sciphox:Beobachtungen>", "\t\t\t\t\t\t</sciphox:sciphox-ssu>", "\t\t\t\t\t</local_markup>",
             "\t\t\t\t</content>", "\t\t\t</paragraph>"]

code, display = DOCUMENT_TYPES[0]
template = """<?xml version="1.0" encoding="UTF-8"?>
<!--
  Create template of medunited.mio.dmpcopd (generated by tools/generate_terminology.py from %(source)s).
  Filled with FhirXml.fill from the create context (patient, coverage, practitioner, organization; FHIR names, mio/SPECIFICATION.md 5.7).
  Empty V/EX attributes are removed before upload (CdaXml.prune); RT of the ids = BSNR (CdaObjectPageController.beforeSave).
  provider/person/id: [0] BSNR, [1] LANR (Zusatzdaten, CdaObjectPageController.getAdditionalData).
-->
<levelone xmlns="urn::hl7-org/cda" xmlns:sciphox="urn::sciphox-org/sciphox">
	<clinical_document_header>
		<id EX="{{uuid:document}}" RT=""/>
		<set_id EX="{{uuid:document}}" RT=""/>
		<version_nbr V="1"/>
		<document_type_cd V=%(code)s S="1.2.276.0.76.5.100" SN="KBV" DN=%(display)s/>
		<service_tmr V="{{today}}"/>
		<origination_dttm V="{{today}}"/>
		<provider>
			<provider.type_cd V="PRF"/>
			<person>
				<id EX="" RT="BSNR"/>
				<id EX="" RT="LANR"/>
				<person_name>
					<nm>
						<GIV V="{{practitioner.name.given}}"/>
						<FAM V="{{practitioner.name.family}}"/>
						<PFX V="{{practitioner.name.prefix}}" QUAL="AC"/>
					</nm>
				</person_name>
				<addr>
					<STR V="{{organization.address.streetName}}"/>
					<HNR V="{{organization.address.houseNumber}}"/>
					<ZIP V="{{organization.address.postalCode}}"/>
					<CTY V="{{organization.address.city}}"/>
				</addr>
				<telecom V="" USE="WP"/>
			</person>
		</provider>
		<patient>
			<patient.type_cd V="PATSBJ"/>
			<person>
				<id EX="" RT=""/>
				<person_name>
					<nm>
						<GIV V="{{patient.name.given}}"/>
						<FAM V="{{patient.name.family}}"/>
						<PFX V="{{patient.name.prefix}}" QUAL="AC"/>
					</nm>
				</person_name>
				<addr>
					<STR V="{{patient.address.streetName}}"/>
					<HNR V="{{patient.address.houseNumber}}"/>
					<ZIP V="{{patient.address.postalCode}}"/>
					<CTY V="{{patient.address.city}}"/>
				</addr>
			</person>
			<birth_dttm V="{{patient.birthDate}}"/>
			<administrative_gender_cd V=""/>
			<local_header ignore="all" descriptor="sciphox">
				<sciphox:sciphox-ssu type="insurance" country="de" version="v3">
					<sciphox:GesetzlicheKrankenversicherung>
						<sciphox:Kostentraegerbezeichnung V="{{coverage.payor.display}}"/>
						<sciphox:Kostentraegerkennung V="{{coverage.payor.identifier.iknr}}"/>
						<sciphox:KostentraegerAbrechnungsbereich V="00" S="2.16.840.1.113883.3.7.1.16"/>
						<sciphox:WOP V="{{coverage.wop}}" S="2.16.840.1.113883.3.7.1.17"/>
						<sciphox:Versichertennummer V="{{patient.identifier.kvid10}}"/>
						<sciphox:Versichertenart V="{{coverage.versichertenart}}" S="2.16.840.1.113883.3.7.1.1"/>
						<sciphox:BesonderePersonengruppe V="%(group)s" S="1.2.276.0.76.5.222"/>
						<sciphox:DMP_Kennzeichnung V="%(indicator)s" S="1.2.276.0.76.5.223"/>
						<sciphox:VersicherungsschutzBeginn V="{{coverage.period.start}}"/>
						<sciphox:VersicherungsschutzEnde V="{{coverage.period.end}}"/>
					</sciphox:GesetzlicheKrankenversicherung>
				</sciphox:sciphox-ssu>
			</local_header>
		</patient>
		<local_header ignore="all" descriptor="sciphox">
			<sciphox:sciphox-ssu type="software" country="de" version="v1">
				<sciphox:Software>
					<!-- epa4all has no KBV-Prüfnummer: placeholder matching the schema pattern (see SPEC.md, Offene Punkte) -->
					<sciphox:id EX=%(pruefnummer)s RT="KBV-Prüfnummer"/>
					<sciphox:SoftwareName V="epa4all"/>
					<sciphox:SoftwareVersion V="1.0"/>
					<sciphox:SoftwareTyp V="PVS"/>
					<sciphox:Kontakt>
						<sciphox:Kontakttyp V="SOFTV" S="1.2.276.0.76.3.1.1.5.2.3" DN="Softwareverantwortlicher"/>
						<organization.nm V="epa4all"/>
						<addr>
							<CTY V="Berlin"/>
						</addr>
						<telecom V="http://github.com/med-united/epa4all" USE="WP"/>
					</sciphox:Kontakt>
					<sciphox:Software>
						<sciphox:SoftwareName V=%(xsdName)s/>
						<sciphox:SoftwareVersion V=%(xsdVersion)s/>
						<sciphox:SoftwareTyp V="XSD"/>
					</sciphox:Software>
				</sciphox:Software>
			</sciphox:sciphox-ssu>
		</local_header>
	</clinical_document_header>
	<body>
		<section>
%(body)s
		</section>
	</body>
</levelone>
""" % dict(source=SOURCE, code=quoteattr(code), display=quoteattr(display), group=default("coverage.besonderePersonengruppe", "00"),
           indicator=default("coverage.dmpKennzeichen", DMP_INDICATOR), xsdName=quoteattr(XSD_SOFTWARE[0]),
           xsdVersion=quoteattr(XSD_SOFTWARE[1]), pruefnummer=quoteattr(PRUEFNUMMER), body="\n".join(body))
with open(os.path.join(library, TEMPLATE), "w", encoding="utf-8") as f:
    f.write(template)
print("terminology.json: %d paragraphs, %d parameters; %s" % (
    len(paragraphs), sum(len(p["parameters"]) for p in paragraphs), TEMPLATE))
