# E2E-Test mio-dmp-cr (eDMP Chronischer Rückenschmerz)

- **Datum:** 10.12.2026
- **Testlauf:** 1
- **Ergebnis:** bestanden (Anzeige und Anlegen inkl. Upload in die ePA)

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090`, Frontend `http://localhost:8090/frontend/index.html` |
| Profil / Konnektor | `REF`, echter Konnektor, ePA-Referenzumgebung (`epa-as-1.ref.epa4all.de`) |
| Testpatient | Lukas Dåmmer-Ørsted, KVNR X110624006, geb. 16.05.1985 |
| Karten | eHBA (Ärztin Tanja Dåvid) und Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` |
| Browser | Google Chrome headless (playwright-core), 1600 × 1000, Locale de-DE |
| Modul | `medunited.mio.dmpcr`, IG `dmp_cr_V_1`, MIME-Type `application/hl7-v3`, ePA-Ordner `other`, `canCreate: true` |

Der Test wurde mit einem Skript durchgeführt, das die Oberfläche wie eine Nutzerin bedient (Klicks, Auswahl,
Eingaben über die UI5-Controls). Das Skript liegt außerhalb des Repositorys im Scratchpad.

## Schritt 1: Anzeige eines vorhandenen Dokuments

Vorbereitung: Das KBV-Beispiel `dmp-cr-ee-full.xml` (mit Zeitstempel-Kommentar, damit es nicht byte-gleich ist) wurde per
REST (`/xds-document/upload?ig=dmp_cr_V_1`) in die ePA des Testpatienten geladen. Antwort der ePA:
`ResponseStatusType:Success`. Das Dokument wird lokal unter `other/2.2510242406959597754056.6508148704288263084.xml`
abgelegt, sobald „Dokumente runter laden" gelaufen ist (`xds.store.uploaded.files=false` im Profil REF).

1. Patient X110624006 öffnen, Dokumentliste über „Mehr anzeigen" erweitern.

   ![Dokumentliste](doc/e2e/01-dokumentliste.png)

2. Dokument `2.2510242406959597754056.6508148704288263084.xml` (Ordner `other`) öffnen.
   Die Object Page der Library `medunited.mio.dmpcr` erscheint:
   Titel „Erstmalige Dokumentation Chronischer Rückenschmerz", Status „Erstdokumentation",
   Kopf mit Dokumentationsdatum 20.10.2026, DMP-Fallnummer 123, Ärztin Dr. med. Anette Müller, Kostenträger AOK Rheinland,
   Kennzahlen Schmerzstärke (CPG 3) „5 / 10", Beeinträchtigung (CPG 5) „10 / 10", Opioid-/Nicht-Opioidanalgetika,
   Dokumentationsintervall.

   ![Kopf und Dokumentation](doc/e2e/02-view-kopf.png)

3. Abschnitt „Dokumentation" mit den Unterabschnitten Administrative Daten, Anamnese- und Befunddaten, Medikamente,
   Schulung, Sonstige Behandlung, Behandlungsplanung. Die Werte entsprechen dem Beispiel (z. B. Körpergröße 1,80 m,
   Blutdruck 130/80 mmHg, CPG-Werte als „x / 10" ohne `{Punktzahl}`).

   ![Dokumentation](doc/e2e/03-view-dokumentation.png)
   ![Dokumentation, Fortsetzung](doc/e2e/04-view-dokumentation-2.png)
   ![Dokumentation, Fortsetzung](doc/e2e/05-view-dokumentation-3.png)

4. Abschnitte „Patientin / Patient" und „Dokumentierende Ärztin / dokumentierender Arzt" (LANR, BSNR, Anschrift,
   Telefon) sowie „XML" (Quelltext-Abschnitt, wie vorgesehen zusätzlich zur strukturierten Anzeige).

   ![Patientin / Patient](doc/e2e/06-view-patient.png)
   ![Ärztin / Arzt und XML](doc/e2e/07-view-arzt.png)

**Ergebnis Schritt 1: bestanden.** Keine Fehlermeldung, kein Rückfall auf die reine Quelltextanzeige.

## Schritt 2: Neues Dokument anlegen

1. „Neues Dokument" → „eDMP Chronischer Rückenschmerz dokumentieren". Die Seite „Neue eDMP-Dokumentation
   Chronischer Rückenschmerz" öffnet sich mit den Abschnitten Dokument, Dokumentation, Patientin / Patient,
   Ärztin / Arzt. Vorbelegt sind: Dokumentationsart „Erstmalige Dokumentation", Datum heute, Patient (Name,
   Geburtsdatum, Geschlecht, Anschrift), Kostenträger Test GKV-SV / IK 109500969, Versichertennummer X110624006,
   Ärztin Tanja Dåvid mit Praxisanschrift (aus eHBA / SMC-B). LANR, BSNR und Telefon sind leer (Zusatzdaten, werden
   einmal eingegeben und je Karte gespeichert).

   ![Vorbelegtes Formular](doc/e2e/10-anlegen-vorbelegt.png)
   ![Vorbelegte Ärztin](doc/e2e/11-anlegen-vorbelegt-arzt.png)

2. Validierung: „In ePA hochladen" ohne Pflichtangaben. Es erscheint der Dialog **„Angaben unvollständig – Bitte
   füllen Sie die markierten Pflichtfelder aus."**; markiert sind DMP-Fallnummer, LANR, BSNR, Telefon und alle
   Pflichtparameter des Rumpfs (16 Felder).

   ![Validierung](doc/e2e/12-validierung-angaben-unvollstaendig.png)

3. Ausfüllen (Erstdokumentation): DMP-Fallnummer `E2ECR45427583`, LANR 123456601, BSNR 123456700, Telefon 040 1234567;
   Einschreibung wegen „chronischer Rückenschmerz", Körpergröße 1,82 m, Körpergewicht 84 kg, Blutdruck 128/82 mmHg,
   Raucher Nein, Begleiterkrankungen „Arterielle Hypertonie", Opioidanalgetika Nein, Nicht-Opioidanalgetika
   „Bei Bedarf", Schulung vor Einschreibung Nein, Schulung empfohlen Ja, körperlich aktiv Ja, CPG 3 = 6, CPG 5 = 4,
   Informationsangebot „Körperliches Training", Dokumentationsintervall Quartalsweise. Der Abschnitt „Relevante
   Ereignisse" ist bei der Erstdokumentation korrekt ausgeblendet.

   ![Ausgefüllt 1](doc/e2e/13-anlegen-ausgefuellt-1.png)
   ![Ausgefüllt 2](doc/e2e/14-anlegen-ausgefuellt-2.png)
   ![Ausgefüllt 3](doc/e2e/15-anlegen-ausgefuellt-3.png)

4. „In ePA hochladen": Meldungen „Datei erfolgreich hochgeladen: dmp-cr_2026-12-10T23-31-08-949Z.xml" und
   „Dokument wurde in die ePA hochgeladen.". Die Seite wechselt in die Anzeige des hochgeladenen Dokuments.

   ![Upload-Ergebnis](doc/e2e/16-upload-ergebnis.png)
   ![Anzeige nach Upload](doc/e2e/17-nach-upload-anzeige.png)

5. „Dokumente runter laden" auf der Patientenseite; das neue Dokument
   `other/2.2510042073029945590781.11436215810785231685.xml` (enthält die DMP-Fallnummer `E2ECR45427583`) erscheint
   oben in der Dokumentliste. Es hat sechs `paragraph` (EE ohne „Relevante Ereignisse"), BSNR als `RT="BSNR"`, LANR.

   ![Dokumentliste mit neuem Dokument](doc/e2e/18-dokumentliste-neu.png)

6. Das neue Dokument öffnen: Titel „Erstmalige Dokumentation Chronischer Rückenschmerz", Lukas Dåmmer-Ørsted ·
   16.05.1985 · X110624006, DMP-Fallnummer E2ECR45427583, Ärztin Tanja Dåvid, Kostenträger Test GKV-SV,
   CPG 3 „6 / 10", CPG 5 „4 / 10", alle eingegebenen Werte werden angezeigt.

   ![Neues Dokument](doc/e2e/19-neues-dokument-anzeige.png)
   ![Neues Dokument, Dokumentation](doc/e2e/20-neues-dokument-dokumentation.png)
   ![Neues Dokument, Fortsetzung](doc/e2e/21-neues-dokument-dokumentation-2.png)

**Ergebnis Schritt 2: bestanden** (Vorbelegung, Validierung, Upload mit ePA-Antwort Success, Wiederfinden und Anzeige).

## Schritt 3: Konsole

Keine modulbezogenen Fehler. Aufgetreten sind nur die bekannten, zu ignorierenden Meldungen:
`500 GET /frontend/medunited/care/i18n/i18n_de_DE.properties`, `400/429 GET /fhir/MedicationRequest?...`.

**Ergebnis Schritt 3: bestanden.**

## Beobachtungen (keine Fehlschläge)

- **Körpergewicht mit führender Null:** Angezeigt wird „080 kg" (KBV-Beispiel) bzw. „084 kg" (im Anlege-Modus
  erzeugt). Im Dokument steht nach KBV-Format `V="084"` (dreistellig, wie im KBV-Beispiel). Die Anzeige
  (`CdaXml.formatValue` in mio-common) übernimmt die Ziffern unverändert; kosmetisch, fachlich korrekt.
- Hochgeladene Dokumente erscheinen in der Liste erst nach „Dokumente runter laden", weil im Profil REF
  `xds.store.uploaded.files=false` gilt. Das betrifft alle MIOs, nicht dieses Modul.

## Bekannte Einschränkungen (laut SPEC.md)

- Der pseudonymisierte a-Datensatz (`EDMP_CR_EE_A`/`_EV_A`) wird erkannt, aber nicht erzeugt.
- Die Übermittlung an die DMP-Datenstelle (Verschlüsselung, Begleitdatei, Prüfmodul) ist nicht Teil der Library;
  der Hinweis im Anlege-Modus weist darauf hin.
- Die Prüfnummer ist ein Platzhalter (`X/107/0001/00/000`).
- Die IG hat `folderCardinality max 1`; die ePA-Referenzumgebung hat trotzdem mehrere CR-Dokumente angenommen
  (Upload per REST und per UI jeweils Success).
- Verlaufsdokumentation (EV) wurde in diesem Lauf nicht über die Oberfläche hochgeladen (nur EE); EV ist durch die
  QUnit-Tests abgedeckt.
