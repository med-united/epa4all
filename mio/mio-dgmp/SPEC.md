# Spezifikation UI5-Library `medunited.mio.dgmp` (dgMP: Medikationsplan und Medikationsliste)

Modul `mio/mio-dgmp` · Jira EPA-578 „dgMP: Medikationsplan in der ePA pflegen“ · Stand 2026-12-10

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Fachanwendung | digital gestützter Medikationsprozess (dgMP) der „ePA für alle“, ePA Medication Service |
| Spezifikation | gematik IG *ePA Medication Service* 1.3.0 – <https://gemspec.gematik.de/ig/fhir/epa-medication/1.3.0/> |
| FHIR-Pakete | `de.gematik.epa.medication` 1.3.0 (Server in der RU meldet Profile `|1.3.2`), `de.fhir.medication` 1.0.3 (DosageDgMP), `de.gematik.ti` 1.2.0 (TIOrganization, medication-plan-identifier) |
| Schnittstelle | FHIR R4, JSON, Query API (Suche/Lesen) + Operation API (alle Schreibzugriffe) |
| Server in der RU | `epa-medication-service` v-4.32.424 (CapabilityStatement über `GET /fhir/metadata`) |

Anders als die übrigen MIO-Module ist der dgMP **kein Dokument** im XDS Document Service. Medikationsliste (eML) und
Medikationsplan (eMP) sind Sichten auf FHIR-Ressourcen des Medication Service. Die Library ist deshalb keine
Dokumentanzeige (der `MioDescriptor` erkennt keine Dokumente), sondern eine eigene Arbeitsfläche „Medikationsplan“
auf der Patientenseite. Sie folgt trotzdem dem Aufbau aus `mio/SPECIFICATION.md` (eigenes Maven-Modul, UI5-Library,
Object Page, i18n, injizierte Serverdaten, englische FHIR-Namen, Java- und QUnit-Tests).

### 1.1 Begriffe des IG

| Begriff (IG) | FHIR | Profil |
|---|---|---|
| eMP-Eintrag | `MedicationRequest` (`intent = plan`, Extension `context = EMP`) | `EMPMedicationRequest` |
| Arzneimittel eines eMP-Eintrags | `Medication` (Extension `context = EMP`) | `EMPMedication` (bzw. `EPAMedication` nach Abgabe) |
| eML-Eintrag (Medikationsinformation) | `MedicationStatement` (`context = PRESCRIPTION` oder `MANUAL` = Nachtrag) | `EPAMedicationStatement` |
| Verschreibung / Abgabe | `MedicationRequest` (`intent = order`) / `MedicationDispense` | `EPAMedicationRequest` / `EPAMedicationDispense` |
| eMP-Identifier | `MedicationRequest.identifier` (`https://gematik.de/fhir/sid/emp-identifier`) | `medication-plan-identifier` |
| eMP-Chronologieeintrag (Version des eMP) | `Provenance` mit Extension `is-emp-chronology = true` | `EMPChronologyProvenance` |
| Änderungseintrag | `Provenance` (`activity` CREATE/UPDATE) | `EPAActivityProvenance` |

eMP-spezifische Informationen (IG „Überblick“): **Status** (aktiv, geplant = aktiv mit Beginn in der Zukunft,
pausiert, beendet, abgebrochen, inkorrekt), **Dosierung** (Pflicht), **Indikation** (ICD-10-GM), **„Grund“**
(versichertenverständlich), **„Hinweise“ für den Versicherten**, **„Hinweise für Mitbehandelnde“**, Start-/Enddatum.

## 2. Umfang

### 2.1 Umgesetzt

| Fachlicher Anwendungsfall (IG „dgMP-Anwendungsfälle“) | Technischer Anwendungsfall / Schnittstelle |
|---|---|
| Anzeige des eMP (aktiv, geplant, pausiert; gruppiert in dieser Reihenfolge) | Query API `MedicationRequest?context=EMP&status=…&_include=MedicationRequest:medication` |
| Anzeige beendeter, abgebrochener und inkorrekter eMP-Einträge (Historie) | Query API, `status=completed,stopped,entered-in-error` |
| Anzeige der eML (Nachträge als solche erkennbar, stornierte ausgeblendet, „auf eMP“) | Query API `MedicationStatement?status=intended,unknown&_include=MedicationStatement:medication` |
| Detailansicht eines eMP-Eintrags inkl. Verordnungs-/Abgabehistorie und Änderungshistorie | `MedicationStatement?based-on-emp=…`, `Provenance?target=MedicationRequest/…` |
| Versionen des eMP (Chronologie) | Query API `Provenance?is-emp-chronology=true` |
| Planen / Anlage eines eMP-Eintrags (ohne Rezept) | Operation `$add-emp-entry` (neue `EMPMedication`) |
| Editieren von eMP-Einträgen (Dosierung, Grund, Indikation, Hinweise, Zeitraum) | Operation `$update-emp-entry` |
| Pausieren, Aktivieren, Beenden („planmäßig abgeschlossen?“ Ja → beendet, Nein → abgebrochen), als inkorrekt markieren | Operation `$update-emp-entry` (nur `status`) |
| Nachtrag von Arzneimitteln in der eML | Operation `$add-eml-entry` |
| Korrektur eines Nachtrags („Fehlerhafter Eintrag“) | Operation `MedicationStatement/{id}/$cancel-eml-entry` |
| Pflege des eMP aus der eML – Anlage eines eMP-Eintrags | Operation `$add-emp-entry` mit Referenz auf die `Medication` des eML-Eintrags, danach `MedicationStatement/{id}/$link-emp` |
| Aufheben einer Verknüpfung | Operation `MedicationStatement/{id}/$unlink-emp` |

Hinweis: Der Server der RU (v-4.32, Profile `|1.3.2`) verlangt `acknowledgedChronologyId` auch bei `$link-emp`
und `$unlink-emp` (sonst HTTP 409 `MEDSVC_EMP_CHRONOLOGY_ID_MISMATCH`), obwohl das Eingabeprofil 1.3.0 nur
`medicationPlanIdentifier` kennt: die Verknüpfung erzeugt eine neue Version des eMP-Eintrags.

### 2.2 Nicht umgesetzt (bewusst)

- Verschreibungs-/Dispensier-Operationen (`$provide-*`, `$cancel-*-erp`): nur für den E-Rezept-Fachdienst.
- Stapelverarbeitung (`$batch-emp`, `$emp-commit`): jede Änderung wird einzeln geschrieben.
- eMP-Eintrag „mit Rezept“ (E-Rezept mit eMP-Identifier): epa4all erstellt keine E-Rezepte.
- Strukturierte Dosierschemata außer dem Tageszeiten-Schema (morgens-mittags-abends-nachts) und Freitext.
  Uhrzeiten-, Wochentags- und Intervallschemata bestehender Einträge werden angezeigt (gerenderter Text des Servers)
  und beim Bearbeiten unverändert übernommen, solange die Dosierung nicht geändert wird.
- Ausdruck des eMP: dafür gibt es auf der Patientenseite schon „eMP (PDF)“ über die Render API (`/render/v1/emp/pdf`).
- Arzneimitteldatenbank (PZN-Suche): epa4all hat keine; Arzneimittel werden manuell erfasst (IG: „nur in
  Ausnahmefällen händisch“ – offener Punkt).

## 3. Oberfläche

Die Library liefert eine View `medunited.mio.dgmp.view.Dgmp` mit einem `sap.m.NavContainer` und zwei Seiten im
Fiori-Stil, angelehnt an die Beispielanzeigen des IG (Abbildungen „Beispielanzeige eines Medikationsplans / einer
Medikationsliste im Primärsystem“):

### 3.1 Seite „Medikation“ (List Report im Object-Page-Layout)

```
┌ Header Title ───────────────────────────────────────────────────────────────────────────────┐
│ Medikationsplan (dgMP)                         [Neuer eMP-Eintrag] [Medikation nachtragen] [⟳]│
│ Lukas Dåmmer-Ørsted · X110624006                                                              │
├ Header Content ──────────────────────────────────────────────────────────────────────────────┤
│ Aktiv │ Geplant │ Pausiert │ eML-Einträge │ Letzte Änderung (Datum · Einrichtung)             │
├ Anchor Bar ──────────────────────────────────────────────────────────────────────────────────┤
│ Medikationsplan (eMP) · Medikationsliste (eML) · Versionen des eMP                            │
└───────────────────────────────────────────────────────────────────────────────────────────────┘
```

| # | Section / Subsection | Inhalt (Spalten wie IG-Beispiel) | Control |
|---|---|---|---|
| 1 | eMP · Aktive Medikation | Wirkstoff (+ Handelsname), Wirkstärke, Form, Dosierangabe, Hinweis für Versicherte, Grund (ICD-10), Hinweis für Mitbehandelnde, Zeitraum, Status-Kennzeichen „geplant“ wenn Beginn in der Zukunft | `sap.m.Table` auf `FHIRModel`, Zeile navigiert zur Detailseite |
| 1 | eMP · Pausierte Medikation | wie oben | `sap.m.Table` |
| 1 | eMP · Beendet, abgebrochen, inkorrekt | wie oben + Status; erst nach Schalter „Historie anzeigen“ geladen | `sap.m.Table` |
| 2 | Medikationsliste (eML) | Datum, Arzneimittel (Wirkstoff/Stärke, Handelsname), Dosierangabe, Form, Herkunft (Verordnung / **Nachtrag**), abgegeben, auf eMP; Aktionen je Zeile: „In eMP übernehmen“, „Verknüpfung aufheben“, „Fehlerhafter Eintrag“ (nur Nachträge) | `sap.m.Table` |
| 3 | Versionen des eMP | Zeitpunkt, Einrichtung, Anzahl geänderter Einträge | `sap.m.Table` auf `Provenance?is-emp-chronology=true` |

Leere Tabellen zeigen den IG-Hinweis (z. B. „Für diesen Versicherten ist kein eMP vorhanden.“).

### 3.2 Seite „eMP-Eintrag“ (Object Page, Anzeige / Bearbeiten / Anlegen)

```
┌ Header Title ───────────────────────────────────────────────────────────────────────────────┐
│ Ramipril 5 mg Tabletten                      [Bearbeiten] [Pausieren|Aktivieren] [Beenden] [Inkorrekt]
│ eMP-Identifier 01a2…                                                         Status: aktiv  │
├ Header Content: Dosierung │ Zeitraum │ Zuletzt geändert (Version, Datum) ───────────────────┤
├ Anchor Bar: Arzneimittel · Dosierung · Planung und Hinweise · Verordnungen und Abgaben · Änderungshistorie
└──────────────────────────────────────────────────────────────────────────────────────────────┘
Footer (Bearbeiten/Anlegen): [In ePA speichern] [Abbrechen]
```

| # | Section | Felder | Bearbeitbar |
|---|---|---|---|
| 1 | Arzneimittel | Handelsname/Bezeichnung (`Medication.code.text`), PZN, Wirkstoff (`ingredient.itemCodeableConcept.text`), Wirkstärke (`ingredient.strength.numerator` value+unit), Darreichungsform (`form.coding` KBV_CS_SFHIR_KBV_DARREICHUNGSFORM) | nur beim Anlegen (das Arzneimittel eines eMP-Eintrags ändert der Server bei Abgaben) |
| 2 | Dosierung | Art (Tageszeiten-Schema / Freitext), morgens-mittags-abends-nachts + Dosiereinheit (KBV_CS_SFHIR_BMP_DOSIEREINHEIT) oder Freitext; Anzeige des gerenderten Textes | ja |
| 3 | Planung und Hinweise | Status, Beginn, Ende (`effectiveDosePeriod`), Grund (`reason-patient-instruction`), ICD-10-GM Code + Bezeichnung (`reasonCode`), Hinweis für Versicherte (`patient-note`), Hinweis für Mitbehandelnde (`note`) | ja (Status über Aktionen bzw. beim Anlegen „aktiv“) |
| 4 | Verordnungen und Abgaben | verknüpfte eML-Einträge (`MedicationStatement?based-on-emp=MedicationRequest/{id}`) | nein |
| 5 | Änderungshistorie | Zeitpunkt, Art (CREATE/UPDATE), Einrichtung, Version (`Provenance?target=MedicationRequest/{id}&is-emp-chronology=false`) | nein |

### 3.3 Dialog „Medikation nachtragen“ (eML-Nachtrag)

Arzneimittel (wie 3.2/1), Dosierung (wie 3.2/2), Beginn/Ende der Einnahme, Schalter „auch als eMP-Eintrag anlegen“
(Grund, Hinweis für Versicherte). Ergebnis: `$add-eml-entry`, bei gesetztem Schalter zusätzlich `$add-emp-entry` mit
Referenz auf die neue `Medication` und `$link-emp` (IG: „Das Primärsystem kreiert einen Nachtrag für die eML und ggf.
einen eMP-Eintrag … Es stellt eine Verknüpfung … her“).

Bestätigungen: „Beenden“ fragt „Konnte die Therapie mit diesem Arzneimittel planmäßig abgeschlossen werden?“
(Vorauswahl Ja); „Inkorrekt“ und „Fehlerhafter Eintrag“ fragen nach. Nach jedem Schreibzugriff: `MessageToast`,
Tabellen neu laden. Fehler des Servers (`OperationOutcome`) zeigt eine `MessageBox` mit `details.coding.code` und
`diagnostics`.

## 4. Datenfluss

```
Patientenseite (Host, frontend)                         Library medunited.mio.dgmp
─────────────────────────────────                       ─────────────────────────────
Button „Medikationsplan (dgMP)“
  → Library laden, View Dgmp erzeugen
  → controller.start({                                  ┐
       patient (VSD, FHIR-Namen),                       │ liest über das FHIRModel (GET /fhir/…?x-insurantid=)
       fhirModel  (sap.fhir.model.r4.FHIRModel "/fhir/"),│ schreibt über FHIRModel.sendPostRequest
       loadOrganization() → Promise<organization>       │   (POST /fhir/$op?x-insurantid=…,
     })                                                  ┘    Header X-Requesting-Organization)
rest-server Fhir.java (1:1-Proxy) → VAU → ePA Medication Service (medication-service.api.url)
```

- **Lesen**: ausschließlich `sap.fhir.model.r4.FHIRModel` (Listen-Bindings der Tabellen, `sendGetRequest`).
  Jede Anfrage trägt `x-insurantid` (KVNR) und `_total=accurate` (sonst fehlt `Bundle.total`, das das FHIRModel braucht).
- **Schreiben**: die FHIR-Operationen per `FHIRModel.sendPostRequest(sPath, oParameters, { urlParameters, headers })`.
  Das FHIRModel kann Operationen senden, aber keine Bindings darauf; deshalb bearbeitet der Anlege-/Bearbeiten-Modus
  das Operations-Dokument (`Parameters` mit `Medication`/`MedicationRequest`/`MedicationStatement`) in einem
  `JSONModel` „edit“ und schickt es so, wie es ist (nach Entfernen leerer Werte).
- **Optimistische Sperre**: `$add-emp-entry`, `$update-emp-entry`, `$link-emp` und `$unlink-emp` verlangen
  `acknowledgedChronologyId` = id der aktuellen `EMPChronologyProvenance` (sonst HTTP 409
  `MEDSVC_EMP_CHRONOLOGY_ID_MISMATCH`). Die Library liest sie unmittelbar vor jedem Schreiben über
  `GET Provenance?is-emp-chronology=true&_sort=-recorded&_count=1` (leer = noch kein eMP, dann ohne Parameter;
  `$medication-plan` antwortet in diesem Fall mit 404 `MEDSVC_EMP_NO_EXIST`). Meldet der Server trotzdem einen
  Konflikt (ein anderes System hat den eMP gerade geändert), wird die id einmal neu gelesen und erneut geschrieben.
- **Listen**: eine Seite mit bis zu 100 Treffern (`_count=100`), Tabellen ohne „Mehr“: das FHIRModel des Frontends
  kann den relativen `next`-Links des Medication Service nicht folgen (siehe Offene Punkte).
- **X-Requesting-Organization** (Pflicht für alle schreibenden Operationen, sonst 422 `SVC_ORG_HEADER_PROFILE_MISMATCH`):
  Base64 einer `Organization` (Profil `TIOrganization`) mit Telematik-ID und Name **der SMC-B** (Kapitel 5.6 der
  MIO-Spezifikation: Organisation ausschließlich aus der SMC-B). Der Host liest sie erst beim ersten Schreiben über
  `event/cards` und `certificate/readcardcertificate` (Konnektor 1:1) – Lesen braucht keine Kartenzugriffe.
- **Server-Daten werden injiziert**: die Library kennt keine URLs; sie bekommt das `FHIRModel` und `loadOrganization`.

## 5. Was in die ePA geschrieben wird

| Aktion | Operation | Body (Auszug) |
|---|---|---|
| eMP-Eintrag anlegen | `POST $add-emp-entry` | `Parameters`: `acknowledgedChronologyId`, `medication.part[resource]` = `Medication` (`EMPMedication`, `context=EMP`, `code.text`, ggf. PZN, `form`, `ingredient`), `empEntry` = `MedicationRequest` (`EMPMedicationRequest`: `context=EMP`, `status`, `intent=plan`, `medicationReference` → obige Medication, `subject.identifier` KVNR, `authoredOn`, `dosageInstruction` (DosageDgMP), `renderedDosageInstruction` + `GeneratedDosageInstructionsMeta` 1.0.1/de-DE, optional `reason-patient-instruction`, `patient-note`, `effectiveDosePeriod`, `reasonCode` ICD-10-GM, `note`) |
| eMP-Eintrag aus eML | `POST $add-emp-entry` + `POST MedicationStatement/{id}/$link-emp` | `medication.part[reference]` = `Medication/{id}` des eML-Eintrags; Link mit `medicationPlanIdentifier` |
| eMP-Eintrag ändern / Status | `POST $update-emp-entry` | `acknowledgedChronologyId`, `medicationPlanIdentifier`, `empEntry` = vollständiger, geänderter `MedicationRequest` |
| Nachtrag | `POST $add-eml-entry` | `medicationStatement` (`context=MANUAL`, `status=unknown`, `effectivePeriod`, Dosierung) + `medication` (`EPAMedication`) |
| Nachtrag stornieren | `POST MedicationStatement/{id}/$cancel-eml-entry` | ohne Body |
| Verknüpfung aufheben | `POST MedicationStatement/{id}/$unlink-emp` | `medicationPlanIdentifier` |

Der Server übernimmt nur Must-Support-Elemente, vergibt ids/Versionen selbst und protokolliert jede Änderung als
`Provenance` (Urheber = Organisation aus dem Header). Gelöscht wird nichts: „inkorrekt“ ist ein Status.

### 5.1 Dosierung

Erfasst werden zwei Formen nach `DosageDgMP` (de.fhir.medication 1.0.3):

- **Freitext**: genau ein `Dosage` mit `text`; `renderedDosageInstruction` = derselbe Text (Constraint
  `FreeTextMatchesRenderedText`).
- **Tageszeiten-Schema**: je unterschiedlicher Dosis ein `Dosage` mit `timing.repeat = {frequency <Anzahl
  Tageszeiten>, period 1, periodUnit d, when [MORN, NOON, EVE, NIGHT – die Tageszeiten mit dieser Dosis]}` und
  `doseAndRate.doseQuantity` (value, unit, system `KBV_CS_SFHIR_BMP_DOSIEREINHEIT`, code). Gleiche Dosis zu
  mehreren Tageszeiten steht in **einem** `Dosage` (Invariante `TimingSingleDosageForWhen` von `TimingDgMP`; die
  RU lehnt `1-0-1-0` als zwei `Dosage` mit 422 ab). Gerendert nach dem Algorithmus 1.0.1 des HL7-DE-IG:
  `<morgens>-<mittags>-<abends>-<nachts> <Einheit>`, Dezimalkomma (z. B. `1-0-0,5-0 Stück`).
- **ICD-10-GM**: `reasonCode.coding` braucht neben `code` und `display` auch `version` (`CodingICD10GM`, sonst 422);
  die Library setzt das laufende Jahr.

Lesen nach den Verarbeitungsregeln des IG: angezeigt wird `renderedDosageInstruction`, sonst `dosage.text`.

### 5.2 Anzeige-Regeln (IG „Verarbeitungsregeln“)

Arzneimittelbezeichnung `Medication.code.text`, sonst `code.coding[pzn].display`; PZN aus `code.coding[pzn]`;
Darreichungsform aus `form.coding` (KBV-System bevorzugt; Anzeige-Text über `model/terminology.json`, sonst Code,
sonst `form.text`); Wirkstoffe `ingredient.itemCodeableConcept.text` bzw. `coding.display`, Wirkstärke
„numerator pro denominator“ bzw. `amountText`; Zeitraum aus `effectiveDosePeriod`.

## 6. Bindung an die Daten (Auszug)

| Anzeige | Bindung |
|---|---|
| eMP-Tabellen | `fhir>/MedicationRequest`, Parameter `{ request: { context: "EMP", status, _include: "MedicationRequest:medication", _total: "accurate", "x-insurantid" } }` |
| Arzneimittel einer Zeile | Formatter `medication` auf `fhir>medicationReference/reference` → `FHIRModel.getProperty("/Medication/<id>")` |
| Grund / Hinweis | Formatter `extensionValue` auf `fhir>extension` (URL) |
| eML-Tabelle | `fhir>/MedicationStatement`, `{ status: "intended,unknown", _include: "MedicationStatement:medication" }` |
| Detailseite | Kontext `fhir>/MedicationRequest/<id>` (aus der Liste schon im Modell) |
| Bearbeiten/Anlegen | `edit>/parameter/…` (JSONModel auf dem `Parameters`-Dokument der Operation; Extensions in fester Reihenfolge durch `DgmpFhir.normalizeEmpEntry`) |

Namen in JavaScript folgen FHIR (Kapitel 5.7 der MIO-Spezifikation): `medicationRequest`, `medicationStatement`,
`medication`, `dosageInstruction`, `effectiveDosePeriod`, `reasonCode`, `patientNote`, `identifier.kvid10`, `identifier.telematikId`.

## 7. Dateien

```
mio/mio-dgmp/
├── SPEC.md, E2E-TEST.md, doc/e2e/*.png
├── tools/generate_terminology.py                  erzeugt model/terminology.json aus den KBV-CodeSystemen
├── src/main/resources/mio/dgmp/examples/*.json     Beispiele: IG-Operationseingaben, mit der UI erzeugte Bodies, Antworten der RU
├── src/main/ui5/medunited/mio/dgmp/
│   ├── library.js, manifest.json, MioDescriptor.js
│   ├── DgmpFhir.js                                 reine Funktionen: Anzeige-Regeln, Dosierung, Operations-Dokumente
│   ├── model/terminology.json                      Dosiereinheiten, Darreichungsformen, Status
│   ├── templates/*.json                            Vorlagen der Operations-Dokumente
│   ├── view/Dgmp.view.xml, view/*.fragment.xml
│   ├── controller/Dgmp.controller.js
│   └── i18n/i18n.properties (de), i18n_de.properties, i18n_en.properties
├── src/test/java/…/DgmpExamplesTest.java          HAPI-Prüfung der Beispiele und Vorlagen
├── src/test/java/…/DgmpQUnitTest.java
└── src/test/ui5/medunited/mio/dgmp/test/          QUnit: DgmpFhir, Controller mit FHIRModel gegen sinon-Fake-Server
```

Backend: keine Änderung. `Fhir.java`/`FhirProxyService` leiten GET und POST 1:1 weiter, inklusive Operationen mit
`$` im Pfad, `Content-Type: application/fhir+json` und `X-Requesting-Organization` (seit EPA-550 weitergereicht).

Frontend: Button „Medikationsplan pflegen (dgMP)“ auf der Patientenseite (`Detail.view.xml`,
`Detail.controller.js#onOpenDgmp`) öffnet die View in der dritten Spalte und übergibt Patient (VSD), das
`fhir`-Modell und `loadOrganization` (SMC-B über `_loadMioContext`).

## 8. Tests

| Test | prüft |
|---|---|
| `DgmpExamplesTest` | alle Beispiele und Vorlagen parsen mit HAPI strikt; Profile, Pflichtelemente (`context`, `intent=plan`, `subject.identifier`, `authoredOn`, `dosageInstruction`), Dosierung nach DosageDgMP-Constraints (Freitext xor strukturiert, gerenderter Text vorhanden) |
| `DgmpQUnitTest` → `DgmpFhir.qunit.js` | Anzeige-Regeln, Dosierung lesen/rendern/erzeugen, Operations-Dokumente, Chronologie-id, Organisation-Header |
| `DgmpQUnitTest` → `Dgmp.qunit.js` | View mit echtem `FHIRModel` gegen `sinon.fakeServer`: eMP-Gruppen, eML, Detailseite, Anlegen (Body von `$add-emp-entry`), Ändern (`$update-emp-entry`), Pausieren/Beenden, Nachtrag, Stornieren, Fehleranzeige |
| E2E (manuell, `E2E-TEST.md`) | echte Schreibzugriffe in die ePA der RU (Testversicherter X110624006) |

## 9. Offene Punkte

- Keine Arzneimitteldatenbank: PZN, ATC/ASK und Wirkstoffe werden von Hand erfasst; der IG empfiehlt die Vorbelegung
  aus einer AMDB.
- Weitere Dosierschemata (Uhrzeiten, Wochentage, Intervalle, Dauer `boundsDuration`) im Editor.
- Anzeige eines vergangenen eMP-Stands (`$medication-plan?provenance=…`) – die Versionsliste ist da, die Ansicht nicht.
- Stapelverarbeitung (`$batch-emp`) für mehrere Statusänderungen in einem Schritt.
- Widerspruch gegen den dgMP (`consentdecisions`) wird nicht vorab geprüft; der Server antwortet dann mit 403.
- Das `FHIRModel` des Frontends ist global angepasst (`Component.js`: fehlendes `total`, Paging); die Library setzt
  `_total=accurate` und kommt damit auch ohne diese Anpassungen aus (QUnit läuft mit dem unveränderten FHIRModel).
  Das Nachladen über `next`-Links scheitert im Frontend (`GET /fhir?_offset=…` → 500): deshalb `_count=100` ohne
  Nachladen. Bei mehr als 100 eMP-Versionen fehlen in „Versionen des eMP“ die ältesten.
- Organisation im Header kommt aus dem Zertifikat der SMC-B (`MioRegistry.loadContext`, liest auch den eHBA). Der
  Name der Test-SMC-B lautet dort „…HünschNOT-VALID“; der Medication Service übernimmt ihn in die `Provenance`.
- Die alte Tabelle „Medikation“ der Patientenseite (`SharedBlocks/medication`) fragt `/fhir/MedicationRequest`
  ohne `x-insurantid` ab (400) – sie ist durch diese Library ersetzbar, wurde aber nicht entfernt.
