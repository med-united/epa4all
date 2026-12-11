#!/usr/bin/env python3
"""
Generates the field definitions (model/terminology.json) and the create template (templates/dmp-brk.xml) of
medunited.mio.dmpbrk from the XML schemas of the KBV interface package eDMP Brustkrebs:

  https://update.kbv.de/ita-update/Medizinische-Dokumentationen/Brustkrebs/Schnittstelle_Brustkrebs_V4.25.zip

  python3 -I tools/generate_terminology.py <unzipped>/Schema src/main/ui5/medunited/mio/dmpbrk

Unlike the other eDMP, Brustkrebs has two schemas with different paragraphs: the Erstdokumentation
(DMP_Brustkrebs_ED.xsd, document type DMP_BRK_EE, parameters Parameter_EBK.xsd) and the Folgedokumentation
(DMP_Brustkrebs_FD.xsd, DMP_BRK_EF, Parameter_FBK.xsd); both share the result texts (Ergebnistexte_EFBK.xsd) and the
units (DMP_Brustkrebs_ED_SSUS.xsd / _FD_SSUS.xsd). The template holds the paragraphs of both kinds; a paragraph or
parameter carries "documentKinds" (EE, EF) when it belongs to one kind only. Which result texts belong to which
parameter, single or multiple choice, required fields, ranges and optional paragraphs are not in the schema: they are
taken from the KBV Schnittstellenbeschreibung (KBV_ITA_VGEX_Schnittstelle_eDMP_Brustkrebs.pdf, V4.25) and the
plausibility rules (EXT_ITA_VGEX_Plausi_ED_DMP_Brustkrebs.pdf, EXT_ITA_VGEX_Plausi_BK_Folgedoku.pdf, version 8.0)
and written down in FIELDS below. Every name and value of FIELDS is checked against the schema of its kind; the
script fails if one is unknown.
"""
import json
import os
import sys
import xml.etree.ElementTree as ET
from xml.sax.saxutils import quoteattr

# ---------------------------------------------------------------- indication specific ----
SOURCE = "KBV Schnittstelle eDMP Brustkrebs V4.25 (Schnittstelle_Brustkrebs_V4.25.zip)"
# per document kind: main schema (paragraph captions, document type), parameter schema, SSUS schema (units)
SCHEMAS = {
    "EE": ("DMP_Brustkrebs_ED.xsd", "Parameter_EBK.xsd", "DMP_Brustkrebs_ED_SSUS.xsd"),
    "EF": ("DMP_Brustkrebs_FD.xsd", "Parameter_FBK.xsd", "DMP_Brustkrebs_FD_SSUS.xsd"),
}
RESULT_XSD = "Ergebnistexte_EFBK.xsd"
TEMPLATE = "templates/dmp-brk.xml"
# document_type_cd: code → DN (fixed in the schemas) and kind; the first one is the default of the create mode
DOCUMENT_TYPES = [
    ("DMP_BRK_EE", "Erst-Dokumentation Brustkrebs", "EE"),
    ("DMP_BRK_EF", "Folge-Dokumentation Brustkrebs", "EF"),
]
# software SSU: name and version of the schema (fixed values of DMP_Brustkrebs_software_ssu.xsd)
XSD_SOFTWARE = ("XSD_BK", "4.25")
# placeholder KBV-Prüfnummer (epa4all is not certified) matching kbv-software-pruefnummer-typ of the indication: the
# second part is the DMP area (Brustkrebs: 101)
PRUEFNUMMER = "X/101/0001/00/000"
# DMP_Kennzeichnung (1.2.276.0.76.5.223) default = documentEntry.eventCodeList of ig-dmp_brk_V_4.json
DMP_INDICATOR = "02"

EE, EF = ["EE"], ["EF"]


def text(parameter, values, multiple=False, required=True, kinds=None):
    return dict(parameter=parameter, kind="text", values=values, multiple=multiple, required=required, documentKinds=kinds)


def value(parameter, units, required=True, kinds=None, values=None):
    return dict(parameter=parameter, kind="value", units=units, required=required, documentKinds=kinds, values=values)


def unit(name, decimals, minimum, maximum, pad=None):
    u = dict(unit=name, decimals=decimals, min=minimum, max=maximum)
    if pad:
        u["pad"] = pad
    return u


def date(parameter, required=False, kinds=None):
    return dict(parameter=parameter, kind="date", required=required, documentKinds=kinds)


def date_text(parameter, values, multiple=False, required=True, kinds=None):
    """date (Zeitpunkt_dttm) and/or result texts, e.g. "TT.MM.JJJJ / Nein" of the Folgedokumentation"""
    return dict(parameter=parameter, kind="dateText", values=values, multiple=multiple, required=required, documentKinds=kinds)


def paragraph(caption, parameter_types, fields, kinds=None, optional=False):
    """parameter_types: kind → simpleType of the kind's parameter schema; optional: an empty paragraph is left out
    (its fields are conditional on the reason of enrolment), otherwise one entry is required"""
    return dict(caption=caption, parameterTypes=parameter_types, fields=fields, documentKinds=kinds, optional=optional)


# Paragraphs in template order: the order of each kind is the order of its KBV example. Ergebnistexte: simpleType of
# Ergebnistexte_EFBK.xsd. required: "Pflichtfeld" of the plausibility rules; conditional fields ("bedingtes
# Pflichtfeld", depending on the reason of enrolment or other answers) are optional here, the KBV Prüfmodul checks them.
FIELDS = [
    # ED fields 10-13: at least one date (the paragraph must not be empty)
    paragraph("Einschreibung", {"EE": "Einschreibung"}, [
        date("Primärtumor Datum der histologischen Sicherung"),
        date("Kontralateraler Brustkrebs Datum der histologischen Sicherung"),
        date("Lokoregionäres Rezidiv Datum der histologischen Sicherung"),
        date("Fernmetastasen Datum der diagnostischen Sicherung von Fernmetastasen"),
    ], kinds=EE),
    paragraph("Einschreibung erfolgte wegen", {"EF": "Einschreibungerfolgtwegen"}, [
        text("Einschreibung erfolgte wegen", "Einschreibungerfolgtwegen_Ergebnistexte"),
    ], kinds=EF),
    paragraph("Anamnese und Behandlungsstatus des Primärtumors/kontralateralen Brustkrebses",
              {"EE": "AnamneseundBehandlungsstatusdesPrimärtumorskontralateralenBrustkrebses"}, [
        text("Operative Therapie", "OperativeTherapie", multiple=True, required=False),
    ], kinds=EE, optional=True),
    paragraph("Aktueller Befundstatus des Primärtumors/kontralateralen Brustkrebses",
              {"EE": "AktuellerBefundstatusdesPrimärtumorskontralateralenBrustkrebses"}, [
        text("TNM-Klassifizierung", "TNM-Klassifizierung", required=False),
        text("T", "T", required=False),
        text("N", "N", required=False),
        text("M", "M", required=False),
        text("Hormonrezeptorstatus Östrogen und/oder Progesteron (gemäß Immunreaktiver Score [IRS])",
             "HormonrezeptorstatusÖstrogenundoderProgesterongemäßImmunreaktiverScoreIRS", required=False),
    ], kinds=EE, optional=True),
    paragraph("Behandlung des Primärtumors/kontralateralen Brustkrebses",
              {"EE": "BehandlungdesPrimärtumorskontralateralenBrustkrebses"}, [
        text("Aktuelle adjuvante endokrine Therapie", "AktuelleadjuvanteendokrineTherapie", multiple=True, required=False),
        text("Nebenwirkungen der aktuellen adjuvanten endokrinen Therapie", "NebenwirkungenderaktuellenadjuvantenendokrinenTherapie",
             required=False),
        text("Fortführung der adjuvanten endokrinen Therapie", "FortführungderadjuvantenendokrinenTherapie", required=False),
        text("Bei Patientinnen unter adjuvanter Therapie mit Aromataseinhibitoren, sofern die Absicht für eine spezifische "
             "medikamentöse Therapie einer Osteoporose besteht: DXA-Befund",
             "BeiPatientinnenunteradjuvanterTherapiemitAromataseinhibitorensoferndieAbsichtfüreinespezifischemedikamentöseTherapieeinerOsteoporosebestehtDXA-Befund",
             required=False),
    ], kinds=EE, optional=True),
    paragraph("Behandlungsstatus nach operativer Therapie des Primärtumors/kontralateralen Brustkrebses (adjuvante Therapie)",
              {"EF": "BehandlungsstatusnachoperativerTherapie"}, [
        text("Aktuelle adjuvante endokrine Therapie", "AktuelleadjuvanteendokrineTherapie", multiple=True, required=False),
        text("Nebenwirkungen der aktuellen adjuvanten endokrinen Therapie", "NebenwirkungenderaktuellenadjuvantenendokrinenTherapie",
             required=False),
        text("Fortführung der adjuvanten endokrinen Therapie seit der letzten Dokumentation",
             "FortführungderadjuvantenendokrinenTherapie", required=False),
        text("Bei Patientinnen unter adjuvanter Therapie mit Aromataseinhibitoren, sofern die Absicht für eine spezifische "
             "medikamentöse Therapie einer Osteoporose besteht: DXA-Befund",
             "BeiPatientinnenunteradjuvanterTherapiemitAromataseinhibitorensoferndieAbsichtfüreinespezifischemedikamentöseTherapieeinerOsteoporosebestehtDXA-Befund",
             required=False),
    ], kinds=EF, optional=True),
    paragraph("Seit der letzten Dokumentation neu aufgetretene Ereignisse", {"EF": "NeuaufgetreteneEreignisse"}, [
        date_text("Lokoregionäres Rezidiv (Datum der histologischen Sicherung)", "LokoregionäresRezidivDatumderhistologischenSicherung"),
        date_text("Kontralateraler Brustkrebs (Datum der histologischen Sicherung)",
                  "KontralateralerBrustkrebsDatumderhistologischenSicherung"),
        date_text("Lokalisation von Fernmetastasen (Datum der diagnostischen Sicherung)",
                  "LokalisationvonFernmetastasenDatumderdiagnostischenSicherung", multiple=True),
        text("Bioptische Sicherung der viszeralen Metastasen", "BioptischeSicherungderviszeralenMetastasen", required=False),
        text("Symptomatisches Lymphödem", "SymptomatischesLymphödem"),
    ], kinds=EF),
    paragraph("Befunde und Therapie von Fernmetastasen", {"EE": "BefundeundTherapienvonFernmetastasen"}, [
        text("Lokalisation von Fernmetastasen", "LokalisationvonFernmetastasen", multiple=True, required=False),
        text("Therapie bei Knochenmetastasen (Bisphosphonate)", "TherapiebeiKnochenmetastasenBisphosphonate", multiple=True,
             required=False),
        text("Therapie bei Knochenmetastasen (Denosumab)", "TherapiebeiKnochenmetastasenDenosumab", multiple=True, required=False),
    ], kinds=EE, optional=True),
    paragraph("Behandlung bei fortgeschrittener Erkrankung (lokoregionäres Rezidiv/Fernmetastasen)",
              {"EF": "BehandlungbeifortgeschrittenerErkrankung"}, [
        text("Therapie bei Knochenmetastasen (Bisphosphonate)", "TherapiebeiKnochenmetastasenBisphosphonate", multiple=True,
             required=False),
        text("Therapie bei Knochenmetastasen (Denosumab)", "TherapiebeiKnochenmetastasenDenosumab", multiple=True, required=False),
    ], kinds=EF, optional=True),
    paragraph("Sonstige Befunde", {"EE": "SonstigeBefunde", "EF": "SonstigeBefunde"}, [
        text("Symptomatisches Lymphödem", "SymptomatischesLymphödem", kinds=EE),
        text("Empfehlung zu regelmäßigem körperlichen Training abgegeben", "EmpfehlungzuregelmäßigemkörperlichenTrainingabgegeben"),
        text("Z. n. besonders kardiotoxischer Tumortherapie", "Z.n.besonderskardiotoxischerTumortherapie", multiple=True),
        value("Körpergröße", [unit("m", 2, 0, 2.5)]),
        value("Körpergewicht", [unit("kg", 0, 0, 300, pad=3)]),
    ]),
    paragraph("Behandlungsplanung", {"EE": "Behandlungsplanung", "EF": "Behandlungsplanung"}, [
        text("Dokumentationsintervall", "Dokumentationsintervall"),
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
results = enumerations(os.path.join(schema, RESULT_XSD))
kinds = {}
for kind, (main_xsd, parameter_xsd, ssus_xsd) in SCHEMAS.items():
    main_root = ET.parse(os.path.join(schema, main_xsd)).getroot()
    ssus = ET.parse(os.path.join(schema, ssus_xsd)).getroot()
    kinds[kind] = dict(
        xsd=main_xsd,
        captions=enumerations(os.path.join(schema, main_xsd))["paragraph-caption-v-typ"],
        codes=[e.get("value") for e in main_root.iter(XS + "enumeration")],
        parameters=enumerations(os.path.join(schema, parameter_xsd)),
        parameterXsd=parameter_xsd,
        units=[e.get("value") for a in ssus.iter(XS + "attribute") if a.get("name") == "U" for e in a.iter(XS + "enumeration")])
for code, _, kind in DOCUMENT_TYPES:
    if code not in kinds[kind]["codes"]:
        fail("document type " + code + " not in " + kinds[kind]["xsd"])

paragraphs = []
for p in FIELDS:
    p_kinds = p["documentKinds"] or list(SCHEMAS)
    for kind in p_kinds:
        if p["caption"] not in kinds[kind]["captions"]:
            fail("paragraph " + p["caption"] + " not in " + kinds[kind]["xsd"])
    out = []
    for field in p["fields"]:
        f = {k: v for k, v in field.items() if v is not None}
        for kind in f.get("documentKinds") or p_kinds:
            parameter_type = p["parameterTypes"][kind]
            if f["parameter"] not in kinds[kind]["parameters"][parameter_type]:
                fail("parameter " + f["parameter"] + " not in " + parameter_type + " of " + kinds[kind]["parameterXsd"])
            for u in f.get("units", []):
                if u["unit"] not in kinds[kind]["units"]:
                    fail("unit " + u["unit"] + " not in the SSUS schema of " + kind)
        if "values" in f:
            if f["values"] not in results:
                fail("result texts " + f["values"] + " not in " + RESULT_XSD)
            f["values"] = results[f["values"]]
        if not f.get("multiple"):
            f.pop("multiple", None)
        out.append(f)
    entry = dict(caption=p["caption"], parameters=out)
    if p["documentKinds"]:
        entry["documentKinds"] = p["documentKinds"]
    if p["optional"]:
        entry["optional"] = True
    paragraphs.append(entry)
for kind in SCHEMAS:
    listed = [p["caption"] for p in paragraphs if not p.get("documentKinds") or kind in p["documentKinds"]]
    missing = [c for c in kinds[kind]["captions"] if c not in listed]
    if missing:
        fail("FIELDS must list every paragraph of " + kinds[kind]["xsd"] + ": " + ", ".join(missing))

terminology = dict(
    source=SOURCE,
    documentTypes=[dict(code=c, display=d, kind=k) for c, d, k in DOCUMENT_TYPES],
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
    elif f["kind"] == "dateText":
        # schema order of a Beobachtung: Parameter, Ergebnistext*, Zeitpunkt_dttm?, Ergebniswert*
        lines += [t + "\t<sciphox:Ergebnistext V=\"\"/>", t + "\t<sciphox:Zeitpunkt_dttm V=\"\"/>"]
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

code, display, _ = DOCUMENT_TYPES[0]
template = """<?xml version="1.0" encoding="UTF-8"?>
<!--
  Create template of medunited.mio.dmpbrk (generated by tools/generate_terminology.py from %(source)s).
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
