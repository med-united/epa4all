# E2E-Test mio-dmp-khk (eDMP Koronare Herzkrankheit)

- Datum: 10.12.2026, Testlauf 2
- Ergebnis: **bestanden**

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, http://localhost:8090 (Frontend `/frontend/index.html`), Profil REF |
| Konnektor | echter Konnektor, gematik-Referenzumgebung (REF), echte ePA-Referenzumgebung |
| Testpatient | Lukas Dåmmer-Ørsted, KVNR X110624006 (eGK-Sitzung) |
| Karten | eHBA (Ärztin Tanja Dåvid, Vorbelegung dokumentierende Ärztin), Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (Praxisanschrift) |
| Browser | Google Chrome headless über playwright-core, Viewport 1600x1000, Locale de-DE, frisches Profil |
| IG | `dmp_khk_V_4`, MIME-Typ `application/hl7-v3` |

## Prüfpunkte aus Testlauf 1

| Punkt | Ergebnis Lauf 2 |
|---|---|
| Führende Nullen beim Körpergewicht (Anzeige „080 kg“ bzw. „086 kg“) | **behoben**: Anzeige „80 kg“ (Beispiele) und „86 kg“ (angelegte Dokumente); gespeichert bleibt KBV-konform dreistellig |
| Rote Pflichtfeldmarkierung verschwindet nach Ausfüllen | **behoben/bestätigt**: nach dem Ausfüllen keine Steuerelemente mit ValueState „Error“ mehr |
| Abgelehnte Uploads als Fehlerdialog | nicht auslösbar: alle Uploads wurden von der ePA angenommen (`ResponseStatusType:Success`), die Erfolgsmeldung ist korrekt |

## 1. Anzeige (bestanden)

Zwei Beispiele wurden per REST mit eindeutigem Kommentar (`e2e run2 20261210191038`) hochgeladen
(`dmp-khk-ee-full.xml`, `dmp-khk-ev-full.xml`, beide `ResponseStatusType:Success`), dann über „Dokumente runter laden“
in die Dokumentliste geholt und aus der Liste geöffnet.

![Dokumentliste](doc/e2e/01-dokumentliste.png)

**Erstdokumentation** (`EDMP_KHK_EE`): Titel „Erstmalige Dokumentation Koronare Herzkrankheit“, Status
„Erstdokumentation“, Kopf mit Patientin, Dokumentationsdatum 12.10.2026, DMP-Fallnummer, Ärztin, Kostenträger und
Kennzahlen (LDL 128 mg/dl, Blutdruck 130/80 mmHg, Angina pectoris CCS II, Statin-Dosis Niedrig, Intervall
Quartalsweise). Abschnitte Dokumentation (sechs Unterabschnitte), Patientin / Patient, Ärztin / Arzt, Quelldokument.
Körpergewicht „80 kg“.

![Erstdokumentation](doc/e2e/02-anzeige-erstdokumentation.png)
![Erstdokumentation Befunde](doc/e2e/02-anzeige-erstdokumentation-befunde.png)
![Erstdokumentation Medikamente](doc/e2e/02-anzeige-erstdokumentation-medikamente.png)
![Erstdokumentation Patientin](doc/e2e/02-anzeige-erstdokumentation-patient.png)

**Verlaufsdokumentation** (`EDMP_KHK_EV`): Titel „Verlaufsdokumentation Koronare Herzkrankheit“, EV-Feld „Ungeplante
stationäre Behandlung wegen KHK …“ = 1 (ohne Einheit), Relevante Ereignisse „Schlaganfall“.

![Verlaufsdokumentation](doc/e2e/03-anzeige-verlaufsdokumentation.png)
![Verlaufsdokumentation Befunde](doc/e2e/03-anzeige-verlaufsdokumentation-befunde.png)
![Verlaufsdokumentation Medikamente](doc/e2e/03-anzeige-verlaufsdokumentation-medikamente.png)
![Verlaufsdokumentation Patientin](doc/e2e/03-anzeige-verlaufsdokumentation-patient.png)

## 2. Anlegen Erstdokumentation (EE) (bestanden)

Neues Dokument -> „eDMP Koronare Herzkrankheit dokumentieren“. Titel „Neue eDMP-Dokumentation Koronare
Herzkrankheit“, Abschnitte Dokument, Dokumentation, Patientin / Patient, Ärztin / Arzt. Patient, Versicherung und
Ärztin (eHBA) bzw. Praxisanschrift (SMC-B) sind vorbelegt.

![EE vorbelegt](doc/e2e/10-anlegen-EE-vorbelegt.png)
![EE Patientin vorbelegt](doc/e2e/11-anlegen-EE-patient-vorbelegt.png)
![EE Arzt vorbelegt](doc/e2e/12-anlegen-EE-arzt-vorbelegt.png)

**Validierung:** „In ePA hochladen“ ohne Pflichtangaben zeigt „Angaben unvollständig – Bitte füllen Sie die
markierten Pflichtfelder aus.“; 22 leere Pflichtfelder rot markiert, kein Upload-Request.

![EE Validierung](doc/e2e/13-anlegen-EE-validierung-angaben-unvollstaendig.png)

**Ausgefüllt:** DMP-Fallnummer 7110011, LANR 123456601, BSNR 031234500, Telefon, Einschreibung wegen KHK,
Körpergröße 1,79 m, Gewicht 86 kg, Blutdruck 132/84, Raucher Nein, Begleiterkrankungen Arterielle Hypertonie und
Fettstoffwechselstörung, Angina pectoris CCS I, LDL 112 mg/dl, Relevante Ereignisse Nein, Herzinfarkt Nein,
Thrombozytenaggregationshemmer Ja, Betablocker Ja, ACE-Hemmer ARB, Statin-Dosis Niedrig, Zielwert-Strategie,
Grund Aufdosierungsphase, Schulung empfohlen Ja, Schulung vor Einschreibung Nein, Informationsangebot Körperliches
Training, Quartalsweise, sportliches Training Ja. Danach keine leeren Pflichtfelder und keine roten Markierungen mehr.

![EE Befunde](doc/e2e/14-anlegen-EE-ausgefuellt-befunde.png)
![EE Medikamente](doc/e2e/15-anlegen-EE-ausgefuellt-medikamente.png)
![EE Behandlungsplanung](doc/e2e/16-anlegen-EE-ausgefuellt-behandlungsplanung.png)

**Upload:** Meldung „Datei erfolgreich hochgeladen: dmp-khk_2026-12-11T00-12-15-952Z.xml“ / „Dokument wurde in die
ePA hochgeladen.“, ePA-Antwort `ResponseStatusType:Success`. Die Seite zeigt danach das hochgeladene Dokument.

![EE hochgeladen](doc/e2e/17-anlegen-EE-hochgeladen.png)
![EE Anzeige nach Upload](doc/e2e/18-anlegen-EE-anzeige-nach-upload.png)

**Wiederanzeige:** nach „Dokumente runter laden“ in der Liste gefunden
(`2.259668898692222455666.12190507179522541615.xml`) und geöffnet: Lukas Dåmmer-Ørsted, Fallnummer 7110011,
LDL 112 mg/dl, Blutdruck 132/84 mmHg, Gewicht 86 kg, Ärztin Tanja Dåvid.

![EE Dokumentliste](doc/e2e/19-anlegen-EE-dokumentliste.png)
![EE geöffnet](doc/e2e/19a-anlegen-EE-in-liste-geoeffnet.png)
![EE geöffnet Befunde](doc/e2e/19b-anlegen-EE-in-liste-geoeffnet-befunde.png)
![EE geöffnet Medikamente](doc/e2e/19c-anlegen-EE-in-liste-geoeffnet-medikamente.png)

## 3. Anlegen Verlaufsdokumentation (EV) (bestanden)

Wie EE, Dokumentationsart auf Verlaufsdokumentation umgestellt (EV-Felder werden eingeblendet, EE-Feld
ausgeblendet). Abweichende Werte: Fallnummer 8110013, Angina pectoris Nein, LDL 2,6 mmol/l (Einheitenwahl),
Ungeplante stationäre Behandlung 1, Empfohlene Schulung(en) wahrgenommen Ja.

![EV vorbelegt](doc/e2e/20-anlegen-EV-vorbelegt.png)
![EV Patientin vorbelegt](doc/e2e/21-anlegen-EV-patient-vorbelegt.png)
![EV Arzt vorbelegt](doc/e2e/22-anlegen-EV-arzt-vorbelegt.png)

**Validierung:** „Angaben unvollständig“, 23 leere Pflichtfelder markiert, kein Upload-Request.

![EV Validierung](doc/e2e/23-anlegen-EV-validierung-angaben-unvollstaendig.png)
![EV Befunde](doc/e2e/24-anlegen-EV-ausgefuellt-befunde.png)
![EV Medikamente](doc/e2e/25-anlegen-EV-ausgefuellt-medikamente.png)
![EV Behandlungsplanung](doc/e2e/26-anlegen-EV-ausgefuellt-behandlungsplanung.png)

**Upload:** „Datei erfolgreich hochgeladen: dmp-khk_2026-12-11T00-13-40-312Z.xml“, ePA `ResponseStatusType:Success`;
im XML `Ergebniswert V="2.6" U="mmol/l"`.

![EV hochgeladen](doc/e2e/27-anlegen-EV-hochgeladen.png)
![EV Anzeige nach Upload](doc/e2e/28-anlegen-EV-anzeige-nach-upload.png)

**Wiederanzeige:** `2.2512931588510456250727.16328772209994779621.xml` aus der Liste geöffnet: LDL „2,6 mmol/l“,
Gewicht „86 kg“, Ungeplante stationäre Behandlung 1, Empfohlene Schulung(en) wahrgenommen Ja.

![EV Dokumentliste](doc/e2e/29-anlegen-EV-dokumentliste.png)
![EV geöffnet](doc/e2e/29a-anlegen-EV-in-liste-geoeffnet.png)
![EV geöffnet Befunde](doc/e2e/29b-anlegen-EV-in-liste-geoeffnet-befunde.png)
![EV geöffnet Medikamente](doc/e2e/29c-anlegen-EV-in-liste-geoeffnet-medikamente.png)

## 4. Konsole (bestanden)

Keine modulbezogenen Fehler. Nur bekannte, nicht relevante Meldungen: i18n_de_DE 500, `/fhir/MedicationRequest`
400 sowie ein `localStorage`-pageerror auf `about:blank` (Testskript, nicht die Anwendung).

## Bekannte Einschränkungen (laut SPEC.md, keine Fehler)

- Keine Prüfung mit dem KBV-Prüfmodul (XPM); epa4all ist nicht KBV-zertifiziert, Software-Kennung mit Platzhalter
  `X/102/0001/00/000` – nur für die ePA, nicht für die Datenstelle.
- Bedingte Plausibilitätsregeln (9b/9c abhängig von der Statin-Dosis, Ausschlüsse in Mehrfachauswahlen) sind nicht
  umgesetzt.
- Erzeugte Dokumente sind UTF-8 (KBV fordert ISO-8859-15 für die Datenstelle); keine qualifizierte Signatur.
- Versichertenart, Besondere Personengruppe, WOP und Versicherungszeitraum liefert der Host-Kontext noch nicht.
- LANR, BSNR und Telefon sind bei frischem Browserprofil leer (Zusatzdaten werden je Karte im Browser gespeichert)
  und mussten eingegeben werden.
- Der Dateiname nach KBV wird nicht an den Upload übergeben (Dateiname `dmp-khk_<Zeitstempel>.xml`).

## Testskripte

`/tmp/claude-1001/s/880476723601/scratchpad/e2e/mio-dmp-khk/` (`view.js`, `create.js EE|EV`, `common.js`;
Ergebnisse `view-result.json`, `create-EE-result.json`, `create-EV-result.json`).
