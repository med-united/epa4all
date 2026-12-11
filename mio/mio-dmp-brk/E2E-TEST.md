# E2E-Test eDMP Brustkrebs (`mio-dmp-brk`)

- **Datum:** 10.12.2026
- **Testlauf:** 1
- **Ergebnis:** bestanden

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, http://localhost:8090 (Profil REF), Frontend `http://localhost:8090/frontend/index.html` |
| Konnektor | echter Konnektor der Referenzumgebung (REF), ePA-Referenzumgebung |
| Testpatient | KVNR X110624006, Lukas Dåmmer-Ørsted, 16.05.1985 |
| Karten | eHBA (Ärztin Tanja Dåvid, vorbelegt), Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` |
| Browser | Google Chrome headless (playwright-core), 1600 × 1000, Locale de-DE |
| IG | `dmp_brk_V_4` (`urn:gematik:ig:DMP-BRK:v4`, MIME `application/hl7-v3`) |

## Schritte und Ergebnisse

### 1. Anzeige eines vorhandenen Dokuments – bestanden

Für die Anzeige wurde das Beispiel `dmp-brk-ee-full.xml` (KBV-Beispiel Erstdokumentation, mit Zeitstempel-Kommentar
eindeutig gemacht) per REST (`/xds-document/upload?ig=dmp_brk_V_4`) in die ePA hochgeladen. Antwort der ePA:
`ResponseStatusType:Success`. Das Dokument erscheint in der Dokumentliste im Ordner `other` und wurde per Klick geöffnet.

![Dokumentliste](doc/e2e/01-patient-dokumentliste.png)

Die Object Page „Erst-Dokumentation Brustkrebs" wird gerendert: Status „Erstdokumentation", Kopf mit Patientin,
Geburtsdatum, Versichertennummer, Dokumentationsdatum 12.10.2024, DMP-Fallnummer, Ärztin, Kostenträger und den
Brustkrebs-Kennzahlen (Einschreibung: Kontralateraler Brustkrebs: 02.02.2023, TNM: pTX N3 M0, adjuvante endokrine
Therapie: Aromataseinhibitoren, Dokumentationsintervall). Abschnitte: Dokumentation (alle Abschnitte des Beispiels als
Tabellen Parameter | Angabe), Patientin / Patient, Ärztin / Arzt, Quelldokument. Kein Fehler- oder Rohquelltext-Fallback.

![Ansicht Erstdokumentation](doc/e2e/02-ansicht-erstdokumentation.png)

[Ganzseitig](doc/e2e/03-ansicht-erstdokumentation-ganzseitig.png)

### 2. Anlegen einer neuen Dokumentation – bestanden

„Neues Dokument" → „eDMP Brustkrebs dokumentieren". Die Seite „Neue eDMP-Dokumentation Brustkrebs" öffnet mit den
Abschnitten Dokument, Dokumentation, Patientin / Patient, Ärztin / Arzt. Vorbelegt: Dokumentationsart
Erst-Dokumentation, Dokumentationsdatum heute, Patientendaten (Name, Geburtsdatum, Geschlecht, Anschrift,
Kostenträger Test GKV-SV, IK 109500969, Versichertennummer, Versichertenart, WOP) und die Ärztin aus dem eHBA
(Tanja Dåvid) mit Praxisanschrift (Stellinger Steindamm 11, 22527 Hamburg).

![Anlegen vorbelegt](doc/e2e/04-anlegen-vorbelegt.png)

[Ganzseitig](doc/e2e/05-anlegen-vorbelegt-ganzseitig.png)

**Validierung:** „In ePA hochladen" ohne Pflichtangaben zeigt den Dialog „Angaben unvollständig – Bitte füllen Sie die
markierten Pflichtfelder aus." Markiert wurden DMP-Fallnummer, Symptomatisches Lymphödem, Training,
kardiotoxische Tumortherapie, Körpergröße, Körpergewicht, Dokumentationsintervall sowie LANR, BSNR und Telefon der Ärztin.
– bestanden

![Validierung](doc/e2e/06-validierung-angaben-unvollstaendig.png)

**Befüllen** (Testdaten): DMP-Fallnummer `E2E…`, Primärtumor histologisch gesichert 02.11.2026, Operative Therapie BET +
Sentinel-Lymphknoten-Biopsie, TNM (p) T1 N0 M0, Hormonrezeptorstatus positiv, adjuvante endokrine Therapie Tamoxifen,
Nebenwirkungen Nein, Fortführung „Aktuell andauernd, seit weniger als 5 Jahren", Lymphödem Nein, Training Ja,
kardiotoxische Therapie Nein, Körpergröße 1,68 m, Körpergewicht 64 kg, Dokumentationsintervall Jährlich,
LANR 123456701, BSNR 123456700, Telefon 040 1234567.

![Befunde befüllt](doc/e2e/07-anlegen-befuellt-befunde.png)

![Sonstige Befunde befüllt](doc/e2e/08-anlegen-befuellt-sonstige-befunde.png)

[Ganzseitig](doc/e2e/09-anlegen-befuellt-ganzseitig.png)

**Hochladen:** „In ePA hochladen" → Meldungen „Dokument wurde in die ePA hochgeladen." und „Datei erfolgreich
hochgeladen: dmp-brk_2026-12-10T23-32-56-179Z.xml"; Task-Status der ePA `ResponseStatusType:Success` (ca. 5 s).
Danach zeigt die Seite das hochgeladene Dokument (Kopf eingeklappt). – bestanden

![Ergebnis Upload](doc/e2e/10-hochladen-ergebnis.png)

![Nach dem Upload](doc/e2e/11-nach-upload-anzeige.png)

**Wiederfinden und Öffnen:** Das neue Dokument erscheint nach ca. 1,5 min (Synchronisation der Dokumentliste) im
Ordner `other`, wurde über die DMP-Fallnummer identifiziert und geöffnet. Anzeige korrekt: Kopf mit Lukas Dåmmer-Ørsted ·
16.05.1985 · X110624006, Dokumentationsdatum 10.12.2026, Fallnummer, Ärztin Tanja Dåvid, Kostenträger Test GKV-SV,
Kennzahlen „Einschreibung: Primärtumor: 02.11.2026", „TNM: pT1 N0 M0", „Tamoxifen", „Jährlich"; alle eingegebenen
Angaben in den Abschnitten; Normalisierung wie spezifiziert (Körpergröße `1.68` m, Körpergewicht `064` kg); LANR, BSNR
und Telefon (`tel:040 1234567`) im Arztabschnitt. – bestanden

![Dokumentliste mit neuem Dokument](doc/e2e/12-dokumentliste-mit-neuem-dokument.png)

![Ansicht neues Dokument](doc/e2e/13-ansicht-neues-dokument.png)

[Ganzseitig](doc/e2e/14-ansicht-neues-dokument-ganzseitig.png)

### 3. Konsole – bestanden

Keine modulbezogenen Fehler. Es traten nur die bekannten, zu ignorierenden Meldungen auf
(`i18n_de_DE.properties` 500, `/fhir/MedicationRequest` 400) sowie einmal ein „429 Too Many Requests" ohne
zuordenbare URL, vermutlich durch die vielen WebDAV-Abrufe des Testskripts (das Skript liest alle XML-Dokumente der
Liste, um das DMP-Dokument zu finden), nicht durch das Modul.

## Beobachtungen (keine Fehler des Moduls)

- LANR, BSNR und Telefon der Ärztin waren nicht vorbelegt (leere Pflichtfelder) und mussten eingegeben werden; mit den
  verwendeten Testkarten liefern eHBA/SMC-B diese Zusatzdaten offenbar nicht.
- eDMP-Dokumente landen in der Dokumentliste im Ordner `other` und tragen generierte Namen; sie sind nur über den Inhalt
  zu erkennen.
- Das per REST hochgeladene Anzeige-Beispiel enthält die fiktive Versicherte des KBV-Beispiels (Erika Musterfrau-Test,
  X110485291), liegt aber in der Akte des Testpatienten – nur Testdaten für die Anzeige.

## Bekannte Einschränkungen (SPEC.md, Offene Punkte)

- Keine Prüfung mit dem KBV-Prüfmodul (XPM), nur XSD-Validierung; keine KBV-Zertifizierung (Software-Kennung
  `X/101/0001/00/000`); keine Übermittlung an die DMP-Datenstelle.
- Bedingte Plausibilitätsregeln nicht umgesetzt; Datumsangaben im Anlege-Modus nur als vollständiges Datum.
- Geschlecht wird aus dem Kontext übernommen (hier „M"), obwohl die Plausibilitätsrichtlinie nur „w" zulässt; die ePA
  hat das Dokument angenommen.
- Kodierung UTF-8 statt ISO-8859-15, Dateiname nicht nach KBV (`dmp-brk_….xml` statt `.EBK`), keine QES.
- Folgedokumentation (EF) wurde in diesem Lauf nicht über die Oberfläche angelegt (nur Erstdokumentation).
