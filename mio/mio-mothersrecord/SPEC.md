# Spezifikation UI5-Library `medunited.mio.mothersrecord` (MIO Mutterpass)

Modul `mio/mio-mothersrecord` · nach dem Muster von `mio/mio-vaccination` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Elektronischer Mutterpass (Mutterschafts-Richtlinien des G-BA, Anlage 3) |
| Spezifikation | KBV MIO Mutterpass 1.0.0 und 1.1.0 – <https://mio.kbv.de/display/MP1X0> |
| FHIR-Pakete | `kbv.mio.mutterpass` 1.0.0 und 1.1.0 (<https://simplifier.net/packages/kbv.mio.mutterpass>), Basis `kbv.basis` 1.1.3, `de.basisprofil.r4` 0.9.13 |
| ePA-IGs | `ig-mothersrecord.json` (1.0.0, formatCode `urn:gematik:ig:Mutterpass:v1.0.0`) und `ig-mothersrecord_V_1_1_0.json` (1.1.0, formatCode `urn:gematik:ig:Mutterpass:v1.1.0`), beide igVersion 3.0.0 |
| classCode / typeCode | `AUS` (Medizinischer Ausweis) / `GEBU` (Schwangerschafts- und Geburtsdokumentation) |
| MIME-Typ beim Upload | `application/fhir+xml` (beide IGs erlauben zusätzlich `application/pkcs7-mime`) |

Ein Mutterpass-Dokument ist ein FHIR-`Bundle` (type `document`) mit Profil `KBV_PR_MIO_MR_Bundle`. Die
`Composition` (SNOMED 736377005 „Mutterpasseintrag“, Pflicht-Extension `KBV_EX_MIO_MR_Comments` mit den drei
Hinweistexten) gliedert das Dokument in Sections mit festem Titel (geschlossenes Slicing nach `title`), z. B.
„Anamnese und allgemeine Befunde“, „Untersuchungen“ › „Gravidogramm“, „Ultraschall“ › „II. Screening“,
„Abschluss-Untersuchung/Epikrise“ › „Geburt“ › „Angaben zum Kind“ › „Apgar-Score“. Die Einträge sind überwiegend
`Observation`s, dazu `ClinicalImpression` (u. a. Gravidogramm-Eintrag, Untersuchungen nach der Entbindung),
`DiagnosticReport` (Ultraschall), `Procedure`, `Encounter`, `Appointment`, `Patient_Mother`, `Patient_Child`.
Ein Dokument enthält nicht den ganzen Mutterpass, sondern einen oder mehrere Einträge.

Beide Versionen werden in einer Library angezeigt. Unterschiede, die die Anzeige berühren: SNOMED-Version
20200731 (1.0.0) bzw. 20210731 (1.1.0), Section-Titel „Cardiotokographie“ (1.0.0) bzw. „Cardiotokografie“
(1.1.0), in 1.1.0 eigene Section „Stationäre Behandlung“ und Aufteilung der Untersuchungen nach der Entbindung
in Mutter und Kind.

## 2. Erkennung (`MioDescriptor.matches`)

Wurzelelement `Bundle` im Namespace `http://hl7.org/fhir` und ein `meta/profile`, das genau
`https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_MR_Bundle` ist oder damit plus `|` beginnt
(jede Version). `MioDescriptor.igFor(oXml)` liefert das IG der Dokumentversion (`|1.0.x` → `mothersrecord`,
sonst `mothersrecord_V_1_1_0`). `igs[0]` = `mothersrecord_V_1_1_0`, weil der Anlege-Modus 1.1.0 schreibt.

## 3. Object Page

```
┌ Header Title ───────────────────────────────────────────────────────────┐
│ Mutterpass                                                   [MIO 1.1.0]
│ Erika Musterfrau-Test · 23.11.1987 · X110485291                          │
├ Header Content ─────────────────────────────────────────────────────────┤
│ KVNR, Alter │ Errechneter Termin │ Gravida / Para │ Letzte Vorsorgeuntersuchung (Datum · SSW) │ Ausgestellt am, Verantwortlich
├ Anchor Bar ─────────────────────────────────────────────────────────────┤
│ Termine · Terminbestimmung · Anamnese · Besondere Befunde · Beratung · Labor · Gravidogramm · Ultraschall ·
│ Cardiotokografie · Abschluss-Untersuchung/Epikrise · Stationäre Behandlung · Patientin · Beteiligte Personen · XML
└──────────────────────────────────────────────────────────────────────────┘
```

| # | Section | Composition-Section(s) | Control | sichtbar wenn |
|---|---|---|---|---|
| 1 | Termine | „Termine“ (+ „Nächster Untersuchungstermin“) | Tabellen je Section (Fragment `SectionTree`) | Section hat Einträge |
| 2 | Terminbestimmung | „Terminbestimmung“ | dto. | dto. |
| 3 | Anamnese und allgemeine Befunde | „Anamnese und allgemeine Befunde“ (Katalog A, Gravida, Para, Größe, …) | dto. | dto. |
| 4 | Besondere Befunde | „Besondere Befunde“ (+ „Gestationsdiabetes“) | dto. | dto. |
| 5 | Beratung | Sub-Sections „Beratung der Schwangeren“ und „Anti-D-Prophylaxe“ | dto. | eine davon hat Einträge |
| 6 | Laboruntersuchungen und Rötelnschutz | „Untersuchungen“ › „Laboruntersuchungen und Rötelnschutz“ (+ „Laboruntersuchung“, „…, Ergebnis maskiert“) | dto. | dto. |
| 7 | Gravidogramm | alle `ClinicalImpression_Pregnancy_Chart_Entry`: Datum, SSW (+ korrigiert), Befunde (`investigation/item` → „Befund: Wert“), Risiko nach Katalog B (`finding`), Hinweis | `sap.m.Table`, aufsteigend nach Datum | ≥ 1 Gravidogramm-Eintrag (Anlege-Modus: immer) |
| 8 | Ultraschall | „Untersuchungen“ › „Ultraschall“ (I., II., III. Screening, weitere) | Tabellen je Section | Section hat Einträge |
| 9 | Cardiotokografie | „Untersuchungen“ › „Cardiotokografie“ bzw. „Cardiotokographie“ | dto. | dto. |
| 10 | Abschluss-Untersuchung/Epikrise | „Untersuchungen“ › „Abschluss-Untersuchung/Epikrise“ mit bis zu drei Unterebenen | dto. | dto. |
| 11 | Stationäre Behandlung | „Stationäre Behandlung“ | dto. | dto. |
| 12 | Patientin | Patient_Mother (Name, Geburtsdatum, Geschlecht, KVNR, Anschrift); Sub-Section Kinder (Patient_Child: Kennzeichnung „Kind 1 von 2“, Geschlecht, Geburtsdatum, verstorben) | `SimpleForm`, `sap.m.Table` | Dokument lesbar; Kinder: ≥ 1 Patient_Child |
| 13 | Beteiligte Personen | je Practitioner: Name, Kennungen (LANR/EFN/IK), Funktion, Telefon; je Organization: Name, Kennung, Anschrift, Telefon | `SimpleForm` | Dokument lesbar |
| 14 | Quelldokument | XML read-only | `CodeEditor` (Fragment aus `medunited.mio.common`) | immer |

Spalten der Section-Tabellen: Befund (deutsche Anzeige des Codes, bei Zwillingen mit Kennzeichnung aus
`bodySite`), Ergebnis (`value[x]`, Blutdruck „120/80 mmHg“, Komponenten, Interpretation, bei DiagnosticReport
SSW und Befund, bei ClinicalImpression SSW und Befunde, Zeitraum bei Encounter, Termin bei Appointment), Datum,
Hinweis (`note`). Fehler beim Lesen: `MessageStrip` (Error), alle Sections außer Quelldokument ausgeblendet.

## 4. Bindung an das Dokument

Kein Mapper: das Modell `mio` ist ein `XMLModel` auf dem Bundle (`mio/SPECIFICATION.md`, Kapitel 5, Grundsatz).
Einziger numerischer Index ist `/entry/0` (die Composition steht immer zuerst).

| Anzeige | Bindung bzw. Formatter |
|---|---|
| Fachliche Sections 1–6, 8–11 | Liste `/entry/0/resource/Composition/section` gefiltert auf `title/@value` (bei Unter-Sections zweistufig über `section`), darin Fragment `SectionTree`: Tabelle über `entry` und bis zu drei Ebenen `section` mit Titel; Zellen über `reference/@value` → `fmtEntryTitle`, `fmtEntryValue`, `fmtEntryDate`, `fmtEntryNote` (lösen die Referenz mit `FhirXml.resolve` im Bundle auf) |
| Sichtbarkeit | `fmtHasSection(editMode, error, mio>/type/@value, {value: 'Untersuchungen>Ultraschall'})` – Titelpfad mit `>` (Titel enthalten `/`), Alternativen mit `|`; sichtbar, wenn die Section oder eine Unter-Section eine Referenz enthält |
| Patientin (Kopf, Section 12) | `/entry` gefiltert auf `resource/Patient/meta/profile/@value` enthält `Patient_Mother` |
| Kinder | `/entry` gefiltert auf Profil `Patient_Child`; Kennzeichnung über `fmtEntryTitle` (Extension `KBV_EX_Base_Additional_Comment`) |
| Gravidogramm | `/entry` gefiltert auf Profil `Pregnancy_Chart_Entry`, sortiert nach `effectiveDateTime`; SSW `fmtGestationalAge` (Extension `KBV_EX_MIO_MR_Pregnancy_Week_And_Day`), Befunde als Liste über `investigation/item` → `fmtEntryText`, Katalog B `fmtConcept(fullUrl, 'finding')` |
| Kopfdaten | Formatter auf `/type/@value`: `fmtVersion` (Bundle-Profil), `fmtDeliveryDate` (`Observation_Calculated_Delivery_Date`), `fmtGravidaPara` (`valueQuantity`, bei Vorabständen `valueInteger`), `fmtLastChartEntry`; Ausgestellt/Verantwortlich über `/entry` gefiltert auf Composition |
| Beteiligte Personen | `/entry` gefiltert auf Practitioner bzw. Organization; Kennungen als Liste über `identifier` mit `fmtIdentifierType` |

Deutsche Anzeige von Codes über die Extension `KBV_EX_Base_Terminology_German`, sonst `display`, sonst `text`.

## 5. Anlege-Modus

Entscheidung: **ein Gravidogramm-Eintrag (Vorsorgeuntersuchung) je Dokument**, Mutterpass **1.1.0**, wie im
KBV-Realbeispiel `REAL_EXAMPLE_2` (ein Dokument je Untersuchung, die Akte sammelt die Dokumente). Der
Gravidogramm-Eintrag ist der häufigste Eintrag der Schwangerenvorsorge; Anamnese, Labor, Ultraschall und
Epikrise sind als Ausbaustufen vorgesehen (Kapitel 9).

Vorlagen (`templates/`):

| Vorlage | Inhalt |
|---|---|
| `mothersrecord-chart.xml` | Bundle 1.1.0; Composition mit den drei Standard-Hinweistexten (aus dem KBV-Beispiel), Section „Stempelinformationen…“ (→ Practitioner, Organization) und „Untersuchungen“ › „Gravidogramm“ (→ ClinicalImpression); `Patient_Mother` (KVNR `GKV`/`kvid-10`, Name mit `humanname-own-name`, Titel mit `AC`, Geschlecht, Geburtsdatum, Anschrift mit Land „D“); `Practitioner` (EFN- und Hebammen-IK-Identifier leer, Name, Telefon, `qualification`); `Organization` (Name, Telefon, Anschrift); `Encounter_General` (AMB, Beginn = Untersuchungsdatum); `ClinicalImpression_Pregnancy_Chart_Entry` (SNOMED 773433004, Datum = heute mit SSW/Tage-Extension, `investigation` „Gravidogrameintrag“ mit Verweisen auf alle 12 Befunde, Hinweis); die 12 Gravidogramm-Observations (Fundusstand, Kindslage, Herztöne, Kindsbewegung, Ödeme, Varikosis, Gewicht, Blutdruck, Urin, Eiweiß, Zucker, vaginale Untersuchung) mit Codes und deutscher Anzeige laut Profil, Wert leer |
| `special-finding.xml` | ein Risiko nach Katalog B (`ClinicalImpression.finding`, SNOMED mit Version und deutscher Anzeige) |

| Section | Felder (Pflicht = *) | Herkunft |
|---|---|---|
| Gravidogramm | Datum der Untersuchung*, Schwangerschaftswoche*, Tage*, Risiko nach Katalog B (MultiComboBox, 26 Codes aus `KBV_VS_MIO_MR_Special_Findings`, deutsche Anzeige aus `KBV_CM_MIO_MR_Special_Findings_German`), Sonstiges/Therapie/Maßnahmen; Tabelle der Befunde mit Eingabe des Werts (Text, Gewicht in kg, Blutdruck systolisch/diastolisch in mmHg) | Datum = heute |
| Patientin | Titel, Vorname*, Nachname*, Geburtsdatum*, Geschlecht, KVNR*, Straße, PLZ, Ort* (`Patient_Mother.address.city` min 1) – editierbar | Versichertenstammdaten (Anschrift fehlt im Kontext, siehe Kapitel 9) |
| Ärztin / Arzt / Hebamme | Titel, Vorname*, Nachname* – editierbar | eHBA |
| … Zusatzdaten | EFN, IK-Nummer (Hebamme) – eins davon Pflicht, Funktion/Fachrichtung (`KBV_VS_MIO_MR_Practitioner_Function`, 66 Codes), Telefon | `medunited.mio.Practitioner.<Telematik-ID>` |
| Einrichtung | Name* – editierbar | SMC-B |
| … Zusatzdaten | Straße und Hausnummer, PLZ*, Ort*, Telefon | Zertifikat, sonst `medunited.mio.Organization.<Telematik-ID>` |

Die Telematik-ID von eHBA und SMC-B steht **nicht** im Dokument: `Practitioner.identifier` und
`Organization.identifier` haben im Mutterpass geschlossenes Slicing (LANR, EFN, Hebammen-IK bzw. IK, BSNR).
Sie dient nur als Schlüssel der Zusatzdaten.

Vor dem Hochladen (`beforeSave`, auf der Kopie): Befunde ohne Wert werden samt `investigation/item` entfernt;
kein Befund → Abbruch; Blutdruck nur mit beiden Werten; Datum der Untersuchung → `effectiveDateTime` jeder
Observation und `Encounter.period.start`; ohne EFN und IK Abbruch; Straße wird in `iso21090-ADXP-streetName`
und `-houseNumber` zerlegt (Pflicht-Extension der KBV-Anschrift). Danach `FhirXml.prune`.

Terminologie: `model/terminology.json` (`specialFindings`, `qualifications`), erzeugt mit
`python3 -I tools/generate_terminology.py <kbv.mio.mutterpass-1.1.0>/package src/main/ui5/medunited/mio/mothersrecord/model/terminology.json`.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library-Definition, Abhängigkeit `medunited.mio.common` |
| `MioDescriptor.js` | Vertrag mit `MioRegistry` (Erkennung, IGs, `igFor`, MIME-Typ, View, Beispiele) |
| `view/MothersRecordObjectPage.view.xml` | Object Page, bindet direkt auf das Dokument |
| `view/SectionTree.fragment.xml`, `view/SectionEntries.fragment.xml` | eine Composition-Section mit Unter-Sections bzw. ihre Einträge als Tabelle |
| `controller/MothersRecordObjectPage.controller.js` | erbt `MioObjectPageController`: Formatter, Katalog B, Funktion, `beforeSave` |
| `templates/*.xml` | Vorlagen laut Kapitel 5 |
| `model/terminology.json` | Katalog B, Funktionen (generiert) |
| `tools/generate_terminology.py` | Generator der Terminologie |
| `tools/prepare_examples.py`, `tools/JsonToXml.java`, `tools/build_examples.sh` | Erzeugung der Beispiele aus den KBV-Paketen (Kapitel 7) |
| `i18n/i18n*.properties` | Deutsch (Standard) und Englisch |

## 7. Beispieldaten (`src/main/resources/mio/mothersrecord/examples`)

| Datei | Version | Grundlage | Inhalt |
|---|---|---|---|
| `mothersrecord-v110-full.xml` | 1.1.0 | KBV `kbv.mio.mutterpass` 1.0.0, `examples/Bundle.json` | alle Sections, 95 Einträge |
| `mothersrecord-v110-birth.xml` | 1.1.0 | KBV `kbv.mio.mutterpass` 1.1.0, `examples/KBV_PR_MIO_MR_Bundle_Example.json` | Epikrise einer Zwillingsgeburt, 2 Kinder |
| `mothersrecord-v100-laboratory.xml` | 1.0.0 | KBV 1.0.0, `examples/REAL_EXAMPLE_1_Bundle.json` | Anamnese, Blutgruppe |
| `mothersrecord-v100-chart.xml` | 1.0.0 | KBV 1.0.0, `examples/REAL_EXAMPLE_2_Bundle.json` | ein Gravidogramm-Eintrag |
| `mothersrecord-created-by-ui.xml` | 1.1.0 | Anlege-Modus der Object Page (QUnit-Test „upload: …“ in headless Chrome) | ein Gravidogramm-Eintrag mit Fundusstand, Gewicht, Blutdruck, zwei Katalog-B-Risiken |

Erzeugung: `tools/build_examples.sh <pkg-1.0.0>/package <pkg-1.1.0>/package <arbeitsordner>`
(`prepare_examples.py` mit `python3 -I`, danach `JsonToXml.java` mit HAPI aus dem Test-Klassenpfad).
Änderungen gegenüber den KBV-Beispielen:

- Patientin ist die Testversicherte (KVNR `X110485291`, Erika Musterfrau-Test, 23.11.1987, nur eine Adresszeile);
  `Observation_Age` passt zum Geburtsdatum. Kaputte Umlaute der Quellen („Ã¶“) werden repariert.
- Verweise der Composition auf nicht vorhandene Einträge werden entfernt.
- `Bundle.json` des Pakets 1.0.0 ist ein Vorabstand von 1.1.0 (beschriftet `|1.1.0`, abweichende Codes). Für
  `mothersrecord-v110-full.xml` wird er an die veröffentlichten Profile 1.1.0 angeglichen: SNOMED-Version
  20210731, LOINC 2.71, feste Werte (`fixed*`/`pattern*`) der Profile, Gravida/Para als `valueQuantity`,
  `Patient_Child` in der 1.1.0-Form, Aufteilung der ersten Untersuchung nach Entbindung in Mutter und Kind,
  Entfernen eines nicht vorhandenen `investigation/item`.
- `mothersrecord-created-by-ui.xml`: Ausgabe des Anlege-Modus, nur Leerzeilen entfernt und Herkunftskommentar ergänzt.

Prüfung gegen die FHIR-R4-XSD (`fhir-single.xsd`, xmllint) und im Test mit dem strikten HAPI-Parser. Eine
Profilvalidierung mit `validator_cli` steht aus (das Ausführen des Validators war nicht freigegeben):

```
java -jar validator_cli.jar -version 4.0.1 -ig kbv.mio.mutterpass#1.1.0 mio/mio-mothersrecord/src/main/resources/mio/mothersrecord/examples/{mothersrecord-v110-*,mothersrecord-created-by-ui}.xml
java -jar validator_cli.jar -version 4.0.1 -ig kbv.mio.mutterpass#1.0.0 mio/mio-mothersrecord/src/main/resources/mio/mothersrecord/examples/mothersrecord-v100-*.xml
```

## 8. Tests

`MothersrecordExamplesTest` (erbt `AbstractMioExampleTest`): wohlgeformt, strikt parsebar, Bundle-Profil,
MIME-Typ passt zu beiden IGs; je Beispiel Testversicherte, Composition zuerst mit Typ 736377005 und Hinweisen,
alle Profile in derselben Version, alle Referenzen auflösbar und jeder Eintrag referenziert, SNOMED-Version passt
zum Paket; vollständiges Beispiel füllt alle Sections; Zwillinge; 1.0.0-Beispiele; Ausgabe des Anlege-Modus
enthält alle Pflichtelemente (Hinweise, Anschrift der Patientin, Practitioner ohne Telematik-ID, Straßen-Extension,
SSW/Tage, jedes Observation als `investigation/item`, Datum überall gleich).

`MothersrecordQUnitTest` (erbt `AbstractUi5QUnitTest`, Seite `src/test/ui5/medunited/mio/mothersrecord/test/unit.qunit.html`):

| Modul | Tests |
|---|---|
| `MioDescriptor.qunit.js` | Vertrag mit `MioRegistry`; erkennt jedes Beispiel und ordnet das IG der Version zu; erkennt andere MIOs, ähnliche Profilnamen, FHIR ohne Namespace, CDA nicht |
| `MothersRecordObjectPage.qunit.js` – Anzeige | je Beispiel die sichtbaren Sections und Zeilen mit Titel; vollständiges Beispiel: Version, errechneter Termin, Gravida/Para, letzte Vorsorge, Blutdruck; 1.0.0-Gravidogramm; nicht lesbares Dokument |
| `MothersRecordObjectPage.qunit.js` – Anlegen | Vorlage aus dem Kontext (ohne Telematik-ID, 12 Befunde, Eingabefelder); Pflichtfelder (SSW, Ort der Patientin); Abbruch ohne Befund, mit halbem Blutdruck, ohne EFN/IK; Hochladen: bereinigtes 1.1.0-XML mit drei Befunden, Datum überall, SSW 24+3, zwei Katalog-B-Risiken, IK, Funktion, zerlegte Straße, Zusatzdaten je Karte, keine Patientendaten gespeichert; gespeicherte Zusatzdaten füllen nur leere Felder; Abbrechen ruft den Host |

## 9. Offene Punkte

- Profilvalidierung aller Beispiele und der Anlege-Ausgabe mit `validator_cli` (Kapitel 7).
- Die Anschrift der Patientin fehlt im Kontext des Hosts (`Patient_Mother.address` ist Pflicht, mindestens der
  Ort); bis dahin gibt die Praxis sie ein. Vorschlag: Anschrift aus den VSD in den Kontext übernehmen.
- Anlegen weiterer Einträge (Anamnese/Katalog A, Labor, Ultraschall, CTG, Epikrise) und mehrerer
  Gravidogramm-Einträge je Dokument; Anlegen von Mutterpass 1.0.0 ist nicht vorgesehen.
- Signierte Dokumente (`application/pkcs7-mime`) werden nicht entpackt.
- Die deutsche bzw. englische Anzeige des postkoordinierten Codes `113023007+51597003` (vaginale Untersuchung)
  ist im Paket nicht als Display hinterlegt; verwendet wird „Examination of vagina (procedure)“ / „Vaginale Untersuchung“.
- `StructureDefinitionService` findet IG-Dateien per `contains`: `ig=mothersrecord` passt auch auf
  `ig-mothersrecord_V_1_1_0.json` (Reihenfolge nicht festgelegt) – exakter Abgleich empfohlen.
- `Practitioner`/`Organization` tragen keine Telematik-ID (geschlossenes Slicing); LANR wird nicht abgefragt
  (nur EFN und Hebammen-IK), BSNR/IK der Einrichtung ebenfalls nicht.
- Fachlich prüfen lassen: Freitextwerte der Gravidogramm-Befunde (`valueString`), wie in den KBV-Beispielen.
