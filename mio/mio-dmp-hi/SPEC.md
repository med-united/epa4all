# Spezifikation UI5-Library `medunited.mio.dmphi` (eDMP Chronische Herzinsuffizienz)

Modul `mio/mio-dmp-hi`, Library `medunited.mio.dmphi`, Descriptor `medunited/mio/dmphi/MioDescriptor`.
Abgeleitet aus der eDMP-Vorlage `mio/mio-dmp-dm2` (dort Kapitel 10); gemeinsamer eDMP-Code liegt in mio-common.

## 1. Fachlicher Gegenstand

Die elektronische DMP-Dokumentation (eDMP) Chronische Herzinsuffizienz nach der **KBV-Schnittstellenbeschreibung
eDMP Chronische Herzinsuffizienz, Version 1.04 vom 14.11.2025** (Paket `Schnittstelle_HI_V1.04.zip`,
https://update.kbv.de/ita-update/Medizinische-Dokumentationen/Herzinsuffizienz/) und der Plausibilitätsrichtlinie
Anlage 14 Herzinsuffizienz Version 2.0 (`EXT_ITA_VGEX_Plausi_eDMP_HI.pdf`). Es gibt zwei Dokumenttypen:

| `document_type_cd/@V` | `@DN` (wie in den KBV-Beispielen) | Dateiendung (KBV) |
|---|---|---|
| `EDMP_HI_EE` | Erstmalige Dokumentation Chronische Herzinsuffizienz | `.EEHI` |
| `EDMP_HI_EV` | Verlaufsdokumentation Chronische Herzinsuffizienz | `.EVHI` |

Format: HL7 CDA Release 1 (`<levelone xmlns="urn::hl7-org/cda">`) mit SCIPHOX-Erweiterungen
(`xmlns:sciphox="urn::sciphox-org/sciphox"`). Kopf wie bei allen eDMP (dokumentierende Ärztin/dokumentierender Arzt
mit BSNR/LANR, Patientin/Patient mit Versicherungsdaten SSU `insurance` v3, Software SSU `software` v1 mit
KBV-Prüfnummer nach Muster `[XYZV]/106/MMJJ/NN/XXX` und Schema-Version `XSD_EHI 1.04`).

Rumpf: **fünf oder sechs** `paragraph` (Schema `minOccurs=5 maxOccurs=6`): Administrative Daten, Anamnese- und
Befunddaten, *Relevante Ereignisse*, Medikamente, Schulung, Behandlungsplanung. Der Abschnitt „Relevante Ereignisse"
(einziger Parameter „Ungeplante stationäre Behandlung, wegen Herzinsuffizienz, seit der letzten Dokumentation",
Anzahl 0–99) wird nur in der Verlaufsdokumentation verwendet (Schnittstellenbeschreibung 6.1.6/7.1.1); eine
Erstdokumentation hat fünf Abschnitte. „Keine Angabe" bedeutet: die Beobachtung fehlt.

HI-spezifische Parameter (Anlage 14): Symptomatik (NYHA I–IV), Serum-Elektrolyte und eGFR in den letzten sechs Monaten,
ACE-Hemmer/Betablocker/MRA/SGLT2-Inhibitor (Mehrfachnennung Ja/Nein/Kontraindikation, ACE-Hemmer zusätzlich ARB) mit
evidenzbasierter Zieldosis (Mehrfachnennung), Herzinsuffizienz-spezifische Schulung (empfohlen; EE: bereits vor
Einschreibung teilgenommen; EV: empfohlene Schulung wahrgenommen), Regelmäßiges körperliches Training, Führen eines
Gewichtsprotokolls.

ePA-IG: `ig-dmp_hi_V_1.json` (api-xds) – `formatCode urn:gematik:ig:DMP-HI:v1`, `classCode BRI`, `typeCode FPRO`,
`eventCodeList 07` (1.2.276.0.76.5.223, „HI"), **`mimeType application/hl7-v3`**. Die Vorlage setzt deshalb
`DMP_Kennzeichnung` = `07` (die KBV-Beispiele enthalten `02`; das Schema prüft nur zwei Ziffern).

Nicht Gegenstand: der pseudonymisierte a-Datensatz (`_A`) wird erkannt und angezeigt, aber nicht erzeugt; die
Übermittlung an die Datenstelle ist nicht Teil der Library.

## 2. Erkennung (`MioDescriptor.matches`)

`CdaXml.documentType(oXml)` (nur bei `levelone` im CDA-R1-Namensraum) passt auf `/^EDMP_HI_E[EV](_A)?$/`.
Andere eDMP (DM2, KHK, …), CDA R2 (eArztbrief) und FHIR werden nicht erkannt.

## 3. Object Page

Floorplan `sap.uxap.ObjectPageLayout`, Texte deutsch (Standard) und englisch.

- **Header-Titel** (`medunited.mio.common.view.EdmpHeaderTitle`): `document_type_cd/@DN`, Patientin/Patient,
  Geburtsdatum, Versichertennummer, Status Erst-/Verlaufsdokumentation.
- **Header-Inhalt** (`EdmpHeaderContent`): Dokumentationsdatum, DMP-Fallnummer, Ärztin/Arzt, Kostenträger;
  HI-spezifisch (View): Symptomatik (NYHA-Klasse), Blutdruck, Körpergewicht (ohne KBV-Nullauffüllung),
  Dokumentationsintervall, Ungeplante stationäre Behandlungen (nur sichtbar, wenn dokumentiert, also im EV).
- **Dokument** (nur Anlege-Modus, `EdmpDocumentSections`): Dokumenttyp EE/EV, Dokumentationsdatum.
- **Dokumentation** (`EdmpDocumentSections`): je `paragraph` ein Unterabschnitt (Titel `caption_cd/@DN`), Tabelle
  Parameter | Angabe (Ergebnistexte untereinander, Wert mit Einheit, Anzahl ohne Einheit).
- **Patientin / Patient**, **Dokumentierende Ärztin / dokumentierender Arzt** (`EdmpParticipantSections`).
- **XML** (`SourceSection`), Footer im Anlege-Modus (`CreateFooter`).

## 4. Bindung an das Dokument

Kein Mapper, kein Builder: Modell `mio` ist ein `sap.ui.model.xml.XMLModel` auf dem eDMP-Dokument (Namensräume:
CDA als Standard, `sciphox`), gesetzt von `CdaObjectPageController` (mio-common). Kopf über absolute Pfade, IDs der
Ärztin/des Arztes über gefilterte Listenbindungen (`@RT EQ 'LANR'`/`'BSNR'`), Rumpf über die Listenbindung auf
`/body/section/paragraph` – so werden fünf wie sechs Abschnitte ohne Indexsegmente angezeigt. Kennzahlen über
`observationText(caption, parameter)` mit Teil `view>/source` (Formatter `fmtSymptoms`, `fmtBloodPressure`,
`fmtWeight`, `fmtInterval`, `fmtAdmissions`, `fmtHasAdmissions`).

## 5. Anlege-Modus

Pflicht für eDMP (Dokumentation entsteht in der Praxis). `canCreate: true`, `startCreate(mContext)` wie im
DM2-Modul (Kapitel 5 dort): Vorlage `templates/dmp-hi.xml` (generiert) wird mit `FhirXml.fill` aus dem Kontext
gefüllt (FHIR-Namen, `patient.*`, `coverage.*`, `practitioner.*`, `organization.*`), Geschlecht FHIR → KBV,
alle Kopfdaten editierbar, Zusatzdaten (`getAdditionalData`): eHBA → LANR; SMC-B → BSNR, Praxisanschrift, Telefon.

Rumpf: je Parameter eine Zeile aus `model/terminology.json`: Einfachauswahl (Symptomatik, Raucher, Serum-Elektrolyte,
Schulung, Dokumentationsintervall), Mehrfachauswahl (Einschreibung, Begleiterkrankungen, alle Medikamente und
Zieldosen, Informationsangebote, Training, Gewichtsprotokoll), Werte mit Einheit und Wertebereich (Körpergröße,
Körpergewicht, Blutdruck, Anzahl ungeplanter stationärer Behandlungen). Felder nur für EE bzw. EV werden je nach
Dokumenttyp ein-/ausgeblendet.

Pflichtfelder (`required`) nach Plausibilitätsrichtlinie; bedingte Pflichtfelder sind optional (Zieldosen abhängig
von der Medikation, Regelmäßiges körperliches Training abhängig von NYHA, Blutdruck/Raucher-Altersregeln). EE/EV-
gebundene bedingte Pflichtfelder (Ungeplante stationäre Behandlung und „Empfohlene … Schulung wahrgenommen" im EV,
„Bereits vor Einschreibung … teilgenommen" im EE) sind im jeweiligen Dokumenttyp Pflicht.

`beforeSave` (Controller `DmpHiObjectPage`): Abschnitte, deren Parameter alle nicht zum Dokumenttyp passen, werden aus
der Kopie entfernt (EE: „Relevante Ereignisse", sonst wäre der Abschnitt leer und schemawidrig); danach die
gemeinsamen eDMP-Schritte (`CdaObjectPageController.beforeSave`: BSNR als `RT`, `service_tmr`, `tel:`,
`CdaXml.finalize` mit EE/EV-Filter, Normalisierung, Wertebereichen, Pflichtangaben, `prune`). Fehler → Meldung,
kein Upload. `submit(sXml)` mit UTF-8-XML; danach zeigt die Seite das hochgeladene Dokument.

Im Anlege-Modus einer Erstdokumentation zeigt der Unterabschnitt „Relevante Ereignisse" eine leere Tabelle
(„Keine Daten"), weil die Unterabschnitte im gemeinsamen Fragment nicht nach Dokumenttyp ausgeblendet werden
(Offene Punkte).

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `src/main/ui5/medunited/mio/dmphi/MioDescriptor.js` | Vertrag mit MioRegistry |
| `…/library.js`, `manifest.json` | Library-Deklaration |
| `…/view/DmpHiObjectPage.view.xml` | Object Page (eDMP-Fragmente aus mio-common + HI-Kennzahlen) |
| `…/controller/DmpHiObjectPage.controller.js` | erweitert `medunited.mio.common.cda.CdaObjectPageController` |
| `…/model/terminology.json` | Felddefinitionen (generiert) |
| `…/templates/dmp-hi.xml` | Vorlage des Anlege-Modus (generiert) |
| `…/i18n/i18n*.properties` | Texte (de, en) |
| `tools/generate_terminology.py` | erzeugt `terminology.json` und Vorlage aus den KBV-XSD |
| `src/main/resources/mio/dmphi/examples/*.xml` | Beispieldaten |

Generierung (reproduzierbar, nur Standardbibliothek):

```
python3 -I tools/generate_terminology.py <entpackt>/Schema src/main/ui5/medunited/mio/dmphi
```

Das Skript liest Abschnittsnamen und Dokumenttypen (`DMP_ChronischeHerzinsuffizienz.xsd`), Parameternamen
(`ParameterHI.xsd`), Ergebnistexte (`ErgebnistexteHI.xsd`) und Einheiten (`DMP_ChronischeHerzinsuffizienz_SSUS.xsd`).
Zuordnung Parameter → Werteliste/Einheit, Einfach/Mehrfach, EE/EV, Pflicht und Wertebereiche stehen im Skript
(`FIELDS`, aus Schnittstellenbeschreibung V1.04 und Plausibilitätsrichtlinien HI V2.0 und indikationsübergreifend)
und werden gegen das Schema geprüft. Gegenüber dem DM2-Skript zusätzlich konfigurierbar: `PRUEFNUMMER` (Platzhalter
muss zum Muster der Indikation passen, HI `/106/`) und `LIBRARY` (Kommentar der Vorlage).

## 7. Beispieldaten (`src/main/resources/mio/dmphi/examples`)

| Datei | Herkunft |
|---|---|
| `dmp-hi-ee-full.xml` | KBV-Beispiel `278012389_0032_20250112.EEHI` (Erstdokumentation, alle Zieldosen, Mehrfachangaben bei Begleiterkrankungen und Informationsangeboten ergänzt) |
| `dmp-hi-ev-full.xml` | KBV-Beispiel `278012389_0032_20250612.EVHI` (Verlauf, sechs Abschnitte, 2 ungeplante stationäre Behandlungen, Zieldosen mehrfach) |
| `dmp-hi-ee-minimal.xml` | KBV-Beispiel `278012389_0032_20250117.EEHI`, auf Pflichtangaben reduziert: NYHA IV ohne Training, keine Zieldosen, „Nein"/„Kontraindikation"-Kombinationen |
| `dmp-hi-created-by-ui.xml` | Ergebnis des echten Anlege-Modus (headless Chrome, wie eine Nutzerin bedient; fünf Abschnitte) |

Versicherte Person überall: Erika Musterfrau-Test, 1987-11-23, weiblich, Versichertennummer X110485291; alle
Personen fiktiv; Herkunft als XML-Kommentar am Dateianfang. Kodierung UTF-8 (KBV-Beispiele: ISO-8859-15).
Angepasst gegenüber den KBV-Beispielen außerdem: `DMP_Kennzeichnung` 07, `XSD_EHI` Version 1.04 (Beispiele: 1.03).
Die KBV-Beispiele wurden mit einem Skript im Scratchpad abgeleitet (python3 -I, nicht im Repository).

Alle vier Beispiele validieren gegen das KBV-Schema V1.04 (nicht im Repository, Lizenz ungeklärt):

```
xmllint --noout --schema <entpackt>/Schema/DMP_ChronischeHerzinsuffizienz.xsd src/main/resources/mio/dmphi/examples/*.xml
```

## 8. Tests

- `DmpHiExamplesTest` (extends `AbstractMioExampleTest`, 29 Tests): mindestens zwei Beispiele, wohlgeformt,
  MIME-Typ laut IG; je Beispiel: `levelone` im CDA-Namensraum, HI-Dokumenttyp, DMP-Kennzeichnung 07, Testpatientin,
  Abschnitte in Schemareihenfolge (EE fünf ohne „Relevante Ereignisse", EV sechs), keine leeren Werte/Platzhalter,
  Kopf mit BSNR/LANR, Telefon-URL, Ort, DMP-Fallnummer, IK, Versichertenart, KBV-Prüfnummer-Muster `/106/`;
  Vollbeispiele decken alle HI-Parameter ab (Medikamente vollständig, EE/EV-Schulungsfelder, Relevante Ereignisse),
  Minimalbeispiel nutzt die Alternativen, created-by-ui hat BSNR als `RT`.
- `DmpHiQUnitTest` (extends `AbstractUi5QUnitTest`, 16 QUnit-Tests in `src/test/ui5/medunited/mio/dmphi/test`):
  `MioDescriptor.qunit.js` (Vertrag, alle Beispiele erkannt, Abgrenzung) und `DmpHiObjectPage.qunit.js` (Anzeige
  jedes Beispiels über die echte View: Unterabschnitt je Abschnitt, Zeile je Beobachtung, Kopf, Kennzahlen,
  Beteiligte; Anlege-Modus: Vorbelegung aus dem Kontext, DMP-Kennzeichnung 07, EE/EV-Umschaltung, Pflichtfelder
  (auch Mehrfachauswahl), Wertebereich, Upload EE mit fünf Abschnitten und normalisierten Werten, Upload EV mit
  sechs Abschnitten und Pflichtangaben des EV, Zusatzdaten je Karte, Abbrechen).

## 9. Offene Punkte

- Keine Prüfung mit dem KBV-Prüfmodul (`xpm-dmp-his-2027.1.0.zip`) bzw. einem Validator (nicht freigegeben); nur
  XSD-Validierung mit xmllint (manuell, Schema nicht im Repository).
- epa4all hat keine KBV-Zertifizierung: die Software-Kennung enthält den Platzhalter `X/106/0001/00/000`.
- Bedingte Plausibilitätsregeln (Zieldosis nur bei „Ja"/„ARB", Ausschlüsse wie „Ja" nicht mit anderen Angaben,
  „Titrationsphase" nicht mit „Max. tolerierte Dosis erreicht", Training abhängig von NYHA, Alters- und
  Blutdruckregeln) sind nicht umgesetzt.
- Im Anlege-Modus einer Erstdokumentation bleibt der leere Unterabschnitt „Relevante Ereignisse" sichtbar
  (gemeinsames Fragment `EdmpDocumentSections`; Vorschlag: Unterabschnitt ausblenden, wenn kein Parameter zum
  Dokumenttyp passt). Das Entfernen leerer Abschnitte vor dem Upload liegt im HI-Controller; es gehört eigentlich in
  `CdaXml.finalize` (betrifft auch andere Indikationen mit EV-only-Abschnitten).
- Kodierung: erzeugte Dokumente sind UTF-8; die KBV fordert ISO-8859-15 für die Datenstelle.
- Besondere Personengruppe, Versichertenart, WOP und Versicherungszeitraum liefert der Host-Kontext noch nicht.
- Dateiname nach KBV (`BSNR_Fallnummer_JJJJMMTT.EEHI`) wird nicht an `submit` übergeben (`CdaXml.fileName` hängt
  nur `EE`/`EV` und ein Suffix an).
- Keine qualifizierte elektronische Signatur.
