# E2E-Test MIO Zahnbonusheft (`mio-dentalrecord`)

**Datum:** 10.12.2026 · **Testlauf:** 1 · **Ergebnis:** bestanden

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090`, Frontend `http://localhost:8090/frontend/index.html` |
| Profil | `REF` (Referenzumgebung), echter Konnektor |
| ePA | Referenzumgebung (`epa-as-1.ref.epa4all.de`), IG `ig-dentalrecord.json`, Ordner `dental` |
| Testpatient | KVNR `X110624006`, Lukas Dåmmer-Ørsted, geb. 16.05.1985 |
| Karten | SMC-B `1-SMC-B-Testkarte-883110000141773` (Praxis Lukas Freiherr HünschNOT-VALID), eHBA aus dem Konnektor |
| Browser | Google Chrome headless (playwright-core), 1600 × 1000, Locale `de-DE` |

Testskript: `/tmp/claude-1001/s/880476723601/scratchpad/e2e/mio-dentalrecord/test.js` (Protokoll `run1.log` daneben).

## Ablauf und Ergebnisse

| # | Schritt | Ergebnis |
|---|---|---|
| 1 | Anzeige eines vorhandenen Zahnbonusheft-Dokuments | bestanden |
| 2 | Anlegen: vorbelegtes Formular | bestanden |
| 3 | Übertrag aus dem Papier-Bonusheft hinzufügen | bestanden |
| 4 | Pflichtfeldprüfung („Angaben unvollständig“) | bestanden |
| 5 | Formular ausfüllen, Art der Untersuchung über die ComboBox wählen | bestanden |
| 6 | Hochladen in die ePA („In ePA hochladen“) | bestanden |
| 7 | Neues Dokument in der Dokumentliste | bestanden |
| 8 | Neues Dokument öffnen und anzeigen | bestanden |
| 9 | Konsole | bestanden (keine modulbezogenen Fehler) |

### 1. Anzeige eines vorhandenen Dokuments

Das Beispiel `examples/dentalrecord-full.xml` (mit Kommentar als Zeitstempel, damit es nicht byte-gleich ist) wurde per REST
(`upload.sh X110624006 dentalrecord application/fhir+xml …`) hochgeladen – ePA-Antwort `ResponseStatusType:Success`.
In der Dokumentliste der Patientin wurde der `dental`-Eintrag mit diesem Inhalt geöffnet.

Geprüft: Titel „Zahnbonusheft“, Kennzeichen „Erwachsene“, Key Facts (Vorsorgeuntersuchung 02.01.2020, Art „Zahnärztliche
Untersuchung (Erwachsen)“, lückenlos seit 02.01.2015, ausgestellt 01.07.2018, Zahnarztpraxis Dr. med. Hans Topp-Glücklich),
Sections Vorsorgeuntersuchung, Lückenlose Dokumentation (mit Haftungsausschluss), Patient (Anschrift mit zwei Zeilen),
Zahnarztpraxis (KZV-Abrechnungsnummer 123456789), Quelldokument. Kein Fehler-Strip, kein Rückfall auf die reine Quellansicht.
Hinweis: das Beispiel enthält die Personendaten der Beispiel-Versicherten (Erika Musterfrau-Test, X110485291), nicht des
Testpatienten; das ist so gewollt (SPEC.md, Kapitel 7).

![Anzeige Kopf und Vorsorgeuntersuchung](doc/e2e/01-view.png)

![Anzeige Patient und Zahnarztpraxis](doc/e2e/01b-view-patient-praxis.png)

**Ergebnis: bestanden**

### 2. Anlegen – vorbelegtes Formular

Patient öffnen → „Neues Dokument“ → „Bonusheft-Eintrag erfassen“. Die Object Page öffnet im Anlege-Modus
(„Neuer Bonusheft-Eintrag“) mit Hinweis-Strip. Vorbelegt:

- Vorsorgeuntersuchung: Datum = heute (10.12.2026), Art „Zahnärztliche Untersuchung (Erwachsen)“ (Patient ist 41 Jahre alt),
- Patient: Vorname, Nachname, Geburtsdatum, KVNR und Anschrift (Lüneburger Str. 1, 18057 Rostock) aus den Versichertenstammdaten,
- Zahnarztpraxis: Name, Telematik-ID und Anschrift (Stellinger Steindamm 11, 22527 Hamburg) aus der SMC-B; KZV-Abrechnungsnummer und Telefon leer.

![Anlegen, vorbelegt](doc/e2e/02-create-prefilled.png)

**Ergebnis: bestanden**

### 3. Übertrag aus dem Papier-Bonusheft hinzufügen

„Übertrag aus dem Papier-Bonusheft hinzufügen“ fügt die Section mit leerem Pflichtfeld „Lückenlos dokumentiert seit“,
fester Bedeutung und Haftungsausschluss hinzu; der Hinzufügen-Knopf verschwindet (höchstens ein Übertrag).

![Übertrag hinzugefügt](doc/e2e/03-create-gapless-added.png)

**Ergebnis: bestanden**

### 4. Pflichtfeldprüfung

„Lückenlos dokumentiert seit“ leer gelassen und Ort der Patientenanschrift geleert, dann „In ePA hochladen“:
Dialog **„Angaben unvollständig – Bitte füllen Sie die markierten Pflichtfelder aus.“**, beide Felder rot markiert,
kein Upload.

![Angaben unvollständig](doc/e2e/04-validation-incomplete.png)

**Ergebnis: bestanden**

### 5. Formular ausfüllen

Ort wieder „Rostock“, „Lückenlos dokumentiert seit“ = 02.01.2015, Telefon der Praxis = „040 1234567“. Art der
Untersuchung über die Auswahlliste erst auf „Individualprophylaxe (Kind)“ und dann zurück auf „Zahnärztliche Untersuchung
(Erwachsen)“ gestellt – beide Werte werden übernommen. KZV-Abrechnungsnummer leer gelassen (dann bleibt die Telematik-ID
die einzige Kennung der Praxis).

![Ausgefüllt](doc/e2e/05-create-filled.png)

![Ausgefüllt, Zahnarztpraxis](doc/e2e/05b-create-filled-praxis.png)

**Ergebnis: bestanden** (siehe Beobachtung zur roten Markierung unten)

### 6. Hochladen

„In ePA hochladen“ → Meldung **„Datei erfolgreich hochgeladen: dentalrecord_2026-12-10T23-06-16-680Z.xml“** und
**„Dokument wurde in die ePA hochgeladen.“** Danach zeigt die Seite das Dokument im Anzeigemodus. Im Serverprotokoll:
`IG Schema 'ig-dentalrecord.json' was selected`, ePA-Antwort `ResponseStatusType:Success`.

![Hochgeladen](doc/e2e/06-upload-result.png)

**Ergebnis: bestanden**

### 7. Dokumentliste

Die Dokumentliste ist die lokale Kopie (WebDAV) der Akte; neue ePA-Dokumente erscheinen erst nach
„Dokumente runter laden“. Nach diesem Knopf steht das neue Dokument im Ordner `dental` oben in der Liste.

![Dokumentliste](doc/e2e/07-document-list.png)

**Ergebnis: bestanden**

### 8. Neues Dokument anzeigen

Das neue Dokument öffnet sich als „Zahnbonusheft“, Kennzeichen „Erwachsene“: Patient Lukas Dåmmer-Ørsted, 16.05.1985,
X110624006, Anschrift Lüneburger Str. 1, 18057 Rostock; Vorsorgeuntersuchung 10.12.2026, „Zahnärztliche Untersuchung
(Erwachsen)“; lückenlos dokumentiert seit 02.01.2015 mit Haftungsausschluss; Zahnarztpraxis mit Telematik-ID
1-SMC-B-Testkarte-883110000141773, Stellinger Steindamm 11, 22527 Hamburg, Telefon 040 1234567.

![Neues Dokument](doc/e2e/08-created-view.png)

**Ergebnis: bestanden**

### 9. Konsole

Keine Fehler des Moduls. Aufgetreten sind nur die bekannten, nicht modulbezogenen Meldungen:
`i18n_de_DE.properties` (500) und `/fhir/MedicationRequest` (400, einmal 429 „Too Many Requests“ wegen paralleler Tests).

## Beobachtungen (keine Fehler des Moduls)

- **Rote Markierung bleibt stehen:** Nach der Pflichtfeldprüfung bleiben die korrigierten Felder rot markiert, bis erneut
  „In ePA hochladen“ gedrückt wird (Screenshot 05). Ursache ist die gemeinsame Prüfung
  `MioObjectPageController._markRequired` in `medunited.mio.common`, die den Zustand nur beim Hochladen setzt; das betrifft
  alle MIOs. Der Upload selbst funktioniert.
- **Dokumentliste aktualisiert sich nicht nach dem Upload:** neue Dokumente erscheinen erst nach „Dokumente runter laden“
  (Verhalten des Hosts, nicht des Moduls).
- **Zeitzone:** `timestamp` und `Composition.date` werden mit der Zeitzone des Browsers geschrieben (im Test `-05:00`).

## Bekannte Einschränkungen (SPEC.md, Kapitel 9)

- Profilvalidierung der Beispiele und der Anlege-Ausgabe mit `validator_cli` gegen `kbv.mio.zaeb#1.1.0` steht aus; die
  Referenz-ePA hat das hochgeladene Dokument angenommen.
- Die Telematik-ID als Kennung der Organization ist kein eigener Slice des Profils; fachlich erwartet die KBV die
  KZV-Abrechnungsnummer.
- Das Frontend verlangt für das Anlegen einen eHBA, obwohl das Profil keinen Practitioner kennt.
- Signierte Dokumente (`application/pkcs7-mime`) werden nicht entpackt, das Narrative wird nicht angezeigt.
- Ein Zahnbonusheft-Dokument enthält höchstens eine Untersuchung und einen Übertrag; die Akte darf beliebig viele Dokumente
  enthalten (documentCardinality 0..n) – im Test wurden mehrere hochgeladen, ohne Ablehnung.
- Die Patientenanschrift kam im Test bereits vorbelegt aus den Versichertenstammdaten; der offene Punkt in SPEC.md
  („Host liefert keine Patientenanschrift“) scheint damit erledigt und sollte geprüft und aktualisiert werden.
