# Spezifikation UI5-Library `medunited.mio.epka` (MIO Patientenkurzakte)

Modul `mio/mio-epka` · folgt dem Muster `mio/mio-vaccination` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Elektronische Patientenkurzakte (ePKA): Notfalldatensatz (NFD) und Datensatz persönliche Erklärungen (DPE) |
| Spezifikation | KBV MIO Patientenkurzakte 1.0.0 – <https://mio.kbv.de/display/PKA1X0X0> |
| FHIR-Paket | `kbv.mio.patientenkurzakte` 1.0.0 (<https://simplifier.net/packages/kbv.mio.patientenkurzakte/1.0.0>) |
| ePA-IG | `ig-epka_V_1_0.json` (Ordner `emergency`, igVersion 1.0.1) |
| formatCode | `urn:gematik:ig:pka:v1.0` |
| classCode / typeCode | `AUS` (Medizinischer Ausweis) / `BEFU` (Befundbericht) |
| MIME-Typ beim Upload | `application/fhir+xml` (einziger MIME-Typ des IG) |

Ein ePKA-Dokument ist ein FHIR-`Bundle` (type `document`) mit Profil `KBV_PR_MIO_NFDxDPE_Bundle`.
`Bundle.identifier.type` (VS `KBV_VS_MIO_NFDxDPE_Bundle_Type`) unterscheidet `NFD`,
`DPE_Gewebe_Organspendeerklaerung`, `DPE_Patientenverfuegung` und `DPE_Vorsorgevollmacht`. Die Composition ist
entweder `KBV_PR_MIO_NFD_Composition_NFD` (Sections Schwangerschaft, Allergien, Kommunikationsstörung,
Weglaufgefährdung, Sonstiger Hinweis, Diagnosen, Prozeduren, Implantate, Medikation, freiwillige
Zusatzinformationen, Einwilligung des Versicherten, behandelnde Personen/Einrichtungen) oder
`KBV_PR_MIO_DPE_Composition_DPE` (Erklärungen als `Consent` mit Ablageort, Bevollmächtigten, Kontaktpersonen).

## 2. Erkennung (`MioDescriptor.matches`)

Wurzelelement `Bundle` im Namespace `http://hl7.org/fhir` und ein `meta/profile`, das mit
`https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_NFDxDPE_Bundle` beginnt (Versionsanhang wird ignoriert).

## 3. Object Page

```
┌ Header Title ───────────────────────────────────────────────────────────┐
│ Patientenkurzakte                       [Notfalldatensatz|Persönliche Erklärungen]
│ Erika Musterfrau-Test                                                    │
├ Header Content ─────────────────────────────────────────────────────────┤
│ Diagnosen │ Medikamente │ Allergien (nur NFD) │ Erstellt am, Erstellt von
├ Anchor Bar ─────────────────────────────────────────────────────────────┤
│ Einwilligung und Erklärungen · Diagnosen · Medikation · Allergien · Kommunikationsstörung/Weglaufgefährdung ·
│ Implantate · Operationen und Prozeduren · Schwangerschaft · Hinweise · Patient · Beteiligte Personen · XML
└──────────────────────────────────────────────────────────────────────────┘
```

| # | Section | Inhalt | sichtbar wenn |
|---|---|---|---|
| 1 | Einwilligung und Erklärungen | Art der Erklärung (`policyRule`, deutsche Anzeige), Datum, Ablageort, Bevollmächtigte/Kontakt (`provision.actor`) | ≥ 1 Consent (immer im Anlege-Modus) |
| 2 | Diagnosen | ICD-10-GM (über die Diagnose-Entry `KBV_PR_MIO_NFD_Condition_…`), Text, Beginn, Verifikationsstatus | ≥ 1 NFD_Condition |
| 3 | Medikation | Präparat (Name-Extension bzw. Display), PZN, Dosierung (Freitext bzw. Schema) | ≥ 1 MedicationStatement |
| 4 | Allergien | Substanz, Reaktion, Kritikalität | ≥ 1 AllergyIntolerance |
| 5 | Kommunikationsstörung / Weglaufgefährdung | Flag bzw. Observation | vorhanden |
| 6 | Implantate | Gerät, Implantationsdatum (über DeviceUseStatement) | ≥ 1 Device |
| 7 | Operationen und Prozeduren | Prozedur, Datum | ≥ 1 Procedure |
| 8 | Schwangerschaft | Status, errechneter Entbindungstermin | Schwangerschafts-Observations |
| 9 | Hinweise | Sonstiger Hinweis, freiwillige Zusatzinformationen (Observations) | vorhanden |
| 10 | Patient | Name, Geburtsdatum, Geschlecht, KVNR, Telefon, Notfallkontakt | Dokument lesbar |
| 11 | Beteiligte Personen | Practitioner (Name, Telefon, Anschrift), Rollen-Tabelle (PractitionerRole mit Einrichtung), RelatedPerson | vorhanden |
| 12 | Quelldokument | XML read-only (Fragment aus `medunited.mio.common`) | immer |

Fehler beim Lesen: `MessageStrip` im Header, Sections ausgeblendet, Quelldokument sichtbar.

## 4. Bindung an das Dokument

Kein Mapper: `mio` ist ein `XMLModel` auf dem Bundle. Listen sind `/entry`-Bindings mit Filter auf das Profil
(`resource/<Typ>/meta/profile/@value` StartsWith `https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_NFD_…|`),
damit keine numerischen Indizes auf möglicherweise fehlende Elemente entstehen. Die Composition wird über
`/entry/0/resource/Composition` gelesen (Pflicht: Composition ist der erste Eintrag).

| Anzeige | Bindung bzw. Formatter |
|---|---|
| Kennzeichen NFD/DPE, Kopf-Kennzahlen | `fmtKind`, `fmtIsDpe`, `fmtConditionCount`/`fmtMedicationCount`/`fmtAllergyCount` auf `/type/@value` |
| Erstellt von | `Composition.author` → `fmtAuthor` (PractitionerRole → Person + `organization.display`; `data-absent-reason` → „unbekannt") |
| Art der Erklärung | `fmtPolicyRule` (i18n `policyRule_<SNOMED/LOINC>`, sonst deutsche Extension bzw. display) |
| Medikation | `medicationReference` → `fmtMedicationName`, `fmtMedicationPzn` (Medication ist ein eigener Eintrag) |
| ICD, Implantationsdatum | `fmtIcd(fullUrl)`, `fmtImplantDate(fullUrl)` über die referenzierenden Ressourcen |
| Sichtbarkeit der Sections | `fmtHas…` (Anzahl der passenden Ressourcen, im Anlege-Modus immer für editierbare Sections) |

Deutsche Anzeige von Codes über `KBV_EX_Base_Terminology_German`, sonst `display`.

## 5. Anlege-Modus

**Entscheidung `canCreate: true`, nur Notfalldatensatz.** Der NFD wird laut KBV/gematik von Ärztin oder Arzt im
PVS erstellt und gepflegt (Primärsystem, Versicherter willigt ein); er ist damit ein typisches Dokument dieses
Anlege-Modus. DPE (persönliche Erklärungen) beschreiben Erklärungen des Versicherten selbst; ihr Anlegen ist
nicht umgesetzt (Kapitel 9). Die Spezifikation sieht für den NFD eine QES durch den eHBA vor; dieser Anlege-Modus
lädt wie die übrigen MIOs unsigniert (`application/fhir+xml`) hoch – offener Punkt.

Vorlagen (`templates/`):

| Vorlage | Inhalt |
|---|---|
| `epka-nfd.xml` | Bundle (`identifier.type` NFD, ohne `meta.lastUpdated`), Composition_NFD (`versionId` 1, Autor → PractitionerRole, Sections in Profilreihenfolge: Allergie, Sonstiger Hinweis, Diagnose, Freiwillige Zusatzinformationen, Medikation, Einwilligung), Consent `Active_Advance_Directive` (Datum heute, Ablageort als `valueAddress` aus der Einrichtung, Bevollmächtigter = Arzt), Observation_Note und Observation_Voluntary, Patient (KVNR, Name mit own-name/AC, Telefon, Geschlecht, Geburtsdatum), NFD_Practitioner_Role (Code 158965000 „Behandelnde Person", Einrichtung nur als `display`), Practitioner (Telematik-ID, Name, Telefon, Anschrift mit ADXP-Extensions) |
| `condition-entry.xml` | NFD_Condition (Kategorie 439401001 „Diagnose", Freitext, Beginn) |
| `allergy-entry.xml` | NFD_Allergy_Intolerance (Substanz als Text, Reaktion SNOMED oder `data-absent-reason`) |
| `medication-entry.xml`, `medication-statement-entry.xml` | NFD_Medication (Name-Extension, PZN mit `version` 0.2 wie im KBV-Beispiel) und MedicationStatement (Freitextdosierung oder `data-absent-reason`) |

| Section | Felder (Pflicht = *) | Herkunft |
|---|---|---|
| Einwilligung | Datum*, Bevollmächtigter*, Ablageort Straße/Hausnummer, PLZ*, Ort* | Datum heute, Arzt aus eHBA, Anschrift aus SMC-B |
| Diagnosen | je Zeile Text*, Beginn; hinzufügen/löschen | eine leere Zeile beim Start |
| Medikation | Präparat*, PZN* (Prüfziffer wird geprüft), Dosierung | – |
| Allergien | Substanz*, Reaktion (29 Codes aus `KBV_VS_MIO_NFD_Reaction_Allergy`, deutsch aus der ConceptMap) | – |
| Hinweise | Sonstiger Hinweis, freiwillige Zusatzinformationen (leer → Observation und Section entfallen) | – |
| Patient | Name*, Geburtsdatum*, Geschlecht, KVNR*, Telefon* | Versichertenstammdaten; Telefon von Hand |
| Ärztin / Arzt | Name*, Telematik-ID*, Telefon* | eHBA; Telefon: Zusatzdaten `medunited.mio.Practitioner.<Telematik-ID>` |
| Einrichtung | Name*, Straße/Hausnummer, PLZ*, Ort* | SMC-B; PLZ/Ort: Zusatzdaten `medunited.mio.Organization.<Telematik-ID>` |

Die Einrichtung ist in `NFD_Practitioner_Role` nur als `organization.display` erlaubt (keine Organization-Ressource).
Ihre Anschrift steht deshalb in `Practitioner.address`; `_forEachAdditional` ist so überschrieben, dass die
Organization-Zusatzdaten (PLZ, Ort) unter der SMC-B-Telematik-ID gespeichert, aber im Practitioner gelesen und
geschrieben werden. `onCreated` zerlegt die Anschriftszeile aus dem Zertifikat in Straße und Hausnummer.

Vor dem Hochladen (`beforeSave`): ohne Consent Abbruch; Straße ohne Hausnummer (oder umgekehrt) Abbruch;
Zeile = „Straße Hausnummer"; `Consent.sourceReference.display` = „Zeile, PLZ Ort, Land"; ungültige PZN Abbruch;
leere Hinweis-Observations werden entfernt; `data-absent-reason` entfällt bei Reaktion bzw. Dosierung;
Sections ohne Einträge werden entfernt (cmp-2). Danach `FhirXml.prune`.

Terminologie: `model/terminology.json` (`reactions`, `personInstitution`), erzeugt mit
`python3 -I tools/generate_terminology.py <kbv.mio.patientenkurzakte-1.0.0>/package src/main/ui5/medunited/mio/epka/model/terminology.json`.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library-Definition, Abhängigkeit `medunited.mio.common` |
| `MioDescriptor.js` | Vertrag mit `MioRegistry` |
| `view/EpkaObjectPage.view.xml` | Object Page, bindet direkt auf das Dokument |
| `controller/EpkaObjectPage.controller.js` | erbt `MioObjectPageController`: Einträge hinzufügen/löschen, Reaktion/Medikation, Zusatzdaten-Abbildung, `beforeSave`, Formatter |
| `templates/*.xml` | Vorlagen laut Kapitel 5 |
| `model/terminology.json` | Reaktionen, Person/Einrichtung (generiert) |
| `tools/generate_terminology.py`, `tools/build_examples.py` | Generatoren für Terminologie und Beispiele (JSON → XML) |
| `i18n/i18n*.properties` | Deutsch (Standard) und Englisch |

## 7. Beispieldaten (`src/main/resources/mio/epka/examples`)

| Datei | Ausprägung | Grundlage | Inhalt |
|---|---|---|---|
| `epka-nfd-full.xml` | NFD | KBV `NFD_Bundle.json` | alle Sections; ergänzt um Schwangerschaft (2 Observations) und PractitionerRole mit Einrichtung |
| `epka-nfd-minimal.xml` | NFD | KBV `NFD_Bundle.json`, reduziert | Einwilligung, 2 Diagnosen, 1 Medikament |
| `epka-dpe-organspende.xml` | DPE | KBV `DPE_Bundle_1.json` | Organspendeerklärung |
| `epka-dpe-vorsorgevollmacht.xml` | DPE | KBV `DPE_Bundle_3.json` | Vorsorgevollmacht mit Bevollmächtigtem |
| `epka-nfd-created-by-ui.xml` | NFD | Anlege-Modus der Object Page (headless Chrome, Testkarten aus `mio-common` test/data) | 2 Diagnosen, 1 Allergie, 2 Medikamente (mit/ohne Dosierung), beide Hinweise |

Abweichungen von den KBV-Beispielen: Testversicherte `X110485291` (Erika Musterfrau-Test); `Bundle.identifier.type`
erhält `system` und den Code aus dem ValueSet (die KBV-Beispiele haben kein System, DPE nutzen den Display als Code).
Konvertierung JSON → XML mit eigenem Skript; Prüfung gegen die FHIR-R4-XSD (xmllint) und im Test strikt mit HAPI.
Profilvalidierung steht aus (Ausführen des Validators war nicht freigegeben):

```
java -jar validator_cli.jar -version 4.0.1 -ig kbv.mio.patientenkurzakte#1.0.0 \
  mio/mio-epka/src/main/resources/mio/epka/examples/*.xml
```

## 8. Tests

`EpkaExamplesTest` (erbt `AbstractMioExampleTest`): wohlgeformt, strikt parsebar, Bundle-Profil, MIME-Typ passt
zum IG, Testversicherte, Composition zuerst mit Bundle-Typ aus dem ValueSet, `versionId`, kein `lastUpdated`,
alle Section-Verweise lösen auf, keine leeren Sections, keine Narrative; Inhalt je Beispiel (vollständig,
minimal, beide DPE); Ausgabe des Anlege-Modus enthält PractitionerRole mit display-only Einrichtung,
Telematik-ID, Telefone, Anschrift mit ADXP, Consent mit Ablageort und Bevollmächtigtem, PZN und Dosierung bzw. DAR.

`EpkaQUnitTest` (Seite `src/test/ui5/medunited/mio/epka/test/unit.qunit.html`), 18 Tests:

| Modul | Tests |
|---|---|
| `MioDescriptor.qunit.js` | Vertrag; erkennt alle Beispiele; lehnt andere Dokumente ab |
| `EpkaObjectPage.qunit.js` – Anzeige | vollständiger NFD (Kennzahlen, alle Sections, Formatter, Zeilen), minimaler NFD, beide DPE, Dokument des Anlege-Modus, nicht lesbares Dokument |
| `EpkaObjectPage.qunit.js` – Anlegen | Vorlage aus dem Kontext (Straße/Hausnummer zerlegt); Einträge hinzufügen/löschen samt Section-Verweisen; Pflichtfelder; Hochladen (Sections, Ablageort, Zusatzdaten je Karte, keine Patientendaten); DAR-Variante und leere Sections entfernt; Straße ohne Hausnummer; ungültige PZN; gespeicherte Zusatzdaten; Abbrechen |

## 9. Offene Punkte

- **Nur eine ePKA je Akte:** Die ePA erlaubt je Akte genau ein Dokument mit dem formatCode
  `urn:gematik:ig:pka:v1.0` („Document cardinality exceeded“). Ein zweites Anlegen scheitert, solange die
  vorhandene ePKA nicht ersetzt wird (RPLC-Assoziation); Ersetzen ist noch nicht umgesetzt. Die Oberfläche
  zeigt die Ablehnung der ePA jetzt als Fehler an (Browsertest 10.12.2026).

- Profilvalidierung mit `validator_cli` gegen `kbv.mio.patientenkurzakte#1.0.0` (nicht ausgeführt).
- QES des NFD durch den eHBA (Upload derzeit unsigniert); signierte Dokumente werden nicht entpackt.
- Anlegen von DPE sowie im NFD von Schwangerschaft, Implantaten, Prozeduren, Kommunikationsstörung,
  Weglaufgefährdung, Notfallkontakt, ICD-10-Kodierung von Diagnosen und Dosierschema – nur Anzeige.
- PZN-`version` „0.2" aus dem KBV-Beispiel übernommen; fachlich klären.
- Semantik von Ablageort (Praxisanschrift) und Bevollmächtigtem (Arzt) im Consent der Einwilligung angenommen.
- Zusatzdaten der SMC-B liegen im Practitioner (eigene Abbildung in `_forEachAdditional`).
- Freitext-Substanz bei Allergien (kein Substanz-Code).
