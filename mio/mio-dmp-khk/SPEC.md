# Spezifikation UI5-Library `medunited.mio.dmpkhk` (eDMP Koronare Herzkrankheit)

Modul `mio/mio-dmp-khk`, Library `medunited.mio.dmpkhk`, Descriptor `medunited/mio/dmpkhk/MioDescriptor`.
Abgeleitet aus der eDMP-Vorlage `mio/mio-dmp-dm2` (dortige SPEC.md, Kapitel 10); gemeinsamer eDMP-Code liegt in mio-common.

## 1. Fachlicher Gegenstand

Die elektronische DMP-Dokumentation (eDMP) Koronare Herzkrankheit (KHK) nach der **KBV-Schnittstellenbeschreibung
eDMP Koronare Herzkrankheit, Version 4.17 vom 14.11.2025** (Paket `Schnittstelle_KHK_V4.17.zip`,
https://update.kbv.de/ita-update/Medizinische-Dokumentationen/KHK/) und der Plausibilitätsrichtlinie KHK
(`EXT_ITA_VGEX_Plausi_eDMP_KHK.pdf`, Version 5.0, anzuwenden ab 01.10.2026; Anlage 6 der DMP-A-RL). Es gibt zwei
Dokumenttypen:

| `document_type_cd/@V` | Bedeutung | Dateiendung (KBV) |
|---|---|---|
| `EDMP_KHK_EE` | Erstmalige Dokumentation Koronare Herzkrankheit (Erstdokumentation) | `.EEKHK` |
| `EDMP_KHK_EV` | Verlaufsdokumentation Koronare Herzkrankheit (Folgedokumentation) | `.EVKHK` |

Format: HL7 CDA Release 1 (`<levelone xmlns="urn::hl7-org/cda">`) mit SCIPHOX-Erweiterungen
(`xmlns:sciphox="urn::sciphox-org/sciphox"`). Kopf (`clinical_document_header`): Dokument-ID, Dokumenttyp, Datum,
dokumentierende Ärztin/dokumentierender Arzt (`provider/person` mit BSNR und LANR), Patientin/Patient mit
Versicherungsdaten (`local_header` SSU `insurance` v3: Kostenträger, IK, KTAB, WOP, Versichertennummer,
Versichertenart, Besondere Personengruppe, DMP-Kennzeichnung) und Software (`local_header` SSU `software` v1,
KBV-Prüfnummer `[XYZV]/102/…`, Schema-Version `XSD_EKHK 4.17`). Rumpf: genau sechs `paragraph` (Administrative Daten,
Anamnese- und Befunddaten, Relevante Ereignisse, Medikamente, Schulung, Behandlungsplanung), jeweils mit
`sciphox:Beobachtung`en (`Parameter/@DN`, `Ergebnistext/@V` (0..n), `Ergebniswert/@V @U`, verschachtelte
`Beobachtungen`). „Keine Angabe" bedeutet: die Beobachtung fehlt.

ePA-IG: `ig-dmp_khk_V_4.json` (api-xds, igVersion 3.0.0) – `formatCode urn:gematik:ig:DMP-KHK:v4`, `classCode BRI`,
`typeCode FPRO`, `eventCodeList 03` (1.2.276.0.76.5.223, „KHK"), **`mimeType application/hl7-v3`**.

Indikationsspezifische Parameter (Anlage 6): Angina pectoris (CCS), LDL-Cholesterin (mg/dl, mmol/l oder „Nicht
bestimmt"), Relevante Ereignisse, Herzinfarkt innerhalb der letzten 12 Monate, ungeplante stationäre Behandlung
wegen KHK (nur EV), Thrombozytenaggregationshemmer, Betablocker, ACE-Hemmer, aktuelle Statin-Dosis, Therapiestrategie
Statin, Grund für niedrige Statin-Dosis, Schulung vor Einschreibung (nur EE), Schulung empfohlen, empfohlene
Schulung(en) wahrgenommen (nur EV, in KHK ein einfacher Ergebnistext, keine Gruppe wie bei DM2), regelmäßiges
sportliches Training.

Nicht Gegenstand: der pseudonymisierte a-Datensatz (`_A`, nur für die Datenstelle) wird erkannt und angezeigt,
aber nicht erzeugt; die Übermittlung an die Datenstelle (Verschlüsselung, Begleitdatei, Prüfmodul) ist nicht Teil
der Library.

## 2. Erkennung (`MioDescriptor.matches`)

`CdaXml.documentType(oXml)` (nur bei `levelone` im CDA-R1-Namensraum) passt auf
`/^EDMP_KHK_E[EV](_A)?$/`. Andere eDMP (DM2, HI, …), CDA R2 (eArztbrief) und FHIR werden nicht erkannt.

## 3. Object Page

Floorplan `sap.uxap.ObjectPageLayout`, Texte deutsch (Standard) und englisch.

- **Header-Titel** (Fragment `medunited.mio.common.view.EdmpHeaderTitle`): `document_type_cd/@DN`, Patientin/Patient,
  Geburtsdatum, Versichertennummer, Status Erst-/Verlaufsdokumentation.
- **Header-Inhalt** (`EdmpHeaderContent`): Dokumentationsdatum, DMP-Fallnummer, Ärztin/Arzt, Kostenträger;
  KHK-spezifisch (View): LDL-Cholesterin, Blutdruck, Angina pectoris, Statin-Dosis, Dokumentationsintervall.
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
  Versichertenart, `tel:`-Präfix entfernen, Kennzahlen über `observationText(caption, parameter)`
  (`fmtLdl`, `fmtBloodPressure`, `fmtAnginaPectoris`, `fmtStatinDose`, `fmtInterval`).
- Wechsel des Dokuments: Zeilen alter Listen werden einmal gegen das neue Dokument aktualisiert, bevor die Liste
  sie entfernt; `CdaObjectPageController` macht XMLModel deshalb tolerant gegen fehlende Knoten.

## 5. Anlege-Modus

Pflicht für eDMP (Dokumentation entsteht in der Praxis). `canCreate: true`, `startCreate(mContext)`:

1. Vorlage `templates/dmp-khk.xml` (generiert, Kapitel 6) wird mit `FhirXml.fill` gefüllt. Kontext
   (`CdaXml.createContext`): `patient.name.*`, `patient.birthDate`, `patient.address.streetName/houseNumber`
   (aus `line` zerlegt), `patient.identifier.kvid10`, `coverage.payor.display`, `coverage.payor.identifier.iknr`,
   optional `coverage.versichertenart`, `coverage.besonderePersonengruppe` (Standard `00`), `coverage.dmpKennzeichen`
   (Standard `03` = KHK), `coverage.wop`, `coverage.period.start/end`; `practitioner.name.*`;
   `organization.address.*`. Geschlecht FHIR → KBV (`female`→`F`, `male`→`M`, `other`→`UN`, `unknown`→`X`) in
   `onCreated`.
2. Alle Kopfdaten sind editierbar. Zusatzdaten (`getAdditionalData`, gespeichert je Karte im Browser):
   eHBA → LANR (`id/1/@EX`); SMC-B → BSNR (`id/0/@EX`), Praxisanschrift, Telefon.
3. Rumpf: je Parameter eine Zeile (`cdaObservationFactory` aus `model/terminology.json`): Einfachauswahl (Select),
   Mehrfachauswahl (MultiComboBox, schreibt `Ergebnistext`-Elemente in Wertelisten-Reihenfolge), Wert mit Einheit
   (Input, bei LDL-Cholesterin Einheitenwahl `mg/dl` (0–999, ganzzahlig) / `mmol/l` (0,0–25,9, eine Nachkommastelle)
   und Alternative „Nicht bestimmt"; Anzahl ungeplanter stationärer Behandlungen 0–99). Einfachauswahl laut
   Plausibilitätsrichtlinie („Genau eine Angabe"): Raucher, Angina pectoris, Herzinfarkt in 12 Monaten,
   Therapiestrategie Statin, Grund für niedrige Statin-Dosis, Schulungsfelder, Dokumentationsintervall;
   Mehrfachauswahl („Mehrfachnennungen sind möglich"): Einschreibung wegen, Begleiterkrankungen, Relevante Ereignisse,
   Thrombozytenaggregationshemmer, Betablocker, ACE-Hemmer, Statin-Dosis, Informationsangebote, sportliches Training.
   Felder nur für EE („Schulung bereits vor Einschreibung in DMP wahrgenommen") bzw. EV („Ungeplante stationäre
   Behandlung wegen KHK …", „Empfohlene Schulung(en) wahrgenommen") werden je nach Dokumenttyp ein-/ausgeblendet und
   beim Speichern aus dem jeweils anderen Typ entfernt.
4. Pflichtfelder (Kopf und Rumpf, `fieldGroupIds="mioRequired"`) stoppen das Hochladen.
5. `beforeSave`: `RT` von Dokument-ID, `set_id` und DMP-Fallnummer = BSNR, `service_tmr` = Dokumentationsdatum,
   Telefon mit `tel:`; `CdaXml.finalize`: nicht zutreffende EE/EV-Beobachtungen entfernen, Werte normalisieren
   (Dezimalpunkt, Nachkommastellen, Körpergewicht dreistellig, LDL in mmol/l mit einer Nachkommastelle),
   Wertebereiche prüfen, leere Angaben entfernen
   (`CdaXml.prune`), Pflichtangaben und leere Abschnitte melden. Fehler → Meldung, kein Upload.
6. `submit(sXml)` mit UTF-8-XML; danach zeigt die Seite das hochgeladene Dokument.

Pflichtfelder laut Plausibilitätsrichtlinie KHK V5.0: alle Felder außer „Aktuelle Therapiestrategie Statin" (9b,
bedingt: nur bei Statin-Dosis Hoch/Moderat/Niedrig) und „Grund für niedrige Statin-Dosis" (9c, bedingt: nur bei
„Niedrig") sowie den Informationsangeboten der Krankenkasse; die EE-/EV-Felder 10a, 5 und 12 sind im jeweiligen
Dokumenttyp Pflicht. Die bedingten Felder 9b/9c sind optional; sie und die Ausschlussregeln in Mehrfachauswahlen
(z. B. „Ja" nicht zusammen mit „Nein" bei Betablocker) prüft das KBV-Prüfmodul (Offene Punkte).

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `src/main/ui5/medunited/mio/dmpkhk/MioDescriptor.js` | Vertrag mit MioRegistry |
| `…/library.js`, `manifest.json` | Library-Deklaration |
| `…/view/DmpKhkObjectPage.view.xml` | Object Page (eDMP-Fragmente aus mio-common + KHK-Kennzahlen) |
| `…/controller/DmpKhkObjectPage.controller.js` | erweitert `medunited.mio.common.cda.CdaObjectPageController` |
| `…/model/terminology.json` | Felddefinitionen (generiert) |
| `…/templates/dmp-khk.xml` | Vorlage des Anlege-Modus (generiert) |
| `…/i18n/i18n*.properties` | Texte (de, en) |
| `tools/generate_terminology.py` | erzeugt `terminology.json` und Vorlage aus den KBV-XSD |
| `src/main/resources/mio/dmpkhk/examples/*.xml` | Beispieldaten |

Generierung (reproduzierbar, nur Standardbibliothek):

```
python3 -I tools/generate_terminology.py <entpackt>/Schema src/main/ui5/medunited/mio/dmpkhk
```

Das Skript liest Abschnittsnamen und Dokumenttypen (`DMP_KoronareHerzkrankheit.xsd`), Parameternamen
(`ParameterKHK.xsd`), Ergebnistexte (`ErgebnistexteKHK.xsd`) und Einheiten (`DMP_KoronareHerzkrankheit_SSUS.xsd`).
Zuordnung Parameter → Werteliste/Einheit, Einfach/Mehrfach, EE/EV, Pflicht und Wertebereiche stehen nicht im
Schema; sie sind im Skript (`FIELDS`) aus der Schnittstellenbeschreibung (PDF V4.17), der Plausibilitätsrichtlinie
KHK V5.0 und der indikationsübergreifenden Richtlinie (Körpergröße, Gewicht, Blutdruck wie DM2) übernommen und werden
gegen das Schema geprüft. Gegenüber der DM2-Vorlage zusätzlich im indikationsspezifischen Block: `PRUEFNUMMER`
(Platzhalter `X/102/0001/00/000`, das KHK-Schema verlangt `/102/` statt `/100/`). Bei Abweichungen zwischen PDF und
Schema gilt das Schema (z. B. Parametername „Grund für niedrige Statin-Dosis" statt „Grund für moderate oder
niedrige Statin-Dosis", Werte der Therapiestrategie ohne „Feste Hochdosis-Strategie").

Gemeinsamer eDMP-Code in mio-common (unverändert genutzt): `cda/CdaXml.js`, `cda/CdaObjectPageController.js`, `cda/i18n/*`,
`view/EdmpHeaderTitle|EdmpHeaderContent|EdmpDocumentSections|EdmpParticipantSections.fragment.xml`.

## 7. Beispieldaten (`src/main/resources/mio/dmpkhk/examples`)

| Datei | Herkunft |
|---|---|
| `dmp-khk-ee-full.xml` | KBV-Beispiel `278012389_0032_20261012.EEKHK` (Erstdokumentation, alle Abschnitte); Statin-Dosis „Moderat" → „Niedrig" (Regel 9c: Grund nur bei niedriger Dosis) |
| `dmp-khk-ev-full.xml` | KBV-Beispiel `278012389_0032_20270212.EVKHK` (Verlauf, ungeplante stationäre Behandlung, empfohlene Schulung wahrgenommen) |
| `dmp-khk-ev-minimal.xml` | KBV-Beispiel `278012389_0032_20270217.EVKHK`, auf Pflichtangaben reduziert, LDL „Nicht bestimmt", „Nein"/„Keine"-Alternativen, kein Statin (daher ohne 9b/9c) |
| `dmp-khk-created-by-ui.xml` | Ergebnis des echten Anlege-Modus (headless Chrome, wie eine Nutzerin bedient; LDL in mmol/l) |

Versicherte Person überall: Erika Musterfrau-Test, 1987-11-23, weiblich, Versichertennummer X110485291; alle
Personen fiktiv; Herkunft als XML-Kommentar am Dateianfang. Kodierung UTF-8 (KBV-Beispiele: ISO-8859-15).
`DMP_Kennzeichnung` ist überall `03` (KHK, eventCodeList der IG); die KBV-Beispiele enthalten `02`.

Alle vier Beispiele validieren gegen das KBV-Schema (nicht im Repository, Lizenz ungeklärt):

```
xmllint --noout --schema <entpackt>/Schema/DMP_KoronareHerzkrankheit.xsd src/main/resources/mio/dmpkhk/examples/*.xml
```

## 8. Tests

- `DmpKhkExamplesTest` (extends `AbstractMioExampleTest`, 29 Tests): mindestens zwei Beispiele, wohlgeformt,
  MIME-Typ laut IG; je Beispiel: `levelone` im CDA-Namensraum, KHK-Dokumenttyp, DMP-Kennzeichnung 03,
  Testpatientin, sechs Abschnitte in Schemareihenfolge, keine leeren Werte/Platzhalter, Kopf mit BSNR/LANR,
  Telefon-URL, Ort, DMP-Fallnummer, IK, Versichertenart, KBV-Prüfnummer-Muster (`/102/`); Vollbeispiele decken alle
  Abschnitte und die EE-/EV-Felder ab, Minimalbeispiel nutzt die Alternativen, created-by-ui hat BSNR als `RT` und LDL
  in mmol/l.
- `DmpKhkQUnitTest` (extends `AbstractUi5QUnitTest`, 15 QUnit-Tests in `src/test/ui5/medunited/mio/dmpkhk/test`):
  `MioDescriptor.qunit.js` (Vertrag, alle Beispiele erkannt, Abgrenzung) und `DmpKhkObjectPage.qunit.js`
  (Anzeige jedes Beispiels über die echte View: Unterabschnitt je Abschnitt, Zeile je Beobachtung, Kopf,
  Kennzahlen, Beteiligte, Anzahl ohne Einheit, Mehrfachangaben; Anlege-Modus: Vorbelegung aus dem Kontext,
  DMP-Kennzeichnung 03, LDL-Einheitenwahl und „Nicht bestimmt", EE/EV-Umschaltung, Pflichtfelder (bedingte Felder
  9b/9c nicht markiert), Wertebereich, Upload mit normalisierten Werten (LDL `2.6 mmol/l`) und BSNR, EE/EV-fremde
  Felder entfernt, Zusatzdaten je Karte, Abbrechen).
- mio-common: `CdaXml.qunit.js`, `CdaObjectPageController.qunit.js`.

## 9. Offene Punkte

- Keine Prüfung mit dem KBV-Prüfmodul (XPM) bzw. einem Validator (nicht freigegeben); nur XSD-Validierung mit
  xmllint (manuell, Schema nicht im Repository).
- epa4all hat keine KBV-Zertifizierung: die Software-Kennung enthält den Platzhalter `X/102/0001/00/000`.
  Für die Übermittlung an die Datenstelle ungeeignet; nur für die ePA.
- Bedingte Plausibilitätsregeln sind nicht umgesetzt: 9b/9c abhängig von der Statin-Dosis, Ausschlüsse in
  Mehrfachauswahlen („Nein" bei Relevante Ereignisse allein, „Ja" bei Betablocker/sportlichem Training allein,
  „Ja" nicht mit „Nein"/„Kontraindikation" bei Thrombozytenaggregationshemmern und ACE-Hemmern, Statin-Dosis
  Hoch/Moderat/Niedrig allein, „Keine der genannten Erkrankungen" allein).
- Die KBV-Beispieldateien selbst verletzen teils die Plausibilitätsrichtlinie V5.0 (Grund für niedrige Statin-Dosis
  bei „Moderat", DMP-Kennzeichnung `02`); in den abgeleiteten Beispielen korrigiert (Kapitel 7).
- Das Paket `xpm-dmp-khk-2027.1.0.zip` (KBV-Prüfmodul) wurde nicht ausgeführt.
- Kodierung: erzeugte Dokumente sind UTF-8; die KBV fordert ISO-8859-15 für die Datenstelle.
- Besondere Personengruppe, Versichertenart, WOP und Versicherungszeitraum liefert der Host-Kontext noch nicht
  (Standard `00`, Versichertenart muss gewählt werden).
- Dateiname nach KBV (`BSNR_Fallnummer_JJJJMMTT.EEKHK`, `CdaXml.fileName`) wird nicht an `submit` übergeben.
- Keine qualifizierte elektronische Signatur.
