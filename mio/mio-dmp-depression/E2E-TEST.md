# E2E-Test eDMP Depression (`mio-dmp-depression`)

- Datum: 10.12.2026
- Testlauf: 2
- Gesamtergebnis: **bestanden** – Anzeige, Anlegen (EE und EV), Pflichtfeld- und Plausibilitätsprüfung, Hochladen in
  die ePA und Wiederanzeige funktionieren. Der Befund aus Testlauf 1 (Körpergewicht mit führender Null) ist behoben.

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, http://localhost:8090 (Frontend `/frontend/index.html`) |
| Konnektor | echter Konnektor, Profil REF, ePA-Referenzumgebung |
| Testpatient | Lukas Dåmmer-Ørsted, KVNR X110624006 |
| Karten | eHBA (Ärztin Tanja Dåvid, vorbelegt), Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` |
| Browser | Google Chrome headless über playwright-core, 1600×1000, Locale de-DE |
| IG | `dmp_depression_V_1`, MIME-Typ `application/hl7-v3` |

## Nachprüfung der Befunde aus Testlauf 1

| Befund Testlauf 1 | Ergebnis Testlauf 2 |
|---|---|
| Körpergewicht mit führender Null („080 kg“ / „082 kg“) | **behoben** – Anzeige „80 kg“ (Beispiel) bzw. „82 kg“ (EE und EV); gespeichert bleibt KBV-konform `V="082"` |
| (allgemeiner Fix) Rote Pflichtfeld-Markierungen verschwinden beim Ausfüllen | **bestanden** – nach der Validierung 19 markierte Felder; nach Ausfüllen von DMP-Fallnummer, Körpergewicht und Raucher sind genau diese drei Markierungen entfernt (16 verbleiben) |

## Schritte und Ergebnisse

### 1. Anzeige eines vorhandenen Dokuments – bestanden

Beispiel `dmp-depression-ee-full.xml` mit Kommentar `<!-- e2e run2 2026-12-10T19:10:37-05:00 -->` per REST
hochgeladen (`upload.sh X110624006 dmp_depression_V_1 application/hl7-v3 …`): ePA-Antwort `Success`.
Nach „Dokumente runter laden“ erscheint es in der Dokumentliste und öffnet die Object Page „Erstmalige Dokumentation
Depression“ mit Kopf-Kennzahlen (PHQ-9 „8 Punkte“, Schweregrad Mittelgradig, Intervall Quartalsweise, Psychotherapie Ja,
Antidepressiva) und den Abschnitten Dokumentation, Patientin / Patient, Ärztin / Arzt, Quelldokument. Werte plausibel
(1,80 m, **80 kg**, 130/80 mmHg, zwei Begleiterkrankungen, zwei Informationsangebote). Keine Fehler- oder
Rohquellen-Anzeige.

![Dokumentliste](doc/e2e/01-dokumentliste.png)
![Anzeige Erstdokumentation](doc/e2e/02-anzeige-erstdokumentation.png)
![Anzeige Befunde](doc/e2e/03-anzeige-befunde.png)
![Anzeige Behandlungsplanung](doc/e2e/04-anzeige-behandlungsplanung.png)
![Anzeige Patient/Arzt](doc/e2e/05-anzeige-patient-arzt.png)

### 2. Anlegen Erstdokumentation (EE) – bestanden

Neues Dokument → „eDMP Depression dokumentieren“ → „Neue eDMP-Dokumentation Depression“ (Abschnitte Dokument,
Dokumentation, Patientin / Patient, Ärztin / Arzt). Vorbelegt: Dokumentationsart EE, Datum, Patientendaten aus dem
Kontext, Kostenträger, Ärztin aus dem eHBA, Praxisanschrift.

![EE vorbelegt](doc/e2e/10-anlegen-EE-vorbelegt.png)
![EE Patient vorbelegt](doc/e2e/11-anlegen-EE-patient-vorbelegt.png)
![EE Arzt vorbelegt](doc/e2e/12-anlegen-EE-arzt-vorbelegt.png)

Validierung: „In ePA hochladen“ ohne Angaben → Dialog „Angaben unvollständig – Bitte füllen Sie die markierten
Pflichtfelder aus.“, kein Upload-Request; markiert: DMP-Fallnummer, alle Pflichtparameter, LANR, BSNR, Telefon –
**bestanden**.

![EE Validierung](doc/e2e/13-anlegen-EE-validierung-angaben-unvollstaendig.png)

Plausibilität: Schweregrad „Aktuell keine depressive Episode“ in der EE → „… ist nur in der Verlaufsdokumentation
zulässig.“, kein Upload – **bestanden**.

![EE Plausibilität](doc/e2e/13a-anlegen-EE-plausibilitaet-schweregrad-dauer.png)

Ausgefüllt: DMP-Fallnummer 7110011, LANR, BSNR, Telefon, Einschreibung Depression, 1,78 m, 82 kg, 128/82 mmHg,
Nichtraucher, Arterielle Hypertonie, PHQ-9 14, Mittelgradig, Dauer „Weniger als zwei Jahre persistierend“,
Suizidalität eingeschätzt Ja, Psychotherapie Geplant, Antidepressiva seit < 9 Monaten, Schulung vor Einschreibung Nein,
Schulung empfohlen Ja, Informationsangebot Körperliches Training, Quartalsweise. Danach keine leeren Pflichtfelder und
keine Fehlermarkierungen mehr.

![EE Befunde](doc/e2e/14-anlegen-EE-ausgefuellt-befunde.png)
![EE Behandlung/Schulung](doc/e2e/15-anlegen-EE-ausgefuellt-behandlung-schulung.png)
![EE Behandlungsplanung](doc/e2e/16-anlegen-EE-ausgefuellt-behandlungsplanung.png)

Upload (`ig=dmp_depression_V_1`, `Content-Type: application/hl7-v3`): „Datei erfolgreich hochgeladen:
dmp-depression_2026-12-11T00-11-48-187Z.xml“ / „Dokument wurde in die ePA hochgeladen.“; danach Anzeige des Dokuments.
Nach „Dokumente runter laden“ in der Dokumentliste gefunden (über die DMP-Fallnummer) und geöffnet: alle Werte korrekt,
PHQ-9 „14 Punkte“, Körpergewicht „82 kg“.

![EE hochgeladen](doc/e2e/17-anlegen-EE-hochgeladen.png)
![EE Anzeige nach Upload](doc/e2e/18-anlegen-EE-anzeige-nach-upload.png)
![EE Dokumentliste](doc/e2e/19-anlegen-EE-dokumentliste.png)
![EE geöffnet](doc/e2e/19a-anlegen-EE-in-liste-geoeffnet.png)
![EE geöffnet Befunde](doc/e2e/19b-anlegen-EE-in-liste-geoeffnet-befunde.png)
![EE geöffnet Behandlungsplanung](doc/e2e/19c-anlegen-EE-in-liste-geoeffnet-behandlungsplanung.png)

### 3. Anlegen Verlaufsdokumentation (EV) – bestanden

Dokumentationsart auf EV umgestellt: „Bereits vor Einschreibung …“ wird ausgeblendet, „Depressionsspezifische
Schulung wahrgenommen“ eingeblendet. Pflichtfeldprüfung wie bei EE – **bestanden**. Rote Markierungen verschwinden
beim Ausfüllen der jeweiligen Felder (19 → 16 nach drei ausgefüllten Feldern) – **bestanden**.

![EV vorbelegt](doc/e2e/20-anlegen-EV-vorbelegt.png)
![EV Patient](doc/e2e/21-anlegen-EV-patient-vorbelegt.png)
![EV Arzt](doc/e2e/22-anlegen-EV-arzt-vorbelegt.png)
![EV Validierung](doc/e2e/23-anlegen-EV-validierung-angaben-unvollstaendig.png)

Plausibilität: „Aktuell keine depressive Episode“ mit gesetzter Dauer → „„Dauer der aktuellen depressiven Episode“ ist
bei „Aktuell keine depressive Episode“ nicht zulässig.“, kein Upload – **bestanden**. Danach Dauer geleert:

![EV Plausibilität](doc/e2e/23a-anlegen-EV-plausibilitaet-schweregrad-dauer.png)
![EV Befunde](doc/e2e/24-anlegen-EV-ausgefuellt-befunde.png)
![EV Behandlung/Schulung](doc/e2e/25-anlegen-EV-ausgefuellt-behandlung-schulung.png)
![EV Behandlungsplanung](doc/e2e/26-anlegen-EV-ausgefuellt-behandlungsplanung.png)

Upload erfolgreich („Datei erfolgreich hochgeladen: dmp-depression_2026-12-11T00-13-02-631Z.xml“), Dokument
(DMP-Fallnummer 8110012) in der Liste gefunden und als „Verlaufsdokumentation Depression“ angezeigt (PHQ-9 „7 Punkte“,
Schweregrad „Aktuell keine depressive Episode“, keine Dauer-Zeile, „Schulung wahrgenommen Ja“, 82 kg).

![EV hochgeladen](doc/e2e/27-anlegen-EV-hochgeladen.png)
![EV Anzeige nach Upload](doc/e2e/28-anlegen-EV-anzeige-nach-upload.png)
![EV Dokumentliste](doc/e2e/29-anlegen-EV-dokumentliste.png)
![EV geöffnet](doc/e2e/29a-anlegen-EV-in-liste-geoeffnet.png)
![EV geöffnet Befunde](doc/e2e/29b-anlegen-EV-in-liste-geoeffnet-befunde.png)
![EV geöffnet Behandlungsplanung](doc/e2e/29c-anlegen-EV-in-liste-geoeffnet-behandlungsplanung.png)

### 4. Browser-Konsole – bestanden

Keine modulbezogenen Fehler. Nur die bekannten 500 (i18n_de_DE), `/fhir/MedicationRequest` 400/429 und ein
`localStorage`-Fehler auf `about:blank` (Testskript, Navigation vor dem Laden der App).

## Befunde

Keine.

## Bekannte Einschränkungen (SPEC.md Kap. 9, keine Fehler)

- Keine Prüfung mit dem KBV-Prüfmodul, nur XSD-Validierung; Software-Kennung mit Platzhalter `X/108/0001/00/000`.
- Plausibilitäten der Anlage 2 nur teilweise; die Zeile „Dauer“ wird in der EV ohne Episode nicht ausgeblendet,
  sondern beim Hochladen gemeldet (so im Test beobachtet).
- Kodierung UTF-8 statt ISO-8859-15, keine qualifizierte elektronische Signatur.
- Versichertenart, WOP, Besondere Personengruppe und Versicherungszeitraum kommen nicht aus dem Host-Kontext.
- Der pseudonymisierte a-Datensatz wird erkannt, aber nicht erzeugt; Übermittlung an die Datenstelle nicht Teil des Moduls.
