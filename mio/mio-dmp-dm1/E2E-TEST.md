# E2E-Test eDMP Diabetes mellitus Typ 1 (`mio-dmp-dm1`)

- **Datum:** 10.12.2026
- **Testlauf:** 1
- **Gesamtergebnis:** bestanden

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090`, Frontend `/frontend/index.html` |
| Profil | REF (echter Konnektor, ePA-Referenzumgebung `epa-as-1.ref.epa4all.de`) |
| Testpatient | KVNR X110624006, Lukas Dåmmer-Ørsted, geb. 16.05.1985 (eGK-Sitzung) |
| Karten | eHBA (Tanja Dåvid), SMC-B Praxis `1-SMC-B-Testkarte-883110000141773` (ICCSN 80276883110000141773) |
| Browser | Google Chrome headless (playwright-core), 1600 × 1000, Locale de-DE |
| IG | `dmp_dm1_V_5` (`urn:gematik:ig:DMP-DM1:v5`), MIME-Typ `application/hl7-v3` |

## Ablauf und Ergebnisse

### 1. Anzeige eines vorhandenen DM1-Dokuments: bestanden

Vorbereitung: Das KBV-Beispiel `examples/dmp-dm1-ee-full.xml` wurde mit einem angehängten Zeitstempel-Kommentar
(damit es nicht byte-gleich ist) über REST hochgeladen (`/xds-document/upload?ig=dmp_dm1_V_5`). Die ePA hat mit
`ResponseStatusType:Success` geantwortet. Nach „Dokumente runter laden“ erschien das Dokument
`2.259713379323442734219.12862665573527012911.xml` (Ordner `other`) in der Dokumentenliste und wurde geöffnet.

Geprüft: Die Object Page des Moduls (`DmpDm1ObjectPage`) wird angezeigt, keine Rohquelltext-Ersatzansicht, keine Fehlermeldung.
- Titel „Erstmalige Dokumentation Diabetes Typ 1“, Status „Erstdokumentation“
- Kopf: Erika Musterfrau-Test · 23.11.1987 · X110485291, Dokumentationsdatum 12.10.2026, DMP-Fallnummer 123456,
  Ärztin Dr. med. Anette Müller, Kostenträger AOK Rheinland
- Kennzahlen: HbA1c 12,3 %, Blutdruck 130/80 mmHg, HbA1c-Zielwert, Dokumentationsintervall
- Abschnitte: Dokumentation (sechs Unterabschnitte mit Parameter/Angabe), Patientin / Patient,
  Ärztin / Arzt, Quelldokument (XML)

![Anzeige](doc/e2e/01-view.png)
![Anzeige – Dokumentation](doc/e2e/01a-view-dokumentation.png)
![Anzeige – Patientin / Patient](doc/e2e/01b-view-patientin-patient.png)
![Anzeige – Ärztin / Arzt](doc/e2e/01c-view-aerztin-arzt.png)
![Anzeige – Quelldokument](doc/e2e/01d-view-quelldokument.png)

### 2. Anlegen: vorbelegtes Formular: bestanden

„Neues Dokument“ → „eDMP Diabetes mellitus Typ 1 dokumentieren“. Die Seite „Neue eDMP-Dokumentation Diabetes
mellitus Typ 1“ zeigt die Abschnitte Dokument, Dokumentation, Patientin / Patient, Ärztin / Arzt.
Vorbelegt: Dokumentationsart „Erstmalige Dokumentation“, Datum 10.12.2026, Patient (Name, Geburtsdatum, Geschlecht
männlich, Anschrift Lüneburger Str. 1, 18057 Rostock), Kostenträger Test GKV-SV, IK 109500969, Versichertennummer,
Versichertenart, Besondere Personengruppe 00, WOP 78; Ärztin Tanja Dåvid aus dem eHBA, Praxisanschrift aus der SMC-B.
LANR, BSNR, Telefon und DMP-Fallnummer sind leer (frischer Browser ohne gespeicherte Zusatzdaten, erwartet).

![Anlegen vorbelegt](doc/e2e/02-create-prefilled.png)
![Anlegen vorbelegt – Dokument](doc/e2e/02a-create-prefilled-dokument.png)
![Anlegen vorbelegt – Dokumentation](doc/e2e/02b-create-prefilled-dokumentation.png)
![Anlegen vorbelegt – Patientin / Patient](doc/e2e/02c-create-prefilled-patientin-patient.png)
![Anlegen vorbelegt – Ärztin / Arzt](doc/e2e/02d-create-prefilled-aerztin-arzt.png)

### 3. Pflichtfeldprüfung: bestanden

„In ePA hochladen“ ohne Ausfüllen der Pflichtfelder: Dialog „Angaben unvollständig – Bitte füllen Sie die
markierten Pflichtfelder aus.“, 21 Felder rot markiert, kein Upload.

![Angaben unvollständig](doc/e2e/03-validation-angaben-unvollstaendig.png)

### 4. Anlegen: Formular ausfüllen: bestanden

Testdaten: DMP-Fallnummer 4711; Einschreibung wegen Diabetes mellitus Typ 1; Körpergröße 1,82 m, Körpergewicht 78 kg,
RR 128/82 mmHg, Raucher Nein, Begleiterkrankung Arterielle Hypertonie, HbA1c 7,1 %, Pathologische
Albumin-Kreatinin-Ratio Nein, eGFR 92, Pulsstatus und Sensibilitätsprüfung unauffällig, weiteres Ulkusrisiko nein,
Ulkus nein, (Wund)Infektion nein, Injektionsstellen unauffällig, Fußinspektion jährlich; Relevante Ereignisse
„Keine der genannten Ereignisse“; Thrombozytenaggregationshemmer Nein; Schulung empfohlen Diabetes-Schulung,
vor Einschreibung Keine, Informationsangebot Ernährungsberatung; Dokumentationsintervall quartalsweise,
HbA1c-Zielwert erreicht, Fußeinrichtung Nein; LANR 123456601, BSNR 031234567, Telefon 040 1234567.

![Ausgefüllt – Dokumentation](doc/e2e/04-create-filled-dokumentation.png)
![Ausgefüllt – Dokument](doc/e2e/04a-create-filled-dokument.png)
![Ausgefüllt – Dokumentation](doc/e2e/04b-create-filled-dokumentation.png)
![Ausgefüllt – Patientin / Patient](doc/e2e/04c-create-filled-patientin-patient.png)
![Ausgefüllt – Ärztin / Arzt](doc/e2e/04d-create-filled-aerztin-arzt.png)

### 5. Hochladen in die ePA: bestanden

„In ePA hochladen“ (23:33:49 UTC): Meldungen „Datei erfolgreich hochgeladen: dmp-dm1_2026-12-10T23-33-49-818Z.xml“ und
„Dokument wurde in die ePA hochgeladen.“ Danach zeigt die Seite das hochgeladene Dokument (Erstmalige Dokumentation
Diabetes Typ 1; XML mit `id`/`set_id` mit `RT` = BSNR, `service_tmr` = Dokumentationsdatum, Telefon `tel:040 1234567`,
Körpergewicht normalisiert auf `078`).

![Upload-Ergebnis](doc/e2e/05-upload-result.png)
![Seite nach dem Upload](doc/e2e/05b-after-upload-page.png)

### 6. Neues Dokument in der Liste öffnen: bestanden

Nach „Dokumente runter laden“ erschien das neue Dokument `2.259342305912040531432.5542360791837133279.xml`
(Ordner `other`) in der Dokumentenliste. Geöffnet zeigt es die DM1-Object-Page mit allen eingegebenen Werten:
Kopf Lukas Dåmmer-Ørsted · 16.05.1985 · X110624006, Dokumentationsdatum 10.12.2026, DMP-Fallnummer 4711,
Ärztin Tanja Dåvid, Kostenträger Test GKV-SV, HbA1c 7,1 %, Blutdruck 128/82 mmHg, Zielwert erreicht,
quartalsweise; Ärztin mit LANR, BSNR, Anschrift und Telefon.

![Dokumentenliste](doc/e2e/06-document-list.png)
![Neues Dokument](doc/e2e/07-created-view.png)
![Neues Dokument – Dokumentation](doc/e2e/07a-created-view-dokumentation.png)
![Neues Dokument – Patientin / Patient](doc/e2e/07b-created-view-patientin-patient.png)
![Neues Dokument – Ärztin / Arzt](doc/e2e/07c-created-view-aerztin-arzt.png)
![Neues Dokument – Quelldokument](doc/e2e/07d-created-view-quelldokument.png)

### 7. Konsolenfehler: bestanden

Nur die bekannten, zu ignorierenden Fehler (`i18n_de_DE` 500, `/fhir/MedicationRequest` 400). In einem früheren
Durchlauf desselben Tests traten zusätzlich zwei `429 Too Many Requests` auf; sie standen im Zusammenhang mit vielen
parallel laufenden Tests anderer Module und sind im endgültigen Durchlauf nicht aufgetreten. Keine Fehler aus dem
DM1-Modul.

## Beobachtungen (keine Fehler, kein Abbruch)

- Nach dem Fehlversuch bleiben Kopffelder (DMP-Fallnummer, LANR, BSNR, Telefon) auch nach dem Ausfüllen rot markiert,
  bis „In ePA hochladen“ erneut gedrückt wird (Bildschirmfoto 04d). Die Markierung setzt nur die Pflichtfeldprüfung in
  `MioObjectPageController` zurück; Felder in den Tabellen werden durch das Neuzeichnen zurückgesetzt. Das betrifft
  alle eDMP-Module, nicht nur DM1. Kosmetisch, der Upload funktioniert.
- Körpergewicht wird nach KBV-Vorgabe dreistellig gespeichert und so auch angezeigt („078 kg“, im KBV-Beispiel „080 kg“).
- Die Mehrfachauswahlen der Tabelle zeichnen die Zeilen nach jeder Auswahl neu (`refresh(true)`), dabei werden die
  Steuerelemente neu erzeugt. Für Nutzerinnen und Nutzer ohne Auswirkung; automatisierte Tests müssen die Felder nach
  jeder Auswahl neu suchen.
- DM1-Dokumente werden in der Dokumentenliste unter dem Ordner `other` geführt.

## Bekannte Einschränkungen (laut SPEC.md)

- Keine Prüfung mit dem KBV-Prüfmodul (XPM); KBV-Prüfnummer ist der Platzhalter `X/104/0001/00/000`, nicht für die
  Übermittlung an die DMP-Datenstelle geeignet (nur ePA).
- Bedingte Plausibilitätsregeln (Alter, Feldabhängigkeiten, „Keine“-Ausschlüsse in Mehrfachauswahlen) sind nicht
  umgesetzt; z. B. wäre „Weiteres Risiko für Ulkus: nein“ zusammen mit anderen Angaben möglich.
- Erzeugte Dokumente sind UTF-8 (KBV fordert ISO-8859-15 für die Datenstelle).
- Versichertenart, Besondere Personengruppe, WOP und Versicherungszeitraum liefert der Host-Kontext noch nicht vollständig.
- Der KBV-Dateiname wird nicht an den Upload übergeben (Name `dmp-dm1_<Zeitstempel>.xml`).
- Keine qualifizierte elektronische Signatur.
- Der pseudonymisierte a-Datensatz (`_A`) wird nur angezeigt, nicht erzeugt (nicht getestet).
