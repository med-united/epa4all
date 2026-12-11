# E2E-Test MIO Impfpass (`mio-vaccination`)

**Datum:** 10.12.2026 · **Testlauf:** 1 · **Gesamtergebnis: bestanden**

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090` (Profil `REF`), Frontend `/frontend/index.html` |
| Konnektor | echter Konnektor der Referenzumgebung (REF), ePA-Referenzumgebung |
| Testpatient | KVNR `X110624006` – Lukas Dåmmer-Ørsted, geb. 16.05.1985 |
| Karten | eHBA `1-HBA-Testkarte-883110000161677` (Tanja Dåvid), Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (Praxis Lukas Freiherr HünschNOT-VALID) |
| Browser | Google Chrome headless über playwright-core, Viewport 1600×1000, Locale de-DE |
| IG / Ordner | `vaccination`, MIME-Typ `application/fhir+xml` |

## Schritte und Ergebnisse

| # | Schritt | Ergebnis |
|---|---|---|
| 1 | Anzeige eines Impfpass-Dokuments (Beispiel `vaccination-prime-full.xml`) | bestanden |
| 2 | Anlege-Modus: vorbelegtes Formular | bestanden |
| 3 | Validierung ohne Pflichtfelder („Angaben unvollständig“) | bestanden |
| 4 | Formular ausfüllen und „In ePA hochladen“ | bestanden |
| 5 | Neues Dokument in der Liste finden und anzeigen | bestanden |
| 6 | Konsolenfehler des Moduls | bestanden (keine) |

### 1. Anzeige (View)

Vorbereitung: Das Beispiel `vaccination-prime-full.xml` wurde mit angehängtem Zeitstempel-Kommentar per REST
(`/xds-document/upload?ig=vaccination`) hochgeladen – Antwort der ePA: `ResponseStatusType:Success`.
Anschließend Patientenseite geöffnet, Dokumentliste über „Mehr anzeigen“ erweitert und das Dokument (35,7 KB,
Ordner `vaccination`) angeklickt.

![Patientenseite mit Dokumenten](doc/e2e/01-patient-dokumente.png)

![Erweiterte Dokumentliste](doc/e2e/01b-dokumentliste-erweitert.png)

Die Object Page „Impfpass“ wird mit dem Kennzeichen „Impfeintrag“ (Erstdokumentation) angezeigt. Kopf: Erika
Musterfrau-Test · 23.11.1987 · X110485291, Impfungen 3, letzte Impfung 27.03.2017, ausgestellt 01.07.2018,
verantwortlich Dr. med. Hans Topp-Glücklich. Sichtbare Sections: Impfungen, Immunstatus, Durchgemachte
Infektionskrankheiten, Patient, Beteiligte Personen, Quelldokument. Die Impfungen (Zinplava®, MMR Vaxpro,
Synagis®) sind absteigend nach Datum sortiert, mit Hersteller, ATC, Hinweis, Zielerkrankung, Charge und
„Bestätigt durch“. Kein Fehler-Strip, kein Rückfall auf die reine Quelltextanzeige.

![Impfpass – Impfungen](doc/e2e/02-view-impfpass.png)

![Immunstatus und durchgemachte Infektionskrankheiten](doc/e2e/03-view-immunstatus-erkrankungen.png)

![Beteiligte Personen](doc/e2e/04-view-beteiligte-personen.png)

![Quelldokument](doc/e2e/05-view-quelldokument.png)

**Ergebnis: bestanden**

### 2. Anlege-Modus – vorbelegtes Formular

„Neues Dokument“ → „Impfeintrag erfassen“. Die Object Page „Neuer Impfeintrag“ erscheint mit Sections
Impfungen, Patient, Beteiligte Personen. Vorbelegt: Datum = heute (10.12.2026), Patient (Lukas Dåmmer-Ørsted,
16.05.1985, männlich, X110624006), Ärztin aus dem eHBA (Tanja Dåvid, Telematik-ID
1-HBA-Testkarte-883110000161677), Einrichtung aus der SMC-B (Name, Stellinger Steindamm 11, 22527 Hamburg).

![Vorbelegtes Formular](doc/e2e/06-create-vorbelegt.png)

**Ergebnis: bestanden**

### 3. Validierung

„In ePA hochladen“ ohne Impfstoff, Zielerkrankung, Charge, Hersteller und Fachrichtung: Dialog
„Angaben unvollständig – Bitte füllen Sie die markierten Pflichtfelder aus.“; die fünf Felder sind rot markiert.
Es wurde nichts hochgeladen.

![Validierungsmeldung](doc/e2e/07-create-validierung.png)

**Ergebnis: bestanden**

### 4. Ausfüllen und Hochladen

- Impfstoff über die ComboBox (56 Einträge) gewählt: „Covid-19-Impfstoff“ (ATC J07BX03) – die Zielerkrankung
  „COVID-19 o.n.A.“ wurde automatisch gesetzt.
- Hinweis „E2E-Test Lauf 1“, Dosis 1, Charge `E2E-LOT-…`, Hersteller „BioNTech Manufacturing GmbH“.
- Fachrichtung „FA Allgemeinmedizin“.

![Impfstoffliste](doc/e2e/07b-create-impfstoffliste.png)

![Ausgefülltes Formular](doc/e2e/08-create-ausgefuellt.png)

Nach „In ePA hochladen“: Meldung „Datei erfolgreich hochgeladen: vaccination_2026-12-10T23-05-42-427Z.xml –
Dokument wurde in die ePA hochgeladen.“ Die Seite wechselt in die Anzeige des erzeugten Dokuments.

![Hochgeladen](doc/e2e/10-create-hochgeladen.png)

**Ergebnis: bestanden**

### 5. Neues Dokument in der Liste und Anzeige

Nach Neuladen der Seite erscheint das Dokument `2.2512829938025130230715.13260514328286872827.xml` (Ordner
`vaccination`, 11.12.2026 00:06 MEZ, 10,3 KB) oben in der Liste. Die Anzeige zeigt Impfpass/Impfeintrag,
Lukas Dåmmer-Ørsted · 16.05.1985 · X110624006, 1 Impfung am 10.12.2026 (Covid-19-Impfstoff, BioNTech
Manufacturing GmbH, ATC J07BX03, Hinweis „E2E-Test Lauf 1“, COVID-19 o.n.A., Dosis 1, Charge, bestätigt durch
Tanja Dåvid), Patient, Beteiligte Personen (Fachrichtung FA Allgemeinmedizin, Einrichtung mit Anschrift) und
das XML (`Composition_Prime`, Profil `|1.1.0`).

![Liste mit neuem Dokument](doc/e2e/11-liste-neues-dokument.png)

![Anzeige des neuen Dokuments](doc/e2e/12-neues-dokument-anzeige.png)

![Beteiligte Personen des neuen Dokuments](doc/e2e/13-neues-dokument-beteiligte.png)

![XML des neuen Dokuments](doc/e2e/14-neues-dokument-xml.png)

**Ergebnis: bestanden**

### 6. Konsolenfehler

Nur die bekannten, nicht modulbezogenen Fehler: `medunited/care/i18n/i18n_de_DE.properties` (500) und
`/fhir/MedicationRequest` (400). Keine Fehler aus `medunited.mio.vaccination` oder `medunited.mio.common`.

**Ergebnis: bestanden**

## Beobachtungen (keine Fehler des Moduls)

- Die Patientenseite zeigt eingeklappt nur 5 Dokumente; erst „Mehr anzeigen“ blendet die vollständige Liste ein.
- Navigiert man innerhalb der laufenden App (ohne Neuladen) zurück zum Patienten, enthält die Dokumentliste das
  gerade hochgeladene Dokument noch nicht; nach Neuladen der Seite ist es da. Betrifft die Dokumentliste der
  Patientenseite, nicht dieses Modul.
- Der Organisationsname der Test-SMC-B enthält das Suffix „NOT-VALID“ (Testkarte).
- Mehrere Impfpass-Dokumente je Akte werden von der ePA angenommen (keine Kardinalitätsbeschränkung beobachtet).

## Bekannte Einschränkungen (SPEC.md, Kapitel 9)

- Im Anlege-Modus entsteht nur eine Erstdokumentation (`Composition_Prime`); Nachträge, Immunstatus und
  durchgemachte Erkrankungen können noch nicht erfasst werden.
- Bei Kombinationsimpfstoffen ohne Eintrag in der ConceptMap (z. B. „Cholera, Typhus-Impfstoff“) wird die
  Zielerkrankung nicht automatisch gesetzt und muss von Hand gewählt werden.
- Signierte Dokumente (`application/pkcs7-mime`) werden nicht entpackt; `Immunization.text` wird nicht angezeigt.
- Eine Profilvalidierung der Anlege-Ausgabe mit `validator_cli` steht noch aus.
