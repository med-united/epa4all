# E2E-Test `mio-dpe` – Datensatz Persönliche Erklärungen

| | |
|---|---|
| Datum | 10.12.2026 |
| Lauf | 2 |
| Ergebnis | **bestanden** (Anzeige, Vorbelegung, Validierung und Upload-Pfad funktionieren; die Ablehnung des Uploads ist die dokumentierte Kardinalität „ein DPE je Akte“ und wird jetzt korrekt als Fehler angezeigt; kleiner Schönheitsfehler im Fehlertext, siehe Schritt 4) |

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, http://localhost:8090, Profil `REF` |
| Frontend | http://localhost:8090/frontend/index.html, Google Chrome headless (playwright-core), 1600 × 1000 |
| Konnektor | echter Konnektor der Referenzumgebung (REF), echtes ePA-Aktensystem der RU |
| Testpatient | KVNR X110624006, Lukas Dåmmer-Ørsted, 16.05.1985 |
| Karten | eHBA (Ärztin Tanja Dåvid) und Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (Praxis Lukas Freiherr Hünsch, Stellinger Steindamm 11, 22527 Hamburg) |
| IG / Ordner | `dpe` (igVersion 3.0.1), Ordner `emergency`, MIME-Typ `application/xml`, ohne Signatur |

## Überprüfung der Korrekturen aus Lauf 1

| Punkt aus Lauf 1 | Ergebnis Lauf 2 |
|---|---|
| Abgelehnter Upload wurde als Erfolg gemeldet | **behoben**: Dialog „Fehler – Die ePA hat das Dokument dpe_….xml abgelehnt. InvalidDocumentContent: …“, das Formular bleibt im Anlege-Modus offen, kein Erfolgs-Toast |
| Rote Pflichtfeld-Markierung | verschwindet sofort bei Eingabe (Beschreibung und Anschrift der Einwilligung geprüft) |

## Schritte und Ergebnisse

### 1. Anzeige eines vorhandenen DPE – bestanden

In der Akte liegt bereits ein DPE (Beispiel `dpe-full.xml`, Dokument
`emergency/2.2510297429282070300618.15573539333030429747.xml`). Die Dokumentenliste enthält inzwischen rund 80
Einträge (parallele Tests); sie wurde über „Mehr anzeigen“ und Nachladen vollständig geladen und der DPE geöffnet.

- Titel „Persönliche Erklärungen“, Kennzeichen „Einwilligung liegt vor“, Kopf „Dr. Erika Musterfrau-Test ·
  23.11.1987 · X110485291“, Erklärungen 3 / 3, Hinterlegt: Organ- und Gewebespende, Vorsorgevollmacht,
  Patientenverfügung, letzte Aktualisierung 30.11.2026, 10:42, Einwilligung bei Hans Topp-Glücklich.
- Sections: Organ- und Gewebespende, Vorsorgevollmacht (mit Bevollmächtigter Person), Patientenverfügung,
  Einwilligung, Versicherte Person, Quelldokument. Beschreibungen, formatierte Ablageorte und Daten plausibel;
  keine Fehlermeldung, kein Rückfall auf die Quelltextanzeige.

![Anzeige](doc/e2e/01-view.png)
![Anzeige, ganze Seite](doc/e2e/02-view-full.png)
![Vorsorgevollmacht](doc/e2e/03-view-vorsorgevollmacht.png)
![Versicherte Person](doc/e2e/04-view-versicherte-person.png)

### 2. Anlegen – Vorbelegung – bestanden

„Neues Dokument“ enthält die Aktion „Persönliche Erklärungen erfassen“.

![Aktionen](doc/e2e/05-create-action-sheet.png)

Vorbelegt: Versicherte Person aus den Stammdaten (Lukas, Dåmmer-Ørsted, Geburtsdatum `19850516`, männlich, KVNR
X110624006), Einwilligung mit der Ärztin des eHBA (Tanja Dåvid) und der Anschrift der SMC-B (Stellinger Steindamm /
11 / 22527 / Hamburg, Anschriftenzusatz = Praxisname, Land D). Drei Schalter „Erklärung hinterlegen“ (aus).

![Vorbelegtes Formular](doc/e2e/06-create-prefilled.png)
![Vorbelegtes Formular, ganze Seite](doc/e2e/07-create-prefilled-full.png)

### 3. Validierung – bestanden

- Hochladen ohne Erklärung: „Angaben unvollständig – Mindestens eine Erklärung (Organspende, Vorsorgevollmacht
  oder Patientenverfügung) hinterlegen.“
- Organspende eingeschaltet, Beschreibung leer: „Angaben unvollständig – Bitte füllen Sie die markierten
  Pflichtfelder aus.“, Beschreibung rot markiert. Nach Eintippen von Text ist die Markierung sofort weg.
- Patientenverfügung eingeschaltet, Straße der Einwilligung geleert: „Angaben unvollständig – Anschrift
  unvollständig: PLZ, Ort, Straße und Hausnummer angeben oder alle Felder des Ablageorts leer lassen.“, Straße rot
  markiert; nach Eingabe verschwindet die Markierung.

![Ohne Erklärung](doc/e2e/08-validation-ohne-erklaerung.png)
![Pflichtfeld fehlt](doc/e2e/09-validation-angaben-unvollstaendig.png)
![Markierung nach Eingabe entfernt](doc/e2e/09b-validation-markierung-entfernt.png)
![Anschrift der Einwilligung unvollständig](doc/e2e/09c-validation-anschrift-einwilligung.png)
![Markierung der Anschrift nach Eingabe entfernt](doc/e2e/09d-validation-anschrift-markierung-entfernt.png)

### 4. Ausfüllen und Hochladen – bestanden (Ablehnung erwartet, korrekt angezeigt)

Alle drei Erklärungen eingeschaltet, Beschreibungen mit Zeitstempel („E2E 20261211T0005…“), Bevollmächtigte Person
(Maria Dåmmer-Ørsted, Telefon 0381 1234567, Lüneburger Str. 1, 18057 Rostock) eingetragen, „In ePA hochladen“
(zweimal ausgeführt, 00:05:15Z und 00:07:16Z).

![Ausgefüllt](doc/e2e/10-create-ausgefuellt.png)
![Ausgefüllt, ganze Seite](doc/e2e/11-create-ausgefuellt-full.png)

Das Aktensystem lehnt erwartungsgemäß ab (höchstens ein DPE je Akte):

```
errorCode="InvalidDocumentContent"
codeContext="errorText='Document cardinality exceeded for format code
  \'urn:gematik:ig:DatensatzPersoenlicheErklaerungen:r3.1\' in the particular folder:
  Medical information object has to be unique.'"
```

Das Frontend zeigt jetzt einen Fehlerdialog „Die ePA hat das Dokument dpe_2026-12-11T00-05-15-302Z.xml abgelehnt.
InvalidDocumentContent: Document cardinality exceeded for format code \“; das Formular bleibt offen, es gibt keine
Erfolgsmeldung mehr.

**Kleiner Mangel (Host, alle MIOs):** Der Fehlertext wird beim ersten maskierten Apostroph (`\'`) im `codeContext`
abgeschnitten; der eigentliche Grund „… Medical information object has to be unique.“ fehlt im Dialog. Ursache:
regulärer Ausdruck `/errorText='([^']*)'/` in `_pollUploadTask`
(`frontend/webapp/medunited/care/controller/patient/Detail.controller.js`, ca. Zeile 1063).

![Ergebnis des Uploads](doc/e2e/12-upload-ergebnis.png)
![Nach dem Schließen des Dialogs](doc/e2e/13-nach-upload.png)

### 5. Neues Dokument in der Liste öffnen – nicht durchführbar (dokumentierte Einschränkung)

Da der Upload (erwartungsgemäß) abgelehnt wurde, erscheint kein neuer DPE in der Liste; im Ordner `emergency`
liegen weiterhin nur die drei älteren Dokumente (DPE, ePKA, NFD). Die Anzeige eines DPE ist mit Schritt 1 abgedeckt.

![Dokumentenliste nach dem Upload](doc/e2e/14-dokumentliste-nach-upload.png)

### 6. Konsole – bestanden

Nur bekannte bzw. nicht modulbezogene Meldungen (i18n 500, `/fhir/MedicationRequest` 400 und einmal 429). Keine
Fehler aus `medunited.mio.dpe`.

## Zusammenfassung

| Schritt | Ergebnis |
|---|---|
| 1 Anzeige | bestanden |
| 2 Anlegen, Vorbelegung | bestanden |
| 3 Validierung („Angaben unvollständig“, Markierungen) | bestanden |
| 4 Hochladen | bestanden – Ablehnung wegen Kardinalität (dokumentiert) wird als Fehlerdialog angezeigt; Fehlertext abgeschnitten (kleiner Mangel im Host) |
| 5 Neues Dokument öffnen | nicht durchführbar (ein DPE je Akte) |
| 6 Konsole | bestanden |

## Bekannte Einschränkungen (SPEC.md, Kapitel 9)

- **Nur ein DPE je Akte** (`documentCardinality` 0..1). Das Aktensystem der RU lehnt einen zweiten DPE mit
  `InvalidDocumentContent` / „Document cardinality exceeded … Medical information object has to be unique“ ab.
  Ersetzen (XDS-RPLC) ist im Upload-Pfad nicht umgesetzt; ein vorhandener DPE kann über epa4all nicht aktualisiert
  werden. Der Anlege-Modus ist deshalb für diesen Testpatienten nur bis zur Ablehnung testbar.
- Zeichenkodierung UTF-8 statt ISO 8859-15 (NFDM-A_2080); die ePA hat den ersten DPE (UTF-8) angenommen.
- Lesen/Schreiben des DPE auf der eGK ist nicht Teil der Library.

## Kleinere Beobachtungen

- Der Anschriftenzusatz der Einwilligung übernimmt den Namen der SMC-B-Testkarte („… HünschNOT-VALID“).
