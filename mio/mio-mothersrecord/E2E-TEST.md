# E2E-Test MIO Mutterpass (`mio-mothersrecord`)

**Datum:** 10.12.2026 · **Lauf:** 2 · **Gesamtergebnis: BESTANDEN**

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090`, Profil REF |
| Konnektor | echter Konnektor (REF), ePA-Referenzumgebung |
| Testpatient | KVNR X110624006 (Lukas Dåmmer-Ørsted, 16.05.1985) |
| Karten | eHBA (Tanja Dåvid), Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` |
| Browser | Google Chrome headless über playwright-core, 1600×1000, de-DE |
| Modul | `MioDescriptor`: IGs `mothersrecord_V_1_1_0` (Anlegen), `mothersrecord`; `canCreate: true`, Aktion „Vorsorgeuntersuchung erfassen“ |
| Skripte | `/tmp/claude-1001/s/880476723601/scratchpad/e2e/mio-mothersrecord/{view2,create2,after2}.js` |

## Ergebnisse je Schritt

| # | Schritt | Ergebnis |
|---|---|---|
| 0 | REST-Upload eines weiteren Mutterpass-Beispiels (Ordner `pregnancy_childbirth` existiert schon) | bestanden (ePA: `Success`) |
| 1 | Anzeige eines Mutterpass-Dokuments aus der Dokumentliste | bestanden |
| 2a | Anlege-Formular öffnen, Vorbelegung | bestanden |
| 2b | Pflichtfeldprüfung („Angaben unvollständig“) | bestanden |
| 2c | Rote Pflichtfeld-Markierung verschwindet nach dem Ausfüllen | bestanden |
| 2d | Formular ausfüllen und „In ePA hochladen“ | bestanden (ePA: `Success`) |
| 2e | Erfolgsmeldung | bestanden |
| 2f | Neues Dokument in der Liste finden, öffnen, Anzeige prüfen | bestanden |
| 3 | Konsolenfehler des Moduls | bestanden (nur bekannte i18n-500 und MedicationRequest-400/429) |

## Nachprüfung der Fehler aus Lauf 1

| Fehler aus Lauf 1 | Ergebnis Lauf 2 |
|---|---|
| Jeder weitere Mutterpass-Upload scheitert mit `XDSDuplicateFolder` (neuer Ordner mit gleichem Titel) | **behoben**: REST-Upload (`mothersrecord-v110-birth.xml` mit Zeitstempel-Kommentar, 00:02 UTC) und UI-Upload (00:05 UTC) wurden von der ePA mit `ResponseStatusType:Success` angenommen; beide Dokumente liegen im vorhandenen Ordner `pregnancy_childbirth` (jetzt 5 Dokumente). |
| UI meldet Erfolg, obwohl die ePA abgelehnt hat | Im Code behoben (`Detail.controller.js`, Fehlerdialog „Die ePA hat das Dokument … abgelehnt“); in diesem Lauf gab es keine Ablehnung, daher wurde der Dialog nicht ausgelöst. Der angezeigte Erfolg war diesmal korrekt (Task-Antwort `Success`, Dokument in der Akte). |
| Rote Pflichtfeld-Markierung bleibt stehen | **behoben**: nach Eingabe von SSW und Tagen sind keine Felder mehr im Fehlerzustand (Screenshot 03b). |

## 0. Beispiel in die Akte laden (REST)

`upload.sh X110624006 mothersrecord_V_1_1_0 application/fhir+xml mp-birth-r2.xml` (Kopie von
`mothersrecord-v110-birth.xml` mit Zeitstempel-Kommentar) → `ResponseStatusType:Success`.

## 1. Anzeige

Dokumentliste, Ordner `pregnancy_childbirth`:

![Dokumentliste](doc/e2e/00-dokumentliste.png)

Geöffnet wurde das neueste Mutterpass-Dokument (Epikrise einer Zwillingsgeburt). Die Object Page „Mutterpass“ zeigt
das Kennzeichen „MIO 1.1.0“, Kopfdaten (Gravida/Para 2/2, Ausgestellt am 02.05.2022, Verantwortlich Dr. Maria
Semmelbruch) und die Sections Anamnese und allgemeine Befunde, Abschluss-Untersuchung/Epikrise (Schwangerschaft
SSW 11+0, Geburt SSW 39+2 …), Patientin mit zwei Kindern („Kind 1 von 2“, „Kind 2 von 2“), Beteiligte Personen
(LANR, IK) und Quelldokument. Keine Fehlermeldung, keine Rohquelltext-Ersatzanzeige.

Hinweis: Direkt nach einem Upload zeigt die Dokumentliste das neue Dokument erst nach dem nächsten Abgleich der
Akte (hier nach ca. 20–60 s, ein erneutes Öffnen der Patientin genügte). Das betrifft die Liste, nicht das Modul.

![Anzeige Mutterpass](doc/e2e/01-view.png)

![Abschluss-Untersuchung/Epikrise](doc/e2e/01b-view-epikrise.png)

![Patientin und Kinder](doc/e2e/01c-view-patientin-kinder.png)

**Ergebnis: bestanden.**

## 2. Anlegen

### 2a. Formular mit Vorbelegung

Neues Dokument › „Vorsorgeuntersuchung erfassen“. Titel „Neue Vorsorgeuntersuchung“, Info-Leiste zum Mutterpass 1.1.0,
Sections Gravidogramm, Patientin, Beteiligte Personen. Vorbelegt: Datum (heute), Patientin (Name, Geburtsdatum,
Geschlecht, KVNR, Anschrift Lüneburger Str. 1, 18057 Rostock), Ärztin Tanja Dåvid (eHBA), Einrichtung mit Anschrift
(SMC-B).

![Formular vorbelegt](doc/e2e/02-create-form-prefilled.png)

**Ergebnis: bestanden.**

### 2b. Pflichtfeldprüfung

„In ePA hochladen“ ohne Schwangerschaftswoche und Tage: Dialog „Angaben unvollständig – Bitte füllen Sie die
markierten Pflichtfelder aus.“, SSW und Tage rot markiert.

![Validierung](doc/e2e/03-validation.png)

Nach Eingabe von SSW 24 und Tage 3 sind beide Markierungen sofort verschwunden:

![Markierung entfernt](doc/e2e/03b-validation-marker-cleared.png)

**Ergebnis: bestanden.**

### 2c. Ausfüllen

SSW 24+3; Fundusstand „24 cm“, Kindslage „SL“, Herztöne „+“, Kindsbewegung „+“, Ödeme „-“, Varikosis „-“,
Gewicht 68 kg, Blutdruck 120/80 mmHg, Urin „o.B.“, Eiweiß und Zucker „negativ“; Katalog B „(42) Anämie“ über das
Dropdown; Hinweistext „E2E-Test Lauf 2 …“; EFN 123456789012345 für die Ärztin.

![Formular ausgefüllt](doc/e2e/04-create-form-filled.png)

![Beteiligte Personen](doc/e2e/05-create-form-beteiligte.png)

### 2d/2e. Hochladen

„In ePA hochladen“ (00:05:05 UTC): Toast „Datei erfolgreich hochgeladen: mothersrecord_2026-12-11T00-05-05-336Z.xml“
und „Dokument wurde in die ePA hochgeladen.“; Task-Antwort der ePA `ResponseStatusType:Success`. Die Object Page
wechselt in den Lesemodus und zeigt den neuen Eintrag.

![Upload-Ergebnis](doc/e2e/06-upload-result.png)

**Ergebnis: bestanden.**

### 2f. Neues Dokument in der Akte

Das neue Dokument (36 016 Byte, Ordner `pregnancy_childbirth`) steht als neuestes in der Liste. Geöffnet zeigt es
Patient Lukas Dåmmer-Ørsted, letzte Vorsorge 10.12.2026 · SSW 24+3, Verantwortlich Tanja Dåvid, Gravidogramm mit
allen 12 Befunden (u. a. Blutdruck 120/80 mmHg, Körpergewicht 68 kg), Katalog B „(42) Anämie“, Hinweistext,
Patientin mit Anschrift und Ärztin mit EFN.

![Dokumentliste nach Upload](doc/e2e/07-dokumentliste-nach-upload.png)

![Neues Dokument](doc/e2e/08-neues-dokument-anzeige.png)

![Neues Dokument, Gravidogramm](doc/e2e/09-neues-dokument-gravidogramm.png)

**Ergebnis: bestanden.**

## 3. Konsole

Nur die bekannten, zu ignorierenden Fehler: 500 `/frontend/medunited/care/i18n/i18n_de_DE.properties`,
400 bzw. einmal 429 `/fhir/MedicationRequest…`. Keine Fehler des Moduls `medunited.mio.mothersrecord`.

## Bekannte Einschränkungen (SPEC.md, Kapitel 9)

- Anlegen nur eines Gravidogramm-Eintrags je Dokument (Mutterpass 1.1.0); Anamnese, Labor, Ultraschall, CTG und
  Epikrise können nicht angelegt werden; Mutterpass 1.0.0 wird nicht angelegt.
- Die Anschrift der Patientin kommt in dieser Umgebung aus den Versichertendaten und war vorbelegt.
- Practitioner/Organization tragen keine Telematik-ID; LANR, BSNR/IK der Einrichtung werden nicht abgefragt.
- Signierte Dokumente (`application/pkcs7-mime`) werden nicht entpackt.
- Profilvalidierung mit `validator_cli` steht aus.
- Testpatient ist männlich; der Mutterpass wird dennoch angenommen (Testdaten).
- Der Ablehnungsdialog für vom Aktensystem abgelehnte Uploads wurde in diesem Lauf nicht ausgelöst, da keine
  Ablehnung auftrat.
