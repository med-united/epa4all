# Spezifikation UI5-Library `medunited.mio.laborbefund` (MIO Laborbefund)

Modul `mio/mio-laborbefund` · Jira EPA-579 · folgt dem Muster `mio/mio-vaccination` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Digitaler Laborbefund (Laborgesamtbefund) als FHIR-Dokument |
| Spezifikation | gematik IG MIO Laborbefund 1.0.0 (gemIG_MIO_Laborbefund) – <https://gemspec.gematik.de/ig/fhir/mio-lab/1.0.0/de/introduction.html> |
| Schnittstelle | gemSST_PS_ePA_LabReport_Creator 1.0.0 – <https://gemspec.gematik.de/docs/gemSST/gemSST_PS_ePA_LabReport_Creator/latest/> (verweist für alle Festlegungen auf die `IG-LAB…`-Anforderungen des IG) |
| FHIR-Paket | `de.gematik.mio.lab` 1.0.0 (2026-12-08, `package.tgz` und `examples.xml.zip` der IG-Downloadseite); abhängig von `de.gematik.ti` (Profile `ti-patient`, `ti-practitioner`, `ti-organization`, `ti-practitioner-role`) und `de.gematik.ti.terminology` 1.1.0 |
| Katalog | Katalog priorisierter Untersuchungsgruppen und Analysen 1.0.0 (15 Gruppen, 124 Analysen, LOINC; IG-Downloadseite) |
| ePA-IG | `ig-laboratory_V_1_0.json` (api-xds, Ordner `reports`) |
| MIME-Typ beim Upload | `application/fhir+xml` |

Ein MIO Laborbefund ist ein `Bundle` (type `document`, Profil `mio-lab-bundle`, abgeleitet vom HL7-EU-Laborbefund)
mit Composition (`mio-lab-composition`, ein Abschnitt „Laborgesamtbefund“) und genau einem `DiagnosticReport`
(`mio-lab-diagnostic-report`). Der Befund verweist mit `result` auf Untersuchungsgruppen (Observation
`mio-lab-observation-laboratory-study-group`), diese mit `hasMember` auf die Einzelergebnisse (Observation
`mio-lab-observation-laboratory-study`: LOINC-Code, Wert als Quantity/CodeableConcept/String…, Referenzbereich,
Bewertung, optional das Ergebnis in alternativer Einheit als Extension `alternative-result-laboratory-extension`).
Dazu kommen Proben (`mio-lab-specimen`), der Auftrag (`mio-lab-service-request`, Diagnosen als
`mio-lab-condition-diagnosis`), die Freigabe (`mio-lab-provenance`), Patient und Beteiligte. Pflicht ist außerdem
eine menschenlesbare PDF-Fassung in `DiagnosticReport.presentedForm` (1..1, `application/pdf`).

## 2. XDS-Metadaten

Das IG sieht das Einstellen über den **MHD Service** des Aktensystems vor (ePA 3.2 / „ePA 27“, ITI-105/106):
die Metadaten setzt dann der MHD Service selbst. epa4all lädt wie alle MIO-Module über **XDS** (ITI-41) hoch
und muss sie deshalb selbst setzen. Quelle der Zielwerte: IG, „Technische Anwendungsfälle“, Tabelle
„Ausprägungen von Laborbefunden“ (Spalte „MIO Laborbefund“); gemSST_PS_ePA_LabReport_Creator legt selbst keine
XDS-Codes fest.

| Metadatum | Ziel laut IG (MHD) | in `ig-laboratory_V_1_0.json` | ePA-Referenzumgebung (10.12.2026) |
|---|---|---|---|
| classCode | `LAB` „Laborergebnisse“ (1.3.6.1.4.1.19376.3.276.1.5.8) | wie IG | angenommen |
| typeCode | `BEFU` „Ergebnisse Diagnostik“ (1.3.6.1.4.1.19376.3.276.1.5.9), zusätzlich LOINC 11502-2 | `BEFU` (XDS kennt nur einen typeCode) | angenommen |
| formatCode | `urn:gematik:ig:laboratory:v1.0` „Laborbefund (gematik) v1.0“ (1.3.6.1.4.1.19376.3.276.1.5.6, ValueSet `epa-xds-format-code-vs` 1.1.0) | **`urn:ihe:iti:xds:2017:mimeTypeSufficient`** (1.3.6.1.4.1.19376.1.2.3) | Zielwert **abgelehnt**: `XDSRegistryMetadataError`, „Cannot register document: Metadata do not match A_14760“, `metadata='formatCode'` |
| eventCodeList | KDL `LB120107` „Laborbefund“ (KDL 2026, OID 1.2.276.0.76.5.562 laut `NamingSystem-KDL`; ValueSet `epa-xds-event-code-vs` 1.1.0 bindet `kdl|2026.0.0`) | `LB120107` mit **KDL 2025** (1.2.276.0.76.5.553) | KDL 2026 **abgelehnt** (`metadata='eventCodeList'`), KDL 2025 angenommen |
| mimeType | `application/fhir+xml` oder `application/fhir+json` | `application/fhir+xml` | angenommen |
| Ordner | – (MHD) | `reports` „Befunde/Diagnosen/Berichte“ (epa-data-category-medical-cs, statischer Ordner b878db05-…) | angenommen |

Ermittelt mit fünf Varianten des IG-Schemas (alle mit dem vollständigen Beispiel, Upload per REST an die Akte
X110624006): formatCode Ziel ohne eventCode → abgelehnt (formatCode); formatCode Ziel + KDL 2025 → abgelehnt
(formatCode); mimeTypeSufficient + KDL 2026 → abgelehnt (eventCodeList); mimeTypeSufficient + KDL 2025 → Success;
mimeTypeSufficient ohne eventCode → Success. Das Aktensystem der Referenzumgebung prüft also noch gegen ältere
ValueSets ohne den Labor-formatCode und ohne KDL 2026 – ein Befund der Umgebung, nicht des Moduls.

**Übergangslösung:** Das IG-Schema meldet den MIO Laborbefund bis dahin mit den Metadaten des „unstrukturierten
Laborbefunds“ derselben IG-Tabelle (LAB, BEFU, mimeTypeSufficient, LB120107), aber mit MIME-Typ
`application/fhir+xml`. Sobald das Aktensystem die Zielwerte annimmt, werden in `ig-laboratory_V_1_0.json` nur
`documentEntry.formatCode` (→ `urn:gematik:ig:laboratory:v1.0` / 1.3.6.1.4.1.19376.3.276.1.5.6) und das
`codeSystem` des eventCodes (→ 1.2.276.0.76.5.562) getauscht; Modul und Tests bleiben (außer
`StructureDefinitionServiceTest`) unverändert.

Zuordnung beim Herunterladen (`StructureDefinitionService`): Dokumente werden jetzt zuerst über **formatCode und
MIME-Typ** einem IG zugeordnet (`ExtrinsicContext.matchFormatCode`), erst danach wie bisher über class/type/format.
Nötig, weil `BEFU` + FHIR-XML auch die ePKA hat und `mimeTypeSufficient` auch das eDMP-PDF (dort `application/pdf`).

## 3. Erkennung (`MioDescriptor.matches`)

Wurzelelement `Bundle` im Namespace `http://hl7.org/fhir` mit `meta/profile` =
`https://gematik.de/fhir/mio-lab/StructureDefinition/mio-lab-bundle` (mit oder ohne `|Version`). Die
Erkennung hängt nicht am formatCode und funktioniert damit vor und nach dem Wechsel der Metadaten.

## 4. Modell: XMLModel statt `sap.fhir.model.r4.FHIRModel`

Gewünscht war das UI5-FHIR-Modell (`sap.fhir.model.r4.FHIRModel`, OpenUI5-FHIR). Entscheidung: **XMLModel auf dem
Dokument** wie in allen MIO-Modulen („Das Dokument ist das Modell“, `mio/SPECIFICATION.md`). Gründe:

1. Das `FHIRModel` ist ein Client für einen FHIR-**Server** (REST: `read`/`search` über eine Service-URL,
   Änderungen per `submitChanges` als Transaction/Batch). Ein MIO Laborbefund ist ein **XDS-Dokument**: ein
   einzelnes Bundle, das aus der ePA heruntergeladen bzw. als Ganzes hochgeladen wird. Es gibt keinen Endpunkt,
   gegen den das Modell lesen oder schreiben könnte; ein Mock-Server im Browser wäre ein eigener Mapper.
2. Das `FHIRModel` arbeitet mit FHIR-**JSON**; die ePA-Dokumente und alle MIO-Module sind FHIR-XML. Für die
   Anzeige müsste jedes Dokument nach JSON und beim Anlegen zurück nach XML gewandelt werden (verliert die
   Byte-Identität des Quelldokuments und widerspricht „keine Mapper“).
3. Referenzen innerhalb des Bundles (`urn:uuid:` bzw. `Typ/id`) löst das `FHIRModel` über den Server auf; hier
   müssen sie im Dokument aufgelöst werden (`FhirXml.resolve`) – das XMLModel bindet direkt an die Elementpfade.
4. Die gemeinsame Infrastruktur (`MioObjectPageController`: Vorlagen, Zusatzdaten, Pflichtfelder, `prune`,
   Upload) ist XML-basiert; ein zweites Modell nur für dieses MIO wäre Doppelpflege.

Ein `FHIRModel` lohnt sich, sobald epa4all den MHD Service der ePA (FHIR-REST, `DocumentReference`) anbindet –
dann für die **Dokumentliste** (Metadaten), nicht für den Inhalt des Befunds.

## 5. Object Page

```
┌ Header Title ─────────────────────────────────────────────────────────────┐
│ Laborbefund                                                  [Endgültig]  │
│ Günther Hansen · 30.03.2002 · X110624006                                  │
├ Header Content ───────────────────────────────────────────────────────────┤
│ KVNR, Alter │ Analysen 28 │ Auffällige Werte 10 │ Befunddatum, Labor, Version
├ Anchor Bar ───────────────────────────────────────────────────────────────┤
│ Ergebnisse · Befundbericht · Untersuchungsmaterial · Auftrag · Patient ·   │
│ Beteiligte · Befund-PDF · Quelldokument                                   │
└───────────────────────────────────────────────────────────────────────────┘
```

| # | Section | Inhalt | sichtbar wenn |
|---|---|---|---|
| 1 | Ergebnisse | eine Tabelle je Untersuchungsgruppe (Titel: Testprofil bzw. Untersuchungsart); Zeile je `hasMember`: Analyse (Name, LOINC, Langname als Tooltip, alternative Einheit, Hinweis/Methode), Ergebnis (Komparator, Dezimalkomma; farbig nach Bewertung; Status ≠ endgültig), Einheit, Referenzbereich (Text oder von–bis bzw. ≤/≥, Geltungsbereich), Bewertung | Dokument lesbar |
| 2 | Befundbericht | `DiagnosticReport.conclusion` (Zeilenumbrüche erhalten) | Text vorhanden |
| 3 | Untersuchungsmaterial | Material (Text bzw. SNOMED CT), Probennummer, Entnahme, Eingang | ≥ 1 Specimen |
| 4 | Auftrag | Auftragsnummer, Auftragsdatum, Einsender, Anlass, Hinweis, Empfänger; Diagnosen (Text, ICD-10) | ServiceRequest vorhanden |
| 5 | Patient | Name, Geburtsdatum, Geschlecht, KVNR | Dokument lesbar |
| 6 | Beteiligte | alle Practitioner (Name, Telematik-ID, Qualifikation, Telefon), alle Organizations (Name, Telematik-ID, Anschrift, Telefon) | Dokument lesbar |
| 7 | Befund-PDF | Titel, Erstellt am; „PDF öffnen“ (Blob-URL im neuen Fenster) | `presentedForm.data` vorhanden |
| 8 | Quelldokument | XML read-only (Fragment aus `medunited.mio.common`) | immer |

Kopf: Status des Befunds (`final` Endgültig/grün, `preliminary`/`partial` gelb, korrigiert/ergänzt blau, sonst
rot), Zahl der Einzelergebnisse, Zahl der auffälligen Ergebnisse (Bewertung ≠ N/NEG), Befunddatum
(`DiagnosticReport.issued`), Labor (`DiagnosticReport.performer`), Version (`Composition`-Extension `version`).

Bindung: Listen binden `/entry` mit Filter auf das Profil (`resource/Observation/meta/profile/@value` EQ …).
Die Ergebniszeilen sind die `hasMember`-Referenzen der Gruppe; die Werte liefern Formatter
(`fmtResultName/Code/Value/Unit/Range/Interpretation/State/Alternative/Note/Status`), die die Referenz im Bundle
auflösen (`urn:uuid:` und `Observation/<id>`). **Keine indizierten Pfade** auf optionale Elemente (z. B.
`extension/1/…`): das XMLModel bricht an nicht vorhandenen Indizes mit einem Fehler ab; die Eingaben der
alternativen Einheit sind deshalb einseitig über Formatter gebunden und schreiben im Change-Handler.
Nach Änderungen am Dokument aktualisiert `_refresh()` zuerst die absoluten Listenbindungen, dann alle
(sonst greifen Zeilen gelöschter Einträge auf `/entry/<n>` hinter dem Ende zu).

## 6. Anlege-Modus

**`canCreate: true`.** Anwendungsfall: Befund des **Praxislabors** (Arztpraxis mit eigenem Labor) für die aktuelle
Patientin bzw. den aktuellen Patienten; Labor, Einsender und Freigebende ist die Ärztin bzw. der Arzt auf dem eHBA,
Einrichtung die Praxis auf der SMC-B. Laborinformationssysteme großer Labore erzeugen den Befund selbst.

Vorlagen (`templates/`, `FhirXml.fill`):

| Vorlage | Inhalt |
|---|---|
| `laborbefund.xml` | Bundle (identifier, timestamp), Composition (Version 1, basedOn → ServiceRequest, information-recipient → Practitioner, identifier RI = DiagnosticReport.identifier, type SNOMED 4241000179101 + LOINC 11502-2, author/attester legal → PractitionerRole, Abschnitt „Laborgesamtbefund“ 11502-2 → DiagnosticReport), DiagnosticReport (Extension composition, basedOn, Status, Code 11502-2, issued, performer, conclusion, presentedForm), Patient (`ti-patient`, KVNR), ServiceRequest (Auftragsnummer Typ AE, completed/order/routine, SNOMED 721965002, requester, Anlass), PractitionerRole, Practitioner (Telematik-ID), Organization (Telematik-ID, Anschrift, Telefon), Provenance (VRF, agent → Practitioner) |
| `observation-entry.xml` | Einzelergebnis: Testprofil, alternative Einheit (Code, Wert, Referenzbereich), identifier OBI, Kategorien laboratory + Untersuchungsart (LOINC), Code, subject, effectiveDateTime, issued, performer, valueQuantity bzw. valueCodeableConcept, Bewertung, specimen, Referenzbereich (Typ normal) |
| `group-entry.xml` | Untersuchungsgruppe: Testprofil, Kategorien, Code `laboruntersuchungsgruppe`, effectiveDateTime mit `data-absent-reason` not-permitted, performer, `hasMember` |
| `specimen-entry.xml` | Probe: Nummer, Typ (SNOMED CT), receivedTime, Entnahmezeit |

| Bereich | Felder (Pflicht = *) | Herkunft / Verhalten |
|---|---|---|
| Ergebnisse | je Zeile: Analyse* (ComboBox über 124 Katalog-Analysen; Suche nach Wortteilen in Name, LOINC und Einheit), Ergebnis* (Zahl mit Einheit aus dem Katalog bzw. qualitativ Negativ/Positiv/+…+++), Referenzbereich von–bis, Bewertung (vorgeschlagen aus Wert und Bereich: L/N/H; qualitativ Negativ → N, sonst A; änderbar), alternative Einheit (nur bei LOINC-Paaren des Katalogs: Wert, von, bis) | Wahl der Analyse setzt Testprofil, Untersuchungsart, LOINC-Code/-Anzeige, Einheiten und legt Gruppe und Probe (Material laut Katalog) bei Bedarf an; ungenutzte werden entfernt. „Analyse hinzufügen“, Löschen je Zeile |
| Befundbericht | Status (Endgültig/Vorläufig/Teilbefund), Befundtext | – |
| Untersuchungsmaterial | je Probe Entnahme* (Datum/Uhrzeit), Eingang | jetzt |
| Auftrag | Auftragsnummer* (vorbelegt `JJJJMMTT-hhmm`), Anlass | – |
| Patient | Titel, Vorname*, Nachname*, Geburtsdatum*, Geschlecht, KVNR* | Versichertenstammdaten |
| Ärztin / Arzt | Titel, Vorname*, Nachname*, Telematik-ID*, Telefon | eHBA; Telefon: Zusatzdaten je Telematik-ID |
| Einrichtung | Name*, Straße, PLZ*, Ort*, Telefon | SMC-B; Straße/PLZ/Ort/Telefon: Zusatzdaten je Telematik-ID |

Vor dem Hochladen (`beforeSave`, auf der Kopie): ohne Analyse Abbruch; doppelte Analyse Abbruch; Referenzbereich
unten > oben Abbruch; alternative Einheit nur vollständig (Wert, von, bis) oder gar nicht; leere Quantities,
Bereiche, alternative Ergebnisse und Anlass entfernt; `identifier` der Ergebnisse = Auftragsnummer-LOINC,
`effectiveDateTime` = Entnahmezeit der Probe (IG-LAB79489ELH), `issued`/Zeitstempel/Freigabe = jetzt;
Sortierung nach Katalog (Gruppen und Analysen, `sorting-number-extension` an `result` und `hasMember`),
`DiagnosticReport.specimen`/`result` und `Provenance.target` neu aufgebaut, Probennummern
`Auftragsnummer-n`; KVNR in allen `subject.identifier`; `name.text`; Narrative des Abschnitts; **PDF** in
`presentedForm` (`pdf/ReportPdf.js`, ohne Server: A4, Courier, Gruppen mit Analyse/Ergebnis/Einheit/Bereich/
Kennzeichen, Material, Befundtext). Danach `FhirXml.prune`.

Terminologie `model/terminology.json` (generiert, `tools/generate_terminology.py`): Katalog (Gruppen mit
Testprofil-Code und LOINC-Untersuchungsart; Analysen mit LOINC, Kurzname, LOINC-Anzeige de/en, Einheit,
Material, alternative LOINC/Einheit), Probenarten (SNOMED CT 445295009 EDTA-Blut, 122590004 Serum/Plasma,
119361006 Citratplasma, 122575003 Urin), Bewertungen (v3-ObservationInterpretation), qualitative Werte
(SNOMED CT aus `laboratory-study-value`).

## 7. Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library-Definition, Abhängigkeit `medunited.mio.common` |
| `MioDescriptor.js` | Vertrag mit `MioRegistry` (IG `laboratory_V_1_0`, `canCreate`) |
| `view/LaborbefundObjectPage.view.xml` | Object Page, bindet direkt auf das Dokument |
| `controller/LaborbefundObjectPage.controller.js` | erbt `MioObjectPageController`: Analyse wählen, Gruppen/Proben, Bewertung, `beforeSave`, PDF-Zeilen, Formatter |
| `pdf/ReportPdf.js` | minimaler PDF-Schreiber (WinAnsi, mehrseitig) |
| `templates/*.xml` | Vorlagen laut Kapitel 6 |
| `model/terminology.json` | Katalog und Codes (generiert) |
| `tools/generate_terminology.py`, `tools/build_examples.py` | Generatoren für Terminologie und Beispiele |
| `i18n/i18n*.properties` | Deutsch (Standard) und Englisch |

Außerhalb des Moduls: `api-xds/.../ig-schema/ig-laboratory_V_1_0.json`, `ExtrinsicContext.matchFormatCode` und
`StructureDefinitionService` (Zuordnung über formatCode), `mio/pom.xml`, `MioRegistry.js`, IG-Auswahl im
Upload-Dialog (`uploadDialog.fragment.xml`).

## 8. Beispieldaten (`src/main/resources/mio/laborbefund/examples`)

| Datei | Inhalt | Grundlage |
|---|---|---|
| `laborbefund-full.xml` | 4 Gruppen, 28 Ergebnisse (Klinische Chemie, Hämatologie, Endokrinologie …), 2 Proben, Auftrag mit 3 Diagnosen, Befundtext, alle Beteiligten | offizielles IG-Beispiel `Bundle-ex1-1` (examples.xml.zip); geändert: KVNR → X110485291, echtes PDF statt Platzhalter „test“ |
| `laborbefund-minimal.xml` | Praxislabor, Diabeteskontrolle: Glucose mit alternativer Einheit (mg/dL), HbA1c, 2 Proben | `tools/build_examples.py` |
| `laborbefund-urine.xml` | Urinteststreifen, vorläufig: qualitative Werte, Komparator „<“, nur Obergrenze, Hinweis, ohne Befundtext | `tools/build_examples.py` |
| `laborbefund-created-by-ui.xml` | Ausgabe des Anlege-Modus: Glucose (+ mg/dL), HbA1c, Hämoglobin (+ g/dL), Leukozyten; 2 Gruppen, 2 Proben | Anlege-Modus im headless Chrome mit dem Testkontext aus `mio/SPECIFICATION.md` 5.7 |

```
python3 -I tools/build_examples.py <examples.xml.zip>/Bundle-Bundle-ex1-1.xml src/main/resources/mio/laborbefund/examples
```

Prüfung: wohlgeformt (xmllint), HAPI strikt (Test). Die Profilvalidierung mit dem FHIR-Validator steht aus:

```
java -jar validator_cli.jar -version 4.0.1 -ig de.gematik.mio.lab#1.0.0 mio/mio-laborbefund/src/main/resources/mio/laborbefund/examples/*.xml
```

## 9. Tests

`LaborbefundExamplesTest` (erbt `AbstractMioExampleTest`, 42 Tests): wohlgeformt, HAPI strikt, Bundle-Profil,
MIME-Typ passt zum IG; vier Beispiele; Testversicherte; Composition zuerst, Typ 11502-2, ein Abschnitt →
DiagnosticReport, gleicher identifier; jede Referenz löst im Bundle auf; `result` → Gruppen, `hasMember` →
Ergebnisse, jedes Ergebnis in genau einer Gruppe; Ergebnisse mit LOINC, Wert bzw. Grund, Zeitpunkt, Probe,
UCUM; echtes PDF; Provenance über alle Ergebnisse; Inhalt von vollständigem und Urin-Beispiel; Katalog (15
Gruppen, 124 Analysen, eindeutige Schlüssel, Gruppen und Probenarten aufgelöst).

`LaborbefundQUnitTest` (Seite `src/test/ui5/medunited/mio/laborbefund/test/unit.qunit.html`), 15 Tests:

| Modul | Tests |
|---|---|
| `MioDescriptor.qunit.js` | Vertrag; erkennt alle Beispiele; versioniertes Profil; lehnt andere Dokumente ab |
| `ReportPdf.qunit.js` | Windows-1252/Escaping; gültige Struktur (xref-Offsets, Seitenumbruch, Base64) |
| `LaborbefundObjectPage.qunit.js` – Anzeige | IG-Beispiel (4 Gruppentabellen, 28 Zeilen, alle Sections), Werte/Einheiten/alternative Einheit/Bewertung, Urin (vorläufig, qualitativ, Komparator, nur Obergrenze), nicht lesbares Dokument |
| `LaborbefundObjectPage.qunit.js` – Anlegen | Vorlage aus dem Kontext; Analyse wählen legt Gruppe und Probe an (Wechsel auf qualitativ räumt auf); Bewertung aus Wert und Bereich; Hochladen (Sortierung, Referenzen, Provenance, Narrative, PDF, Bereinigung, Anzeige danach); Pflichtfeld und vertauschter Bereich; Löschen entfernt Gruppe und Probe |

`StructureDefinitionServiceTest` (api-xds): Metadaten des IG-Schemas; Zuordnung beim Herunterladen über
formatCode (ePKA vs. Laborbefund vs. eDMP-PDF).

Browsertest gegen die echte ePA: `E2E-TEST.md`.

## 10. Offene Punkte

- **formatCode/eventCode:** Die ePA-Referenzumgebung lehnt `urn:gematik:ig:laboratory:v1.0` und KDL 2026 ab
  (Kapitel 2); Übergangswerte im IG-Schema. Umstellen, sobald das Aktensystem (ePA 3.2 / ePA 27) sie annimmt;
  klären, ob dann der MHD Service (ITI-105) statt XDS genutzt werden muss (das IG beschreibt nur MHD; der MHD
  Service extrahiert das PDF als eigenes Dokument mit `relatesTo=transforms` – über XDS entsteht dieses
  PDF-Dokument nicht).
- **PDF/A:** `presentedForm` soll PDF/A sein; `ReportPdf` erzeugt PDF 1.4 mit Standardschriften (nicht
  eingebettet, keine XMP-Metadaten). Alternative Einheit und Hinweise stehen nicht im PDF.
- Profilvalidierung mit `validator_cli` gegen `de.gematik.mio.lab#1.0.0` (nicht ausgeführt); HAPI prüft nur
  die FHIR-Grundstruktur.
- Identifier ohne `system` (Auftragsnummer, Probennummer, Ergebnis-identifier) – im Praxislabor gibt es kein
  Namensraum-OID; fachlich klären.
- Anlegen nur für die 124 Katalog-Analysen, Werte als Quantity oder qualitativ (kein valueString/valueRange/
  valueRatio, keine Methode, kein Hinweis je Ergebnis, keine Diagnosen am Auftrag, ein Labor = Einsender).
  Referenzbereiche werden nicht vorgeschlagen (alters-/geschlechtsabhängig, laborspezifisch).
- Aktualisieren eines Befunds (Version > 1, RPLC) ist nicht umgesetzt.
- Signatur (QES/Organisationssignatur) des Befunds ist im IG nicht gefordert; Upload unsigniert.
