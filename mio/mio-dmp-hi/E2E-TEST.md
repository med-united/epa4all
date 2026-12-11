# E2E-Test eDMP Chronische Herzinsuffizienz (`mio-dmp-hi`)

- **Datum:** 10.12.2026
- **Testlauf:** 1
- **Gesamtergebnis:** bestanden

## Testumgebung

| Punkt | Wert |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090`, Profil `REF` |
| Frontend | `http://localhost:8090/frontend/index.html` |
| Konnektor | echter Konnektor (REF), ePA-Referenzumgebung |
| Testpatient | Lukas Dåmmer-Ørsted, geb. 16.05.1985, KVNR X110624006 (Test GKV-SV, IK 109500969) |
| Karten | Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (ICCSN 80276883110000141773), eHBA (Ärztin Tanja Dåvid) |
| Browser | Google Chrome headless (playwright-core), 1600 × 1000, Locale de-DE |
| IG | `dmp_hi_V_1` (`urn:gematik:ig:DMP-HI:v1`), MIME-Typ `application/hl7-v3`, Ordner `other` |

## Schritte und Ergebnisse

| Nr. | Schritt | Ergebnis |
|---|---|---|
| 1 | Beispiel per REST hochladen | bestanden |
| 2 | Anzeige eines vorhandenen Dokuments (Verlaufsdokumentation) | bestanden |
| 3 | Anlegen: vorbelegtes Formular | bestanden |
| 4 | Anlegen: Pflichtfeldprüfung („Angaben unvollständig") | bestanden |
| 5 | Anlegen: Felder ausfüllen und „In ePA hochladen" (Erstdokumentation) | bestanden |
| 6 | Neues Dokument in der Liste finden und anzeigen | bestanden |
| 7 | Konsole | bestanden (nur bekannte, nicht modulbezogene Fehler) |

### 1. Beispiel per REST hochladen

Das Beispiel `examples/dmp-hi-ev-full.xml` (KBV-Verlaufsdokumentation, sechs Abschnitte) wurde mit einem angehängten
Zeitstempel-Kommentar eindeutig gemacht und über `POST /xds-document/upload?kvnr=X110624006&ig=dmp_hi_V_1`
(`Content-Type: application/hl7-v3`) hochgeladen. Antwort der ePA: `ResponseStatusType:Success`.
Das Dokument (`2.2510359682794244218020.17507581053650879742.xml`, Ordner `other`) erschien nach erneutem Öffnen
der Patientin/des Patienten in der Dokumentliste.

![Dokumentliste](doc/e2e/00-patient-dokumente.png)

**Ergebnis: bestanden**

### 2. Anzeige (View)

Dokument in der Dokumentliste angeklickt. Die Object Page `DmpHiObjectPage` wird angezeigt:

- Titel „Verlaufsdokumentation Chronische Herzinsuffizienz", Status „Verlaufsdokumentation"
- Kopf: Erika Musterfrau-Test · 23.11.1987 · X110485291, Dokumentationsdatum 12.06.2025, DMP-Fallnummer 0032,
  Ärztin Dr. med. Anette Müller, Kostenträger AOK Rheinland
- Kennzahlen: Symptomatik NYHA II, Blutdruck 130/80 mmHg, Körpergewicht 80 kg (ohne Nullauffüllung),
  Dokumentationsintervall „Quartalsweise", Ungeplante stationäre Behandlungen: 2
- Abschnitte: Dokumentation (sechs Unterabschnitte: Administrative Daten, Anamnese- und Befunddaten, Relevante
  Ereignisse, Medikamente, Schulung, Behandlungsplanung), Patientin / Patient, Ärztin / Arzt, Quelldokument (XML)
- Werte plausibel (z. B. Körpergröße 1,80 m, ACE-Hemmer „ARB", Zieldosen mehrfach „Nicht erreicht / Titrationsphase"
  untereinander, „Empfohlene … Schulung wahrgenommen: War aktuell nicht möglich"); kein Fehler- oder
  Rohquelltext-Fallback.

![Anzeige Kopf und Dokumentation](doc/e2e/01-view.png)

![Anzeige Dokumentation](doc/e2e/02-view-dokumentation.png)

![Anzeige Patientin, Versicherung, Ärztin](doc/e2e/03-view-patientin.png)

Ganzseitige Aufnahme: [01-view-ganz.png](doc/e2e/01-view-ganz.png)

**Ergebnis: bestanden**

### 3. Anlegen: vorbelegtes Formular

„Neues Dokument" → „eDMP Chronische Herzinsuffizienz dokumentieren". Titel „Neue eDMP-Dokumentation Chronische
Herzinsuffizienz". Vorbelegt:

- Dokumentationsart „Erstmalige Dokumentation Chronische Herzinsuffizienz" (`EDMP_HI_EE`), Dokumentationsdatum 10.12.2026
- Patient: Lukas Dåmmer-Ørsted, 16.05.1985, männlich, Lüneburger Str. 1, 18057 Rostock; Kostenträger Test GKV-SV,
  IK 109500969, Versichertennummer X110624006, Versichertenart 5, Besondere Personengruppe 00, WOP 78
- Ärztin aus dem eHBA: Tanja Dåvid; Praxisanschrift aus der SMC-B: Stellinger Steindamm 11, 22527 Hamburg
- Das EV-Feld „Ungeplante stationäre Behandlung …" und „Empfohlene … Schulung wahrgenommen" sind in der
  Erstdokumentation ausgeblendet, das EE-Feld „Bereits vor Einschreibung … teilgenommen" ist sichtbar und Pflicht.

LANR, BSNR und Telefon (Zusatzdaten je Karte, im Browser gespeichert) waren im frischen Browserprofil leer und
mussten eingegeben werden (so vorgesehen).

![Vorbelegtes Formular](doc/e2e/05-create-vorbelegt.png)

![Vorbelegt: Patientin / Patient](doc/e2e/06-create-vorbelegt-patient.png)

![Vorbelegt: Ärztin / Arzt](doc/e2e/07-create-vorbelegt-arzt.png)

**Ergebnis: bestanden**

### 4. Pflichtfeldprüfung

„In ePA hochladen" ohne Ausfüllen gedrückt: Dialog „Angaben unvollständig – Bitte füllen Sie die markierten
Pflichtfelder aus." 21 Felder rot markiert (DMP-Fallnummer, LANR, BSNR, Telefon und alle Pflichtparameter des
Rumpfes). Kein Upload.

![Angaben unvollständig](doc/e2e/08-validierung-angaben-unvollstaendig.png)

**Ergebnis: bestanden**

### 5. Ausfüllen und Hochladen

Eingegebene Testdaten (Erstdokumentation): DMP-Fallnummer E2E8504; LANR 838382202, BSNR 031234567, Telefon
040 12345678; Einschreibung wegen Chronische Herzinsuffizienz; Körpergröße 1,82 m; Körpergewicht 86 kg; Blutdruck
125/78 mmHg; Raucher Nein; Begleiterkrankungen Arterielle Hypertonie; Symptomatik NYHA II; Serum-Elektrolyte/eGFR Ja;
ACE-Hemmer Ja (Zieldosis Titrationsphase); Betablocker Ja (Zieldosis erreicht); MRA Nein; SGLT2-Inhibitor Ja;
Schulung empfohlen Ja; vor Einschreibung teilgenommen Nein; Informationsangebot Körperliches Training;
Dokumentationsintervall quartalsweise; Regelmäßiges körperliches Training Ja; Gewichtsprotokoll Ja.

![Ausgefüllt: Dokument](doc/e2e/09-create-ausgefuellt-dokument.png)

![Ausgefüllt: Dokumentation](doc/e2e/10-create-ausgefuellt-dokumentation.png)

![Ausgefüllt: Ärztin / Arzt](doc/e2e/11-create-ausgefuellt-arzt.png)

Ganzseitige Aufnahme: [09-create-ausgefuellt-ganz.png](doc/e2e/09-create-ausgefuellt-ganz.png)

„In ePA hochladen": Meldung „Datei erfolgreich hochgeladen: dmp-hi_2026-12-10T23-40-08-432Z.xml" und
„Dokument wurde in die ePA hochgeladen." Antwort der ePA im Serverlog: `ResponseStatusType:Success`. Danach zeigt
die Seite das hochgeladene Dokument (Titel „Erstmalige Dokumentation Chronische Herzinsuffizienz", Status
„Erstdokumentation"). Das erzeugte Dokument hat `document_type_cd` `EDMP_HI_EE` und – wie in SPEC.md 5 beschrieben –
fünf Abschnitte (der leere Abschnitt „Relevante Ereignisse" wurde vor dem Upload entfernt).

![Upload-Ergebnis](doc/e2e/12-upload-ergebnis.png)

![Anzeige nach dem Upload](doc/e2e/13-nach-upload-anzeige.png)

**Ergebnis: bestanden**

### 6. Neues Dokument in der Liste öffnen

Nach erneutem Öffnen der Patientin/des Patienten stand das Dokument
(`2.2512839925598828185484.7730250761404629806.xml`, Ordner `other`, 11.12.2026 00:40 Ortszeit des Browsers) an
Position 2 der Liste. Geöffnet zeigt es alle eingegebenen Werte: Kopf mit Lukas Dåmmer-Ørsted · 16.05.1985 ·
X110624006, Dokumentationsdatum 10.12.2026, DMP-Fallnummer E2E8504, Ärztin Tanja Dåvid, Kostenträger Test GKV-SV,
Symptomatik NYHA II, Blutdruck 125/78 mmHg, Körpergewicht 86 kg; fünf Abschnitte mit den eingegebenen Angaben;
Patientin/Patient und Ärztin/Arzt korrekt.

![Dokumentliste mit neuem Dokument](doc/e2e/14-liste-neues-dokument.png)

![Neues Dokument](doc/e2e/15-neues-dokument-anzeige.png)

![Neues Dokument: Patientin / Patient](doc/e2e/16-neues-dokument-patient.png)

**Ergebnis: bestanden**

### 7. Konsole

Keine modulbezogenen Fehler. Beobachtet wurden nur die bekannten, nicht modulbezogenen Meldungen:
`500` für `medunited/care/i18n/i18n_de_DE.properties`, `400` für `/fhir/MedicationRequest`. Die Meldung „Failed to
read the 'localStorage' property" stammt vom Testskript (Navigation über `about:blank`), nicht von der Anwendung.

## Hinweise und bekannte Einschränkungen (SPEC.md, Kapitel 9)

- Ein neu hochgeladenes Dokument erscheint in der Dokumentliste erst nach erneutem Öffnen der Patientin/des
  Patienten (Abgleich des lokalen WebDAV-Caches mit der ePA).
- eDMP-Dokumente liegen in der ePA im Ordner `other` und haben in der Liste nur die generierte Dokument-ID als Namen;
  der Dateiname nach KBV (`BSNR_Fallnummer_JJJJMMTT.EEHI`) wird nicht an `submit` übergeben.
- In der Tabelle wird das Körpergewicht KBV-konform dreistellig angezeigt („086 kg"), in den Kennzahlen ohne
  Nullauffüllung („86 kg").
- Im Anlege-Modus einer Erstdokumentation bleibt der leere Unterabschnitt „Relevante Ereignisse" sichtbar
  (gemeinsames Fragment `EdmpDocumentSections`); beim Upload wird der Abschnitt korrekt entfernt.
- Nur die Erstdokumentation wurde im Browser angelegt; die Verlaufsdokumentation wurde über das hochgeladene
  KBV-Beispiel in der Anzeige geprüft.
- LANR, BSNR und Telefon sind nicht auf eHBA/SMC-B gespeichert; sie werden einmal je Karte eingegeben und im
  Browser gespeichert.
- Keine Prüfung mit dem KBV-Prüfmodul, nur XSD-Validierung; Software-Kennung mit Platzhalter-Prüfnummer
  `X/106/0001/00/000`; erzeugte Dokumente in UTF-8 statt ISO-8859-15; ungeeignet für die DMP-Datenstelle, nur für
  die ePA.
- Bedingte Plausibilitätsregeln (Zieldosis nur bei „Ja"/„ARB", Ausschlüsse, Training abhängig von NYHA, Alters-
  und Blutdruckregeln) sind nicht umgesetzt.
- Versichertenart, Besondere Personengruppe und WOP kommen nur teilweise aus dem Host-Kontext (Standardwerte).
- Keine qualifizierte elektronische Signatur.
