# E2E-Test eDMP Asthma bronchiale (`mio-dmp-asthma`)

Datum: 10.12.2026, Testlauf 1

Ergebnis: **bestanden** (Anzeige, Anlegen, Pflichtfeldprüfung, Hochladen in die ePA und Anzeige des neuen Dokuments).

## Umgebung

- rest-server lokal (`http://localhost:8090`, Frontend `http://localhost:8090/frontend/index.html`), Profil REF
- echter Konnektor (REF), ePA-Referenzumgebung
- Testpatient: KVNR X110624006 (Lukas Dåmmer-Ørsted, 16.05.1985)
- Karten: Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (Organisation, BSNR-Zusatzdaten), eHBA (dokumentierende
  Ärztin Tanja Dåvid)
- Browser: Google Chrome headless (playwright-core), 1600 × 1000, Sprache de-DE
- Modul: `medunited.mio.dmpasthma`, IG `dmp_asthma_V_4`, MIME-Typ `application/hl7-v3`, Anlegen möglich
  („eDMP Asthma bronchiale dokumentieren“)

## Schritte und Ergebnisse

### 1. Beispieldokument in die ePA laden (Vorbereitung) – bestanden

`dmp-asthma-ev-full.xml` (Verlaufsdokumentation) wurde mit einem Zeitstempel-Kommentar eindeutig gemacht und per REST
(`/xds-document/upload`, IG `dmp_asthma_V_4`, `application/hl7-v3`) hochgeladen. Antwort der ePA:
`ResponseStatusType:Success`. Nach „Dokumente runter laden“ liegt das Dokument im Ordner `other`
(`2.2510510941159120016984.14651973965515869681.xml`).

![Dokumentliste mit dem Beispieldokument](doc/e2e/01-document-list.png)

### 2. Anzeige (Object Page) – bestanden

Das Dokument wurde aus der Dokumentliste geöffnet. Die Object Page zeigt den Titel „Verlaufsdokumentation Asthma
bronchiale“, Status „Verlaufsdokumentation“, Patientin Erika Musterfrau-Test (23.11.1987, X110485291),
Dokumentationsdatum 01.01.2027, DMP-Fallnummer 123456, Ärztin Dr. med. Anette Müller, Kostenträger AOK Rheinland und die
Asthma-Kennzahlen: FEV1 72,5 % des Sollwertes, Symptome tagsüber „2 mal wöchentlich“, Bedarfsmedikation „Häufiger als 2
mal wöchentlich“, Selbstmanagementplan „Ja“, Dokumentationsintervall „Jedes zweite Quartal“.
Abschnitte: Dokumentation (Administrative Daten, Anamnese- und Befunddaten, Relevante Ereignisse, Medikamente,
Schulung, Behandlungsplanung), Patientin / Patient, Ärztin / Arzt, Quelldokument. Alle Werte entsprechen dem Beispiel
(Mehrfachnennungen wie „Leukotrien-Rezeptor-Antagonisten, Andere“ und zwei Therapieanpassungen werden angezeigt).
Keine Fehler- oder Quelltext-Ersatzanzeige.

![Anzeige](doc/e2e/02-view.png)

![Anzeige, Abschnitt 1](doc/e2e/02-view-section-1.png)

![Anzeige, Abschnitt 2](doc/e2e/02-view-section-2.png)

![Anzeige, Abschnitt 3](doc/e2e/02-view-section-3.png)

### 3. Neues Dokument – Vorbelegung – bestanden

„Neues Dokument“ → „eDMP Asthma bronchiale dokumentieren“ öffnet „Neue eDMP-Dokumentation Asthma bronchiale“ mit
Hinweis-Meldungsleiste (eDMP-Datensatz ersetzt nicht die Übermittlung an die Datenstelle). Vorbelegt: Dokumentationsart
„Erstmalige Dokumentation“, Dokumentationsdatum heute, Patient (Name, Geburtsdatum, Geschlecht, Anschrift,
Kostenträger Test GKV-SV, IK 109500969, Versichertennummer X110624006, WOP 78), Ärztin Tanja Dåvid mit
Praxisanschrift (Stellinger Steindamm 11, 22527 Hamburg). In der Erstdokumentation ist der Abschnitt „Relevante
Ereignisse“ ausgeblendet, „Asthma-Schulung schon vor Einschreibung“ ist sichtbar.

![Vorbelegtes Formular](doc/e2e/03-create-prefilled.png)

### 4. Pflichtfeldprüfung – bestanden

„In ePA hochladen“ ohne Angaben zeigt den Dialog „Angaben unvollständig – Bitte füllen Sie die markierten
Pflichtfelder aus.“ Rot markiert: DMP-Fallnummer, alle Pflichtparameter der Dokumentation (Einschreibung, Körpergröße,
-gewicht, Blutdruck, Raucher, Begleiterkrankungen, Asthma-Kontrolle, Medikation, Inhalationstechnik, Schulung,
Dokumentationsintervall, Selbstmanagementplan, Therapieanpassung) sowie LANR, BSNR und Telefon.

![Angaben unvollständig](doc/e2e/04-validation-incomplete.png)

![Markierte Felder](doc/e2e/05-validation-fields.png)

![Markierte Felder Ärztin/Arzt](doc/e2e/05-validation-fields-arzt.png)

### 5. Formular ausfüllen – bestanden

Testdaten: DMP-Fallnummer 424242, Versichertenart Mitglied, Einschreibung wegen Asthma bronchiale, 1,82 m, 81 kg,
125/80 mmHg, Nichtraucher, Begleiterkrankung arterielle Hypertonie, Symptome tagsüber 1 mal wöchentlich,
Bedarfsmedikation < 1 mal wöchentlich, keine Einschränkung im Alltag, keine Störung des Nachtschlafs, FEV1 85,4 % des
Sollwertes, ICS und LABA Dauermedikation, SABA bei Bedarf, systemische Glukokortikosteroide keine, sonstige Medikation
nein, Inhalationstechnik überprüft ja, Schulung empfohlen ja, vor Einschreibung wahrgenommen nein, Informationsangebot
Tabakverzicht, Dokumentationsintervall jedes zweite Quartal, Selbstmanagementplan ja, Therapieanpassung „Verbesserung
der Anwendung der Medikation“; LANR 123456601, BSNR 021234500, Telefon 040 1234567 (Zusatzdaten, im frischen Browser
leer, siehe Hinweise).

![Ausgefüllt](doc/e2e/06-create-filled.png)

![Ausgefüllt, Dokumentation](doc/e2e/06-create-filled-dokumentation.png)

![Ausgefüllt, Ärztin/Arzt](doc/e2e/06-create-filled-arzt.png)

### 6. In ePA hochladen – bestanden

„In ePA hochladen“ meldet „Datei erfolgreich hochgeladen: dmp-asthma_2026-12-10T23-35-35-372Z.xml“ und „Dokument
wurde in die ePA hochgeladen.“ Serverprotokoll: `ResponseStatusType:Success`. Danach zeigt die Object Page das
hochgeladene Dokument im Anzeigemodus („Erstmalige Dokumentation Asthma bronchiale“).

![Upload erfolgreich](doc/e2e/07-upload-result.png)

![Nach dem Upload](doc/e2e/08-after-upload.png)

### 7. Neues Dokument in der Liste öffnen – bestanden

Nach „Dokumente runter laden“ erscheint das Dokument `2.259660814772132088319.9813977308158446290.xml` im Ordner
`other` (Dokumenttyp `EDMP_ASTHMA_EE`, fünf Abschnitte ohne „Relevante Ereignisse“, `RT` = BSNR). Geöffnet zeigt es
alle eingegebenen Werte: Patient X110624006, Dokumentationsdatum 10.12.2026, DMP-Fallnummer 424242, FEV1 85,4 % des
Sollwertes (Tabelle „085,4 Prozent des Sollwertes“), Medikation, Schulung, Behandlungsplanung, Ärztin Tanja Dåvid mit
LANR 123456601, BSNR 021234500, Telefon 040 1234567.

![Dokumente runter laden](doc/e2e/09-dokumente-runter-laden.png)

![Dokumentliste](doc/e2e/10-document-list.png)

![Neues Dokument](doc/e2e/11-view.png)

![Neues Dokument, Abschnitt 1](doc/e2e/11-view-section-1.png)

![Neues Dokument, Abschnitt 2](doc/e2e/11-view-section-2.png)

![Neues Dokument, Abschnitt 3](doc/e2e/11-view-section-3.png)

### 8. Konsole – bestanden

Keine modulbezogenen Fehler. Nur die bekannten, zu ignorierenden Meldungen (`i18n_de_DE.properties` 404/500,
`/fhir/MedicationRequest` 400).

## Hinweise (keine Fehler)

- Neue Dokumente erscheinen in der Dokumentliste erst nach „Dokumente runter laden“ (lokaler Spiegel der ePA). eDMP
  Asthma landet im Ordner `other`.
- LANR, BSNR und Telefon sind Zusatzdaten (SPEC.md Kapitel 5): sie kommen nicht von den Karten, sondern werden einmal
  eingegeben und im Browser gespeichert (`AuthorStore`). In einem frischen Browser sind sie leer und Pflicht.
- Nach Auswahl in einer Mehrfachauswahl werden die Zeilen der Dokumentationstabellen neu aufgebaut
  (`CdaObjectPageController`, `refresh(true)`); für Benutzer unsichtbar, für Testskripte relevant (Control-IDs ändern
  sich).
- Objektstatus des Beispiels „Eintrag erfolgreich validiert“, des neu angelegten Dokuments „Informationseintrag“.

## Bekannte Einschränkungen (SPEC.md, Kapitel 9)

- Keine Prüfung mit dem KBV-Prüfmodul, keine KBV-Zertifizierung (Prüfnummer-Platzhalter `X/103/0001/00/000`); nur für
  die ePA geeignet.
- Ausschlussregeln der Plausibilitätsrichtlinie (z. B. „Keine“ zusammen mit „Bei Bedarf“) und altersabhängige Regeln
  sind nicht umgesetzt.
- Kodierung UTF-8 statt ISO-8859-15, kein KBV-Dateiname, keine QES.
- Versichertenart, Besondere Personengruppe, WOP liefert der Host-Kontext nicht vollständig (im Test manuell gesetzt
  bzw. vorbelegt).
- Anzeige mit führenden Nullen der KBV-Schreibweise (z. B. „081 kg“, „085,4 Prozent des Sollwertes“); nur die
  FEV1-Kennzahl im Kopf wird gekürzt.
