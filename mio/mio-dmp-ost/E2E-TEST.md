# E2E-Test eDMP Osteoporose (`mio-dmp-ost`)

- **Datum:** 10.12.2026
- **Testlauf:** 1
- **Gesamtergebnis:** bestanden

## Testumgebung

| Punkt | Wert |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090`, Profil `REF` |
| Frontend | `http://localhost:8090/frontend/index.html` |
| Konnektor | echter Konnektor (REF), ePA-Referenzumgebung (`epa-as-1.ref.epa4all.de`) |
| Testpatient | Lukas Dåmmer-Ørsted, geb. 16.05.1985, KVNR X110624006 (Test GKV-SV, IK 109500969) |
| Karten | Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (ICCSN 80276883110000141773), eHBA (Ärztin Tanja Dåvid) |
| Browser | Google Chrome headless (playwright-core), 1600 × 1000, Locale de-DE |
| IG | `dmp_ost_V_1` (`urn:gematik:ig:DMP-OST:v1`), MIME-Typ `application/hl7-v3`, Ordner `other` |

## Schritte und Ergebnisse

| Nr. | Schritt | Ergebnis |
|---|---|---|
| 1 | Beispiel per REST hochladen | bestanden |
| 2 | Anzeige eines vorhandenen Dokuments | bestanden |
| 3 | Anlegen: vorbelegtes Formular | bestanden |
| 4 | Anlegen: Pflichtfeldprüfung („Angaben unvollständig") | bestanden |
| 5 | Anlegen: Felder ausfüllen und „In ePA hochladen" | bestanden |
| 6 | Neues Dokument in der Liste finden und anzeigen | bestanden |
| 7 | Konsole | bestanden (nur bekannte, nicht modulbezogene Fehler) |

### 1. Beispiel per REST hochladen

Das Beispiel `examples/dmp-ost-ee-full.xml` (KBV-Erstdokumentation `278012389_123_20260720.EEOST`, alle Abschnitte)
wurde mit einem angehängten Zeitstempel-Kommentar eindeutig gemacht und über
`POST /xds-document/upload?kvnr=X110624006&ig=dmp_ost_V_1` (`Content-Type: application/hl7-v3`) hochgeladen.
Antwort der ePA: `ResponseStatusType:Success`. Das Dokument
(`2.2513079543627487377368.5913006169053088023.xml`, Ordner `other`) stand danach an erster Stelle der Dokumentliste.

![Dokumentliste](doc/e2e/00-patient-dokumente.png)

**Ergebnis: bestanden**

### 2. Anzeige (View)

Dokument in der Dokumentliste angeklickt. Die Object Page `DmpOstObjectPage` wird angezeigt:

- Titel „Erstmalige Dokumentation Osteoporose", Status „Erstdokumentation"
- Kopf: Erika Musterfrau-Test · 23.11.1987 · X110485291, Dokumentationsdatum 15.10.2026, DMP-Fallnummer 123,
  Ärztin Dr. med. Anette Müller, Kostenträger AOK Rheinland
- Osteoporose-Kennzahlen: Osteoporosebedingte Fraktur „Ja (Beckenfraktur; Radiusfraktur)", Stürze 12 (ohne
  `{Anzahl}`), Medikation Denosumab, Dauer „Aktuell andauernd, Fortführung über drei Jahre hinaus",
  Dokumentationsintervall quartalsweise
- Abschnitte: Dokumentation (sechs Unterabschnitte: Administrative Daten, Anamnese- und Befunddaten, Sonstige
  Befunde und nichtmedikamentöse Behandlung, Medikamentöse Behandlung, Schulungen, Behandlungsplanung),
  Patientin / Patient (inkl. Versicherung, DMP-Kennzeichnung 11), Ärztin / Arzt (LANR, BSNR, Anschrift, Telefon),
  Quelldokument (XML)
- Werte plausibel (z. B. Körpergröße 1,80 m, Blutdruck 130/80 mmHg, Mehrfachangaben untereinander); kein Fehler-
  oder Rohquelltext-Fallback.

![Anzeige Kopf und Dokumentation](doc/e2e/01-view.png)

![Anzeige Dokumentation](doc/e2e/02-view-dokumentation.png)

![Anzeige Patientin, Versicherung, Ärztin](doc/e2e/03-view-patientin.png)

Ganzseitige Aufnahme: [01-view-ganz.png](doc/e2e/01-view-ganz.png)

**Ergebnis: bestanden**

### 3. Anlegen: vorbelegtes Formular

„Neues Dokument" → „eDMP Osteoporose dokumentieren". Titel „Neue eDMP-Dokumentation Osteoporose", Hinweis zur
DMP-Datenstelle. Vorbelegt:

- Dokumentationsart „Erstmalige Dokumentation Osteoporose" (Auswahl EE/EV), Dokumentationsdatum 10.12.2026
- Patient: Lukas Dåmmer-Ørsted, 16.05.1985, männlich, Lüneburger Str. 1, 18057 Rostock; Kostenträger Test GKV-SV,
  IK 109500969, Versichertennummer X110624006, Versichertenart 5, Besondere Personengruppe 00, WOP 78
- Ärztin aus dem eHBA: Tanja Dåvid; Praxisanschrift aus der SMC-B: Stellinger Steindamm 11, 22527 Hamburg
- Rumpf mit allen OST-Parametern; Stürze-Eingabe ohne Einheitentext `{Anzahl}` (wie in SPEC.md 4 beschrieben)

LANR, BSNR und Telefon (Zusatzdaten je Karte, im Browser gespeichert) waren in diesem frischen Browserprofil leer
und mussten eingegeben werden (so in SPEC.md vorgesehen).

![Vorbelegtes Formular](doc/e2e/05-create-vorbelegt.png)

![Vorbelegt: Patientin / Patient](doc/e2e/06-create-vorbelegt-patient.png)

![Vorbelegt: Ärztin / Arzt](doc/e2e/07-create-vorbelegt-arzt.png)

**Ergebnis: bestanden**

### 4. Pflichtfeldprüfung

„In ePA hochladen" ohne Ausfüllen gedrückt: Dialog „Angaben unvollständig – Bitte füllen Sie die markierten
Pflichtfelder aus." 19 Felder rot markiert (DMP-Fallnummer, LANR, BSNR, Telefon und alle Pflichtparameter des
Rumpfes; Lokalisation der Fraktur, Sturzrisiko ab 70, Sturzprophylaxe und Informationsangebote korrekt nicht
markiert). Kein Upload.

![Angaben unvollständig](doc/e2e/08-validierung-angaben-unvollstaendig.png)

**Ergebnis: bestanden**

### 5. Ausfüllen und Hochladen

Eingegebene Testdaten: DMP-Fallnummer E2E0739; LANR 838382202, BSNR 031234567, Telefon 040 12345678;
Einschreibung wegen Osteoporose; Körpergröße 1,82 m; Körpergewicht 86 kg; Blutdruck 135/85 mmHg; Raucher Nein;
Begleiterkrankungen Arterielle Hypertonie; Fraktur in den letzten 12 Monaten Ja, Lokalisation Radiusfraktur;
Stürze in den letzten 6 Monaten 2; Sturzprophylaxemaßnahme empfohlen Ja; Regelmäßiges körperliches Training Ja;
Medikation Bisphosphonate, Dauer „Aktuell andauernd, seit weniger als drei Jahren"; Schulung vor Einschreibung
Nein, Schulung empfohlen Ja; Informationsangebot Körperliches Training; Dokumentationsintervall jedes zweite Quartal.

![Ausgefüllt: Dokument](doc/e2e/09-create-ausgefuellt-dokument.png)

![Ausgefüllt: Dokumentation](doc/e2e/10-create-ausgefuellt-dokumentation.png)

![Ausgefüllt: Ärztin / Arzt](doc/e2e/11-create-ausgefuellt-arzt.png)

Ganzseitige Aufnahme: [09-create-ausgefuellt-ganz.png](doc/e2e/09-create-ausgefuellt-ganz.png)

„In ePA hochladen": Meldung „Datei erfolgreich hochgeladen: dmp-ost_2026-12-10T23-40-10-516Z.xml" und
„Dokument wurde in die ePA hochgeladen." Antwort der ePA im Serverlog: `ResponseStatusType:Success`
(IG-Schema `ig-dmp_ost_V_1.json`). Danach zeigt die Seite das hochgeladene Dokument im Anzeige-Modus.

![Upload-Ergebnis](doc/e2e/12-upload-ergebnis.png)

![Anzeige nach dem Upload](doc/e2e/13-nach-upload-anzeige.png)

**Ergebnis: bestanden**

### 6. Neues Dokument in der Liste öffnen

Nach erneutem Öffnen der Patientin/des Patienten stand das Dokument
(`2.2512119474036614558711.6321612879879032355.xml`, Ordner `other`) an Position 4 der Liste. Geöffnet zeigt es
alle eingegebenen Werte: Kopf mit Lukas Dåmmer-Ørsted · 16.05.1985 · X110624006, Dokumentationsdatum 10.12.2026,
DMP-Fallnummer E2E0739, Ärztin Tanja Dåvid, Kostenträger Test GKV-SV; Kennzahlen Fraktur „Ja (Radiusfraktur)",
Stürze 2, Medikation Bisphosphonate, Dokumentationsintervall „Jedes zweite Quartal"; alle sechs Abschnitte mit den
eingegebenen Angaben; Patientin/Patient und Ärztin/Arzt korrekt.

![Dokumentliste mit neuem Dokument](doc/e2e/14-liste-neues-dokument.png)

![Neues Dokument](doc/e2e/15-neues-dokument-anzeige.png)

![Neues Dokument: Patientin / Patient](doc/e2e/16-neues-dokument-patient.png)

**Ergebnis: bestanden**

### 7. Konsole

Keine modulbezogenen Fehler. Beobachtet wurden nur die bekannten, nicht modulbezogenen Meldungen:
`500` für `medunited/care/i18n/i18n_de_DE.properties`, `400` für `/fhir/MedicationRequest`, vereinzelt
`429 Too Many Requests` für `/fhir/MedicationRequest` (Last durch parallel laufende Tests anderer Module, ohne
Auswirkung auf die Anzeige). Die Meldung „Failed to read the 'localStorage' property" stammt vom Testskript
(Navigation über `about:blank`), nicht von der Anwendung.

**Ergebnis: bestanden**

## Beobachtungen (keine Fehler)

- Körpergewicht wird dreistellig angezeigt („080 kg" im KBV-Beispiel, „086 kg" im erzeugten Dokument). Das
  entspricht dem KBV-Format (dreistelliger Wert, SPEC.md 5 „Körpergewicht 0–500 kg dreistellig"); die Anzeige gibt
  den Wert unverändert wieder. Kosmetisch könnte die Anzeige führende Nullen weglassen.

## Bekannte Einschränkungen (laut SPEC.md)

- Keine Prüfung mit dem KBV-Prüfmodul; nur XSD-Validierung.
- Bedingte Plausibilitätsregeln (Alter ≥ 70, Lokalisation nur bei Fraktur „Ja", Sturzprophylaxe abhängig von
  Stürzen/Sturzrisiko, „Ja" beim Training exklusiv) sind nicht umgesetzt.
- Software-Kennung mit Platzhalter-Prüfnummer `X/109/0001/00/000` (keine KBV-Zertifizierung, nur für die ePA).
- Erzeugte Dokumente sind UTF-8 (KBV fordert ISO-8859-15 für die Datenstelle); keine Übermittlung an die
  DMP-Datenstelle.
- Versichertenart, Besondere Personengruppe, WOP und DMP-Kennzeichnung kommen noch nicht vollständig aus dem
  Host-Kontext.
- Dateiname nicht nach KBV-Schema (`BSNR_Fallnummer_JJJJMMTT.EEOST`), sondern `dmp-ost_<Zeitstempel>.xml`.
- Keine qualifizierte elektronische Signatur.
- Die Verlaufsdokumentation (EV) wurde in diesem Lauf nicht im Browser angelegt (nur die Erstdokumentation).
