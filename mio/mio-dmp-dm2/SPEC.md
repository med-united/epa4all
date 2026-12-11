# Spezifikation UI5-Library `medunited.mio.dmpdm2` (eDMP Diabetes mellitus Typ 2)

Modul `mio/mio-dmp-dm2`, Library `medunited.mio.dmpdm2`, Descriptor `medunited/mio/dmpdm2/MioDescriptor`.
Dieses Modul ist die **Vorlage für alle eDMP-Module** (Kapitel 10).

## 1. Fachlicher Gegenstand

Die elektronische DMP-Dokumentation (eDMP) Diabetes mellitus Typ 2 nach der **KBV-Schnittstellenbeschreibung
eDMP Diabetes mellitus Typ 2, Version 6.08** (Paket `Schnittstelle_Diabetes2_V6.08.zip`,
https://update.kbv.de/ita-update/Medizinische-Dokumentationen/Diabetes_m1_m2/). Es gibt zwei Dokumenttypen:

| `document_type_cd/@V` | Bedeutung | Dateiendung (KBV) |
|---|---|---|
| `EDMP_DIABETES2_EE` | Erstmalige Dokumentation (Erstdokumentation) | `.EED2` |
| `EDMP_DIABETES2_EV` | Verlaufsdokumentation (Folgedokumentation) | `.EVD2` |

Format: HL7 CDA Release 1 (`<levelone xmlns="urn::hl7-org/cda">`) mit SCIPHOX-Erweiterungen
(`xmlns:sciphox="urn::sciphox-org/sciphox"`). Kopf (`clinical_document_header`): Dokument-ID, Dokumenttyp, Datum,
dokumentierende Ärztin/dokumentierender Arzt (`provider/person` mit BSNR und LANR), Patientin/Patient mit
Versicherungsdaten (`local_header` SSU `insurance` v3: Kostenträger, IK, KTAB, WOP, Versichertennummer,
Versichertenart, Besondere Personengruppe, DMP-Kennzeichnung) und Software (`local_header` SSU `software` v1,
KBV-Prüfnummer, Schema-Version `XSD_EDM2 6.08`). Rumpf: genau sechs `paragraph` (Administrative Daten,
Anamnese- und Befunddaten, Relevante Ereignisse, Medikamente, Schulung, Behandlungsplanung), jeweils mit
`sciphox:Beobachtung`en (`Parameter/@DN`, `Ergebnistext/@V` (0..n), `Ergebniswert/@V @U`, verschachtelte
`Beobachtungen`). „Keine Angabe" bedeutet: die Beobachtung fehlt.

ePA-IG: `ig-dmp_dm2_V_6.json` (api-xds) – `formatCode urn:gematik:ig:DMP-DM2:v6`, `classCode BRI`, `typeCode FPRO`,
`eventCodeList 01` (1.2.276.0.76.5.223, „DM2"), **`mimeType application/hl7-v3`**.

Nicht Gegenstand: der pseudonymisierte a-Datensatz (`_A`, nur für die Datenstelle) wird erkannt und angezeigt,
aber nicht erzeugt; die Übermittlung an die Datenstelle (Verschlüsselung, Begleitdatei, Prüfmodul) ist nicht Teil
der Library.

## 2. Erkennung (`MioDescriptor.matches`)

`CdaXml.documentType(oXml)` (nur bei `levelone` im CDA-R1-Namensraum) passt auf
`/^EDMP_DIABETES2_E[EV](_A)?$/`. Andere eDMP (DM1, KHK, …), CDA R2 (eArztbrief) und FHIR werden nicht erkannt.

## 3. Object Page

Floorplan `sap.uxap.ObjectPageLayout`, Texte deutsch (Standard) und englisch.

- **Header-Titel** (Fragment `medunited.mio.common.view.EdmpHeaderTitle`): `document_type_cd/@DN`, Patientin/Patient,
  Geburtsdatum, Versichertennummer, Status Erst-/Verlaufsdokumentation.
- **Header-Inhalt** (`EdmpHeaderContent`): Dokumentationsdatum, DMP-Fallnummer, Ärztin/Arzt, Kostenträger;
  DM2-spezifisch (View): HbA1c, Blutdruck, HbA1c-Zielwert, Dokumentationsintervall.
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

1. Vorlage `templates/dmp-dm2.xml` (generiert, Kapitel 6) wird mit `FhirXml.fill` gefüllt. Kontext
   (`CdaXml.createContext`): `patient.name.*`, `patient.birthDate`, `patient.address.streetName/houseNumber`
   (aus `line` zerlegt), `patient.identifier.kvid10`, `coverage.payor.display`, `coverage.payor.identifier.iknr`,
   optional `coverage.versichertenart`, `coverage.besonderePersonengruppe` (Standard `00`), `coverage.dmpKennzeichen`
   (Standard `01`), `coverage.wop`, `coverage.period.start/end`; `practitioner.name.*`;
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

Bedingte Pflichtfelder der Plausibilitätsprüfung (z. B. Fußstatus ab 18 Jahren, Injektionsstellen bei
Insulintherapie) sind optional; sie prüft das KBV-Prüfmodul (Offene Punkte).

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `src/main/ui5/medunited/mio/dmpdm2/MioDescriptor.js` | Vertrag mit MioRegistry |
| `…/library.js`, `manifest.json` | Library-Deklaration |
| `…/view/DmpDm2ObjectPage.view.xml` | Object Page (eDMP-Fragmente aus mio-common + DM2-Kennzahlen) |
| `…/controller/DmpDm2ObjectPage.controller.js` | erweitert `medunited.mio.common.cda.CdaObjectPageController` |
| `…/model/terminology.json` | Felddefinitionen (generiert) |
| `…/templates/dmp-dm2.xml` | Vorlage des Anlege-Modus (generiert) |
| `…/i18n/i18n*.properties` | Texte (de, en) |
| `tools/generate_terminology.py` | erzeugt `terminology.json` und Vorlage aus den KBV-XSD |
| `src/main/resources/mio/dmpdm2/examples/*.xml` | Beispieldaten |

Generierung (reproduzierbar, nur Standardbibliothek):

```
python3 -I tools/generate_terminology.py <entpackt>/Schema src/main/ui5/medunited/mio/dmpdm2
```

Das Skript liest Abschnittsnamen und Dokumenttypen (`DMP_DiabetesMellitus2.xsd`), Parameternamen
(`ParameterDM2.xsd`), Ergebnistexte (`ErgebnistexteDM2.xsd`) und Einheiten (`DMP_DiabetesMellitus2_SSUS.xsd`).
Zuordnung Parameter → Werteliste/Einheit, Einfach/Mehrfach, EE/EV, Pflicht und Wertebereiche stehen nicht im
Schema; sie sind im Skript (`FIELDS`) aus der Schnittstellenbeschreibung (PDF V6.08) und den Plausibilitätsregeln
übernommen und werden gegen das Schema geprüft.

Gemeinsamer eDMP-Code in mio-common: `cda/CdaXml.js`, `cda/CdaObjectPageController.js`, `cda/i18n/*`,
`view/EdmpHeaderTitle|EdmpHeaderContent|EdmpDocumentSections|EdmpParticipantSections.fragment.xml`.

## 7. Beispieldaten (`src/main/resources/mio/dmpdm2/examples`)

| Datei | Herkunft |
|---|---|
| `dmp-dm2-ee-full.xml` | KBV-Beispiel `278012389_123456_20261012.EED2` (Erstdokumentation, alle Abschnitte) |
| `dmp-dm2-ev-full.xml` | KBV-Beispiel `278012389_123456_20270212.EVD2` (Verlauf, verschachtelte Schulungsgruppe, Anzahlen) |
| `dmp-dm2-ee-minimal.xml` | KBV-Beispiel `…_20261013.EED2`, auf Pflichtangaben reduziert, HbA1c in mmol/mol, eGFR „Nicht bestimmt" |
| `dmp-dm2-created-by-ui.xml` | Ergebnis des echten Anlege-Modus (headless Chrome, wie eine Nutzerin bedient) |

Versicherte Person überall: Erika Musterfrau-Test, 1987-11-23, weiblich, Versichertennummer X110485291; alle
Personen fiktiv; Herkunft als XML-Kommentar am Dateianfang. Kodierung UTF-8 (KBV-Beispiele: ISO-8859-15).

Alle vier Beispiele validieren gegen das KBV-Schema (nicht im Repository, Lizenz ungeklärt):

```
xmllint --noout --schema <entpackt>/Schema/DMP_DiabetesMellitus2.xsd src/main/resources/mio/dmpdm2/examples/*.xml
```

## 8. Tests

- `DmpDm2ExamplesTest` (extends `AbstractMioExampleTest`, 29 Tests): mindestens zwei Beispiele, wohlgeformt,
  MIME-Typ laut IG; je Beispiel: `levelone` im CDA-Namensraum, DM2-Dokumenttyp, DMP-Kennzeichnung 01,
  Testpatientin, sechs Abschnitte in Schemareihenfolge, keine leeren Werte/Platzhalter, Kopf mit BSNR/LANR,
  Telefon-URL, Ort, DMP-Fallnummer, IK, Versichertenart, KBV-Prüfnummer-Muster; Vollbeispiele decken alle
  Abschnitte ab, Minimalbeispiel nutzt die Alternativen, created-by-ui hat BSNR als `RT`.
- `DmpDm2QUnitTest` (extends `AbstractUi5QUnitTest`, 15 QUnit-Tests in `src/test/ui5/medunited/mio/dmpdm2/test`):
  `MioDescriptor.qunit.js` (Vertrag, alle Beispiele erkannt, Abgrenzung) und `DmpDm2ObjectPage.qunit.js`
  (Anzeige jedes Beispiels über die echte View: Unterabschnitt je Abschnitt, Zeile je Beobachtung, Kopf,
  Kennzahlen, Beteiligte; Anlege-Modus: Vorbelegung aus dem Kontext, EE/EV-Umschaltung, Pflichtfelder,
  Wertebereich, Upload mit normalisierten Werten und BSNR, Zusatzdaten je Karte, Abbrechen).
- mio-common: `CdaXml.qunit.js`, `CdaObjectPageController.qunit.js`.

## 9. Offene Punkte

- Keine Prüfung mit dem KBV-Prüfmodul (XPM) bzw. einem Validator (nicht freigegeben); nur XSD-Validierung mit
  xmllint (manuell, Schema nicht im Repository).
- epa4all hat keine KBV-Zertifizierung: die Software-Kennung enthält den Platzhalter `X/100/0001/00/000`.
  Für die Übermittlung an die Datenstelle ungeeignet; nur für die ePA.
- Bedingte Plausibilitätsregeln (Alter, Abhängigkeiten zwischen Feldern, „Keine"-Ausschlüsse in Mehrfachauswahlen)
  sind nicht umgesetzt.
- Kodierung: erzeugte Dokumente sind UTF-8; die KBV fordert ISO-8859-15 für die Datenstelle.
- Besondere Personengruppe, Versichertenart, WOP und Versicherungszeitraum liefert der Host-Kontext noch nicht
  (Standard `00`, Versichertenart muss gewählt werden).
- Dateiname nach KBV (`BSNR_Fallnummer_JJJJMMTT.EED2`, `CdaXml.fileName`) wird nicht an `submit` übergeben.
- Keine qualifizierte elektronische Signatur.

## 10. Vorlage für weitere eDMP-Module

Gilt für asthma, brk, copd, cr, depression, dm1, hi, khk, ost, rheuma. Kopf, Versicherung, Software, Absatz-Struktur
und Anlege-Logik sind für alle eDMP gleich und liegen in mio-common.

**Übernehmen (kopieren und umbenennen, `dm2`/`DmpDm2` → Indikation):**
`pom.xml` (artifactId, description), `library.js`, `manifest.json`, `MioDescriptor.js`, `view/*ObjectPage.view.xml`,
`controller/*ObjectPage.controller.js`, `i18n/*`, `tools/generate_terminology.py`,
`src/test/java/…/<Name>ExamplesTest.java`, `<Name>QUnitTest.java`, `src/test/ui5/…/test/*` und diese SPEC.md.

**Ändern:**

1. `MioDescriptor`: `id` (`dmp-<ind>`), `library`, `igs` (`dmp_<ind>_V_<n>` aus api-xds `ig-schema`), `mimeType`
   laut IG (bisher `application/hl7-v3`), `viewName`, `createTitle`, `examples`, Regex der Dokumenttypen
   (z. B. `^EDMP_KHK_E[EV](_A)?$`; Brustkrebs hat andere Typen, z. B. `DMP_BRK_EE_…`).
2. `tools/generate_terminology.py`, Block „indication specific": XSD-Dateinamen, `DOCUMENT_TYPES` (Code + DN wie
   in den KBV-Beispielen), `XSD_SOFTWARE`, `DMP_INDICATOR` (eventCodeList der IG), `FIELDS` (Abschnitte, Parameter,
   Wertelisten, Einheiten mit Nachkommastellen/Bereich/Auffüllung, `documentKinds`, `required`, Gruppen; Arten
   `text`, `value`, `group`, `date` für `Zeitpunkt_dttm`). Quelle: KBV-Schnittstellenpaket der Indikation (Schema,
   PDF, Plausibilitätsregeln). Dann Skript ausführen.
3. View: indikationsspezifische Kennzahlen im Header (Formatter über `observationText(caption, parameter)`),
   Controller: Bundle-Name, Vorlage, Terminologie-URL, Kennzahl-Formatter.
4. i18n: Titel, Anlege-Titel, Kennzahlen.
5. Beispiele: aus den KBV-Beispieldateien des Pakets ableiten (Testpatientin, UTF-8, Herkunftskommentar, voll + minimal,
   ggf. EE + EV), mit xmllint gegen das KBV-Schema prüfen; created-by-ui mit dem echten Anlege-Modus erzeugen.
6. Tests: erwartete Abschnittsnamen, Dokumenttypen, Parameter der Vollbeispiele, Kennzahlen, auszufüllende
   Pflichtfelder in `<Name>ObjectPage.qunit.js`.

**Wiederverwenden aus mio-common (nicht kopieren):** `cda/CdaXml.js` (Lesen, Formatieren, `setTexts`, `prune`,
`finalize`, `createContext`, Geschlecht, Dateiname), `cda/CdaObjectPageController.js` (Namensräume, Terminologie,
Anlege-Modus, Zusatzdaten BSNR/LANR, `beforeSave`, Zeilen-Factory, Formatter), `cda/i18n`, Fragmente
`EdmpHeaderTitle`, `EdmpHeaderContent`, `EdmpDocumentSections`, `EdmpParticipantSections`, `SourceSection`,
`CreateFooter`. Änderungen daran betreffen alle eDMP-Module und brauchen grüne mio-common-Tests.
