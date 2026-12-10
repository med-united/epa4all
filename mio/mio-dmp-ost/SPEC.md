# Spezifikation UI5-Library `medunited.mio.dmpost` (eDMP Osteoporose)

Modul `mio/mio-dmp-ost`, Library `medunited.mio.dmpost`, Descriptor `medunited/mio/dmpost/MioDescriptor`.
Abgeleitet aus der eDMP-Vorlage `mio/mio-dmp-dm2` (dort Kapitel 10); gemeinsamer eDMP-Code liegt in mio-common.

## 1. Fachlicher Gegenstand

Die elektronische DMP-Dokumentation (eDMP) Osteoporose (Anlage 20 DMP-A-RL) nach der **KBV-Schnittstellenbeschreibung
eDMP Osteoporose, Version 1.02 vom 14.11.2025** (Paket `Schnittstelle_OST_V1.02.zip`,
https://update.kbv.de/ita-update/Medizinische-Dokumentationen/Osteoporose/). Es gibt zwei Dokumenttypen:

| `document_type_cd/@V` | Bedeutung | Dateiendung (KBV) |
|---|---|---|
| `EDMP_OST_EE` | Erstmalige Dokumentation (Erstdokumentation) | `.EEOST` |
| `EDMP_OST_EV` | Verlaufsdokumentation (Folgedokumentation) | `.EVOST` |

Format: HL7 CDA Release 1 (`<levelone xmlns="urn::hl7-org/cda">`) mit SCIPHOX-Erweiterungen
(`xmlns:sciphox="urn::sciphox-org/sciphox"`). Kopf wie bei allen eDMP (Dokument-ID, Dokumenttyp, Datum, Ärztin/Arzt mit
BSNR und LANR, Patientin/Patient mit Versicherungsdaten SSU `insurance` v3, Software SSU `software` v1 mit
KBV-Prüfnummer `[XYZV]/109/MMJJ/..` und Schema-Version `XSD_EOST 1.02`). Rumpf: genau sechs `paragraph`:

| Abschnitt (`caption_cd/@DN`) | Parameter |
|---|---|
| Administrative Daten | Einschreibung wegen (Mehrfach) |
| Anamnese- und Befunddaten | Körpergröße, Körpergewicht, Blutdruck systolisch/diastolisch, Raucher, Begleiterkrankungen (Mehrfach), Osteoporosebedingte Fraktur in den letzten 12 Monaten (nur EE), Neu aufgetretene osteoporosebedingte Fraktur seit der letzten Dokumentation (nur EV), Lokalisation der osteoporosebedingten Fraktur (Mehrfach), Stürze in den letzten 6 Monaten (nur EE), Stürze seit der letzten Dokumentation (nur EV) |
| Sonstige Befunde und nichtmedikamentöse Behandlung | Teilnehmerinnen und Teilnehmer ab 70 Jahre: erhöhtes Sturzrisiko, Sturzprophylaxemaßnahme empfohlen, Regelmäßiges körperliches Training (Mehrfach) |
| Medikamentöse Behandlung | Aktuelle osteoporosespezifische Medikation, Dauer der osteoporosespezifischen Medikation |
| Schulungen | Schulung bereits vor Einschreibung in das DMP wahrgenommen (nur EE), Schulung empfohlen, Empfohlene Schulung wahrgenommen (nur EV) |
| Behandlungsplanung | Vom Patienten gewünschte Informationsangebote der Krankenkasse (Mehrfach), Dokumentationsintervall |

Besonderheit: Die Stürze haben die Einheit **`{Anzahl}`** (UCUM-Annotation, `DMP_Osteoporose_SSUS.xsd`), nicht
`Anzahl` wie bei DM2. „Keine Angabe" bedeutet: die Beobachtung fehlt.

ePA-IG: `ig-dmp_ost_V_1.json` (api-xds) – `formatCode urn:gematik:ig:DMP-OST:v1`, `classCode BRI`, `typeCode FPRO`,
`eventCodeList 11` (1.2.276.0.76.5.223, „Osteoporose"), **`mimeType application/hl7-v3`**.
`DMP_Kennzeichnung` in den Versicherungsdaten verwendet dasselbe Codesystem; Vorlage und Beispiele setzen `11`
(das KBV-Beispiel enthält `02`).

Nicht Gegenstand: der pseudonymisierte a-Datensatz (`_A`, nur für die Datenstelle) wird erkannt und angezeigt,
aber nicht erzeugt; die Übermittlung an die Datenstelle ist nicht Teil der Library.

## 2. Erkennung (`MioDescriptor.matches`)

`CdaXml.documentType(oXml)` (nur bei `levelone` im CDA-R1-Namensraum) passt auf `/^EDMP_OST_E[EV](_A)?$/`.
Andere eDMP (DM2, Rheuma, …), CDA R2 (eArztbrief) und FHIR werden nicht erkannt.

## 3. Object Page

Floorplan `sap.uxap.ObjectPageLayout`, Texte deutsch (Standard) und englisch. Aufbau wie DM2 (Fragmente aus mio-common):

- **Header-Titel** (`EdmpHeaderTitle`): `document_type_cd/@DN`, Patientin/Patient, Status Erst-/Verlaufsdokumentation.
- **Header-Inhalt** (`EdmpHeaderContent`): Dokumentationsdatum, DMP-Fallnummer, Ärztin/Arzt, Kostenträger;
  Osteoporose-spezifisch (View): **Osteoporosebedingte Fraktur** (EE: letzte 12 Monate, EV: neu seit letzter
  Dokumentation, mit Lokalisation, z. B. „Ja (Beckenfraktur; Radiusfraktur)"), **Stürze** (EE: letzte 6 Monate,
  EV: seit letzter Dokumentation), **Osteoporosespezifische Medikation**, **Dauer der Medikation**,
  **Dokumentationsintervall**.
- **Dokument** (nur Anlege-Modus), **Dokumentation** (je `paragraph` ein Unterabschnitt, Tabelle Parameter | Angabe),
  **Patientin / Patient**, **Dokumentierende Ärztin / dokumentierender Arzt**, **XML**, Footer im Anlege-Modus.

## 4. Bindung an das Dokument

Kein Mapper, kein Builder: Modell `mio` ist ein `sap.ui.model.xml.XMLModel` auf dem eDMP-Dokument, gesetzt von
`CdaObjectPageController` (Namensräume, tolerante Knotenauflösung, gefilterte Listenbindungen für BSNR/LANR).
Rumpf: Listenbindung auf `/body/section/paragraph`, darin Tabelle auf
`content/local_markup/sciphox:sciphox-ssu/sciphox:Beobachtungen/sciphox:Beobachtung`. Kennzahlen über
`observationText(caption, parameter)` mit Part `view>/source`.

Modulspezifisch im Controller (`DmpOstObjectPage.controller.js`):
- `fmtCdaValue`: `{Anzahl}` wird wie `Anzahl` ohne Einheit angezeigt („12" statt „12 {Anzahl}").
- `_createField`: Eingabezeile der Stürze ohne Einheitentext (der gemeinsame Code würde `{Anzahl}` als Text-Control
  anlegen, das UI5 als Binding interpretiert); das Dokument behält `U="{Anzahl}"` aus der Vorlage.
- `beforeSave`: ruft die gemeinsame Prüfung auf und entfernt `{Anzahl}` aus Bereichsmeldungen.

## 5. Anlege-Modus

Pflicht für eDMP (Dokumentation entsteht in der Praxis). `canCreate: true`, `startCreate(mContext)` wie DM2
(mio-dmp-dm2/SPEC.md Kapitel 5): Vorlage `templates/dmp-ost.xml` (generiert) wird mit `FhirXml.fill` aus dem Kontext
gefüllt (`patient.*`, `coverage.*`, `practitioner.name.*`, `organization.address.*`, FHIR-Namen nach 5.6/5.7),
Geschlecht FHIR → KBV, alle Kopfdaten editierbar, Zusatzdaten je Karte (eHBA → LANR; SMC-B → BSNR, Praxisanschrift,
Telefon), Pflichtfelder stoppen das Hochladen, `beforeSave` setzt BSNR als `RT`, normalisiert Werte, entfernt
Beobachtungen der anderen Dokumentart (EE/EV) und leere Angaben, prüft Pflichtangaben und Wertebereiche.

Felder (aus `model/terminology.json`): Einfachauswahl (Select), Mehrfachauswahl (MultiComboBox: Einschreibung wegen,
Begleiterkrankungen, Lokalisation der Fraktur, Regelmäßiges körperliches Training, Informationsangebote), Werte
(Körpergröße 0,00–2,50 m mit zwei Nachkommastellen, Körpergewicht 0–500 kg dreistellig, Blutdruck 50–300/30–180 mmHg,
Stürze 0–99 ohne Nachkommastellen). Felder nur für EE bzw. EV werden je nach Dokumenttyp ein-/ausgeblendet und
beim Hochladen der anderen Dokumentart entfernt.

Pflicht (Plausibilitätsrichtlinie Anlage 20, V1.1, und indikationsübergreifend wie DM2): alle Felder außer
Lokalisation der Fraktur, Sturzrisiko ab 70 Jahre, Sturzprophylaxemaßnahme und Informationsangebote. Die
„bedingten Pflichtfelder", die nur von EE/EV abhängen (Fraktur 12 Monate / neu, Stürze, Schulung vor Einschreibung,
Empfohlene Schulung wahrgenommen), sind in ihrer Dokumentart Pflicht. Bedingungen auf Alter (≥ 70 Jahre) und auf
andere Antworten (Lokalisation bei Fraktur „Ja", Sturzprophylaxe bei Stürzen > 0 oder Sturzrisiko „Ja",
„Ja" schließt beim Training andere Angaben aus) sind nicht umgesetzt; sie prüft das KBV-Prüfmodul (Offene Punkte).

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `src/main/ui5/medunited/mio/dmpost/MioDescriptor.js` | Vertrag mit MioRegistry |
| `…/library.js`, `manifest.json` | Library-Deklaration |
| `…/view/DmpOstObjectPage.view.xml` | Object Page (eDMP-Fragmente aus mio-common + Osteoporose-Kennzahlen) |
| `…/controller/DmpOstObjectPage.controller.js` | erweitert `medunited.mio.common.cda.CdaObjectPageController` |
| `…/model/terminology.json` | Felddefinitionen (generiert) |
| `…/templates/dmp-ost.xml` | Vorlage des Anlege-Modus (generiert) |
| `…/i18n/i18n*.properties` | Texte (de, en) |
| `tools/generate_terminology.py` | erzeugt `terminology.json` und Vorlage aus den KBV-XSD |
| `src/main/resources/mio/dmpost/examples/*.xml` | Beispieldaten |

Generierung (reproduzierbar, nur Standardbibliothek):

```
python3 -I tools/generate_terminology.py <entpackt>/Schema src/main/ui5/medunited/mio/dmpost
```

Das Skript liest Abschnittsnamen und Dokumenttypen (`DMP_Osteoporose.xsd`), Parameternamen (`ParameterOST.xsd`),
Ergebnistexte (`ErgebnistexteOST.xsd`) und Einheiten (`DMP_Osteoporose_SSUS.xsd`); die Zuordnung (Block „indication
specific", `FIELDS`) stammt aus der Schnittstellenbeschreibung V1.02 und der Plausibilitätsrichtlinie V1.1 und wird
gegen das Schema geprüft. Gegenüber der DM2-Vorlage hat der Block zusätzlich `LIBRARY` (Kommentar der Vorlage) und
`PRUEFNUMMER` (Platzhalter `X/109/0001/00/000`, weil das OST-Schema `/109/` statt `/100/` verlangt).

## 7. Beispieldaten (`src/main/resources/mio/dmpost/examples`)

| Datei | Herkunft |
|---|---|
| `dmp-ost-ee-full.xml` | KBV-Beispiel `278012389_123_20260720.EEOST` (Erstdokumentation, alle Abschnitte, Fraktur mit zwei Lokalisationen, 12 Stürze, zwei Trainingsangaben, drei Informationsangebote) |
| `dmp-ost-ev-full.xml` | KBV-Beispiel `278012389_123_20261020.EVOST` (Verlauf: neue Fraktur, Stürze seit letzter Dokumentation, empfohlene Schulung wahrgenommen) |
| `dmp-ost-ee-minimal.xml` | KBV-Beispiel `…20260720.EEOST`, auf Pflichtangaben reduziert: keine Fraktur (ohne Lokalisation), 0 Stürze (ohne Sturzprophylaxe), keine Medikation, keine Informationsangebote, ohne Titel/Postfach/WOP/Versicherungszeitraum |
| `dmp-ost-created-by-ui.xml` | Ergebnis des echten Anlege-Modus (headless Chrome, wie eine Nutzerin bedient, eigener statischer Server auf zufälligem Port) |

Versicherte Person überall: Erika Musterfrau-Test, 1987-11-23, weiblich, Versichertennummer X110485291; alle
Personen fiktiv; Herkunft als XML-Kommentar am Dateianfang; Kodierung UTF-8 (KBV: ISO-8859-15). Die Angabe
„Teilnehmerinnen und Teilnehmer ab 70 Jahre: erhöhtes Sturzrisiko" der KBV-Beispiele wurde entfernt, weil die
Testpatientin jünger als 70 ist (Plausibilitätsregel: Angabe dann nicht zulässig).

Alle vier Beispiele validieren gegen das KBV-Schema (nicht im Repository, Lizenz ungeklärt):

```
xmllint --noout --schema <entpackt>/Schema/DMP_Osteoporose.xsd src/main/resources/mio/dmpost/examples/*.xml
```

## 8. Tests

- `DmpOstExamplesTest` (extends `AbstractMioExampleTest`, 33 Tests): mindestens zwei Beispiele, wohlgeformt, MIME-Typ
  laut IG; je Beispiel: `levelone` im CDA-Namensraum, OST-Dokumenttyp, DMP-Kennzeichnung 11, Testpatientin, sechs
  Abschnitte in Schemareihenfolge, keine leeren Werte/Platzhalter, Kopf mit BSNR/LANR, Telefon-URL, Ort,
  DMP-Fallnummer, IK, Versichertenart, KBV-Prüfnummer-Muster `/109/`; EE/EV-Felder passend zur Dokumentart, Stürze
  mit `{Anzahl}` und 0–99, kein Sturzrisiko-ab-70-Feld; Vollbeispiele decken alle Abschnitte ab, Minimalbeispiel nur
  Pflichtangaben, created-by-ui mit BSNR als `RT`.
- `DmpOstQUnitTest` (extends `AbstractUi5QUnitTest`, 15 QUnit-Tests in `src/test/ui5/medunited/mio/dmpost/test`):
  `MioDescriptor.qunit.js` (Vertrag, alle Beispiele erkannt, Abgrenzung zu DM2/Rheuma/CDA R2/FHIR) und
  `DmpOstObjectPage.qunit.js` (Anzeige jedes Beispiels über die echte View: Unterabschnitt je Abschnitt, Zeile je
  Beobachtung; Kennzahlen EE/EV/minimal, Anzahl ohne `{Anzahl}`, Beteiligte; Anlege-Modus: Vorbelegung, Zeilen
  inkl. Mehrfachauswahl und Anzahl-Eingabe, EE/EV-Umschaltung mit Upload einer Verlaufsdokumentation, Pflichtfelder,
  Wertebereich Stürze, Upload mit normalisierten Werten und BSNR, Zusatzdaten je Karte, Abbrechen).

## 9. Offene Punkte

- Keine Prüfung mit dem KBV-Prüfmodul (`xpm-dmp-osteoporose-2027.1.0.zip`) bzw. einem Validator (nicht freigegeben);
  nur XSD-Validierung mit xmllint (manuell, Schema nicht im Repository).
- Bedingte Plausibilitätsregeln (Alter ≥ 70, Lokalisation nur bei Fraktur „Ja", Sturzprophylaxe abhängig von Stürzen
  und Sturzrisiko, „Ja" beim Training exklusiv, „Keine"-Ausschlüsse) sind nicht umgesetzt.
- epa4all hat keine KBV-Zertifizierung: Software-Kennung mit Platzhalter `X/109/0001/00/000`; nur für die ePA.
- Kodierung: erzeugte Dokumente sind UTF-8; die KBV fordert ISO-8859-15 für die Datenstelle.
- Besondere Personengruppe, Versichertenart, WOP, Versicherungszeitraum und DMP-Kennzeichnung der Karte liefert der
  Host-Kontext noch nicht (Standard `00` bzw. `11`, Versichertenart muss gewählt werden).
- Die Einheit `{Anzahl}` behandelt dieses Modul selbst (Controller); besser wäre die Behandlung in
  `CdaXml.formatValue`/`CdaObjectPageController` (vorgeschlagene Änderung an mio-common).
- Dateiname nach KBV (`BSNR_Fallnummer_JJJJMMTT.EEOST`) wird nicht an `submit` übergeben; `CdaXml.fileName` liefert
  nur `.EE`/`.EV` plus Suffix.
- Keine qualifizierte elektronische Signatur.
