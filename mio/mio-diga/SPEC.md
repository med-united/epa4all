# Spezifikation UI5-Library `medunited.mio.diga` (MIO DiGA Toolkit)

Modul `mio/mio-diga` · nach dem Muster `mio/mio-vaccination` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | DiGA-Daten: Export einer Digitalen Gesundheitsanwendung (§ 341 Abs. 2 Nr. 9 SGB V) in die ePA |
| Spezifikation | KBV MIO DiGA Toolkit 1.1.0 – <https://mio.kbv.de/display/DIGA1X1X0> |
| FHIR-Paket | `kbv.mio.diga` 1.1.0 (<https://simplifier.net/packages/kbv.mio.diga/1.1.0>), Basis `kbv.basis` 1.3.0 |
| ePA-IG | `ig-diga_V_1_1.json` (Ordner `diga`, igVersion 1.0.0, Leitfaden DIGA1X1X0 Version 1.1) |
| formatCode | `urn:gematik:ig:diga:v1.1` |
| classCode / typeCode | `DUR` (Durchführungsprotokoll) / `PATD` (Patienteneigene Dokumente) |
| MIME-Typ beim Upload | `application/fhir+xml` (IG erlaubt zusätzlich `application/pdf`) |

Ein DiGA-Dokument ist ein FHIR-`Bundle` (type `document`) mit Profil `KBV_PR_MIO_DIGA_Bundle`.
Die `Composition` (`KBV_PR_MIO_DIGA_Composition`, LOINC 53576-5) hat den Titel „DiGA-Export“, als Autor die
DiGA selbst (`KBV_PR_MIO_DIGA_Device_DIGA` mit DiGA-VE-ID und PZN, Hersteller über
`DeviceDefinition_DIGA` → `Organization_Manufacturer`) und den Betrachtungszeitraum
(`KBV_EX_MIO_DIGA_Betrachtungszeitraum`, Pflicht). Die Inhalte stehen in bis zu 14 Abschnitten:
Fragebögen, Befunde und Ergebnisse (darin Vitalzeichen und Körpermaße), Aktivitäten, Nahrung,
Lebensstilfaktoren, Probleme, Umweltfaktoren, Medikation, Beurteilungen, Ziele, Termine/Begegnungen,
Patientenberichte, Anhänge, Kontakte. Jede Ressource trägt `meta.versionId`, `meta.lastUpdated`,
`meta.profile` und einen RI-Identifier (`urn:uuid`); `Provenance` dokumentiert, wer welche Einträge erfasst hat.

Laut KBV ist für dieses MIO keine Signatur vorgesehen. Größere Exporte werden über den Betrachtungszeitraum in
mehrere Dokumente geteilt (25 MB je Dokument). PDF-Dokumente (zweiter MIME-Typ des IG) zeigt das Frontend mit
seinem PDF-Viewer an, diese Library ist dafür nicht zuständig.

## 2. Erkennung (`MioDescriptor.matches`)

Wurzelelement `Bundle` im Namespace `http://hl7.org/fhir` und ein `meta/profile`, das gleich
`https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_DIGA_Bundle` ist oder mit diesem Wert plus `|` beginnt
(Versionsanhang wird ignoriert; ähnlich benannte andere Profile werden nicht erkannt).

## 3. Object Page

```
┌ Header Title ──────────────────────────────────────────────────────────────┐
│ DiGA-Daten (Anlegen: DiGA-Messwerte erfassen)              [DiGA-Name]      │
│ Vorname Nachname · Geburtsdatum                                            │
├ Header Content ────────────────────────────────────────────────────────────┤
│ KVNR, Alter │ Einträge (Anzahl Section-Einträge) │ Betrachtungszeitraum,    │
│             │                                    │ Exportdatum, Autor (DiGA)│
└────────────────────────────────────────────────────────────────────────────┘
 DiGA │ Vitalzeichen und Körpermaße │ Befunde │ Fragebögen │ Beurteilungen │ Aktivitäten │ Nahrung │
 Lebensstil/Umwelt │ Probleme │ Medikation │ Ziele │ Termine │ Patientenberichte │ Anhänge │ Patient │
 Kontakte │ Geräte │ Quelldokument
```

| Abschnitt | Inhalt (Ressourcen/Profile) |
|---|---|
| DiGA | Name, PZN, DiGA-VE-ID, Softwareversion, Hersteller (`Device_DIGA`, `DeviceDefinition_DIGA`); im Anlege-Modus zusätzlich Hersteller und Betrachtungszeitraum |
| Vitalzeichen und Körpermaße | die neun Vitalzeichen-Profile (Blutdruck, Körpergröße, -temperatur, -gewicht, Glukose, Kopfumfang, Herzfrequenz, Sauerstoffsättigung, Atemfrequenz): Zeitpunkt, Messung, Wert (Blutdruck systolisch/diastolisch), Gerät, Hinweis; absteigend nach Zeitpunkt |
| Befunde und Ergebnisse | `Observation_Free` |
| Fragebögen | je `QuestionnaireResponse` eine Tabelle: Nr., Frage (Text aus dem `Questionnaire` des Dokuments über `linkId`), Antwort |
| Beurteilungen | `Observation_Score_or_Assessment_by_Scale`, `Observation_Functional_Assessment` |
| Aktivitäten | `Procedure` (Zeitraum, Aktivität, über `partOf` verknüpfte Messwerte, Hinweis) |
| Nahrung | `Observation_Nutrition_Intake` (Lebensmittel als `component`, Nährwerte als `hasMember`) |
| Lebensstil- und Umweltfaktoren | `Observation_Life_Style_Factor`, `Observation_Environmental_Factor` mit Members |
| Probleme | Unterabschnitte `Condition` und `AllergyIntolerance` |
| Medikation | Unterabschnitte `MedicationStatement` und `MedicationAdministration` (Arzneimittel über `Medication`) |
| Ziele | Unterabschnitte `Goal` und `CarePlan` |
| Termine und Begegnungen | Unterabschnitte `Appointment` und `Encounter` |
| Patientenberichte | `Observation_Diary_Entry` (Text, Bezug über `KBV_EX_MIO_DIGA_Reference`) |
| Anhänge | `DocumentReference` (Datum, Beschreibung, Titel und Typ des Anhangs) |
| Patient | Name, Geburtsdatum, Geschlecht, KVNR, Telefon, Anschrift |
| Kontakte | `Practitioner`, `Organization` (ohne Hersteller), `RelatedPerson` |
| Geräte | `Device` außer der DiGA (Messgeräte) mit Hersteller |
| Quelldokument | gemeinsames Fragment aus `medunited.mio.common` |

Abschnitte ohne passende Ressourcen werden ausgeblendet (`fmtHas<Abschnitt>`, im Controller aus der Tabelle
`SECTIONS` erzeugt). Im Anlege-Modus sind nur DiGA, Vitalzeichen, Patient und Kontakte sichtbar.

## 4. Bindung an das Dokument

Modell `mio` ist das FHIR-XML-Dokument (XMLModel, gesetzt von `MioObjectPageController`); es gibt keinen Mapper.
Listen binden an `/entry` mit Filtern auf den Ressourcentyp (`resource/<Typ>/id/@value NE ''`) oder auf das
Profil (`resource/Observation/meta/profile/@value Contains …`; mehrere Filter auf denselben Pfad werden
ODER-verknüpft, Filter auf verschiedene Pfade UND-verknüpft, z. B. Organisation ohne `Organization_Manufacturer`).
Felder binden relativ an FHIR-Pfade. Werte, die aus mehreren Ressourcen zusammengesetzt sind (Referenzen,
Messwerte mit Komponenten, Members, Fragetexte, Hersteller), liefern Formatter, die das Dokument lesen; numerische
Indizes auf optionale Elemente werden nicht verwendet.

Das XMLModel löst einen Kontextpfad wie `/entry/7/resource/...` zu `[undefined]` auf, wenn Eintrag 7 nach
`setDocument` oder nach dem Löschen eines Messwerts nicht mehr existiert, und scheitert dann an
`undefined.childNodes`. Das betrifft verschachtelte Listen (Komponenten, Hinweise, Antworten). Der Controller
macht deshalb `_getChildElementsByTagName` des Modells tolerant (ein fehlender Knoten hat keine Kinder); siehe
Offene Punkte.

Deutsche Anzeigetexte für Codes kommen aus der ConceptMap `KBV_CM_MIO_DIGA_Overview_German` des Pakets
(`model/terminology.json`, Schlüssel `system|code`), Statuswerte (Ziel, Medikation, Allergie) aus i18n.

## 5. Anlege-Modus

**Entscheidung.** Laut Spezifikation befüllt die DiGA selbst dieses MIO; ein PVS erzeugt es normalerweise nicht.
`mio/SPECIFICATION.md` verlangt den Anlege-Modus für alle FHIR-MIOs. Er ist daher als „DiGA-Messwerte erfassen“
umgesetzt: Die Praxis überträgt Messwerte, die der Patient aus seiner DiGA vorlegt (z. B. Gewicht, Blutdruck), in
ein DiGA-Dokument der ePA. Weil das Profil als Autor der Composition ein `Device_DIGA` vorschreibt, bleibt die DiGA
Autor; die Praxis steht im Abschnitt Kontakte (Practitioner, PractitionerRole, Organization) und als Erfasser
(`Provenance.agent` vom Typ `author` → PractitionerRole) mit allen Messwerten als `Provenance.target`.
Eine Signatur ist für das MIO nicht vorgesehen, das Dokument wird unsigniert als `application/fhir+xml` hochgeladen.

**Test gegen die ePA (Referenzumgebung, 10.12.2026).** Ohne Ordner lehnt die ePA DiGA-Dokumente mit „Automatic
categorization has failed" ab; einen eigenen Ordner der Kategorie `diga` weist sie mit „Creating static or DiGA
folders is not allowed" zurück. DiGA-Daten kann eine Praxis daher nicht einstellen. Der Descriptor setzt
`canCreate: false`, „Neues Dokument“ bietet die DiGA nicht an. Der Anlege-Modus der Object Page bleibt für Tests
und die Vorschau erhalten.

| Schritt | Umsetzung |
|---|---|
| Vorlage | `templates/diga-export.xml`: Bundle, Composition (Betrachtungszeitraum heute–heute, Abschnitt „Befunde und Ergebnisse“ mit Unterabschnitt „Vitalzeichen und Körpermaße“ SNOMED 1184593002, Abschnitt „Kontakte“), Patient, Device_DIGA, DeviceDefinition_DIGA, Practitioner, PractitionerRole, Organization (Praxis, erste Organization des Bundles), Organization_Manufacturer, Provenance |
| Kontext | `FhirXml.fill` mit `mContext` (Kapitel 5.6/5.7): `patient.identifier.kvid10`, `patient.name.*`, `patient.birthDate`, `patient.gender`, `practitioner.identifier.telematikId`, `practitioner.name.*`, `organization.identifier.telematikId`, `organization.name`, `organization.address.*`; Telematik-ID mit Typ v2-0203 `PRN` |
| Messwerte | `templates/observation-{body-weight,blood-pressure,heart-rate,glucose,body-temperature}.xml` (LOINC + SNOMED, UCUM); `onCreated` legt ein Körpergewicht an, „Messwert hinzufügen“ (MenuButton) weitere; `FhirXml.addEntry` trägt sie in den Unterabschnitt Vitalzeichen ein (gefunden über den Code, nicht über den Index); Löschen über `FhirXml.removeEntry` |
| Pflichtfelder | DiGA-Name, PZN, DiGA-VE-ID, Hersteller, Betrachtungszeitraum, Zeitpunkt und Wert je Messwert, Patient (Vorname, Nachname, Geburtsdatum, KVNR), Arzt (Vorname, Nachname, Telematik-ID), Praxis (Name, PLZ, Ort) |
| Zusatzdaten | `getAdditionalData()`: Practitioner `telecom/value/@value`; Organization `address/line`, `address/postalCode`, `address/city`, `telecom/value` (je Karte im Browser, `AuthorStore`) |
| `beforeSave` | mindestens ein Messwert; Werte als FHIR-Dezimalzahl (Dezimalkomma → Punkt, sonst Fehlermeldung); Beginn ≤ Ende des Betrachtungszeitraums; `Device.version` ohne Wert entfernen; `Provenance.target` je Messwert vor `recorded` einfügen |
| Bereinigung | `FhirXml.prune` entfernt leere Elemente (z. B. leere Hinweise, Titel) |

Terminologie wird für das Anlegen nicht gebraucht (feste Codes je Messwert-Vorlage); `model/terminology.json`
dient der Anzeige und wird reproduzierbar erzeugt mit
`python3 -I tools/generate_terminology.py <kbv.mio.diga-1.1.0>/package src/main/ui5/medunited/mio/diga/model/terminology.json`.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library-Definition, Abhängigkeit `medunited.mio.common` |
| `MioDescriptor.js` | Vertrag mit `MioRegistry` (Erkennung, IG, MIME-Typ, View, Beispiele) |
| `view/DigaObjectPage.view.xml` | Object Page, bindet direkt auf das Dokument |
| `controller/DigaObjectPage.controller.js` | erbt `MioObjectPageController`: Messwerte hinzufügen/löschen, `beforeSave`, Sichtbarkeit der Abschnitte, Formatter |
| `templates/*.xml` | Vorlagen laut Kapitel 5 |
| `model/terminology.json` | deutsche Anzeigetexte, Abschnittscodes, Vitalzeichen-Profile (generiert) |
| `tools/generate_terminology.py` | Generator der Terminologie |
| `i18n/i18n*.properties` | Deutsch (Standard) und Englisch |

## 7. Beispieldaten (`src/main/resources/mio/diga/examples`)

| Datei | Grundlage | Inhalt |
|---|---|---|
| `diga-full.xml` | mio42/KBV `REAL_EXAMPLE_2` (Validierungspaket MIO DiGA Toolkit 1.1.0) | Vitalzeichen (2× Gewicht, Herzfrequenz mit Messgeräten), Aktivität, Nahrung mit Nährwerten, Problem, Allergie, Funktionsbeurteilung, Ziel, CarePlan, Termin, ergänzt: Begegnung und Anhang (`DocumentReference`, Text) |
| `diga-medication.xml` | `REAL_EXAMPLE_1` | Lebensstil- und Umweltfaktor, freie Beobachtungen, Tagebucheintrag, Score, MedicationStatement, 2 MedicationAdministration |
| `diga-questionnaire.xml` | `REAL_EXAMPLE_3` | Fragebogen DASS 42 mit Antworten und drei Scores |
| `diga-created-by-ui.xml` | Anlege-Modus (headless Chrome, echte View) | Gewicht 72,5 kg, Blutdruck 128/84 mm Hg, Herzfrequenz 68/min, Praxis und Hersteller – prüft die Ausgabe des Anlege-Modus |

Quelle: <https://github.com/mio42-GmbH/Validierungspaket-MIO-DiGA-Toolkit/tree/master/Example> (das KBV-Paket
enthält keine Beispiele). Abweichungen (je Datei im Kopfkommentar): Patient durch die Testversicherte
Erika Musterfrau-Test (KVNR `X110485291`, 23.11.1987, weiblich) ersetzt; in `diga-full.xml` eine abgeschnittene
Provenance-Referenz repariert und Encounter/DocumentReference ergänzt; in `diga-medication.xml`
`MedicationStatement.status` von `intended` auf `active` gesetzt, weil die verwendete FHIR-R4-XSD `intended`
nicht kennt. Alle Beispiele validieren gegen die FHIR-R4-XSD (`fhir-single.xsd`, xmllint) und werden im Test strikt
mit HAPI geparst. Eine Profilvalidierung mit `validator_cli` gegen `kbv.mio.diga#1.1.0` steht aus (nicht freigegeben):

```
java -jar validator_cli.jar -version 4.0.1 -ig kbv.mio.diga#1.1.0 \
  mio/mio-diga/src/main/resources/mio/diga/examples/*.xml
```

## 8. Tests

`DigaExamplesTest` (erbt `AbstractMioExampleTest`): wohlgeformt, strikt parsebar, Bundle-Profil, MIME-Typ passt
zum IG; je Beispiel Testversicherte, Composition zuerst mit Betrachtungszeitraum und `Device_DIGA` als Autor, alle
`urn:uuid`-Referenzen auflösbar; die Beispiele zusammen füllen alle Abschnitte; Fragebogen-Antworten passen zu den
`linkId`s; die Ausgabe des Anlege-Modus enthält alle Pflichtelemente (meta, RI, VE-ID, PZN, Telematik-ID, Praxis
und Hersteller, alle Messwerte im Abschnitt Vitalzeichen und als Provenance-Ziel).

`DigaQUnitTest` (erbt `AbstractUi5QUnitTest`, Seite `src/test/ui5/medunited/mio/diga/test/unit.qunit.html`):

| Modul | Tests |
|---|---|
| `MioDescriptor.qunit.js` | Vertrag mit `MioRegistry`; erkennt jedes Beispiel; erkennt andere MIOs, ähnliche Profile, FHIR ohne Namespace, CDA nicht |
| `DigaObjectPage.qunit.js` – Anzeige | alle Beispiele nacheinander in derselben View ohne Fehler; vollständiges Beispiel: Autor, Hersteller, Werte, drei Vitalzeichen-Zeilen, Nährwerte, sichtbare/ausgeblendete Abschnitte; Medikationsbeispiel; Fragebogen mit Fragetexten; nicht lesbares Dokument |
| `DigaObjectPage.qunit.js` – Anlegen | Vorlage aus dem Kontext mit einem Messwert; Messwerte hinzufügen/löschen samt Section-Verweis; Pflichtfelder; ungültiger Wert; kein Messwert; Hochladen: bereinigtes XML, Dezimalpunkt, Blutdruck, leere Hinweise/Version entfernt, Provenance-Ziele vor `recorded`, Zusatzdaten je Karte, keine Patientendaten gespeichert; gespeicherte Zusatzdaten füllen nur leere Felder; Abbrechen ruft den Host |

## 9. Offene Punkte

- Profilvalidierung der Beispiele und der Anlege-Ausgabe mit `validator_cli` (Kapitel 7).
- PDF-Dokumente (zweiter MIME-Typ des IG) werden nicht von dieser Library angezeigt.
- Verschachtelte Fragebogen-Items (`item.item`) werden nicht eingerückt dargestellt, nur die erste Ebene.
- Freie Beobachtungen, die nur als `hasMember` eines Faktors dienen, erscheinen zusätzlich im Abschnitt Befunde.
- Anlegen ist auf fünf Vitalzeichen beschränkt; übrige Abschnitte (Fragebögen, Medikation …) nur Anzeige.
- Der Hersteller im Anlege-Modus ist Pflicht, obwohl `DeviceDefinition_DIGA.manufacturer[x]` im Profil optional ist
  (das mio42-Beispiel lässt ihn weg); fachlich mit dem Produkt klären.
- Der Workaround für veraltete Kontexte im XMLModel (Kapitel 4) gehört nach `mio-common`
  (`MioObjectPageController`), weil alle Libraries mit verschachtelten Listen betroffen sind.
- `MedicationStatement.status = intended` (in R4 4.0.1 erlaubt) lehnt die verwendete XSD ab; XSD-Version prüfen.
