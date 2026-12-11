# E2E-Test eDMP Rheumatoide Arthritis (`mio-dmp-rheuma`)

- **Datum:** 10.12.2026
- **Testlauf:** 1
- **Ergebnis:** bestanden (alle Schritte erfolgreich; nur bekannte, in `SPEC.md` dokumentierte Einschränkungen und kleine kosmetische Beobachtungen)

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090`, Frontend `http://localhost:8090/frontend/index.html` |
| Profil | REF (echter Konnektor, ePA-Referenzumgebung `epa-as-1.ref.epa4all.de`) |
| Testpatient | Lukas Dåmmer-Ørsted, KVNR X110624006, geb. 16.05.1985 |
| Karten | Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (ICCSN 80276883110000141773), eHBA (Tanja Dåvid) |
| Browser | Google Chrome headless über playwright-core (eigene Instanz), Viewport 1600×1000, Locale de-DE |
| Modul | `medunited.mio.dmprheuma`, IG `dmp_rheuma_V_1`, MIME-Typ `application/hl7-v3`, Ordner `other` |

## Testschritte und Ergebnisse

### 1. Anzeige eines vorhandenen Dokuments – bestanden

Vorbereitung: Das Beispiel `dmp-rheuma-ev-full.xml` (Verlaufsdokumentation, mit Zeitstempel-Kommentar eindeutig gemacht)
wurde per REST (`/xds-document/upload?ig=dmp_rheuma_V_1`) hochgeladen; die ePA antwortete mit
`ResponseStatusType:Success` (Dokument `2.2513757408453770807095.4584539891614696717.xml`).

Danach in der Patientenakte unter „Dokumente“ → „Mehr anzeigen“ das Dokument geöffnet.

- Titel „Verlaufsdokumentation Rheumatoide Arthritis“, Status „Verlaufsdokumentation“.
- Kopf: Erika Musterfrau-Test · 23.11.1987 · X110485291, Dokumentationsdatum 20.10.2026, DMP-Fallnummer 123,
  Ärztin Dr. med. Anette Müller, Kostenträger AOK Rheinland; Kennzahlen DAS-28 3,8 (ohne `{Punktzahl}`),
  Blutdruck 132/78 mmHg, DMARD-Therapie Ja, Glukokortikoidtherapie „Ja, länger als 6 Monate“, Intervall quartalsweise.
- Abschnitte: Dokumentation (alle fünf Unterabschnitte mit Tabellen), Patientin / Patient, Ärztin / Arzt, Quelldokument (XML).
- Keine Fehler- oder Rohquelltext-Ersatzanzeige.

![Anzeige Kopf](doc/e2e/01-view-header.png)
![Anzeige Dokumentation](doc/e2e/02-view-dokumentation.png)
![Anzeige Dokumentation, Fortsetzung](doc/e2e/03-view-dokumentation-2.png)
![Anzeige Beteiligte](doc/e2e/04-view-beteiligte.png)

### 2. Anlegen – Vorbelegung – bestanden

„Neues Dokument“ → „eDMP Rheumatoide Arthritis dokumentieren“ öffnet „Neue eDMP-Dokumentation Rheumatoide Arthritis“.
Vorbelegt: Dokumentationsart Erstdokumentation (EE), Datum 10.12.2026, Patient (Name, Geburtsdatum, Geschlecht M,
Anschrift Lüneburger Str. 1, 18057 Rostock), Kostenträger Test GKV-SV / IK 109500969, Versichertennummer X110624006,
Versichertenart Rentner(in), Besondere Personengruppe 00, WOP 78, Ärztin Tanja Dåvid (eHBA), Praxisanschrift
Stellinger Steindamm 11, 22527 Hamburg (SMC-B). Leer: DMP-Fallnummer, LANR, BSNR, Telefon und alle Rumpfangaben.

![Vorbelegtes Formular](doc/e2e/05-create-prefilled.png)
![Vorbelegung Patient](doc/e2e/06-create-prefilled-patient.png)
![Vorbelegung Arzt](doc/e2e/07-create-prefilled-arzt.png)

### 3. Anlegen – Pflichtfeldprüfung – bestanden

„In ePA hochladen“ ohne Angaben zeigt den Dialog **„Angaben unvollständig – Bitte füllen Sie die markierten
Pflichtfelder aus.“**; 20 Felder werden rot markiert (DMP-Fallnummer, LANR, BSNR, Telefon und 16 Rumpfangaben).

![Validierung](doc/e2e/08-create-validierung.png)

### 4. Anlegen – EE/EV-Umschaltung – bestanden

Beim Wechsel auf „Verlaufsdokumentation“ verschwindet „Bereits vor Einschreibung in das DMP an einer
Rheuma-Schulung teilgenommen“ und „Rheuma-Schulung wahrgenommen“ erscheint; zurück auf EE umgekehrt.

### 5. Anlegen – DAS-28-Bereich – bestanden

Mit DAS-28 = 12,5 und sonst vollständigen Angaben bricht „In ePA hochladen“ mit „Angaben unvollständig –
Anamnese- und Befunddaten: „Aktuelle Krankheitsaktivität - DAS-28-Wert“ muss zwischen 0,0 und 9,9 {Punktzahl}
liegen.“ ab; nichts wird hochgeladen.

![DAS-28 außerhalb des Bereichs (Eingabe)](doc/e2e/09-create-das28-bereich.png)
![DAS-28 außerhalb des Bereichs (Meldung)](doc/e2e/21-create-das28-ausserhalb-bereich.png)

### 6. Anlegen – Ausfüllen und Hochladen – bestanden

Testdaten: DMP-Fallnummer E2E351344, LANR 123456601, BSNR 031234567, Telefon 040 1234567; Einschreibung wegen
rheumatoide Arthritis, 1,78 m, 76 kg, 128/82 mmHg, Raucher Nein, Begleiterkrankung Arterielle Hypertonie,
DAS-28 3,2, Erkrankungsdauer zwei Jahre oder mehr, Osteoporoserisiko eingeschätzt Ja, Glukokortikoide Nein,
DMARD Ja, körperliche Aktivität Ja, Schulung vor Einschreibung Nein, Schulung empfohlen Ja, Informationsangebot
Körperliches Training, Intervall quartalsweise.

Ergebnis: Meldung **„Datei erfolgreich hochgeladen: dmp-rheuma_2026-12-10T23-46-26-831Z.xml“** und
**„Dokument wurde in die ePA hochgeladen.“**; die Seite zeigt danach das hochgeladene Dokument
(„Erstmalige Dokumentation Rheumatoide Arthritis“, BSNR als `RT`, Telefon als `tel:`). In der ePA:
`2.2511353750908921922464.4311312293514396280.xml`.

![Ausgefüllt 1](doc/e2e/10-create-ausgefuellt-1.png)
![Ausgefüllt 2](doc/e2e/11-create-ausgefuellt-2.png)
![Ausgefüllt 3](doc/e2e/12-create-ausgefuellt-3.png)
![Ausgefüllt Arzt](doc/e2e/13-create-ausgefuellt-arzt.png)
![Upload-Ergebnis](doc/e2e/14-upload-ergebnis.png)
![Nach dem Upload](doc/e2e/15-nach-upload.png)

### 7. Neues Dokument in der Liste öffnen – bestanden

Die Dokumentliste zeigt neue ePA-Dokumente erst nach „Dokumente runter laden“ (Abgleich mit der ePA). Danach
erschien das Dokument in der Liste (72 Dokumente) und ließ sich öffnen: Titel „Erstmalige Dokumentation
Rheumatoide Arthritis“, Lukas Dåmmer-Ørsted · 16.05.1985 · X110624006, alle eingegebenen Werte korrekt
(DAS-28 3,2, Blutdruck 128/82 mmHg, LANR/BSNR, Anschrift, DMP-Kennzeichnung 10).

![Dokumente runter laden](doc/e2e/16-dokumente-runter-laden.png)
![Neues Dokument](doc/e2e/17-neues-dokument-ansicht.png)
![Neues Dokument Dokumentation](doc/e2e/18-neues-dokument-dokumentation.png)
![Neues Dokument Dokumentation 2](doc/e2e/19-neues-dokument-dokumentation-2.png)
![Neues Dokument Beteiligte](doc/e2e/20-neues-dokument-beteiligte.png)

### 8. Konsole – bestanden

Keine modulbezogenen Konsolenfehler. Nur die bekannten, zu ignorierenden Meldungen:
`i18n_de_DE.properties` (500) und `/fhir/MedicationRequest` (400).

## Bekannte Einschränkungen (laut SPEC.md, kein Fehler)

- Die Einheit `{Punktzahl}` erscheint in der Anzeige-Tabelle („3,2 {Punktzahl}“) und in der Bereichsmeldung
  („0,0 und 9,9 {Punktzahl}“); im Anlege-Modus fehlt die Einheit neben dem DAS-28-Feld. Nur die Kopf-Kennzahl
  entfernt die Annotation (SPEC Kap. 9).
- Keine Prüfung mit dem KBV-Prüfmodul; Software-Kennung mit Platzhalter-Prüfnummer `X/110/0001/00/000`.
- `DMP_Kennzeichnung` 10 (IG) statt 02 (KBV-Beispiele).
- Plausibilitätsregel Anlage 22 Nr. 6 („Ja“ schließt weitere Angaben bei körperlicher Aktivität aus) nicht umgesetzt.
- Erzeugte Dokumente sind UTF-8 (KBV fordert ISO-8859-15 für die Datenstelle); keine QES, kein KBV-Dateiname.
- LANR, BSNR und Telefon werden nicht aus den Karten vorbelegt und müssen eingegeben werden (Zusatzdaten, SPEC Kap. 5.2).

## Beobachtungen (kosmetisch, kein Testfehler)

- Das Körpergewicht wird in der Anzeige mit führender Null angezeigt („076 kg“, „083 kg“), weil das KBV-Format
  dreistellig ist und die Anzeige den Rohwert ausgibt (vermutlich `CdaXml.formatValue` in mio-common).
- Rote Pflichtfeld-Markierungen an Kopf- und Arztfeldern (DMP-Fallnummer, LANR, BSNR, Telefon) bleiben nach dem
  Ausfüllen stehen, bis erneut „In ePA hochladen“ gedrückt wird (`MioObjectPageController._markRequired` setzt den
  Zustand nur beim Hochladen zurück); die Rumpffelder werden dagegen neu gerendert und verlieren die Markierung.
- „Dokumente runter laden“ zeigt als Meldung eine rohe JSON-Liste von Task-IDs (allgemeines Frontend, nicht dieses Modul).
