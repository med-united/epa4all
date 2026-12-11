# E2E-Test MIO DiGA Toolkit (`medunited.mio.diga`)

**Datum:** 10.12.2026 · **Testlauf:** 1 · **Gesamtergebnis:** bestanden (Anzeige im Patientenkontext und Anlegen nicht möglich, Grund ist eine in SPEC.md, Kapitel 5 dokumentierte Grenze der ePA)

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090`, Frontend `http://localhost:8090/frontend/index.html` |
| Konnektor | echter Konnektor, Profil `REF` (ePA-Referenzumgebung) |
| Testpatient | Lukas Dåmmer-Ørsted, KVNR `X110624006` |
| Karten | eHBA (Arzt) und Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (ICCSN `80276883110000141773`) |
| Browser | Google Chrome headless über playwright-core, Viewport 1600 × 1000, Locale de-DE |
| Modul | `mio/mio-diga`, IG `diga_V_1_1`, MIME-Typ `application/fhir+xml`, `canCreate: false` |

## Durchgeführte Schritte

### 1. Beispieldokument in die ePA einstellen (REST)

`diga-full.xml` mit angehängtem Zeitstempel-Kommentar über
`POST /xds-document/upload?kvnr=X110624006&ig=diga_V_1_1` (`application/fhir+xml`) hochgeladen.

Antwort der ePA:

```
ResponseStatusType:Failure  errorCode="XDSRegistryMetadataError"
codeContext="errorText='Automatic categorization has failed.'"
```

**Ergebnis: erwartete Ablehnung (keine Fehlfunktion).** Genau dieses Verhalten ist in SPEC.md, Kapitel 5
(„Test gegen die ePA“) dokumentiert: Ohne Ordner lehnt die ePA DiGA-Dokumente ab, einen eigenen DiGA-Ordner
darf ein Primärsystem nicht anlegen. Ein DiGA-Dokument kann daher von der Praxis nicht in die Akte gelangen.

### 2. Dokumentliste des Patienten

Patient geöffnet, Dokumentliste vollständig aufgeklappt („Mehr anzeigen“): 16 Dokumente, keines aus dem Ordner
`diga`. Eine Anzeige eines DiGA-Dokuments aus der Akte war deshalb nicht möglich.

![Dokumentliste des Testpatienten](doc/e2e/01-patient-dokumente.png)

**Ergebnis: bestanden** (Liste lädt; kein DiGA-Dokument vorhanden – Folge von Schritt 1).

### 3. „Neues Dokument“ bietet die DiGA nicht an

Das Action Sheet „Neues Dokument“ enthält 19 Einträge (Impfeintrag, U-Untersuchung, …, eDMP). Ein Eintrag
„DiGA-Messwerte erfassen“ fehlt, wie wegen `canCreate: false` vorgesehen.

![Action Sheet Neues Dokument ohne DiGA](doc/e2e/03-neues-dokument-ohne-diga.png)

**Ergebnis: bestanden.** Der Anlegetest (Pflichtfelder, „Angaben unvollständig“, Upload) entfällt, weil das
Modul kein Anlegen anbietet.

### 4. Anzeige der Object Page (MIO-Vorschau des laufenden Servers)

Da kein DiGA-Dokument in der Akte sein kann, wurde die Object Page mit der MIO-Vorschau des laufenden Servers
(`/frontend/mio-preview.html?doc=medunited/mio/diga/examples/<datei>`) geprüft. Sie nutzt dieselbe
`MioRegistry.detectContent`/`createView`-Kette wie die Patientenansicht.

| Beispiel | Titel | Sichtbare Abschnitte | Ergebnis |
|---|---|---|---|
| `diga-full.xml` | DiGA-Daten · DiGA 2 | DiGA, Vitalzeichen und Körpermaße, Befunde und Ergebnisse, Beurteilungen, Aktivitäten, Nahrung, Probleme, Ziele, Termine und Begegnungen, Anhänge, Patient, Kontakte, Geräte, Quelldokument | bestanden |
| `diga-medication.xml` | DiGA-Daten · DiGA 1 | DiGA, Befunde und Ergebnisse, Beurteilungen, Aktivitäten, Lebensstil- und Umweltfaktoren, Probleme, Medikation, Patientenberichte, Patient, Quelldokument | bestanden |
| `diga-questionnaire.xml` | DiGA-Daten · DiGA 3 | DiGA, Fragebögen (DASS 42 mit Fragetexten), Beurteilungen, Patient, Quelldokument | bestanden |
| `diga-created-by-ui.xml` | DiGA-Daten · DiGA Muster | DiGA, Vitalzeichen und Körpermaße (72.5 kg, 128/84 mm Hg, 68/min), Patient, Kontakte, Quelldokument | bestanden |

Geprüft: Kopf mit Patient, KVNR, Alter, Anzahl Einträge, Betrachtungszeitraum, Exportdatum und DiGA als Autor;
Werte plausibel (z. B. Herzfrequenz 120/min mit Gerät „Fitnessuhr“, Körpergewicht 105 kg mit „Körperwaage“);
leere Abschnitte ausgeblendet; kein Fehler- oder Rohquelltext-Fallback.

![DiGA vollständig](doc/e2e/04-view-diga-full.png)

![DiGA vollständig – Vitalzeichen](doc/e2e/06-view-diga-full-vitalzeichen.png)

![DiGA vollständig – Nahrung](doc/e2e/06-view-diga-full-nahrung.png)

![DiGA vollständig – Probleme](doc/e2e/06-view-diga-full-probleme.png)

![DiGA vollständig – Ziele](doc/e2e/06-view-diga-full-ziele.png)

![DiGA Medikation](doc/e2e/04-view-diga-medication.png)

![DiGA Fragebogen](doc/e2e/04-view-diga-questionnaire.png)

![DiGA aus dem Anlege-Modus](doc/e2e/04-view-diga-created-by-ui.png)

Ganzseitige Aufnahmen: [diga-full](doc/e2e/05-view-diga-full-gesamt.png),
[diga-medication](doc/e2e/05-view-diga-medication-gesamt.png),
[diga-questionnaire](doc/e2e/05-view-diga-questionnaire-gesamt.png),
[diga-created-by-ui](doc/e2e/05-view-diga-created-by-ui-gesamt.png).

**Ergebnis: bestanden.**

### 5. Konsole

Nur die bekannten, zu ignorierenden Meldungen: `medunited/care/i18n/i18n_de_DE.properties` (HTTP 500) und
`/fhir/MedicationRequest?_count=10…` (HTTP 400). Keine Fehler aus `medunited.mio.diga`.

**Ergebnis: bestanden.**

## Zusammenfassung

| Schritt | Ergebnis |
|---|---|
| 1. Upload eines DiGA-Beispiels in die ePA | erwartete Ablehnung „Automatic categorization has failed.“ (dokumentierte Grenze) |
| 2. Dokumentliste | bestanden (kein DiGA-Dokument in der Akte) |
| 3. „Neues Dokument“ ohne DiGA | bestanden |
| 4. Anzeige Object Page (4 Beispiele, MIO-Vorschau) | bestanden |
| Anlegen / Validierung / Upload | entfällt (`canCreate: false`) |
| 5. Konsole | bestanden |

## Bekannte Einschränkungen

- Die ePA (Referenzumgebung) nimmt DiGA-Dokumente eines Primärsystems nicht an („Automatic categorization has
  failed“, ein eigener DiGA-Ordner wird mit „Creating static or DiGA folders is not allowed“ abgelehnt). Deshalb
  `canCreate: false`, und eine Anzeige aus der Akte des Testpatienten ist nur möglich, wenn eine echte DiGA Daten
  eingestellt hat (SPEC.md, Kapitel 5).
- Die Anzeige wurde daher über die MIO-Vorschau des laufenden Servers geprüft, nicht über die Dokumentliste.
- Im mio42-Beispiel fehlen Hersteller und Softwareversion der DiGA; die Felder bleiben leer (Beispieldaten, kein Fehler).
- Einige Status- und Schweregradwerte erscheinen englisch aus dem Code-Display (z. B. Problem „Resolved“,
  „Moderate“, Allergie „Active“, CarePlan „in-progress“); Bezeichnungen aus SNOMED-Displays sind ebenfalls englisch,
  soweit die ConceptMap keinen deutschen Text liefert. Hinweis, kein Testabbruch.
- PDF-Dokumente (zweiter MIME-Typ des IG) zeigt diese Library nicht an; verschachtelte Fragebogen-Items werden
  nicht eingerückt (SPEC.md, Kapitel 9).
