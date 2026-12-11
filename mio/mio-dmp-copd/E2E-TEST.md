# E2E-Test eDMP COPD (`mio-dmp-copd`)

- **Datum:** 10.12.2026
- **Testlauf:** 2
- **Gesamtergebnis: bestanden.** Anzeige, Anlegen von Erst- (EE) und Verlaufsdokumentation (EV), Validierung, Upload
  in die ePA und Wiederanzeige funktionieren. Die beiden Darstellungsfehler aus Testlauf 1 (führende Nullen,
  leere Kennzahl „Exazerbationen“ in der EE) sind behoben.

## Umgebung

| Punkt | Wert |
|---|---|
| Server | epa4all rest-server, http://localhost:8090, Frontend `http://localhost:8090/frontend/index.html` |
| Profil / Konnektor | `REF`, echter Konnektor, ePA-Referenzumgebung |
| Testpatient | KVNR X110624006, Lukas Dåmmer-Ørsted, geb. 16.05.1985 |
| Karten | Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (ICCSN 80276883110000141773), eHBA (Vorbelegung Ärztin Tanja Dåvid) |
| Browser | Google Chrome headless über playwright-core, 1600×1000, Locale de-DE |
| IG | `dmp_copd_V_4` (`urn:gematik:ig:DMP-COPD:v4`, MIME-Typ `application/hl7-v3`, ePA-Ordner `other`) |

Hinweis: Die Dokumentliste ist die lokale WebDAV-Kopie. Neue ePA-Dokumente erscheinen dort erst nach
„Dokumente runter laden“ (asynchron, einige Sekunden); der Test löst das bei Bedarf aus.

## Nachprüfung der Fehler aus Testlauf 1

| Punkt aus Testlauf 1 | Ergebnis Testlauf 2 |
|---|---|
| Führende Nullen in der Anzeige („082 kg“, „065,4 Prozent des Soll-Wertes“) | **behoben**: Anzeige „80 kg“/„82 kg“, „65,4 Prozent des Soll-Wertes“, auch in der Kopf-Kennzahl FEV1. Gespeichert bleibt das KBV-Format (`082`, `065.4`). |
| Leere Kennzahl „Exazerbationen seit letzter Dokumentation“ in der EE | **behoben**: in der EE nicht mehr sichtbar, in der EV mit Wert (6 bzw. 2). |
| Rote Pflichtfeld-Markierung bleibt nach dem Ausfüllen (Testlauf 1 als allgemeines Verhalten notiert) | **behoben**: DMP-Fallnummer und Körpergewicht sind direkt nach der Eingabe nicht mehr rot (`valueState None`); nach dem Ausfüllen aller Felder keine Fehlermarkierung mehr. |
| Abgelehnte Uploads als Fehlerdialog | in diesem Modul nicht auslösbar: alle Uploads (2× REST, 2× UI) wurden von der ePA mit `Success` angenommen. |

## 1. Anzeige vorhandener Dokumente – bestanden

Vorbereitung: Die Beispiele `dmp-copd-ev-full.xml` und `dmp-copd-ee-full.xml` wurden per REST mit einem
Zeitstempel-Kommentar (`e2e run2 20261210190242`) hochgeladen (`upload.sh … dmp_copd_V_4 application/hl7-v3 …`);
die ePA antwortete jeweils mit `ResponseStatusType:Success`.

![Dokumentliste](doc/e2e/01-dokumentliste.png)

**Verlaufsdokumentation (EV):** Titel „Verlaufsdokumentation COPD“, Status „Verlaufsdokumentation“, Kopf mit
Patientin (Erika Musterfrau-Test), Dokumentationsdatum 02.12.2026, DMP-Fallnummer, Ärztin, Kostenträger;
Kennzahlen FEV1 110,0 Prozent des Soll-Wertes, Exazerbationen 6, Raucher Ja, Intervall Quartalsweise. Abschnitte:
Dokumentation (Administrative Daten, Anamnese- und Befunddaten, Relevante Ereignisse, Medikamente, Schulung,
Behandlungsplanung), Patientin / Patient, Ärztin / Arzt, Quelldokument. Körpergewicht „80 kg“ (ohne führende Null).
Kein Fallback auf die Quelltextanzeige.

![EV Kopf](doc/e2e/02-anzeige-verlaufsdokumentation.png)
![EV Befunde](doc/e2e/02-anzeige-verlaufsdokumentation-befunde.png)
![EV Medikamente](doc/e2e/02-anzeige-verlaufsdokumentation-medikamente.png)

**Erstdokumentation (EE):** Titel „Erstmalige Dokumentation COPD“, Status „Erstdokumentation“, ohne Abschnitt
„Relevante Ereignisse“ (korrekt, Kap. 6.1.6) und ohne Kennzahl „Exazerbationen“; alle Werte wie im Beispiel.

![EE Kopf](doc/e2e/03-anzeige-erstdokumentation.png)
![EE Befunde](doc/e2e/03-anzeige-erstdokumentation-befunde.png)
![EE Medikamente](doc/e2e/03-anzeige-erstdokumentation-medikamente.png)

## 2. Anlegen einer Erstdokumentation (EE) – bestanden

1. Patient öffnen → „Neues Dokument“ → **„eDMP COPD dokumentieren“**. Die Seite „Neue eDMP-Dokumentation COPD“
   öffnet sich mit Dokumentationsart „Erstmalige Dokumentation COPD“ und Datum 10.12.2026. Patient (Name,
   Geburtsdatum, Geschlecht, Anschrift Lüneburger Str. 1, 18057 Rostock, Kostenträger Test GKV-SV, IK 109500969,
   Versichertennummer, Versichertenart 5, Besondere Personengruppe 00, WOP 78) und Ärztin (Tanja Dåvid,
   Stellinger Steindamm 11, 22527 Hamburg) sind vorbelegt. LANR, BSNR und Telefon sind leer (Zusatzdaten, im Browser
   je Karte gespeichert; neuer Browser-Kontext).

   ![EE vorbelegt](doc/e2e/10-anlegen-EE-vorbelegt.png)
   ![EE Patient vorbelegt](doc/e2e/11-anlegen-EE-patient-vorbelegt.png)
   ![EE Arzt vorbelegt](doc/e2e/12-anlegen-EE-arzt-vorbelegt.png)

2. **Validierung:** „In ePA hochladen“ ohne Eingaben → Dialog **„Angaben unvollständig – Bitte füllen Sie die
   markierten Pflichtfelder aus.“**, kein Upload-Request. 21 Felder rot markiert: DMP-Fallnummer, LANR, BSNR,
   Telefon und alle EE-Pflichtparameter (Einschreibung wegen, Körpergröße, Körpergewicht, Blutdruck sys./dia.,
   Raucher, Begleiterkrankungen, Osteoporoserisiko, die drei Bronchodilatatoren, Inhalationstechnik, Sonstige
   Medikation, COPD-Schulung empfohlen, Schulung vor Einschreibung, Dokumentationsintervall, Empfehlung körperliches
   Training). Nach Eingabe von DMP-Fallnummer und Körpergewicht verschwand deren rote Markierung sofort.

   ![EE Validierung](doc/e2e/13-anlegen-EE-validierung-angaben-unvollstaendig.png)

3. **Ausfüllen:** DMP-Fallnummer 7110003, LANR 123456601, BSNR 031234500, Telefon 0381 4567890; Einschreibung
   COPD; 1,78 m, 82 kg, 135/85 mmHg; Raucher Nein; Begleiterkrankung Arterielle Hypertonie; FEV1 65,4 %;
   Osteoporoserisiko Ja; kurz wirksame Beta-2 „Bei Bedarf“, lang wirksame Beta-2 und Anticholinergika
   „Dauermedikation“; Inhalationstechnik Ja; Sonstige Medikation Inhalative Glukokortikosteroide; Schulung
   empfohlen Ja, vor Einschreibung Nein; Informationsangebot Körperliches Training; Intervall Jedes zweite Quartal;
   Empfehlung körperliches Training Ja. Danach keine leeren Pflichtfelder und keine Fehlermarkierungen mehr.

   ![EE Befunde ausgefüllt](doc/e2e/14-anlegen-EE-ausgefuellt-befunde.png)
   ![EE Medikamente ausgefüllt](doc/e2e/15-anlegen-EE-ausgefuellt-medikamente.png)
   ![EE Behandlungsplanung ausgefüllt](doc/e2e/16-anlegen-EE-ausgefuellt-behandlungsplanung.png)

4. **Upload:** „In ePA hochladen“ → **„Datei erfolgreich hochgeladen: dmp-copd_2026-12-11T00-04-17-688Z.xml“**
   und „Dokument wurde in die ePA hochgeladen.“ (Task-Status `ResponseStatusType:Success`). Danach zeigt die Seite
   das hochgeladene Dokument („Erstmalige Dokumentation COPD“).

   ![EE hochgeladen](doc/e2e/17-anlegen-EE-hochgeladen.png)
   ![EE Anzeige nach Upload](doc/e2e/18-anlegen-EE-anzeige-nach-upload.png)

5. **Wiederfinden:** Nach „Dokumente runter laden“ steht das Dokument
   (`2.2513453540554722707478.3436048844399528349.xml`) in der Liste; geöffnet zeigt es alle eingegebenen Werte
   („82 kg“, „65,4 Prozent des Soll-Wertes“), ohne Abschnitt „Relevante Ereignisse“ und ohne Kennzahl
   „Exazerbationen“. Gespeicherte Werte im KBV-Format: FEV1 `065.4`, Gewicht `082`.

   ![EE Dokumentliste](doc/e2e/19-anlegen-EE-dokumentliste.png)
   ![EE geöffnet](doc/e2e/19a-anlegen-EE-in-liste-geoeffnet.png)
   ![EE geöffnet Befunde](doc/e2e/19b-anlegen-EE-in-liste-geoeffnet-befunde.png)
   ![EE geöffnet Medikamente](doc/e2e/19c-anlegen-EE-in-liste-geoeffnet-medikamente.png)

## 3. Anlegen einer Verlaufsdokumentation (EV) – bestanden

Wie EE, aber Dokumentationsart „Verlaufsdokumentation COPD“. Die EV-Felder („Relevante Ereignisse“, „Empfohlene
Schulung wahrgenommen“, „An einem Tabakentwöhnungsprogramm … teilgenommen“) werden eingeblendet, „Schulung schon vor
der Einschreibung“ ausgeblendet. Die Validierung („Angaben unvollständig“) markiert 23 Felder, zusätzlich die beiden
Anzahlen der Relevanten Ereignisse und „Empfohlene Schulung wahrgenommen“.

Daten: DMP-Fallnummer 8110005, Raucher Ja, Empfehlung Tabakverzicht Ja, Tabakentwöhnungsprogramm empfohlen Ja,
teilgenommen Nein, Exazerbationen 2, ungeplante Behandlung 1, sonst wie EE.

![EV vorbelegt](doc/e2e/20-anlegen-EV-vorbelegt.png)
![EV Patient vorbelegt](doc/e2e/21-anlegen-EV-patient-vorbelegt.png)
![EV Arzt vorbelegt](doc/e2e/22-anlegen-EV-arzt-vorbelegt.png)
![EV Validierung](doc/e2e/23-anlegen-EV-validierung-angaben-unvollstaendig.png)
![EV Befunde ausgefüllt](doc/e2e/24-anlegen-EV-ausgefuellt-befunde.png)
![EV Medikamente ausgefüllt](doc/e2e/25-anlegen-EV-ausgefuellt-medikamente.png)
![EV Behandlungsplanung ausgefüllt](doc/e2e/26-anlegen-EV-ausgefuellt-behandlungsplanung.png)

Upload: **„Datei erfolgreich hochgeladen: dmp-copd_2026-12-11T00-05-28-440Z.xml“**, ePA `Success`. Wiedergefunden
(`2.2513233465072033333612.10569619268525834882.xml`) und geöffnet: Kennzahlen FEV1 65,4 Prozent des Soll-Wertes,
Exazerbationen 2, Raucher Ja; Abschnitt „Relevante Ereignisse“ mit 2 und 1, alle Tabakfelder vorhanden.

![EV hochgeladen](doc/e2e/27-anlegen-EV-hochgeladen.png)
![EV Anzeige nach Upload](doc/e2e/28-anlegen-EV-anzeige-nach-upload.png)
![EV Dokumentliste](doc/e2e/29-anlegen-EV-dokumentliste.png)
![EV geöffnet](doc/e2e/29a-anlegen-EV-in-liste-geoeffnet.png)
![EV geöffnet Befunde](doc/e2e/29b-anlegen-EV-in-liste-geoeffnet-befunde.png)
![EV geöffnet Medikamente](doc/e2e/29c-anlegen-EV-in-liste-geoeffnet-medikamente.png)

## 4. Konsole – bestanden

Keine Fehler aus dieser Library. Gesehen und ignoriert: 500 für `i18n_de_DE.properties`, 400 für
`/fhir/MedicationRequest`, vereinzelt 429 für `/fhir/MedicationRequest` (parallele Testläufe) und eine
`localStorage`-Meldung auf `about:blank` (Artefakt des Testskripts).

## Ergebnisse

| Schritt | Ergebnis |
|---|---|
| 1. Anzeige EV und EE aus der Dokumentliste | bestanden |
| 2. Anlegen EE: Vorbelegung, Validierung „Angaben unvollständig“, Upload, Wiederanzeige | bestanden |
| 3. Anlegen EV: Vorbelegung, Validierung, Upload, Wiederanzeige | bestanden |
| 4. Konsole ohne modulbezogene Fehler | bestanden |

## Bekannte Einschränkungen (laut SPEC.md)

- Keine Prüfung mit dem KBV-Prüfmodul (XPM); Software-Kennung mit Platzhalter `X/105/0001/00/000`, nur für die ePA.
- Bedingte Plausibilitätsregeln (Tabakfelder bei „Raucher = Ja“, Ausschlussregeln der Mehrfachauswahl) nicht umgesetzt.
- Im Anlege-Modus einer EE zeigt „Relevante Ereignisse“ eine leere Tabelle; der Abschnitt wird beim Hochladen entfernt (bestätigt).
- Erzeugte Dokumente sind UTF-8 (KBV fordert ISO-8859-15 für die Datenstelle); keine qualifizierte Signatur.
- Versichertenart, WOP usw. kommen teilweise aus dem Host-Kontext bzw. Standards; LANR, BSNR und Telefon müssen beim
  ersten Mal je Karte eingegeben werden.
- Der a-Datensatz (`_A`) wird nur angezeigt, nicht erzeugt.
- FEV1 hat zwei Eingabemöglichkeiten (Wert oder „Nicht durchgeführt“) und wird daher bei der Validierung nicht rot
  markiert; die Prüfung erfolgt in `beforeSave`.

Testskripte: `/tmp/claude-1001/s/880476723601/scratchpad/e2e/mio-dmp-copd/` (`view.js`, `create.js EE|EV`, `common.js`).
