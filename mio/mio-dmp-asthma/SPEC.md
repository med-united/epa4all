# Spezifikation UI5-Library `medunited.mio.dmpasthma` (eDMP Asthma bronchiale)

Modul `mio/mio-dmp-asthma`, Library `medunited.mio.dmpasthma`, Descriptor `medunited/mio/dmpasthma/MioDescriptor`.
Abgeleitet aus der eDMP-Vorlage `mio/mio-dmp-dm2` (dort Kapitel 10); gemeinsamer eDMP-Code liegt in mio-common.

## 1. Fachlicher Gegenstand

Die elektronische DMP-Dokumentation (eDMP) Asthma bronchiale nach der **KBV-Schnittstellenbeschreibung eDMP Asthma
bronchiale, Version 4.47** (Paket `Schnittstelle_Asthma_V4.47.zip`,
https://update.kbv.de/ita-update/Medizinische-Dokumentationen/Asthma/) und der Plausibilitätsrichtlinie
(`EXT_ITA_VGEX_Plausi_eDMP_Asthma.pdf`, Anlage 10 DMP-A-RL). Zwei Dokumenttypen:

| `document_type_cd/@V` | Bedeutung | Dateiendung (KBV) |
|---|---|---|
| `EDMP_ASTHMA_EE` | Erstmalige Dokumentation Asthma bronchiale | `.EEAB` |
| `EDMP_ASTHMA_EV` | Verlaufsdokumentation Asthma bronchiale | `.EVAB` |

Format: HL7 CDA Release 1 (`<levelone xmlns="urn::hl7-org/cda">`) mit SCIPHOX-Erweiterungen; Kopf (Dokument-ID,
Ärztin/Arzt mit BSNR/LANR, Patientin/Patient mit Versicherungsdaten, Software mit KBV-Prüfnummer `[XYZV]/103/…` und
Schema-Version `XSD_EAB 4.47`) wie bei allen eDMP. Rumpf: **fünf bis sechs** `paragraph` (Schema `minOccurs=5`):
Administrative Daten, Anamnese- und Befunddaten, Relevante Ereignisse (**nur Verlaufsdokumentation**,
Schnittstellenbeschreibung 6.1.6), Medikamente, Schulung, Behandlungsplanung.

Asthma-spezifisch: Asthma-Kontrolle der letzten 4 Wochen (Symptome tagsüber, Bedarfsmedikation, Einschränkung im
Alltag, Störung des Nachtschlafs), FEV1 in „Prozent des Sollwertes“ (`000.0`, 10,0–299,9) oder „Nicht durchgeführt“,
Medikation (ICS, LABA, SABA, systemische Glukokortikosteroide, sonstige; Mehrfachnennung), Inhalationstechnik,
Asthma-Schulung, schriftlicher Selbstmanagementplan, Therapieanpassung (Mehrfachnennung), in der Verlaufsdokumentation
Anzahl ungeplanter Behandlungen und „Empfohlene Asthma-Schulung wahrgenommen“.

ePA-IG: `ig-dmp_asthma_V_4.json` (api-xds) – `formatCode urn:gematik:ig:DMP-Asthma:v4`, `classCode BRI`,
`typeCode FPRO`, `eventCodeList 05` (1.2.276.0.76.5.223, „Asthma“), **`mimeType application/hl7-v3`**.
`DMP_Kennzeichnung` im Kopf = `05`.

Nicht Gegenstand: der pseudonymisierte a-Datensatz (`_A`) wird erkannt, aber nicht erzeugt; die Übermittlung an die
Datenstelle (Verschlüsselung, Begleitdatei, Prüfmodul) ist nicht Teil der Library.

## 2. Erkennung (`MioDescriptor.matches`)

`CdaXml.documentType(oXml)` (nur `levelone` im CDA-R1-Namensraum) passt auf `/^EDMP_ASTHMA_E[EV](_A)?$/`.
Andere eDMP (DM2, COPD, …), CDA R2 und FHIR werden nicht erkannt.

## 3. Object Page

Floorplan `sap.uxap.ObjectPageLayout`, Texte deutsch (Standard) und englisch; Fragmente aus mio-common wie DM2.

- **Header-Titel / -Inhalt** (`EdmpHeaderTitle`, `EdmpHeaderContent`), dazu Asthma-Kennzahlen (View): FEV1
  („80,3 % des Sollwertes“ bzw. „Nicht durchgeführt“), Asthma-Symptome tagsüber, Bedarfsmedikation,
  schriftlicher Selbstmanagementplan, Dokumentationsintervall.
- **Dokument** (nur Anlege-Modus): Dokumenttyp EE/EV, Dokumentationsdatum.
- **Dokumentation**: je `paragraph` ein Unterabschnitt mit Tabelle Parameter | Angabe.
- **Patientin / Patient**, **Dokumentierende Ärztin / dokumentierender Arzt**, **XML**, Footer im Anlege-Modus.

## 4. Bindung an das Dokument

Kein Mapper, kein Builder: Modell `mio` ist ein `sap.ui.model.xml.XMLModel` auf dem eDMP-Dokument
(`CdaObjectPageController`, Namensräume CDA/`sciphox`). Absolute Pfade im Kopf, gefilterte Listenbindungen für
BSNR/LANR, Listenbindung `subSections` auf `/body/section/paragraph`, Tabellen auf den `sciphox:Beobachtung`en.
Kennzahlen über `observationText(caption, parameter)` mit Teil `view>/source`.

Asthma-spezifisch im Controller: Die Vorlage der Unterabschnitte (Listenbindung des gemeinsamen Fragments) erhält in
`onInit` eine `visible`-Bindung (`view>/editMode`, `document_type_cd/@V`, `caption_cd/@DN`, Formatter
`fmtParagraphVisible`): im Anlege-Modus wird ein Abschnitt, der laut `terminology.json` (`paragraphs[].documentKinds`)
nicht zur gewählten Dokumentart gehört, ausgeblendet („Relevante Ereignisse“ bei EE). In der Anzeige sind alle
vorhandenen Abschnitte sichtbar.

## 5. Anlege-Modus

Pflicht für eDMP. `canCreate: true`, `startCreate(mContext)` wie DM2 (mio-dmp-dm2/SPEC.md Kapitel 5):
Vorlage `templates/dmp-asthma.xml` (generiert), `FhirXml.fill` mit dem Kontext (FHIR-Namen, 5.6/5.7),
editierbarer Kopf, Zusatzdaten (eHBA → LANR; SMC-B → BSNR, Praxisanschrift, Telefon), Zeilen je Parameter aus
`model/terminology.json` (Einfach-/Mehrfachauswahl, Wert mit Einheit; FEV1 mit Alternative „Nicht durchgeführt“),
EE/EV-Felder werden umgeschaltet, Pflichtfelder (`mioRequired`) stoppen das Hochladen.

`beforeSave` (Controller): entfernt zuerst Abschnitte der anderen Dokumentart als Ganzes (bei EE „Relevante
Ereignisse“, sonst wäre das Dokument schemawidrig bzw. `CdaXml.finalize` meldete einen leeren Abschnitt), dann der
gemeinsame Ablauf (`RT` = BSNR, `service_tmr`, `tel:`, `CdaXml.finalize`: EE/EV-Beobachtungen, Normalisierung
z. B. FEV1 `85,4` → `085.4`, Körpergewicht dreistellig, Wertebereiche, `prune`, Pflichtangaben). FEV1 ist Pflicht:
Wert oder „Nicht durchgeführt“ (Prüfung in `finalize`).

Bedingte Plausibilitätsregeln mit Ausschlüssen (z. B. „Keine“/„Kontraindikation“ nicht zusammen mit „Bei Bedarf“/
„Dauermedikation“, „Steigerung“ nicht mit „Reduktion“ der Medikation) sind nicht umgesetzt (Offene Punkte).

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `src/main/ui5/medunited/mio/dmpasthma/MioDescriptor.js` | Vertrag mit MioRegistry |
| `…/library.js`, `manifest.json` | Library-Deklaration |
| `…/view/DmpAsthmaObjectPage.view.xml` | Object Page (eDMP-Fragmente + Asthma-Kennzahlen) |
| `…/controller/DmpAsthmaObjectPage.controller.js` | erweitert `CdaObjectPageController`; Abschnitts-Sichtbarkeit, `beforeSave`, Kennzahlen |
| `…/model/terminology.json` | Felddefinitionen (generiert, mit `documentKinds` je Abschnitt) |
| `…/templates/dmp-asthma.xml` | Vorlage des Anlege-Modus (generiert) |
| `…/i18n/i18n*.properties` | Texte (de, en) |
| `tools/generate_terminology.py` | erzeugt `terminology.json` und Vorlage aus den KBV-XSD |
| `src/main/resources/mio/dmpasthma/examples/*.xml` | Beispieldaten |

Generierung (reproduzierbar, nur Standardbibliothek):

```
python3 -I tools/generate_terminology.py <entpackt>/Schema src/main/ui5/medunited/mio/dmpasthma
```

Quellen im Schema: `DMP_Asthma_bronchiale.xsd` (Abschnitte, Dokumenttypen), `Parameter_EAB.xsd`,
`Ergebnistexte_EFAB.xsd`, `DMP_Asthma_bronchiale_SSUS.xsd` (Einheiten). Zuordnungen, Einfach/Mehrfach, EE/EV,
Pflicht, Wertebereiche (`FIELDS`), Abschnitts-Dokumentart (`PARAGRAPH_KINDS`) und der Prüfnummer-Platzhalter
`X/103/0001/00/000` (Muster des Asthma-Schemas) stehen im Skript; Namen und Werte werden gegen das Schema geprüft.

## 7. Beispieldaten (`src/main/resources/mio/dmpasthma/examples`)

| Datei | Herkunft |
|---|---|
| `dmp-asthma-ee-full.xml` | KBV-Beispiel `278012389_123456_20261001.EEAB`; FEV1 gemessen (Wert aus XML-Code 22), ICS mit zwei Angaben, zwei Informationsangebote |
| `dmp-asthma-ev-full.xml` | KBV-Beispiel `278012389_123456_20270101.EVAB`; Relevante Ereignisse (2), FEV1 gemessen, zwei Therapieanpassungen (XML-Code 38) |
| `dmp-asthma-ee-minimal.xml` | KBV-Beispiel `…_20261015.EEAB`, auf Pflichtangaben reduziert; FEV1 „Nicht durchgeführt“, keine Asthma-Medikation |
| `dmp-asthma-created-by-ui.xml` | Ergebnis des echten Anlege-Modus (headless Chrome, Erstdokumentation, ohne „Relevante Ereignisse“) |

Versicherte Person überall: Erika Musterfrau-Test, 1987-11-23, weiblich, X110485291; alle Personen fiktiv;
Herkunft als XML-Kommentar; UTF-8 (KBV: ISO-8859-15); `DMP_Kennzeichnung` 05 (KBV-Beispiele: 02).
Abgeleitet mit einem Python-Skript (Scratchpad, `python3 -I`, Textersetzungen). Alle vier Beispiele (und ein
zusätzlich im Anlege-Modus erzeugtes EV-Dokument) validieren gegen das KBV-Schema:

```
xmllint --noout --schema <entpackt>/Schema/DMP_Asthma_bronchiale.xsd src/main/resources/mio/dmpasthma/examples/*.xml
```

## 8. Tests

- `DmpAsthmaExamplesTest` (extends `AbstractMioExampleTest`): wohlgeformt, MIME-Typ laut IG; je Beispiel
  `levelone`, Asthma-Dokumenttyp, DMP-Kennzeichnung 05, Testpatientin, Abschnitte der Dokumentart in
  Schemareihenfolge (EE ohne „Relevante Ereignisse“), keine leeren Werte/Platzhalter, Kopf (BSNR/LANR, Telefon-URL,
  Ort, Fallnummer, IK, Versichertenart, Prüfnummer `…/103/…`); Vollbeispiele (FEV1-Wert, Mehrfachnennungen,
  EV-Parameter), Minimalbeispiel (FEV1 „Nicht durchgeführt“), created-by-ui (BSNR als `RT`, EV-Abschnitt entfernt).
- `DmpAsthmaQUnitTest` (extends `AbstractUi5QUnitTest`, `src/test/ui5/medunited/mio/dmpasthma/test`):
  `MioDescriptor.qunit.js` (Vertrag, Beispiele, Abgrenzung) und `DmpAsthmaObjectPage.qunit.js` (Anzeige jedes
  Beispiels über die echte View, Kennzahlen, Beteiligte; Anlege-Modus: Vorbelegung, EE/EV-Umschaltung inkl.
  Abschnitt, Pflichtfelder, FEV1-Wertebereich und -Alternative, Upload EE (fünf Abschnitte) und EV (sechs
  Abschnitte), Zusatzdaten je Karte, Abbrechen).

## 9. Offene Punkte

- Keine Prüfung mit dem KBV-Prüfmodul (`xpm-dmp-asthma-2027.1.0.zip`) bzw. einem Validator (nicht freigegeben); nur
  XSD-Validierung mit xmllint (manuell, Schema nicht im Repository, Lizenz ungeklärt).
- Keine KBV-Zertifizierung: Software-Kennung mit Platzhalter `X/103/0001/00/000`; nur für die ePA geeignet.
- Ausschlussregeln der Plausibilitätsrichtlinie (Medikation, Therapieanpassung, „Keine der genannten
  Erkrankungen“) und altersabhängige Regeln sind nicht umgesetzt.
- Kodierung UTF-8 statt ISO-8859-15; Dateiname nach KBV wird nicht an `submit` übergeben; keine QES.
- Versichertenart, Besondere Personengruppe, WOP, Versicherungszeitraum liefert der Host-Kontext noch nicht.
- Die Abschnitts-Sichtbarkeit nach Dokumentart ist im Asthma-Controller gelöst; sinnvoll wäre sie in
  mio-common (`CdaObjectPageController`/`CdaXml.finalize`, `paragraphs[].documentKinds`), siehe Vorschlag an mio-common.
- Anzeige übernimmt die KBV-Schreibweise mit führenden Nullen (z. B. „072,5 Prozent des Sollwertes“, „080 kg“);
  nur die Kennzahl FEV1 im Kopf wird gekürzt.
