# Spezifikation UI5-Library `medunited.mio.dmpdm1` (eDMP Diabetes mellitus Typ 1)

Modul `mio/mio-dmp-dm1`, Library `medunited.mio.dmpdm1`, Descriptor `medunited/mio/dmpdm1/MioDescriptor`.
Abgeleitet aus der Vorlage `mio/mio-dmp-dm2` (dort Kapitel 10 „Vorlage für weitere eDMP-Module").

## 1. Fachlicher Gegenstand

Die elektronische DMP-Dokumentation (eDMP) Diabetes mellitus Typ 1 nach der **KBV-Schnittstellenbeschreibung
eDMP Diabetes mellitus Typ 1, Version 5.08** (Paket `Schnittstelle_Diabetes1_V5.08.zip`,
https://update.kbv.de/ita-update/Medizinische-Dokumentationen/Diabetes_m1_m2/). Es gibt zwei Dokumenttypen:

| `document_type_cd/@V` | Bedeutung | Dateiendung (KBV) |
|---|---|---|
| `EDMP_DIABETES1_EE` | Erstmalige Dokumentation (Erstdokumentation) | `.EED1` |
| `EDMP_DIABETES1_EV` | Verlaufsdokumentation (Folgedokumentation) | `.EVD1` |

Format: HL7 CDA Release 1 (`<levelone xmlns="urn::hl7-org/cda">`) mit SCIPHOX-Erweiterungen
(`xmlns:sciphox="urn::sciphox-org/sciphox"`). Kopf (`clinical_document_header`): Dokument-ID, Dokumenttyp, Datum,
dokumentierende Ärztin/dokumentierender Arzt (`provider/person` mit BSNR und LANR), Patientin/Patient mit
Versicherungsdaten (`local_header` SSU `insurance` v3: Kostenträger, IK, KTAB, WOP, Versichertennummer,
Versichertenart, Besondere Personengruppe, DMP-Kennzeichnung) und Software (`local_header` SSU `software` v1,
KBV-Prüfnummer, Schema-Version `XSD_EDM1 5.08`). Rumpf: genau sechs `paragraph` (Administrative Daten,
Anamnese- und Befunddaten, Relevante Ereignisse, Medikamente, Schulung, Behandlungsplanung), jeweils mit
`sciphox:Beobachtung`en (`Parameter/@DN`, `Ergebnistext/@V` (0..n), `Ergebniswert/@V @U`, verschachtelte
`Beobachtungen`). „Keine Angabe" bedeutet: die Beobachtung fehlt.

Unterschiede zu DM2 (gleiche Plausibilitätsrichtlinie Anlage 8 für DM1 und DM2, Version 6.0, ab 01.10.2026):

- Anamnese- und Befunddaten zusätzlich **Pathologische Albumin-Kreatinin-Ratio** (Ja / Nein / Nicht untersucht);
  sie und **Injektionsstellen (bei Insulintherapie)** sind bei DM1 immer Pflicht (bedingtes Pflichtfeld „wenn
  Diabetes mellitus Typ 1 dokumentiert").
- Medikamente: nur **Thrombozytenaggregationshemmer** (Mehrfachauswahl); Insulin, Metformin, sonstige antidiabetische
  Medikation, SGLT2-Inhibitor und GLP-1-Rezeptoragonist gibt es nur bei DM2 (nicht in `ParameterDM1.xsd`).
- Behandlungsplanung: „Ophthalmologische Netzhautuntersuchung" (nur EV) und „Behandlung/Mitbehandlung in einer für das
  Diabetische Fußsyndrom qualifizierten Einrichtung" sind Mehrfachauswahlen (Plausibilitätsregeln 21/22,
  Schnittstellenbeschreibung „mehrere Elemente Ergebnistext").
- KBV-Prüfnummer nach Muster `[XYZV]/104/…`, `DMP_Kennzeichnung` `04`.
- Die Schnittstellenbeschreibung nennt noch „Diabetesbezogene stationäre Einweisung"; das Schema V5.08 kennt den
  Parameter nicht mehr, er wird nicht angeboten.

ePA-IG: `ig-dmp_dm1_V_5.json` (api-xds) – `formatCode urn:gematik:ig:DMP-DM1:v5`, `classCode BRI`, `typeCode FPRO`,
`eventCodeList 04` (1.2.276.0.76.5.223, „DM1"), **`mimeType application/hl7-v3`**.

Nicht Gegenstand: der pseudonymisierte a-Datensatz (`_A`, nur für die Datenstelle) wird erkannt und angezeigt,
aber nicht erzeugt; die Übermittlung an die Datenstelle (Verschlüsselung, Begleitdatei, Prüfmodul) ist nicht Teil
der Library.

## 2. Erkennung (`MioDescriptor.matches`)

`CdaXml.documentType(oXml)` (nur bei `levelone` im CDA-R1-Namensraum) passt auf
`/^EDMP_DIABETES1_E[EV](_A)?$/`. Andere eDMP (DM2, KHK, …), CDA R2 (eArztbrief) und FHIR werden nicht erkannt.

## 3. Object Page

Floorplan `sap.uxap.ObjectPageLayout`, Texte deutsch (Standard) und englisch.

- **Header-Titel** (Fragment `medunited.mio.common.view.EdmpHeaderTitle`): `document_type_cd/@DN`, Patientin/Patient,
  Geburtsdatum, Versichertennummer, Status Erst-/Verlaufsdokumentation.
- **Header-Inhalt** (`EdmpHeaderContent`): Dokumentationsdatum, DMP-Fallnummer, Ärztin/Arzt, Kostenträger;
  DM1-spezifisch (View): HbA1c, Blutdruck, HbA1c-Zielwert, Dokumentationsintervall.
- **Dokument** (nur Anlege-Modus, `EdmpDocumentSections`): Dokumenttyp EE/EV, Dokumentationsdatum.
- **Dokumentation** (`EdmpDocumentSections`): je `paragraph` ein Unterabschnitt (Titel `caption_cd/@DN`), Tabelle
  Parameter | Angabe (Ergebnistexte, Wert mit Einheit, Datum, verschachtelte Beobachtungen „Parameter: Wert").
- **Patientin / Patient** (`EdmpParticipantSections`): Versicherte Person (Name, Geburtsdatum, Geschlecht, Anschrift,
  DMP-Fallnummer), Versicherung (Kostenträger, IK, Versichertennummer, Versichertenart, Besondere Personengruppe,
  WOP, DMP-Kennzeichnung).
- **Dokumentierende Ärztin / dokumentierender Arzt** (`EdmpParticipantSections`): Name, LANR, BSNR, Anschrift, Telefon.
- **XML** (`SourceSection`), Footer im Anlege-Modus (`CreateFooter`).

## 4. Bindung an das Dokument

Kein Mapper, kein Builder: Modell `mio` ist ein `sap.ui.model.xml.XMLModel` auf dem eDMP-Dokument
(Namensräume: CDA als Standard, `sciphox`), gesetzt von `CdaObjectPageController`.

- Kopf: absolute Pfade wie `/clinical_document_header/patient/person/person_name/nm/FAM/@V`,
  Versicherung `…/local_header/sciphox:sciphox-ssu/sciphox:GesetzlicheKrankenversicherung/sciphox:Versichertennummer/@V`.
- IDs der Ärztin/des Arztes und Telefon über gefilterte Listenbindungen (`id` mit `@RT EQ 'LANR'` / `'BSNR'`),
  nie über Indexsegmente (fehlende Elemente würden XMLModel zum Absturz bringen).
- Rumpf: Listenbindung `subSections` auf `/body/section/paragraph`, darin Tabelle auf
  `content/local_markup/sciphox:sciphox-ssu/sciphox:Beobachtungen/sciphox:Beobachtung`.
- Formatter (Controller, `CdaXml`): Wert mit Komma und Einheit (`Anzahl` ohne Einheit), Datum, Geschlecht,
  Versichertenart, `tel:`-Präfix entfernen, Kennzahlen über `observationText(caption, parameter)`.
- Wechsel des Dokuments: Zeilen alter Listen werden einmal gegen das neue Dokument aktualisiert, bevor die Liste
  sie entfernt; `CdaObjectPageController` macht XMLModel deshalb tolerant gegen fehlende Knoten.

## 5. Anlege-Modus

Pflicht für eDMP (Dokumentation entsteht in der Praxis). `canCreate: true`, `startCreate(mContext)`:

1. Vorlage `templates/dmp-dm1.xml` (generiert, Kapitel 6) wird mit `FhirXml.fill` gefüllt. Kontext
   (`CdaXml.createContext`): `patient.name.*`, `patient.birthDate`, `patient.address.streetName/houseNumber`
   (aus `line` zerlegt), `patient.identifier.kvid10`, `coverage.payor.display`, `coverage.payor.identifier.iknr`,
   optional `coverage.versichertenart`, `coverage.besonderePersonengruppe` (Standard `00`), `coverage.dmpKennzeichen`
   (Standard `04`), `coverage.wop`, `coverage.period.start/end`; `practitioner.name.*`;
   `organization.address.*`. Geschlecht FHIR → KBV (`female`→`F`, `male`→`M`, `other`→`UN`, `unknown`→`X`) in
   `onCreated`.
2. Alle Kopfdaten sind editierbar. Zusatzdaten (`getAdditionalData`, gespeichert je Karte im Browser):
   eHBA → LANR (`id/1/@EX`); SMC-B → BSNR (`id/0/@EX`), Praxisanschrift, Telefon.
3. Rumpf: je Parameter eine Zeile (`cdaObservationFactory` aus `model/terminology.json`): Einfachauswahl (Select),
   Mehrfachauswahl (MultiComboBox, schreibt `Ergebnistext`-Elemente in Wertelisten-Reihenfolge), Wert mit Einheit
   (Input, bei HbA1c Einheitenwahl `%`/`mmol/mol`, bei eGFR zusätzlich „Nicht bestimmt"), Gruppe (verschachtelte
   Beobachtungen, z. B. „Empfohlene Schulung(en) wahrgenommen"). Felder nur für EE bzw. EV werden je nach
   Dokumenttyp ein-/ausgeblendet.
4. Pflichtfelder (Kopf und Rumpf, `fieldGroupIds="mioRequired"`) stoppen das Hochladen.
5. `beforeSave`: `RT` von Dokument-ID, `set_id` und DMP-Fallnummer = BSNR, `service_tmr` = Dokumentationsdatum,
   Telefon mit `tel:`; `CdaXml.finalize`: nicht zutreffende EE/EV-Beobachtungen entfernen, Werte normalisieren
   (Dezimalpunkt, Nachkommastellen, Körpergewicht dreistellig), Wertebereiche prüfen, leere Angaben entfernen
   (`CdaXml.prune`), Pflichtangaben und leere Abschnitte melden. Fehler → Meldung, kein Upload.
6. `submit(sXml)` mit UTF-8-XML; danach zeigt die Seite das hochgeladene Dokument.

Pflicht im Anlege-Modus: alle Pflichtfelder der Plausibilitätsrichtlinie sowie die bei DM1 stets geltenden
bedingten Pflichtfelder (Pathologische Albumin-Kreatinin-Ratio, Injektionsstellen; in EV zusätzlich Anzahlen,
Netzhautuntersuchung, Empfohlene Schulung(en) wahrgenommen; in EE „Schulung schon vor Einschreibung").
Altersabhängige bedingte Pflichtfelder (Fußstatus und Intervall für künftige Fußinspektionen ab 18 Jahren) sind
optional; sie prüft das KBV-Prüfmodul (Offene Punkte).

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `src/main/ui5/medunited/mio/dmpdm1/MioDescriptor.js` | Vertrag mit MioRegistry |
| `…/library.js`, `manifest.json` | Library-Deklaration |
| `…/view/DmpDm1ObjectPage.view.xml` | Object Page (eDMP-Fragmente aus mio-common + DM1-Kennzahlen) |
| `…/controller/DmpDm1ObjectPage.controller.js` | erweitert `medunited.mio.common.cda.CdaObjectPageController` |
| `…/model/terminology.json` | Felddefinitionen (generiert) |
| `…/templates/dmp-dm1.xml` | Vorlage des Anlege-Modus (generiert) |
| `…/i18n/i18n*.properties` | Texte (de, en) |
| `tools/generate_terminology.py` | erzeugt `terminology.json` und Vorlage aus den KBV-XSD |
| `src/main/resources/mio/dmpdm1/examples/*.xml` | Beispieldaten |

Generierung (reproduzierbar, nur Standardbibliothek):

```
python3 -I tools/generate_terminology.py <entpackt>/Schema src/main/ui5/medunited/mio/dmpdm1
```

Das Skript liest Abschnittsnamen und Dokumenttypen (`DMP_DiabetesMellitus1.xsd`), Parameternamen
(`ParameterDM1.xsd`), Ergebnistexte (`ErgebnistexteDM1.xsd`) und Einheiten (`DMP_DiabetesMellitus1_SSUS.xsd`).
Zuordnung Parameter → Werteliste/Einheit, Einfach/Mehrfach, EE/EV, Pflicht und Wertebereiche stehen nicht im
Schema; sie sind im Skript (`FIELDS`) aus der Schnittstellenbeschreibung (PDF V5.08) und den Plausibilitätsregeln
übernommen und werden gegen das Schema geprüft.
Gegenüber dem DM2-Skript ist zusätzlich `PRUEFNUMMER` (Platzhalter nach dem Muster der DM1-Software-SSU) im
indikationsspezifischen Block parametrisiert; die erzeugte Vorlage wurde (mit Testwerten gefüllt, EE und EV) mit
xmllint gegen `DMP_DiabetesMellitus1.xsd` geprüft.

Gemeinsamer eDMP-Code in mio-common: `cda/CdaXml.js`, `cda/CdaObjectPageController.js`, `cda/i18n/*`,
`view/EdmpHeaderTitle|EdmpHeaderContent|EdmpDocumentSections|EdmpParticipantSections.fragment.xml`.

## 7. Beispieldaten (`src/main/resources/mio/dmpdm1/examples`)

| Datei | Herkunft |
|---|---|
| `dmp-dm1-ee-full.xml` | KBV-Beispiel `278012389_123456_20261012.EED1` (Erstdokumentation, alle Abschnitte) |
| `dmp-dm1-ev-full.xml` | KBV-Beispiel `278012389_123456_20270212.EVD1` (Verlauf, verschachtelte Schulungsgruppe, Anzahlen) |
| `dmp-dm1-ee-minimal.xml` | KBV-Beispiel `…_20261013.EED1`, auf Pflichtangaben reduziert (Albumin-Kreatinin-Ratio und Injektionsstellen bleiben, bei DM1 Pflicht), HbA1c in mmol/mol, eGFR „Nicht bestimmt" |
| `dmp-dm1-created-by-ui.xml` | Ergebnis des echten Anlege-Modus (headless Chrome, wie eine Nutzerin bedient) |

Versicherte Person überall: Erika Musterfrau-Test, 1987-11-23, weiblich, Versichertennummer X110485291; alle
Personen fiktiv; Herkunft als XML-Kommentar am Dateianfang. Kodierung UTF-8 (KBV-Beispiele: ISO-8859-15).

Alle vier Beispiele validieren gegen das KBV-Schema (nicht im Repository, Lizenz ungeklärt):

```
xmllint --noout --schema <entpackt>/Schema/DMP_DiabetesMellitus1.xsd src/main/resources/mio/dmpdm1/examples/*.xml
```

## 8. Tests

- `DmpDm1ExamplesTest` (extends `AbstractMioExampleTest`, 29 Tests): mindestens zwei Beispiele, wohlgeformt,
  MIME-Typ laut IG; je Beispiel: `levelone` im CDA-Namensraum, DM1-Dokumenttyp, DMP-Kennzeichnung 04,
  Testpatientin, sechs Abschnitte in Schemareihenfolge, keine leeren Werte/Platzhalter, Kopf mit BSNR/LANR,
  Telefon-URL, Ort, DMP-Fallnummer, IK, Versichertenart, KBV-Prüfnummer-Muster; Vollbeispiele decken alle
  Abschnitte ab, Minimalbeispiel nutzt die Alternativen und enthält die DM1-Pflichtfelder,
  Medikamente nur Thrombozytenaggregationshemmer, EV mit Netzhautuntersuchung, created-by-ui hat BSNR als `RT`.
- `DmpDm1QUnitTest` (extends `AbstractUi5QUnitTest`, 15 QUnit-Tests in `src/test/ui5/medunited/mio/dmpdm1/test`):
  `MioDescriptor.qunit.js` (Vertrag, alle Beispiele erkannt, Abgrenzung) und `DmpDm1ObjectPage.qunit.js`
  (Anzeige jedes Beispiels über die echte View: Unterabschnitt je Abschnitt, Zeile je Beobachtung, Kopf,
  Kennzahlen, Beteiligte; Anlege-Modus: Vorbelegung aus dem Kontext, EE/EV-Umschaltung, Pflichtfelder,
  Wertebereich, Upload mit normalisierten Werten und BSNR, Zusatzdaten je Karte, Abbrechen; DM1-spezifisch:
  Albumin-Kreatinin-Ratio als Pflichtfeld, Netzhautuntersuchung als Mehrfachauswahl in EV).
- Zusätzlich manuell: Anlege-Ablauf in headless Chrome (eigener statischer Server wie `AbstractUi5QUnitTest`),
  Bildschirmfotos von Anzeige und Anlege-Modus geprüft.
- mio-common: `CdaXml.qunit.js`, `CdaObjectPageController.qunit.js`.

## 9. Offene Punkte

- Keine Prüfung mit dem KBV-Prüfmodul (XPM) bzw. einem Validator (nicht freigegeben); nur XSD-Validierung mit
  xmllint (manuell, Schema nicht im Repository).
- epa4all hat keine KBV-Zertifizierung: die Software-Kennung enthält den Platzhalter `X/104/0001/00/000` (Muster der DM1-Software-SSU: `[XYZV]/104/…`).
  Für die Übermittlung an die Datenstelle ungeeignet; nur für die ePA.
- Bedingte Plausibilitätsregeln (Alter, Abhängigkeiten zwischen Feldern, „Keine"-Ausschlüsse in Mehrfachauswahlen)
  sind nicht umgesetzt.
- Kodierung: erzeugte Dokumente sind UTF-8; die KBV fordert ISO-8859-15 für die Datenstelle.
- Besondere Personengruppe, Versichertenart, WOP und Versicherungszeitraum liefert der Host-Kontext noch nicht
  (Standard `00`, Versichertenart muss gewählt werden).
- Dateiname nach KBV (`BSNR_Fallnummer_JJJJMMTT.EED1`, `CdaXml.fileName`) wird nicht an `submit` übergeben.
- Keine qualifizierte elektronische Signatur.
