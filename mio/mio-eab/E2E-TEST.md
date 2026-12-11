# E2E-Test eArztbrief (`mio-eab`)

Datum: 10.12.2026 · Testlauf 1 · Ergebnis: **bestanden** (mit dokumentierten Einschränkungen)

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090`, Profil `REF` |
| Frontend | `http://localhost:8090/frontend/index.html`; Object Page zusätzlich über `http://localhost:8090/frontend/mio-preview.html` |
| Konnektor | echter Konnektor (REF), Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (ICCSN `80276883110000141773`), eHBA |
| Aktensystem | ePA-Referenzumgebung (`epa-as-1.ref.epa4all.de`) |
| Testpatient | KVNR `X110624006`, Lukas Dåmmer-Ørsted (16.05.1985), eGK gesteckt |
| Browser | Google Chrome headless (playwright-core), 1600 × 1000, Locale `de-DE` |

Das Modul hat **keinen Anlege-Modus** (`canCreate: false`, SPEC.md Kapitel 5). Getestet wurden daher Upload eines
Beispiels in die ePA, Anzeige in der Dokumentliste, das Fehlen eines Eintrags unter „Neues Dokument“ und die Object Page.

## Schritte und Ergebnisse

### 1. Beispiel in die ePA hochladen – erwartete Ablehnung (dokumentierte Einschränkung)

`eab-consultation-full.xml` mit angehängtem Zeitstempel-Kommentar über
`POST /xds-document/upload?kvnr=X110624006&ig=eab` (`Content-Type: application/xml`) eingestellt.

Antwort des Aktensystems: `ResponseStatusType:Failure`

- `XDSRegistryMetadataError`, `metadata='formatCode'`: *Cannot register document: Version of submitted structured document is not supported*
- `errorDetail='Invalid metadata for: urn:gematik:ig:Arztbrief:r3.1'`, `metadata='eventCodeList'`: *Cannot register document: Structured document is not permitted for dynamic folder: invalid metadata*

Ergebnis: **erwartet / kein Fehler**. SPEC.md Kapitel 5 (3) und Kapitel 9: das IG `ig-eab.json` ist seit 2026-04-01
`clientReadOnly`, das Aktensystem nimmt keine neuen eArztbriefe an (außerdem fehlt in igVersion 3.0.0 der
`eventCodeList`-Eintrag `ED110104`, den ePA-27 fordert).

### 2. Dokumentliste des Patienten

![Dokumentliste](doc/e2e/01-patient-dokumentliste.png)

Die Akte enthält 42 Einträge (child, dental, emergency, other, pregnancy_childbirth, vaccination, local). Alle Dokumente
wurden über WebDAV geladen und auf `DischargeLetterContainer`/`ClinicalDocument` geprüft: **kein eArztbrief vorhanden**
(einzige CDA ist ein eDMP `levelone` im Ordner `other`). Ein Öffnen eines eArztbriefs aus der Liste war daher nicht
möglich – Folge der Einschränkung aus Schritt 1. Ergebnis: **nicht durchführbar (dokumentierte Einschränkung)**.

### 3. „Neues Dokument“ bietet keinen eArztbrief an

![Neues Dokument](doc/e2e/02-neues-dokument-ohne-earztbrief.png)

Das Action Sheet enthält 19 Aktionen (Impfeintrag, U-Untersuchung, …, eDMP), keine für den eArztbrief – entspricht
`canCreate: false`. Ergebnis: **bestanden**.

### 4. Object Page – Arztbrief Level 3 (`eab-consultation-full.xml`)

Angezeigt über die MIO-Vorschau des laufenden Servers (gleiche Library, gleicher `MioRegistry.detectContent` /
`createView` wie in der Patientenakte).

Titel „Arztbrief auf der Basis von CDA Release 2“, Typ „Arztbrief“, Patientin Erika Musterfrau-Test · 23.11.1987,
KVNR X110485291, CDA-Level 3, 3 kodierte Diagnosen, Verfasser Dr. med. Theo Phyllin. Sichtbare Sections: Brief, Inhalt,
Diagnosen, Patient, Beteiligte, Dokument, Quelldokument (XML). Keine Fehler-MessageStrip.

| Brief | Inhalt |
|---|---|
| ![Brief](doc/e2e/03-ansicht-eab-consultation-full-brief.png) | ![Inhalt](doc/e2e/03-ansicht-eab-consultation-full-inhalt.png) |

| Diagnosen | Patient |
|---|---|
| ![Diagnosen](doc/e2e/03-ansicht-eab-consultation-full-diagnosen.png) | ![Patient](doc/e2e/03-ansicht-eab-consultation-full-patient.png) |

| Beteiligte | Dokument |
|---|---|
| ![Beteiligte](doc/e2e/03-ansicht-eab-consultation-full-beteiligte.png) | ![Dokument](doc/e2e/03-ansicht-eab-consultation-full-dokument.png) |

![Quelldokument](doc/e2e/03-ansicht-eab-consultation-full-quelldokument.png)

Narrative mit Fettdruck, Listen, Kursiv und Tabellen (Diagnosen, Laborwerte) korrekt; Empfänger, Unterzeichner,
Verwahrer, Telefon/Fax vorhanden. Ergebnis: **bestanden**.

### 5. Object Page – Entlassbrief (`eab-discharge.xml`)

Titel „Entlassbrief“, 2 kodierte Diagnosen (C43.4 „ausgeschlossen“ hervorgehoben als Aufnahmediagnose, D36.9 gesichert
als Entlassdiagnose), acht Inhaltsabschnitte, Versicherung mit Gültigkeit.

| Brief | Inhalt | Diagnosen |
|---|---|---|
| ![Brief](doc/e2e/04-ansicht-eab-discharge-brief.png) | ![Inhalt](doc/e2e/04-ansicht-eab-discharge-inhalt.png) | ![Diagnosen](doc/e2e/04-ansicht-eab-discharge-diagnosen.png) |

| Patient | Beteiligte | Dokument |
|---|---|---|
| ![Patient](doc/e2e/04-ansicht-eab-discharge-patient.png) | ![Beteiligte](doc/e2e/04-ansicht-eab-discharge-beteiligte.png) | ![Dokument](doc/e2e/04-ansicht-eab-discharge-dokument.png) |

Ergebnis: **bestanden**.

### 6. Object Page – nur Kopfdaten, Level 1 (`eab-header-only.xml`)

CDA-Level 1, Info-Hinweis „Der Inhalt des Briefes steht im PDF-Dokument …“, Sections Inhalt/Diagnosen ausgeblendet,
Patient, Versicherung (IK 987654321, Mitglied), Verfasser, Verwahrer, Dokument-ID sichtbar.

| Brief | Patient | Beteiligte | Dokument |
|---|---|---|---|
| ![Brief](doc/e2e/05-ansicht-eab-header-only-brief.png) | ![Patient](doc/e2e/05-ansicht-eab-header-only-patient.png) | ![Beteiligte](doc/e2e/05-ansicht-eab-header-only-beteiligte.png) | ![Dokument](doc/e2e/05-ansicht-eab-header-only-dokument.png) |

Ergebnis: **bestanden**.

### 7. Konsole

Keine Fehler aus dem Modul `medunited.mio.eab`. Die vier Meldungen (3 × HTTP 500, 1 × HTTP 400) traten beim Laden der
Patientenseite auf (i18n_de_DE bzw. `/fhir/MedicationRequest`, bekannt und ignoriert); während der Object-Page-Anzeige
gab es keine HTTP-Fehler.

## Zusammenfassung

| Schritt | Ergebnis |
|---|---|
| 1 Upload eines Beispiels in die ePA | abgelehnt – erwartet (IG read-only seit 01.04.2026) |
| 2 eArztbrief aus der Dokumentliste öffnen | nicht durchführbar – kein eArztbrief in der Akte (Folge von 1) |
| 3 Kein Anlege-Eintrag unter „Neues Dokument“ | bestanden |
| 4 Object Page Level 3 (Arztbrief) | bestanden |
| 5 Object Page Level 3 (Entlassbrief) | bestanden |
| 6 Object Page Level 1 (Kopfdaten) | bestanden |
| 7 Konsolenfehler des Moduls | keine |
| Anlegen / Validierung „Angaben unvollständig“ | entfällt (`canCreate: false`) |

## Bekannte Einschränkungen

- Das Aktensystem lehnt Uploads mit `ig=eab` ab (`formatCode urn:gematik:ig:Arztbrief:r3.1` nicht unterstützt,
  `eventCodeList` ungültig). Daher konnte die Anzeige nur über die MIO-Vorschau desselben Servers, nicht aus der
  Patientenakte heraus geprüft werden. Der Upload-Dialog sollte das IG nicht mehr anbieten (SPEC.md Kapitel 9).
- `sap.m.PDFViewer` zeigt im headless Chrome „Die PDF-Datei kann nicht geladen werden.“ (keine PDF-Anzeige im
  headless Browser, SPEC.md Kapitel 9); „PDF öffnen“ bleibt verfügbar. In einem normalen Browser noch zu prüfen.
- Kein Anlege-Modus (QES-Pflicht mit eHBA, Erstellung nur durch KBV-zertifizierte PVS, IG read-only).
- Weitere Einschränkungen laut SPEC.md Kapitel 9 (nur erster Vorname, keine Tabellen für Medikation/Labor, keine Anhänge).
