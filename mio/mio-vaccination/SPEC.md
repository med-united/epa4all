# Spezifikation UI5-Library `medunited.mio.vaccination` (MIO Impfpass)

Modul `mio/mio-vaccination` · Muster für alle weiteren MIO-Module (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Elektronischer Impfpass (Impfdokumentation nach § 22 IfSG) |
| Spezifikation | KBV MIO Impfpass 1.1.0 – <https://mio.kbv.de/display/IM1X1X0> |
| FHIR-Paket | `kbv.mio.impfpass` 1.1.0 (<https://simplifier.net/packages/kbv.mio.impfpass/1.1.0>) |
| ePA-IG | `ig-vaccination.json` (Ordner `vaccination`, igVersion 3.0.0) |
| formatCode | `urn:gematik:ig:Impfausweis:v1.1.0` |
| classCode / typeCode | `AUS` (Medizinischer Ausweis) / `MEDI` (Medikamentöse Therapien) |
| MIME-Typ beim Upload | `application/fhir+xml` (IG erlaubt zusätzlich `application/pkcs7-mime`) |

Ein Impfpass-Dokument ist ein FHIR-`Bundle` (type `document`) mit Profil
`KBV_PR_MIO_Vaccination_Bundle_Entry`. Es gibt zwei Ausprägungen, erkennbar an der `Composition`:

- **Erstdokumentation** (`KBV_PR_MIO_Vaccination_Composition_Prime`): die impfende Person dokumentiert
  Impfungen (`Record_Prime`), Antikörperbestimmungen (`Observation_Immunization_Status`) und
  durchgemachte Infektionskrankheiten (`Condition` + `Provenance` als Informationsquelle).
- **Nachtrag** (`KBV_PR_MIO_Vaccination_Composition_Addendum`): eine Person trägt eine früher erfolgte Impfung
  nach (`Record_Addendum`, mit `reportOrigin` als Informationsquelle, `Practitioner…_Addendum`).

## 2. Erkennung (`MioDescriptor.matches`)

Wurzelelement `Bundle` im Namespace `http://hl7.org/fhir` und ein `meta/profile`, das mit
`https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_Vaccination_Bundle_Entry` beginnt
(Versionsanhang `|1.1.0` wird ignoriert, damit Folgeversionen zunächst ebenfalls angezeigt werden).

## 3. Object Page

```
┌ Header Title ───────────────────────────────────────────────────────────┐
│ Impfpass                                              [Impfeintrag|Nachtrag]
│ Erika Musterfrau-Test · 23.11.1987                                       │
├ Header Content ─────────────────────────────────────────────────────────┤
│ KVNR, Alter │ Impfungen (Anzahl) │ Letzte Impfung │ Ausgestellt am, Verantwortlich, Einrichtung
├ Anchor Bar ─────────────────────────────────────────────────────────────┤
│ Impfungen · Immunstatus · Durchgemachte Infektionskrankheiten · Patient · Beteiligte Personen · XML
└──────────────────────────────────────────────────────────────────────────┘
```

| # | Section | Inhalt | Control | sichtbar wenn |
|---|---|---|---|---|
| 1 | Impfungen | Datum, Impfstoff (+ Hersteller, ATC, Hinweis), Impfung gegen, Dosis, Charge, Bestätigt durch (+ Quelle bei Nachtrag, nächste Impfung) – neueste zuerst | `sap.m.Table` | ≥ 1 Immunization |
| 2 | Immunstatus | Datum, Untersuchung, Ergebnis/Interpretation, Hinweis | `sap.m.Table` | ≥ 1 Observation |
| 3 | Durchgemachte Infektionskrankheiten | Erkrankung (+ Hinweis), Zeitpunkt/Altersgruppe, Informationsquelle, Dokumentiert (Datum · Person) | `sap.m.Table` | ≥ 1 Condition |
| 4 | Patient | Name, Geburtsdatum, Geschlecht, KVNR | `SimpleForm` | Dokument lesbar |
| 5 | Beteiligte Personen | je Practitioner: Name, LANR bzw. Telematik-ID, Fachrichtung, Telefon; je Organization: Name, Anschrift, Telefon | `SimpleForm` | ≥ 1 Practitioner |
| 6 | Quelldokument | XML read-only | `CodeEditor` (Fragment aus `medunited.mio.common`) | immer |

Fehler beim Lesen: `MessageStrip` (Error) im Header Content, Sections 1–5 ausgeblendet, Quelldokument sichtbar.

## 4. Bindung an das Dokument

Kein Mapper: das Modell `mio` ist ein `XMLModel` auf dem Bundle (`mio/SPECIFICATION.md`, Kapitel 5, Grundsatz).

| Anzeige | Bindung bzw. Formatter |
|---|---|
| Patient (Kopf, Section 4) | Liste `/entry` gefiltert auf `resource/Patient/id/@value`; `resource/Patient/name/given/@value`, `…/birthDate/@value` (`fmtDate`, `fmtAge`), `…/gender/@value` (`fmtGender`), `…/identifier/value/@value` |
| Ausgestellt am, Verantwortlich | `/entry/0/resource/Composition/date/@value`, `…/author/reference/@value` → `fmtReference` (PractitionerRole → „Arzt, Einrichtung“) |
| Kennzeichen Erst-/Nachtrag | Profil von `/entry/0/resource/Composition/meta/profile/@value` |
| Anzahl, letzte Impfung | Formatter auf `/type/@value` (`fmtImmunizationCount`, `fmtLastOccurrence`) |
| Impfungen | `/entry` gefiltert auf `resource/Immunization/id/@value`, absteigend nach `occurrenceDateTime`; Impfstoff `vaccineCode/text/@value`, ATC über gefilterte `vaccineCode/coding`-Liste, Hinweise über `note`-Liste, Zielerkrankungen über `protocolApplied/targetDisease` (deutsche Anzeige), Dosis, Charge, Hersteller; „Bestätigt durch“ über Extension-Filter `…_Attester` → `party` → `fmtReference` |
| Immunstatus | `/entry` gefiltert auf `resource/Observation/id/@value`: `issued`, `code`, `interpretation`, `note` |
| Erkrankungen | `/entry` gefiltert auf `resource/Condition/id/@value`: `code`, `onsetString` (Altersgruppe), `recordedDate`, `recorder` |
| Beteiligte Personen | `/entry` gefiltert auf Practitioner bzw. Organization |

Deutsche Anzeige von Codes über die Extension `KBV_EX_Base_Terminology_German` (Filter auf `@url`), sonst `display`.

## 5. Anlege-Modus

„Neues Dokument“ auf der Patientenseite (bzw. „Impfeintrag erfassen“ in der Vorschau) öffnet dieselbe Object Page
im Anlege-Modus. Es entsteht immer eine **Erstdokumentation** (`Composition_Prime`, `Record_Prime`). Nachträge,
Immunstatus und durchgemachte Erkrankungen sind als nächste Ausbaustufe vorgesehen (Kapitel 9).

Vorlagen (`templates/`):

| Vorlage | Inhalt |
|---|---|
| `vaccination-prime.xml` | Bundle (`Bundle_Entry`), Composition (`Composition_Prime`, LOINC 11369-6, Section SNOMED 713404003 ohne Einträge), PractitionerRole, Practitioner (Telematik-ID in Slice `id`/`ESN`, Name mit `humanname-own-name`, Titel mit `AC`, Telefon, `qualification`), Patient (KVNR `GKV`/`kvid-10`, Name, Geschlecht, Geburtsdatum), Organization (Name, Telefon, Anschrift, Land „D“) – gefüllt aus `mContext` |
| `immunization-entry.xml` | ein Bundle-Eintrag `Record_Prime`: Narrative, `Entry_Type` (End), `Attester` (legal) und `Enterer` (ENT) → PractitionerRole, `vaccineCode` (SNOMED mit Version und deutscher Anzeige, ATC, Text), `occurrenceDateTime` = heute, `primarySource` true, Hersteller, Charge, Hinweis, IfSG-Hinweis, `protocolApplied` mit `doseNumberString` und `data-absent-reason` |
| `target-disease.xml` | eine Zielerkrankung (SNOMED, deutsche Anzeige) |

| Section | Felder (Pflicht = *) | Herkunft |
|---|---|---|
| Impfungen | je Zeile: Datum*, Impfstoff* (ComboBox, 56 Impfstoffe aus `KBV_VS_MIO_Vaccination_Vaccine_List`), Hinweis, Impfung gegen* (MultiComboBox, `KBV_VS_MIO_Vaccination_TargetDisease`), Dosis, Charge*, Hersteller*; „Impfung hinzufügen“, Löschen je Zeile | Datum = heute; die Auswahl des Impfstoffs setzt die Zielerkrankungen laut `KBV_CM_MIO_Vaccination_Vaccine_Targetdisease` (bei Kombinationsimpfstoffen ohne Eintrag in der ConceptMap von Hand) |
| Patient | Titel, Vorname*, Nachname*, Geburtsdatum*, Geschlecht, KVNR* – editierbar | vorbelegt aus den Versichertenstammdaten |
| Ärztin / Arzt | Titel, Vorname*, Nachname*, Telematik-ID* – editierbar | vorbelegt aus dem eHBA |
| … Zusatzdaten | Fachrichtung* (`KBV_VS_MIO_Vaccination_IHEXDS_AuthorSpeciality_Restricted`), Telefon | `medunited.mio.Practitioner.<Telematik-ID>` |
| Einrichtung | Name* – editierbar | vorbelegt aus der SMC-B |
| … Zusatzdaten | Straße und Hausnummer, PLZ*, Ort*, Telefon | vorbelegt aus dem Zertifikat, sonst `medunited.mio.Organization.<Telematik-ID>` |

Vor dem Hochladen (`beforeSave`): ohne Impfung Abbruch mit Meldung; Dosis leer → `doseNumberString` „unknown“ mit
`data-absent-reason`, sonst wird die Extension entfernt. Danach `FhirXml.prune`.

Terminologie: `model/terminology.json` (`vaccineCodes`, `targetDiseases`, `qualifications`), erzeugt mit
`python3 -I tools/generate_terminology.py <kbv.mio.impfpass-1.1.0>/package src/main/ui5/medunited/mio/vaccination/model/terminology.json`.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library-Definition, Abhängigkeit `medunited.mio.common` |
| `MioDescriptor.js` | Vertrag mit `MioRegistry` (Erkennung, IG, MIME-Typ, View, Beispiele) |
| `view/VaccinationObjectPage.view.xml` | Object Page, bindet direkt auf das Dokument |
| `controller/VaccinationObjectPage.controller.js` | erbt `MioObjectPageController`: Impfung hinzufügen/löschen, Impfstoff → Codings und Zielerkrankungen, Fachrichtung, `beforeSave`, Formatter |
| `templates/*.xml` | Vorlagen laut Kapitel 5 |
| `model/terminology.json` | Impfstoffe, Zielerkrankungen, Fachrichtungen (generiert) |
| `tools/generate_terminology.py` | Generator der Terminologie |
| `i18n/i18n*.properties` | Deutsch (Standard) und Englisch |

## 7. Beispieldaten (`src/main/resources/mio/vaccination/examples`)

| Datei | Ausprägung | Grundlage | Inhalt |
|---|---|---|---|
| `vaccination-prime-full.xml` | Erstdokumentation | KBV `bundle-example-03.json` | 3 Impfungen (u. a. MMR), 2 Antikörperbestimmungen, 1 Erkrankung mit Provenance |
| `vaccination-prime-minimal.xml` | Erstdokumentation | KBV `bundle-example-01.json` | 2 Impfungen, keine Observations/Conditions |
| `vaccination-addendum.xml` | Nachtrag | KBV `bundle-example-06.json` | 1 nachgetragene Impfung mit Informationsquelle |
| `vaccination-created-by-ui.xml` | Erstdokumentation | Anlege-Modus der Vorschau (`?create`, Testkarten) | 2 Impfungen (COVID-19, Influenza) – prüft die Ausgabe des Anlege-Modus |

Abweichung von den KBV-Beispielen: nur Patientenname und KVNR (`X110485291`, Testversicherte der ITs).
Konvertierung JSON → XML mit eigenem Skript, Prüfung gegen die FHIR-R4-XSD (`fhir-single.xsd`, xmllint)
und im Test mit dem strikten HAPI-Parser. Eine Profilvalidierung mit `validator_cli` gegen
`kbv.mio.impfpass#1.1.0` steht noch aus (das Ausführen des Validators war in dieser Sitzung nicht freigegeben):

```
java -jar validator_cli.jar -version 4.0.1 -ig kbv.mio.impfpass#1.1.0 \
  mio/mio-vaccination/src/main/resources/mio/vaccination/examples/*.xml
```

## 8. Tests

`VaccinationExamplesTest` (erbt `AbstractMioExampleTest`): wohlgeformt, strikt parsebar, Bundle-Profil,
MIME-Typ passt zum IG, Testversicherte, Composition zuerst und Prime/Addendum, vollständiges Beispiel füllt
alle Sections, Nachtrag nutzt Addendum-Profile, Ausgabe des Anlege-Modus enthält alle Pflichtelemente der Profile, Arzt-Identifier ist die Telematik-ID.

`VaccinationQUnitTest` (erbt `AbstractUi5QUnitTest`, Seite `src/test/ui5/medunited/mio/vaccination/test/unit.qunit.html`):

| Modul | Tests |
|---|---|
| `MioDescriptor.qunit.js` | Vertrag mit `MioRegistry`; erkennt jedes Beispiel; erkennt andere MIOs, FHIR ohne Namespace, CDA nicht |
| `VaccinationObjectPage.qunit.js` – Anzeige | vollständiges Beispiel: Anzahl und letzte Impfung, Abschnitte, `fmtReference`, Zielerkrankungen, drei Tabellenzeilen; Minimalbeispiel blendet Immunstatus und Erkrankungen aus; nicht lesbares Dokument zeigt Fehler und Quelltext |
| `VaccinationObjectPage.qunit.js` – Anlegen | Vorlage aus dem Kontext mit einer Impfung; Impfstoffauswahl setzt SNOMED, ATC, Text und Zielerkrankung; Impfung hinzufügen/löschen samt Composition-Verweis; Pflichtfelder verhindern das Hochladen; Hochladen liefert bereinigtes XML mit geänderten Patientendaten (own-name folgt), ohne leeren Titel, mit Fachrichtung und „unknown“ + `data-absent-reason` ohne Dosis, speichert Zusatzdaten je Karte und keine Patientendaten; Dosis entfernt `data-absent-reason`; gespeicherte Zusatzdaten füllen nur leere Felder; Abbrechen ruft den Host |

Manuelle Prüfung der Oberfläche ohne Konnektor: `/frontend/mio-preview.html` (alle Beispiele aller Libraries).

## 9. Offene Punkte

- Signierte Dokumente (`application/pkcs7-mime`) werden nicht entpackt.
- `Immunization.text`-Narrative wird nicht angezeigt (nur generischer Text in den KBV-Beispielen).
- An echten Karten der RU prüfen, welche Subject-Felder (Anschrift, Titel) die AUT-Zertifikate tragen.
- Anlegen von Nachträgen (`Composition_Addendum`), Immunstatus (`Observation_Immunization_Status`) und
  durchgemachten Erkrankungen (`Condition` + `Provenance`).
- Profilvalidierung der Anlege-Ausgabe mit `validator_cli` (siehe Kapitel 7).
- Der alte `VaccinationEditor` (`frontend/.../viewer/VaccinationEditor.*`) wird nicht mehr verwendet
  und nach der Abnahme gelöscht.
