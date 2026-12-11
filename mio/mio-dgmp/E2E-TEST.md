# E2E-Test `medunited.mio.dgmp` gegen die ePA der Referenzumgebung

Jira EPA-578 · Durchgeführt am 10./11.12.2026 (Zeitstempel der ePA in UTC, 11.12.2026 01:39–01:50)

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `quarkus:dev`, Profil `REF`, Port 8100, Worktree `feature/dgmp` |
| Frontend | `rest-server/frontend` (frontend/webapp + alle `mio/*` Libraries), `/frontend/index.html` |
| Browser | Chrome headless über playwright-core (eigene Instanz), 1600×1000, `de-DE` |
| Konnektor | RU-Konnektor, SMC-B-66 „Praxis Lukas Freiherr Hünsch“ (Telematik-ID `1-SMC-B-Testkarte-883110000141773`), eHBA HBA-9 |
| Versicherter | X110624006 (Lukas Dåmmer-Ørsted), Befugnis der Praxis bis 09.03.2027 |
| Medication Service | `epa-as-1/-2.ref.epa4all.de`, `epa-medication-service v-4.32.424`, Profile `|1.3.2` |

Alle Lese- und Schreibzugriffe liefen über die View im Browser → `/fhir/…?x-insurantid=X110624006`
(rest-server `Fhir.java`, 1:1 über VAU) → Medication Service. Keine Mocks.

## Ablauf und Ergebnis

| # | Schritt (Benutzeraktion) | Operation | Antwort der ePA | Screenshot |
|---|---|---|---|---|
| 1 | Patientenseite → „Medikationsplan pflegen (dgMP)“ | `GET MedicationRequest?context=EMP&status=…`, `MedicationStatement?status=intended,unknown`, `Provenance?is-emp-chronology=true` | 200, eMP (aktiv/pausiert), eML (4 Verordnungen aus dem E-Rezept + Nachträge), Versionen | `01-medikationsplan.png` |
| 2 | „Neuer eMP-Eintrag“: E2E Ramipril 2,5 mg Tabletten, Wirkstoff Ramipril 2,5 mg, Tabletten (TAB), 1-0-0-0 Stück, Grund „Bluthochdruck“, ICD-10 I10.00, Hinweis für Versicherte und Mitbehandelnde | `$add-emp-entry` (neue `EMPMedication`) | 200, `MedicationRequest/01a262c9-7caf-73a4-80db-86e9584d4be2` Version 1, `active`; `Medication` mit `context=EMP` | `02-neuer-eintrag.png`, `03-angelegt.png` |
| 3 | „Bearbeiten“: Dosierung 1-0-1-0, Hinweis geändert | `$update-emp-entry` | 200, Version 2, gerendert „1-0-1-0 Stück“ | `04-bearbeiten.png`, `05-geaendert.png` |
| 4 | „Pausieren“ | `$update-emp-entry` (status) | 200, Version 3, `on-hold` | `06-pausiert.png` |
| 5 | „Beenden“ → „Konnte die Therapie … planmäßig abgeschlossen werden?“ → Ja | `$update-emp-entry` (status) | 200, Version 4, `completed` | `07-beenden-frage.png`, `08-beendet.png` |
| 6 | Zurück, „Historie anzeigen“ | erneutes Lesen | Eintrag in „Beendete, abgebrochene und inkorrekte Einträge“ als „beendet“, 1-0-1-0 Stück; Änderungshistorie CREATE + 3 × UPDATE | `09-historie.png` |
| 7 | „Medikation nachtragen“: E2E Ibuprofen 400 mg Filmtabletten, Freitext „bei Bedarf 1 Tablette, höchstens 3 am Tag“, „Auch als Eintrag in den eMP übernehmen“, Grund „Kopfschmerzen“ | `MedicationStatement/$add-eml-entry`, `$add-emp-entry` (Referenz auf die neue Medication), `MedicationStatement/{id}/$link-emp` | je 200: `MedicationStatement/01a262c9-f7e7-…` (`MANUAL`, `unknown`), `MedicationRequest/01a262c9-fdd2-…` (`active`), Verknüpfung mit neuer Chronologie | `10-nachtrag.png`, `11-nachtrag-gespeichert.png` |
| 8 | eML: Verordnung „Ibuprofen Atid 600mg 10 ST“ → „In eMP übernehmen“, Grund ergänzt | `$add-emp-entry` (Referenz auf `Medication/01a2518a-e299-70b5-…`), `$link-emp` | je 200, neuer eMP-Eintrag `01a262ca-26a0-…`; Detailseite zeigt die verknüpfte Verordnung | `12-uebernehmen.png`, `13-uebernommen.png` |
| 9 | eML: „Verknüpfung aufheben“ | `$unlink-emp` | **nicht ausgeführt** (SMC-B nicht verfügbar, siehe Einschränkungen); nur QUnit | – |
| 10 | eML: Nachtrag aus 7 → „Fehlerhafter Eintrag“ | `MedicationStatement/{id}/$cancel-eml-entry` | **nicht ausgeführt**; nur QUnit | – |
| 11 | Aufräumen der Test-Einträge („Beenden → Nein“ bzw. „Als inkorrekt markieren“) | `$update-emp-entry` | **nicht ausgeführt** | – |

Gesamt: 9 schreibende Operationen aus dem Browser, alle HTTP 200 (`$add-emp-entry` 3×, `$update-emp-entry` 3×,
`$add-eml-entry` 1×, `$link-emp` 2×). Davor bei der Untersuchung per curl über denselben Proxy: `$add-emp-entry`
(„Probe Ramipril 5 mg“), `$update-emp-entry` (pausiert) und ein `$link-emp` mit `acknowledgedChronologyId`.

### Stand der Test-Daten in der ePA von X110624006 (nicht aufgeräumt)

- eMP aktiv: „E2E Ibuprofen 400 mg Filmtabletten (2026-12-11 01:39/01:45/01:48)“ (je mit Nachtrag in der eML
  verknüpft), „Penicillin“ und „Ibuprofen Atid 600mg 10 ST“ (aus Verordnungen übernommen, verknüpft)
- eMP pausiert: „Probe Ramipril 5 mg“
- eMP beendet: „E2E Ramipril 2,5 mg Tabletten (…01:39/01:45/01:47/01:48)“
- eML: 3 Nachträge „E2E Ibuprofen 400 mg …“

Aufräumen über die View: Einträge öffnen → „Als inkorrekt markieren“; Nachträge → „Fehlerhafter Eintrag“.

Kontrolle durch erneutes Lesen: nach jedem Schreibzugriff lädt die View eMP, eML und Versionen neu aus der ePA;
die Detailseite zeigt die von der Operation zurückgegebene Version (`meta.versionId`), die Änderungshistorie liest
`Provenance?target=MedicationRequest/{id}&is-emp-chronology=false` (CREATE, UPDATE …, Urheber = Organisation aus
`X-Requesting-Organization`).

## Befunde aus der Referenzumgebung (in die Library eingeflossen)

| Befund | Antwort der ePA | Umsetzung |
|---|---|---|
| Ohne `X-Requesting-Organization` | 422 `SVC_ORG_HEADER_PROFILE_MISMATCH` „No organization header is provided.“ | Header aus der SMC-B, Base64 einer `TIOrganization` |
| `empEntry` ohne `medicationReference` | 422 `MEDSVC_NO_VALID_STRUCTURE` (medication[x] fehlt) | temporäre id der neuen `Medication` + Referenz |
| Schreiben ohne/mit veralteter `acknowledgedChronologyId` | 409 `MEDSVC_EMP_CHRONOLOGY_ID_MISMATCH` | id der letzten `EMPChronologyProvenance` vor jedem Schreiben lesen, bei Konflikt einmal wiederholen |
| `$link-emp` ohne `acknowledgedChronologyId` (Profil 1.3.0 kennt den Parameter nicht) | 409 `MEDSVC_EMP_CHRONOLOGY_ID_MISMATCH` | Parameter auch bei `$link-emp`/`$unlink-emp` |
| ICD-10-GM-Coding ohne `version` | 422 (`CodingICD10GM.version` Pflicht) | laufendes Jahr als Version |
| 1-0-1-0 als zwei `Dosage` | 422 `TimingSingleDosageForWhen` | gleiche Dosis → ein `Dosage` mit `when [MORN, EVE]`, `frequency 2` |
| noch kein eMP | `$medication-plan` 404 `MEDSVC_EMP_NO_EXIST` | Chronologie über `Provenance`-Suche, leer = ohne Parameter |

Die Bodies und Antworten der RU liegen als Beispiele in `src/main/resources/mio/dgmp/examples/`
(`add-emp-entry-*`, `update-emp-entry-*`, `*-operation-outcome.json`) und werden von `DgmpExamplesTest` und den
QUnit-Tests verwendet.

## Einschränkungen und Beobachtungen

- Ab 11.12.2026 01:53 UTC war die gemeinsam genutzte SMC-B-66 zeitweise nicht im Konnektor gelistet („Could not get
  SMC-B card for ICCSN …“) und danach mit PIN-Status `VERIFIABLE` (nicht freigeschaltet) – vermutlich durch einen
  anderen Arbeitsplatz/Agenten zurückgesetzt. Ohne freigeschaltete SMC-B baut der Server keine VAU-Sitzung auf; alle
  Zugriffe scheiterten mit 500. Es wurde 30 Minuten gewartet (VAU-Reload alle 2 Minuten), die PIN aber bewusst nicht
  selbst verifiziert. Die Schritte 9–11 stehen deshalb aus.
- Ein paralleler `mvn test -pl rest-server` im selben Worktree löste ein Live-Reload des laufenden `quarkus:dev` aus.
- Der Name der Organisation kommt aus dem Zertifikat der SMC-B („…HünschNOT-VALID“) und steht so in den `Provenance`.
- Die alte Tabelle „Medikation“ der Patientenseite fragt `/fhir/MedicationRequest` ohne `x-insurantid` ab (400,
  Konsolenfehler, unabhängig von dieser Library).
- Nicht im Browser getestet: Fehlerdialog bei abgelehnter Operation (QUnit), Freitext ↔ Schema-Wechsel einer
  bestehenden Dosierung mit Uhrzeiten-/Wochenschema („unverändert“).
