# E2E-Test MIO Kinderuntersuchungsheft (`mio-childsrecord`)

**Datum:** 10.12.2026 · **Testlauf:** 1 · **Gesamtergebnis: bestanden**

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090`, Frontend `http://localhost:8090/frontend/index.html`, Profil REF |
| Konnektor | echter Konnektor der Referenzumgebung (REF) |
| ePA | ePA-Referenzumgebung (`epa-as-1.ref.epa4all.de`) |
| Testpatient | KVNR X110624006, Lukas Dåmmer-Ørsted, geb. 16.05.1985 |
| Karten | Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (ICCSN 80276883110000141773), eHBA `1-HBA-Testkarte-883110000161677` (Tanja Dåvid) |
| Browser | Google Chrome headless über playwright-core, 1600×1000, Locale de-DE |
| Modul | `MioDescriptor`: id `childsrecord`, IGs `childsrecord_V1_0_1` (Upload) und `childsrecord`, `canCreate: true`, Aktion „U-Untersuchung erfassen“, MIME-Typ `application/fhir+xml`, keine Signatur |

## Testschritte und Ergebnisse

### 1. Anzeige: U3 (KBV-Beispiel 1.0.1) – bestanden

Vorbereitung: Das Beispiel `childsrecord-u3.xml` wurde mit einem Zeitstempel-Kommentar eindeutig gemacht und per REST
(`/xds-document/upload`, IG `childsrecord_V1_0_1`) hochgeladen. Antwort der ePA: `ResponseStatusType:Success`.
Danach „Dokumente runter laden“, das Dokument erscheint im Ordner `child`.

Die Object Page zeigt Titel „Kinderuntersuchungsheft“, Status „U3“, Patientin (Erika Musterfrau-Test, X110485291),
Untersuchung U3 vom 29.03.2021, 7 Einträge, Verantwortlich „Dr. med Klaus Kindlieb“, Profilversion 1.0.1.
Abschnitte: Untersuchung, Befunde, Hinweise für Eltern, Patient, Beteiligte Personen, Quelldokument.

![Anzeige U3](doc/e2e/01-view-u3.png)

Befunde: leere Abschnitte mit „Keine Angaben“, Ergebnisse mit Körpermaßen (54,1 cm, 4200,0 g, 37,0 cm),
anamnestische Ergebnisse, nächste U und nächster Impftermin, Vitamin-K-Prophylaxe, Hüftsonographie.

![Befunde U3](doc/e2e/02-view-u3-befunde.png)

### 2. Anzeige: Elternnotiz (KBV_PR_MIO_PN_Bundle 1.0.1) – bestanden

Status „Elternnotiz“, Verantwortlich „Eltern“, Abschnitt „Notizen“ mit „Das Kind fällt ständig hin.“,
Hinweistext für Eltern; der Abschnitt „Beteiligte Personen“ ist wie spezifiziert ausgeblendet.

![Anzeige Elternnotiz](doc/e2e/03-view-elternnotiz.png)

### 3. Anlegen: vorbelegtes Formular – bestanden

„Neues Dokument“ → „U-Untersuchung erfassen“. Titel „Neue U-Untersuchung“, Abschnitte Untersuchung, Ergebnisse,
Patient, Beteiligte Personen. Untersuchungsdatum heute, Patient aus der eGK (Lukas Dåmmer-Ørsted, 16.05.1985,
männlich, X110624006), Ärztin aus dem eHBA (Tanja Dåvid, Telematik-ID), Einrichtung aus der SMC-B
(Praxis Lukas Freiherr HünschNOT-VALID, Stellinger Steindamm 11, 22527 Hamburg).

![Vorbelegtes Formular](doc/e2e/04-create-prefilled.png)

### 4. Pflichtfeldprüfung – bestanden

„In ePA hochladen“ ohne Untersuchung, Körperlänge und Körpergewicht zeigt den Dialog
„Angaben unvollständig – Bitte füllen Sie die markierten Pflichtfelder aus.“; die drei Felder sind rot markiert.
Es wurde nichts hochgeladen.

![Angaben unvollständig](doc/e2e/05-validation-incomplete.png)

### 5. Anlegen: Formular ausfüllen – bestanden

Untersuchung U7 (21.-24. Lebensmonat), Datum 10.12.2026, Körperlänge 98 cm, Körpergewicht 15,2 kg
(Einheit wechselt bei U7 korrekt auf kg, BMI 15.8 kg/m² wird berechnet), keine Auffälligkeiten,
Bemerkung „E2E-Test Lauf 1: altersgerechte Entwicklung.“, Impfstatus vollständig „ja“, nächste U am 10.12.2027,
Fachrichtung „FA Allgemeinmedizin“.

![Untersuchung](doc/e2e/06-create-filled-untersuchung.png)

![Ergebnisse](doc/e2e/07-create-filled-ergebnisse.png)

![Beteiligte Personen](doc/e2e/08-create-filled-beteiligte.png)

### 6. Hochladen in die ePA – bestanden

„In ePA hochladen“ → Meldung „Datei erfolgreich hochgeladen: childsrecord_2026-12-10T23-06-34-079Z.xml“ und
„Dokument wurde in die ePA hochgeladen.“ Die Seite wechselt in die Anzeige des gespeicherten Dokuments.
XDS-Metadaten laut Server-Log: classCode `AUS`, typeCode `BERI`,
formatCode `urn:gematik:ig:KinderuntersuchungsheftUntersuchungen:v1.0.1`, MIME-Typ `application/fhir+xml`.

![Upload erfolgreich](doc/e2e/09-upload-result.png)

### 7. Neues Dokument in der Liste öffnen – bestanden

Nach „Dokumente runter laden“ erscheint das Dokument `2.2510753021625307776813.974266062061260677.xml` im Ordner
`child` und wird über die Dokumentliste geöffnet: Status „U7“, Patient X110624006, Untersuchung
„U7 21.-24. Lebensmonat“ am 10.12.2026, 5 Einträge, Verantwortlich Tanja Dåvid und die Einrichtung, Profilversion 1.0.1.
Unter Befunde: keine Auffälligkeiten ja; Körperlänge 98 cm, Körpergewicht 15,2 kg, BMI 15,8 kg/m2; Bemerkung;
nächste U am 10.12.2027; Impfstatus vollständig ja. Leere Abschnitte zeigen „Keine Angaben“.

![Dokumente runter laden](doc/e2e/10-dokumente-runter-laden.png)

![Dokumentliste](doc/e2e/11-document-list.png)

![Neues Dokument](doc/e2e/12-view-created.png)

![Befunde des neuen Dokuments](doc/e2e/13-view-created-befunde.png)

### 8. Konsole – bestanden

Keine Fehler aus der Library `medunited.mio.childsrecord`. Es gab nur allgemeine Ladefehler ohne Bezug zum Modul:
500 (i18n_de_DE), 400 (`/fhir/MedicationRequest` ohne KVNR) und zweimal 429 (Too Many Requests) während der parallel
laufenden Tests anderer Module.

## Beobachtungen (keine Fehler dieses Moduls)

- Die roten Markierungen der Pflichtfelder bleiben nach dem Ausfüllen bestehen, bis erneut „In ePA hochladen“
  gedrückt wird (`MioObjectPageController` in mio-common prüft nur beim Hochladen). Betrifft alle MIOs.
- Neue Dokumente erscheinen in der Dokumentliste erst nach „Dokumente runter laden“ (lokaler Spiegel der ePA).

## Bekannte Einschränkungen (SPEC.md, Kapitel 9)

- Anlegen nur für U4 bis U9 (mit U7a) mit den Ergebnissen; Anamnese, Untersuchung, Beratung, Entwicklung,
  U1–U3, Screenings, Teilnahmekarte und Elternnotiz werden nur angezeigt.
- Keine Profilvalidierung gegen `kbv.mio.u-heft` (HL7 Validator).
- Backend: Teilnahmekarte und Elternnotiz würden mit formatCode/typeCode der Untersuchungen hochgeladen
  (erstes IG-Element); IG-Auswahl per `contains("childsrecord")` mehrdeutig.
- Der Testpatient ist erwachsen; Alter und U-Untersuchung passen fachlich nicht zusammen.
- Signierte Dokumente (`application/pkcs7-mime`) werden nicht angezeigt.
