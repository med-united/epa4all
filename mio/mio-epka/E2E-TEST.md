# E2E-Test MIO Patientenkurzakte (mio-epka)

**Datum:** 10.12.2026 · **Testlauf:** 3 · **Ergebnis:** BESTANDEN – Anzeige und Anlegen funktionieren. Die ePA lehnt den
neu angelegten Notfalldatensatz wegen der dokumentierten Kardinalität (eine ePKA je Akte, SPEC.md Kap. 9) ab; der
Fehlerdialog zeigt diese Ablehnung jetzt vollständig an.

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, <http://localhost:8090>, Frontend `/frontend/index.html` |
| Konnektor | echter Konnektor, Profil REF; ePA-Referenzumgebung (`epa-as-1.ref.epa4all.de`) |
| Testpatient | KVNR X110624006 (Lukas Dåmmer-Ørsted, 16.05.1985) |
| Karten | eHBA `1-HBA-Testkarte-883110000161677` (Tanja Dåvid), SMC-B `1-SMC-B-Testkarte-883110000141773` (Praxis Lukas Freiherr Hünsch) |
| Browser | Google Chrome headless über playwright-core, 1600 × 1000, Locale de-DE |
| Modul | `medunited.mio.epka`, IG `epka_V_1_0` (Ordner `emergency`), MIME `application/fhir+xml`, `canCreate: true`, Aktion „Patientenkurzakte (ePKA) erfassen", Upload unsigniert |
| Skripte | `/tmp/claude-1001/s/880476723601/scratchpad/e2e/mio-epka/{view3,create3,list4}.js` |

## 1. Anzeige

Das ePKA-Beispiel `epka-nfd-full.xml` liegt bereits in der Akte (Ordner `emergency`,
`2.2510753762610462453091.12146083546407781084.xml`). Ein weiterer REST-Upload war nicht nötig und wäre wegen der
Kardinalität (eine ePKA je Akte) abgelehnt worden. Die Dokumentliste hat 87 Einträge; das Dokument wurde über
„Mehr anzeigen" und Nachladen der Tabelle erreicht.

| # | Schritt | Ergebnis |
|---|---|---|
| 1.1 | Patient öffnen, Dokumentliste erweitern, ePKA-Dokument auswählen | bestanden |
| 1.2 | Object Page „Patientenkurzakte", Kennzeichen „Notfalldatensatz", Kopf: Erika Musterfrau-Test · 23.11.1987 · X110485291, 4 Diagnosen, 2 Medikamente, 1 Allergie, Erstellt am 10.12.2009, Erstellt von Dr. T. Hausarzt | bestanden |
| 1.3 | 12 Sections sichtbar: Einwilligung und Erklärungen (Ablageort „Rennweg 35, 56626 Andernach, D", Person Peter Müller), Diagnosen mit ICD-10-GM (I10.11 G, I60.3 Z R, I48.1 G), Medikation (Delix/DELIX 5 mg, PZN 01097987; Marcumar, PZN 10269542), Allergien (Unacid, schweres Arzneimittelexanthem), Kommunikationsstörung, Implantate (VP-Shunt), Operationen und Prozeduren, Schwangerschaft, Hinweise, Patient mit Notfallkontakt, Beteiligte Personen, Quelldokument – Werte plausibel, keine MessageStrip, kein Fehler-/Quelltext-Fallback | bestanden |
| 1.4 | Konsole: keine modulbezogenen Fehler (nur 500 für `i18n_de_DE.properties` und 400 für `/fhir/MedicationRequest`) | bestanden |

![Dokumentliste](doc/e2e/01-dokumentliste.png)
![Kopf und Einwilligung](doc/e2e/02-view-kopf.png)
![Einwilligung](doc/e2e/04-view-einwilligung.png)
![Diagnosen](doc/e2e/05-view-diagnosen.png)
![Medikation](doc/e2e/06-view-medikation.png)
![Allergien](doc/e2e/07-view-allergien.png)
![Hinweise](doc/e2e/08-view-hinweise.png)
![Patient](doc/e2e/09-view-patient.png)
![Beteiligte Personen](doc/e2e/10-view-beteiligte.png)
![Quelldokument](doc/e2e/11-view-quelldokument.png)

## 2. Anlegen

| # | Schritt | Ergebnis |
|---|---|---|
| 2.1 | „Neues Dokument" → Aktionsliste enthält „Patientenkurzakte (ePKA) erfassen" | bestanden |
| 2.2 | Formular vorbelegt: Hinweis-Strip, Einwilligung (Datum heute, Person Tanja Dåvid, Ablageort Stellinger Steindamm 11, 22527 Hamburg aus der SMC-B), Patient aus Versichertendaten (Name, Geburtsdatum, Geschlecht, KVNR), Ärztin aus eHBA (Name, Telematik-ID), Einrichtung aus SMC-B; eine leere Diagnosezeile | bestanden |
| 2.3 | „In ePA hochladen" ohne Pflichtangaben → Dialog „Angaben unvollständig – Bitte füllen Sie die markierten Pflichtfelder aus."; rot markiert: Telefon Patient, Telefon Ärztin, Diagnose | bestanden |
| 2.4 | Ausgefüllt: Telefon Patient 040 1234567, Telefon Ärztin 040 7654321, Diagnose „Arterielle Hypertonie (E2E-Lauf 3 …)" seit 15.03.2020, Medikament L-Thyroxin 50 µg Tabletten / PZN 04677685 / „1-0-0-0 morgens nüchtern", Allergie Penicillin / Urtikaria (Auswahl über die ComboBox, Schlüssel 126485001), Hinweis und freiwillige Zusatzinformation. Rote Markierungen verschwinden sofort beim Ausfüllen | bestanden |
| 2.5 | Hochladen: POST `/xds-document/upload?kvnr=X110624006&ig=epka_V_1_0`, `application/fhir+xml` (taskId `31812e99-27c5-4e91-9b83-c69a1c4ad5e1`, 11.12.2026 01:16:59 +01:00) | bestanden |
| 2.6 | Ergebnis: ePA antwortet `ResponseStatusType:Failure`, `XDSRegistryMetadataError`, codeContext „Document cardinality exceeded for format code \'urn:gematik:ig:pka:v1.0\' in the particular folder: Replacement association is missing." – dokumentierte Grenze (SPEC.md Kap. 9). Die Oberfläche zeigt den Fehlerdialog „Die ePA hat das Dokument epka_2026-12-11T00-16-58-740Z.xml abgelehnt." mit **vollständigem** Grund (Hochkommata korrekt entescaped); das Formular bleibt im Anlege-Modus erhalten | bestanden (erwartete Ablehnung korrekt angezeigt) |
| 2.7 | Dokumentliste danach: weiterhin 87 Einträge, im Ordner `emergency` dieselben 3 Dokumente – kein neues Dokument (konsistent mit der Ablehnung). Öffnen des neuen Dokuments aus der Liste entfällt deshalb | entfällt (Kardinalität, erwartet) |
| 2.8 | Ersatzprüfung der Anzeige nach dem Hochladen: gleicher Ablauf, die ePA-Antwort im Browser simuliert (Upload-Request und Task-Status per Playwright mit `Success` beantwortet, **nichts an die ePA gesendet**). Erfolgsmeldung „Datei erfolgreich hochgeladen …"; die Object Page wechselt in den Anzeigemodus und zeigt Einwilligung, Diagnose, Medikation **mit Name „L-Thyroxin 50 µg Tabletten" und PZN 04677685**, Allergie Penicillin/Urtikaria, Hinweise, Patient (Telefon), Beteiligte Personen (Telematik-ID, Telefon, Anschrift, Einrichtung) und das Quelldokument | bestanden |
| 2.9 | Konsole während des Anlegens: keine modulbezogenen Fehler | bestanden |

![Aktionsliste Neues Dokument](doc/e2e/20-neues-dokument-aktionen.png)
![Vorbelegtes Formular](doc/e2e/21-anlegen-vorbelegt.png)
![Validierung Angaben unvollständig](doc/e2e/22-validierung-unvollstaendig.png)
![Markierte Pflichtfelder](doc/e2e/22b-validierung-markierte-felder.png)
![Ausgefüllt: Einwilligung, Diagnosen](doc/e2e/23-anlegen-ausgefuellt-einwilligung-diagnosen.png)
![Ausgefüllt: Medikation, Allergien](doc/e2e/24-anlegen-ausgefuellt-medikation-allergien.png)
![Ausgefüllt: Patient, Beteiligte](doc/e2e/25-anlegen-ausgefuellt-patient-beteiligte.png)
![Ablehnung durch die ePA mit vollständigem Grund](doc/e2e/26-hochladen-ergebnis.png)
![Formular nach Schließen des Dialogs](doc/e2e/27-nach-ablehnung-formular.png)
![Dokumentliste nach dem Hochladen](doc/e2e/28-dokumentliste-nach-hochladen.png)
![Simuliert: Erfolgsmeldung](doc/e2e/30-simuliert-hochladen-ergebnis.png)
![Simuliert: Anzeige mit Medikamentname und PZN](doc/e2e/31-simuliert-ansicht-medikation.png)

## 3. Prüfung der Punkte aus den Läufen 1 und 2

| Punkt | Status Lauf 3 |
|---|---|
| F1 Ablehnung als Erfolg gemeldet | behoben – Fehlerdialog mit errorCode |
| F2 nur eine ePKA je Akte | in SPEC.md Kap. 9 dokumentiert; erwartete Umgebungsgrenze |
| F3 Medikamentname/PZN nach dem Hochladen leer | behoben (simuliert geprüft, 2.8) |
| F4 Ablehnungsgrund im Dialog abgeschnitten (`\'` im codeContext) | behoben – vollständiger Text inkl. „Replacement association is missing." |
| Rote Pflichtfeld-Markierung bleibt nach dem Ausfüllen | behoben |
| Leere Zeilen „Sicherheit:" (Diagnosen), „Zeitraum:" (Medikation), „Notfallkontakt:" (Patient) | unverändert sichtbar, wenn kein Wert vorhanden (kosmetisch, kein Fehler) |

## 4. Bekannte Einschränkungen (laut SPEC.md, keine Fehler)

- Nur eine ePKA je Akte (formatCode `urn:gematik:ig:pka:v1.0`); ein zweites Anlegen wird von der ePA abgelehnt, solange
  Ersetzen (RPLC) nicht umgesetzt ist. Da die Testakte bereits eine ePKA enthält, konnte im echten Lauf kein neues
  Dokument gespeichert werden; die Anzeige nach dem Hochladen wurde mit simulierter ePA-Antwort geprüft.
- Upload unsigniert (QES durch den eHBA offen).
- Anlegen nur für den Notfalldatensatz; DPE, Schwangerschaft, Implantate, Prozeduren, Kommunikationsstörung,
  Weglaufgefährdung, Notfallkontakt, ICD-Kodierung und Dosierschema nur in der Anzeige.
- Profilvalidierung mit `validator_cli` nicht ausgeführt.
- Name der Einrichtung aus der Testkarte enthält den Zusatz „NOT-VALID" (Testkarte, kein Fehler des Moduls).
