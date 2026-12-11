# Spezifikation UI5-Library `medunited.mio.dmpcr` (eDMP Chronischer Rückenschmerz)

Modul `mio/mio-dmp-cr`, Library `medunited.mio.dmpcr`, Descriptor `medunited/mio/dmpcr/MioDescriptor`.
Abgeleitet aus der eDMP-Vorlage `mio/mio-dmp-dm2` (dort Kapitel 10); gemeinsamer eDMP-Code liegt in mio-common.

## 1. Fachlicher Gegenstand

Die elektronische DMP-Dokumentation (eDMP) Chronischer Rückenschmerz nach der **KBV-Schnittstellenbeschreibung
eDMP Chronischer Rückenschmerz, Version 1.02 (14.11.2025)** (Paket `Schnittstelle_CR_V1.02.zip`,
https://update.kbv.de/ita-update/Medizinische-Dokumentationen/Rueckenschmerz/), Plausibilitätsrichtlinie Anlage 16
(`EXT_ITA_VGEX_Plausi_eDMP_Ruecken.pdf`, V1.1) und indikationsübergreifende Plausibilitäten
(`EXT_ITA_VGEX_Plausi_eDMP_Uebergreifend.pdf`, V8.0). Zwei Dokumenttypen:

| `document_type_cd/@V` | Bedeutung | Dateiendung (KBV) |
|---|---|---|
| `EDMP_CR_EE` | Erstmalige Dokumentation Chronischer Rückenschmerz | `.EECR` |
| `EDMP_CR_EV` | Verlaufsdokumentation Chronischer Rückenschmerz | `.EVCR` |

Format: HL7 CDA Release 1 (`<levelone xmlns="urn::hl7-org/cda">`) mit SCIPHOX-Erweiterungen, Kopf wie bei allen eDMP
(Dokument-ID, Dokumenttyp, Datum, Ärztin/Arzt mit BSNR/LANR, Patientin/Patient mit Versicherungsdaten,
Software-SSU mit Schema-Version `XSD_ECR 1.02`). Rumpf: **sechs (EE) oder sieben (EV) `paragraph`**:

| Abschnitt | Parameter |
|---|---|
| Administrative Daten | Einschreibung wegen (Mehrfachauswahl) |
| Anamnese- und Befunddaten | Körpergröße, Körpergewicht, Blutdruck systolisch/diastolisch, Raucher, Begleiterkrankungen |
| Relevante Ereignisse (nur EV) | Ungeplante ambulante oder stationäre kreuzschmerzbedingte Akutbehandlung (Anzahl 0–99) |
| Medikamente | Schmerzmedikation Opioidanalgetika, Nicht-Opioidanalgetika |
| Schulung | Multimodale Schulung vor Einschreibung (nur EE), Schulung empfohlen, Schulung wahrgenommen (nur EV) |
| Sonstige Behandlung | Regelmäßig körperlich aktiv (Mehrfachauswahl), Zielerreichung (nur EV), CPG Item 3, CPG Item 5 (`{Punktzahl}` 0–10), Beendigung der DMP-Teilnahme vereinbart (nur EV) |
| Behandlungsplanung | Gewünschte Informationsangebote (optional, Mehrfachauswahl), Dokumentationsintervall |

„Keine Angabe" bedeutet: die Beobachtung fehlt. Der Abschnitt „Relevante Ereignisse" fehlt in der Erstdokumentation
(Schnittstellenbeschreibung 6.1.6, Plausibilität Nr. 1: „Angabe im Rahmen einer Erstdokumentation nicht zulässig").

ePA-IG: `ig-dmp_cr_V_1.json` (api-xds) – `formatCode urn:gematik:ig:DMP-Rueckenschmerz:v1`, `classCode BRI`,
`typeCode FPRO`, `eventCodeList 09` (1.2.276.0.76.5.223, „Rueckenschmerz"), **`mimeType application/hl7-v3`**.

Nicht Gegenstand: der pseudonymisierte a-Datensatz (`EDMP_CR_EE_A`/`_EV_A`) wird erkannt, aber nicht erzeugt;
Übermittlung an die Datenstelle (Verschlüsselung, Begleitdatei, Prüfmodul) ist nicht Teil der Library.

## 2. Erkennung (`MioDescriptor.matches`)

`CdaXml.documentType(oXml)` (nur `levelone` im CDA-R1-Namensraum) passt auf `/^EDMP_CR_E[EV](_A)?$/`.
Andere eDMP, CDA R2 und FHIR werden nicht erkannt.

## 3. Object Page

Floorplan `sap.uxap.ObjectPageLayout`, Texte deutsch (Standard) und englisch; Aufbau wie `mio-dmp-dm2`:

- **Header-Titel** / **Header-Inhalt** (Fragmente `EdmpHeaderTitle`, `EdmpHeaderContent` aus mio-common);
  CR-spezifische Kennzahlen (View): Schmerzstärke (CPG 3, „5 / 10"), Beeinträchtigung (CPG 5),
  Opioidanalgetika, Nicht-Opioidanalgetika, Dokumentationsintervall.
- **Dokument** (nur Anlege-Modus): Dokumenttyp EE/EV, Dokumentationsdatum.
- **Dokumentation**: je `paragraph` ein Unterabschnitt mit Tabelle Parameter | Angabe. CPG-Werte (Einheit
  `{Punktzahl}`) werden als „5 / 10" angezeigt (`fmtCdaValue` im Controller überschrieben).
- **Patientin / Patient**, **Dokumentierende Ärztin / dokumentierender Arzt** (`EdmpParticipantSections`),
  **XML** (`SourceSection`), Footer im Anlege-Modus (`CreateFooter`).

## 4. Bindung an das Dokument

Kein Mapper, kein Builder: Modell `mio` ist ein `sap.ui.model.xml.XMLModel` auf dem eDMP-Dokument (Namensräume
und Toleranz gegen fehlende Knoten aus `CdaObjectPageController`). Kopf über absolute Pfade, IDs der Ärztin/des
Arztes über gefilterte Listenbindungen, Rumpf über die Listenbindung `/body/section/paragraph` und die Beobachtungen
`content/local_markup/sciphox:sciphox-ssu/sciphox:Beobachtungen/sciphox:Beobachtung`. Kennzahlen über
`observationText(caption, parameter)` mit Part `view>/source`.

CR-spezifisch: Die Vorlage des Unterabschnitts bekommt im Controller (`onInit`, bevor Klone entstehen) eine
Sichtbarkeitsbindung (`fmtParagraphVisible`: Überschrift, Dokumenttyp, `view>/editMode`). Im Anlege-Modus werden
Abschnitte ohne Feld für die gewählte Dokumentart ausgeblendet (EE: „Relevante Ereignisse"); in der Anzeige ist jeder
Abschnitt sichtbar.

## 5. Anlege-Modus

Pflicht für eDMP (Dokumentation entsteht in der Praxis, `canCreate: true`). Ablauf wie `mio-dmp-dm2` Kapitel 5:

1. Vorlage `templates/dmp-cr.xml` (generiert, Kapitel 6) wird mit `FhirXml.fill` aus dem Kontext gefüllt
   (`CdaXml.createContext`, FHIR-Namen nach 5.6/5.7: `patient.*`, `coverage.*`, `practitioner.*`, `organization.*`);
   Geschlecht FHIR → KBV in `onCreated`. `DMP_Kennzeichnung` Standard `09` (eventCodeList der IG), überschreibbar
   mit `coverage.dmpKennzeichen`.
2. Kopfdaten editierbar; Zusatzdaten (`getAdditionalData`): eHBA → LANR, SMC-B → BSNR, Praxisanschrift, Telefon.
3. Rumpf: je Parameter eine Zeile aus `model/terminology.json` (Einfachauswahl, Mehrfachauswahl, Wert mit Einheit).
   EE-/EV-Felder werden je Dokumenttyp ein-/ausgeblendet, ebenso der Abschnitt „Relevante Ereignisse".
4. Pflichtfelder (Kopf und Rumpf) stoppen das Hochladen. Felder, die laut Plausibilitätsrichtlinie nur wegen EE/EV
   „bedingte Pflichtfelder" sind (Nr. 1, 4, 6, 8, 11), sind für ihre Dokumentart Pflicht.
5. `beforeSave` (CR): Abschnitte ohne Feld für die Dokumentart werden entfernt (EE → sechs Abschnitte), dann die
   generische eDMP-Prüfung (`CdaObjectPageController.beforeSave`: BSNR als `RT`, `service_tmr`, `tel:`,
   `CdaXml.finalize` mit EE/EV-Filter, Wertnormalisierung, Wertebereichen, Pflichtangaben, `prune`).
6. `submit(sXml)`; danach zeigt die Seite das hochgeladene Dokument.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `src/main/ui5/medunited/mio/dmpcr/MioDescriptor.js` | Vertrag mit MioRegistry |
| `…/library.js`, `manifest.json` | Library-Deklaration |
| `…/view/DmpCrObjectPage.view.xml` | Object Page (eDMP-Fragmente aus mio-common + CR-Kennzahlen) |
| `…/controller/DmpCrObjectPage.controller.js` | erweitert `CdaObjectPageController`: Dateien, Kennzahlen, Abschnitts-Sichtbarkeit, `beforeSave`, `fmtCdaValue` |
| `…/model/terminology.json` | Felddefinitionen (generiert) |
| `…/templates/dmp-cr.xml` | Vorlage des Anlege-Modus (generiert) |
| `…/i18n/i18n*.properties` | Texte (de, en) |
| `tools/generate_terminology.py` | erzeugt `terminology.json` und Vorlage aus den KBV-XSD |
| `src/main/resources/mio/dmpcr/examples/*.xml` | Beispieldaten |

Generierung (reproduzierbar, nur Standardbibliothek):

```
python3 -I tools/generate_terminology.py <entpackt>/Schema src/main/ui5/medunited/mio/dmpcr
```

Gelesen werden `DMP_ChronischerRueckenschmerz.xsd` (Abschnitte, Dokumenttypen), `ParameterCR.xsd`,
`ErgebnistexteCR.xsd` und `DMP_ChronischerRueckenschmerz_SSUS.xsd` (Einheiten). Zuordnung Parameter →
Werteliste/Einheit, Einfach/Mehrfach, EE/EV, Pflicht und Wertebereiche stehen in `FIELDS` (aus PDF und
Plausibilitätsregeln) und werden gegen das Schema geprüft. Abweichend von DM2 ist die Platzhalter-Prüfnummer
indikationsspezifisch (`PRUEFNUMMER = X/107/0001/00/000`, Schema-Muster `[XYZV]/107/…`).

## 7. Beispieldaten (`src/main/resources/mio/dmpcr/examples`)

| Datei | Herkunft |
|---|---|
| `dmp-cr-ee-full.xml` | KBV-Beispiel `278012389_123_20261020.EECR` (Erstdokumentation, alle Abschnitte inkl. optionaler Angaben) |
| `dmp-cr-ev-full.xml` | KBV-Beispiel `278012389_123_20270120.EVCR` (Verlauf mit „Relevante Ereignisse", Zielerreichung, Beendigung); Abschnitt „Relevante Ereignisse" in die Reihenfolge der Schnittstellenbeschreibung verschoben |
| `dmp-cr-ee-minimal.xml` | aus dem EE-Beispiel auf Pflichtangaben reduziert, alternative Antworten (Opioide > 12 Wochen, aktiv „Ja", CPG 0 und 2, jedes zweite Quartal) |
| `dmp-cr-created-by-ui.xml` | Ergebnis des echten Anlege-Modus (headless Chrome, wie eine Nutzerin bedient) |

Versicherte Person überall: Erika Musterfrau-Test, 1987-11-23, weiblich, Versichertennummer X110485291; alle Personen
fiktiv; Herkunft als XML-Kommentar; UTF-8 (KBV: ISO-8859-15). `DMP_Kennzeichnung` 02 der KBV-Beispiele → 09 (IG).
Die Beispiele wurden mit einem Skript im Scratchpad aus den KBV-Dateien abgeleitet (Ersetzungen siehe Kommentar).

Alle vier Beispiele (und ein im Anlege-Modus erzeugtes EV-Dokument) validieren gegen das KBV-Schema (nicht im
Repository, Lizenz ungeklärt):

```
xmllint --noout --schema <entpackt>/Schema/DMP_ChronischerRueckenschmerz.xsd src/main/resources/mio/dmpcr/examples/*.xml
```

## 8. Tests

- `DmpCrExamplesTest` (extends `AbstractMioExampleTest`, 29 Tests): je Beispiel `levelone` im CDA-Namensraum,
  CR-Dokumenttyp, `DMP_Kennzeichnung` 09, Testpatientin, Abschnitte in Schnittstellenreihenfolge (EE ohne, EV mit
  „Relevante Ereignisse"), keine leeren Werte/Platzhalter, Kopf mit BSNR/LANR, Telefon-URL, IK, Versichertenart,
  Prüfnummer-Muster `/107/`; Vollbeispiele decken alle Parameter ab, Minimalbeispiel nutzt die Alternativen,
  created-by-ui mit BSNR als `RT` und Platzhalter-Prüfnummer.
- `DmpCrQUnitTest` (extends `AbstractUi5QUnitTest`, 16 QUnit-Tests): `MioDescriptor.qunit.js` (Vertrag, alle
  Beispiele erkannt, Abgrenzung) und `DmpCrObjectPage.qunit.js` (Anzeige jedes Beispiels über die echte View,
  Kennzahlen, CPG-Anzeige ohne `{Punktzahl}`, Beteiligte; Anlege-Modus: Vorbelegung, EE/EV-Umschaltung inkl.
  Abschnitt „Relevante Ereignisse", Pflichtfelder, Wertebereich CPG, Upload EE mit sechs Abschnitten, Upload EV mit
  sieben Abschnitten und EV-Pflichtfeldern, Zusatzdaten je Karte, Abbrechen).

## 9. Offene Punkte

- Keine Prüfung mit dem KBV-Prüfmodul (XPM `xpm-dmp-ruecken`) bzw. einem Validator (nicht freigegeben); nur
  XSD-Validierung mit xmllint (manuell, Schema nicht im Repository).
- epa4all hat keine KBV-Zertifizierung: Software-Kennung mit Platzhalter `X/107/0001/00/000`; nur für die ePA.
- Nicht umgesetzte Plausibilitätsregeln: Ausschlüsse in Mehrfachauswahlen („Ja" bei „Regelmäßig körperlich aktiv",
  „Keine der genannten Erkrankungen"), altersabhängige Felder (Raucher unter 12 Jahren, Blutdruck).
- Kodierung UTF-8 statt ISO-8859-15; Dateiname nach KBV wird nicht an `submit` übergeben; keine QES.
- Besondere Personengruppe, Versichertenart, WOP, Versicherungszeitraum liefert der Host-Kontext noch nicht.
- Im Anlege-Modus zeigt die Zeile der CPG-Werte keine Einheit (der generische Code übergibt `{Punktzahl}` als
  Text an `sap.m.Text`, UI5 liest das als Bindung); der Platzhalter „0–10" zeigt den Bereich.
- Das Entfernen bzw. Ausblenden von Abschnitten ohne Feld für die Dokumentart ist hier im Controller gelöst und
  gehört in `CdaObjectPageController`/`CdaXml.finalize` (Vorschlag an mio-common).
