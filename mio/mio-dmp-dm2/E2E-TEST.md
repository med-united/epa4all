# E2E-Test eDMP Diabetes mellitus Typ 2 (`mio-dmp-dm2`)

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
| IG | `dmp_dm2_V_6` (`urn:gematik:ig:DMP-DM2:v6`), MIME-Typ `application/hl7-v3`, Ordner `other` |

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

Das Beispiel `examples/dmp-dm2-ee-full.xml` (KBV-Erstdokumentation, alle Abschnitte) wurde mit einem angehängten
Zeitstempel-Kommentar eindeutig gemacht und über `POST /xds-document/upload?kvnr=X110624006&ig=dmp_dm2_V_6`
(`Content-Type: application/hl7-v3`) hochgeladen. Antwort der ePA: `ResponseStatusType:Success`.
Das Dokument erschien nach dem nächsten Öffnen der Patientin/des Patienten im Ordner `other` der Dokumentliste.

![Dokumentliste](doc/e2e/00-patient-dokumente.png)

**Ergebnis: bestanden**

### 2. Anzeige (View)

Dokument in der Dokumentliste angeklickt. Die Object Page `DmpDm2ObjectPage` wird angezeigt:

- Titel „Erstmalige Dokumentation Diabetes Typ 2", Status „Erstdokumentation"
- Kopf: Erika Musterfrau-Test · 23.11.1987 · X110485291, Dokumentationsdatum 12.10.2026, DMP-Fallnummer 123456,
  Ärztin Dr. med. Anette Müller, Kostenträger AOK Rheinland
- Kennzahlen: HbA1c 12,3 %, Blutdruck 130/80 mmHg, HbA1c-Zielwert „Zielwert noch nicht erreicht",
  Dokumentationsintervall „Quartalsweise"
- Abschnitte: Dokumentation (sechs Unterabschnitte: Administrative Daten, Anamnese- und Befunddaten, Relevante
  Ereignisse, Medikamente, Schulung, Behandlungsplanung), Patientin / Patient, Ärztin / Arzt, Quelldokument (XML)
- Werte plausibel (z. B. Körpergröße 1,80 m, eGFR 12 ml/min/1,73m2KOF, Mehrfachangaben untereinander); kein
  Fehler- oder Rohquelltext-Fallback.

![Anzeige Kopf und Dokumentation](doc/e2e/01-view.png)

![Anzeige Dokumentation](doc/e2e/02-view-dokumentation.png)

![Anzeige Patientin, Versicherung, Ärztin](doc/e2e/03-view-patientin.png)

Ganzseitige Aufnahme: [01-view-ganz.png](doc/e2e/01-view-ganz.png)

**Ergebnis: bestanden**

### 3. Anlegen: vorbelegtes Formular

„Neues Dokument" → „eDMP Diabetes mellitus Typ 2 dokumentieren". Titel „Neue eDMP-Dokumentation Diabetes mellitus
Typ 2", Hinweis zur DMP-Datenstelle. Vorbelegt:

- Dokumentationsart „Erstmalige Dokumentation Diabetes Typ 2", Dokumentationsdatum 10.12.2026
- Patient: Lukas Dåmmer-Ørsted, 16.05.1985, männlich, Lüneburger Str. 1, 18057 Rostock; Kostenträger Test GKV-SV,
  IK 109500969, Versichertennummer X110624006, Versichertenart 5, Besondere Personengruppe 00, WOP 78
- Ärztin aus dem eHBA: Tanja Dåvid; Praxisanschrift aus der SMC-B: Stellinger Steindamm 11, 22527 Hamburg
- Wertebereiche als Platzhalter (z. B. Körpergröße 0,00–2,50 m, Körpergewicht 0–500 kg)

LANR, BSNR und Telefon (Zusatzdaten je Karte, im Browser gespeichert) waren in diesem frischen Browserprofil leer
und mussten eingegeben werden (so in SPEC.md 5.2 vorgesehen).

![Vorbelegtes Formular](doc/e2e/05-create-vorbelegt.png)

![Vorbelegt: Patientin / Patient](doc/e2e/06-create-vorbelegt-patient.png)

![Vorbelegt: Ärztin / Arzt](doc/e2e/07-create-vorbelegt-arzt.png)

**Ergebnis: bestanden**

### 4. Pflichtfeldprüfung

„In ePA hochladen" ohne Ausfüllen gedrückt: Dialog „Angaben unvollständig – Bitte füllen Sie die markierten
Pflichtfelder aus." 24 Felder rot markiert (DMP-Fallnummer, LANR, BSNR, Telefon und alle Pflichtparameter des
Rumpfes). Kein Upload.

![Angaben unvollständig](doc/e2e/08-validierung-angaben-unvollstaendig.png)

**Ergebnis: bestanden**

### 5. Ausfüllen und Hochladen

Eingegebene Testdaten: DMP-Fallnummer E2E8794; LANR 838382202, BSNR 031234567, Telefon 040 12345678;
Einschreibung wegen Diabetes mellitus Typ 2; Körpergröße 1,82 m; Körpergewicht 86 kg; Blutdruck 135/85 mmHg;
Raucher Nein; Begleiterkrankungen Arterielle Hypertonie; HbA1c 7,2 %; eGFR 78; Puls- und Sensibilitätsstatus
unauffällig; weiteres Ulkusrisiko nein, Ulkus nein, (Wund)Infektion nein; Fußinspektion jährlich; Relevante
Ereignisse „Keine der genannten Ereignisse"; Insulin Nein, Metformin Ja, Sonstige Nein, SGLT2-Inhibitor Nein,
GLP-1-Rezeptoragonist Nein, Thrombozytenaggregationshemmer Nein; Schulung empfohlen Diabetes-Schulung, vor
Einschreibung Keine; Informationsangebot Ernährungsberatung; Dokumentationsintervall quartalsweise; HbA1c-Zielwert
noch nicht erreicht; Behandlung in Fußeinrichtung Nein.

![Ausgefüllt: Dokument](doc/e2e/09-create-ausgefuellt-dokument.png)

![Ausgefüllt: Dokumentation](doc/e2e/10-create-ausgefuellt-dokumentation.png)

![Ausgefüllt: Ärztin / Arzt](doc/e2e/11-create-ausgefuellt-arzt.png)

Ganzseitige Aufnahme: [09-create-ausgefuellt-ganz.png](doc/e2e/09-create-ausgefuellt-ganz.png)

„In ePA hochladen": Meldung „Datei erfolgreich hochgeladen: dmp-dm2_2026-12-10T23-32-20-615Z.xml" und
„Dokument wurde in die ePA hochgeladen." Antwort der ePA im Serverlog: `ResponseStatusType:Success`. Danach zeigt
die Seite das hochgeladene Dokument (Anzeige-Modus mit XML: `EDMP_DIABETES2_EE`, BSNR als `RT` von Dokument-ID,
`set_id` und Fallnummer, Telefon als `tel:`-URL).

![Upload-Ergebnis](doc/e2e/12-upload-ergebnis.png)

![Anzeige nach dem Upload](doc/e2e/13-nach-upload-anzeige.png)

**Ergebnis: bestanden**

### 6. Neues Dokument in der Liste öffnen

Nach erneutem Öffnen der Patientin/des Patienten stand das Dokument
(`2.2511537651547718331243.1388242798968916313.xml`, Ordner `other`) an Position 4 der Liste. Geöffnet zeigt es
alle eingegebenen Werte: Kopf mit Lukas Dåmmer-Ørsted · 16.05.1985 · X110624006, Dokumentationsdatum 10.12.2026,
DMP-Fallnummer E2E8794, Ärztin Tanja Dåvid, Kostenträger Test GKV-SV, HbA1c 7,2 %, Blutdruck 135/85 mmHg; alle sechs
Abschnitte mit den eingegebenen Angaben; Patientin/Patient und Ärztin/Arzt korrekt.

![Dokumentliste mit neuem Dokument](doc/e2e/14-liste-neues-dokument.png)

![Neues Dokument](doc/e2e/15-neues-dokument-anzeige.png)

![Neues Dokument: Patientin / Patient](doc/e2e/16-neues-dokument-patient.png)

**Ergebnis: bestanden**

### 7. Konsole

Keine modulbezogenen Fehler. Beobachtet wurden nur die bekannten, nicht modulbezogenen Meldungen:
`500` für `medunited/care/i18n/i18n_de_DE.properties`, `400` für `/fhir/MedicationRequest`. Im ersten Anzeige-Lauf
trat einmal ein `429 Too Many Requests` auf (vermutlich Last durch parallel laufende Tests anderer Module, ohne
Auswirkung auf die Anzeige). Die Meldung „Failed to read the 'localStorage' property" stammt vom Testskript
(Navigation über `about:blank`), nicht von der Anwendung.

## Hinweise und bekannte Einschränkungen (SPEC.md, Kapitel 9)

- Ein neu hochgeladenes Dokument erscheint in der Dokumentliste erst nach erneutem Öffnen der Patientin/des
  Patienten (Abgleich des lokalen WebDAV-Caches mit der ePA).
- eDMP-Dokumente liegen in der ePA im Ordner `other` und haben in der Liste nur die generierte Dokument-ID als Namen;
  der Dateiname nach KBV (`BSNR_Fallnummer_JJJJMMTT.EED2`) wird nicht an `submit` übergeben.
- Körpergewicht wird KBV-konform dreistellig gespeichert und angezeigt („086 kg").
- LANR, BSNR und Telefon sind nicht auf eHBA/SMC-B gespeichert; sie werden einmal je Karte eingegeben und im
  Browser gespeichert.
- Keine Prüfung mit dem KBV-Prüfmodul, nur XSD-Validierung; Software-Kennung mit Platzhalter-Prüfnummer; erzeugte
  Dokumente in UTF-8 statt ISO-8859-15; ungeeignet für die DMP-Datenstelle, nur für die ePA.
- Bedingte Plausibilitätsregeln (Alter, Abhängigkeiten, „Keine"-Ausschlüsse) sind nicht umgesetzt.
- Versichertenart, Besondere Personengruppe und WOP kommen nur teilweise aus dem Host-Kontext (Standardwerte).
- Keine qualifizierte elektronische Signatur.
