# E2E-Test mio-eau (Arbeitsunfähigkeitsbescheinigung, eAU)

Datum: 10.12.2026 · Testlauf: 2 · **Gesamtergebnis: bestanden** (alle Abweichungen gehen auf die dokumentierte
Einschränkung der ePA-Referenzumgebung zurück, die keine eAU annimmt; siehe SPEC.md Kap. 5 und 9)

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, http://localhost:8090, Frontend `/frontend/index.html` |
| Konnektor | Profil REF (echter Konnektor, ePA-Referenzumgebung) |
| Testpatient | KVNR X110624006, Lukas Dåmmer-Ørsted, 16.05.1985 |
| Karten | eHBA `1-HBA-Testkarte-883110000161677` (Tanja Dåvid), SMC-B `1-SMC-B-Testkarte-883110000141773` (CardHandle SMC-B-66) |
| Browser | Google Chrome headless (playwright-core), Viewport 1600×1000, Locale de-DE |
| Modul | `medunited.mio.eau`, Anlege-Aktion „Arbeitsunfähigkeit bescheinigen“, IG `eau_V_1_2`, Upload als `application/pkcs7-mime` (SMC-B-Signatur) |
| Testskript | `/tmp/claude-1001/s/880476723601/scratchpad/e2e/mio-eau/test2.js` |

## Ergebnisse

| Schritt | Ergebnis |
|---|---|
| 1. Dokumentliste des Patienten | bestanden (keine eAU in der Akte; REST-Upload der Beispiele von der ePA abgelehnt – dokumentierte Einschränkung) |
| 2. Anlege-Modus öffnen, Vorbelegung | bestanden |
| 3. Validierung ohne Pflichtfelder („Angaben unvollständig“) | bestanden |
| 4. Formular ausfüllen, rote Markierungen verschwinden | bestanden (Fix aus Lauf 1 bestätigt) |
| 5. Signatur mit Umlauten (SMC-B) | bestanden (Fix aus Lauf 1 bestätigt: `text/plain; charset=UTF-8`, HTTP 200) |
| 6. Upload „In ePA hochladen“ | bestanden – ePA lehnt ab (dokumentiert), die UI zeigt die Ablehnung korrekt als Fehlerdialog (Fix aus Lauf 1 bestätigt) |
| 7. Neues Dokument in der Liste öffnen | nicht möglich (ePA nimmt keine eAU an, dokumentierte Einschränkung) |
| 8. Ansicht (Object Page) | bestanden (über die MIO-Vorschau des laufenden Servers, inkl. der im Test erzeugten eAU) |
| Konsole | keine modulbezogenen Fehler |

## 1. Dokumentliste

Der Patient hat 72 Dokumente, keines im Ordner `eau`. Ein erneuter Upload der Beispiele per REST (mit
Zeitstempel-Kommentar, damit sie nicht byte-identisch sind) wurde von der ePA abgelehnt:

- `eau_V_1_1` (`eau-erst-gkv.xml`, `application/fhir+xml`): `XDSRegistryMetadataError` „Version of submitted structured
  document is not supported“ / „Invalid metadata for: urn:gematik:ig:Arbeitsunfaehigkeitsbescheinigung:v1.1“
- `eau` (`eau-v1_0_2-folge-end.xml`, `application/fhir+xml`): `XDSInactiveCode` „Code is inactive“ (formatCode `…:r4.0`)

![Patient mit Dokumentliste](doc/e2e/01-patient-dokumentliste.png)

**Ergebnis: bestanden** (eine Ansicht aus der Akte heraus ist mangels eAU nicht möglich; Ansicht siehe Schritt 8)

## 2. Anlege-Modus öffnen

„Neues Dokument“ → „Arbeitsunfähigkeit bescheinigen“. Titel „Neue Arbeitsunfähigkeitsbescheinigung“, Sektionen
Arbeitsunfähigkeit, Diagnosen, Weitere Schritte, Patient, Krankenversicherung, Ausstellende Person und Einrichtung.
Vorbelegt: Erstbescheinigung, festgestellt am / AU seit = heute, Patient aus der eGK (Name, Geburtsdatum, KVNR,
Anschrift Lüneburger Str. 1, 18057 Rostock), Kostenträger Test GKV-SV (IK 109500969), Ärztin Tanja Dåvid (aus dem
eHBA), Einrichtung aus der SMC-B, Art der ausstellenden Person „Arzt“, eine leere Diagnose.

![Anlegen vorbelegt](doc/e2e/02-anlegen-vorbelegt.png)

[Ganzseitig](doc/e2e/03-anlegen-vorbelegt-ganzseitig.png)

**Ergebnis: bestanden**

## 3. Validierung

„In ePA hochladen“ ohne Pflichtangaben: Dialog „Angaben unvollständig – Bitte füllen Sie die markierten
Pflichtfelder aus.“, 7 Felder rot markiert (voraussichtlich bis, ICD-Code, Versichertenart, LANR,
Berufsbezeichnung, Telefon, BSNR). Es wurde kein Request an den Server gesendet.

![Validierung](doc/e2e/04-validierung-angaben-unvollstaendig.png)

**Ergebnis: bestanden**

## 4. Formular ausfüllen

Eingaben: bis 17.12.2026, Ursache „Unfall“, ICD J06.9 (G), Diagnoseklartext, Versichertenart „1 – Mitglieder“,
LANR 123456628, Berufsbezeichnung „Facharzt für Allgemeinmedizin“, Telefon 040 1234567, BSNR 021234567, weiterer
Schritt „Wiedereingliederung“. Nach jeder Eingabe wurde geprüft, ob die rote Markierung des Feldes verschwindet:
das war bei allen 6 markierten Feldern sofort der Fall (Restanzahl 6 → 5 → 4 → 3 → 2 → 1 → 0, nach der
Versichertenart 0).

![Ausgefüllt](doc/e2e/05-anlegen-ausgefuellt.png)

[Ganzseitig](doc/e2e/06-anlegen-ausgefuellt-ganzseitig.png)

**Ergebnis: bestanden**

## 5./6. Signatur und Upload

- Signatur: `POST /signature/signdocument?cardHandle=SMC-B-66` → HTTP 200 (`SignDocumentResponse`), obwohl das
  Dokument Nicht-ASCII-Zeichen enthält (Dåmmer-Ørsted, „näher“, „Lüneburger Str.“). Fehler 1 aus Lauf 1 ist behoben.
- Upload: `POST /xds-document/upload?kvnr=X110624006&ig=eau_V_1_2`, `Content-Type: application/pkcs7-mime`.
- Antwort der ePA (Server-Log): `ResponseStatusType:Failure`, `XDSRegistryMetadataError`,
  codeContext `errorDetail='Invalid code';errorText='Cannot register document: Metadata do not match A_14760';metadata='formatCode'`.
- Die UI zeigt jetzt den Fehlerdialog „Die ePA hat das Dokument eau_2026-12-11T00-03-16-420Z.xml abgelehnt.
  XDSRegistryMetadataError: Cannot register document: Metadata do not match A_14760“ statt einer Erfolgsmeldung.
  Fehler 2 aus Lauf 1 ist behoben.

![Upload-Ergebnis](doc/e2e/07-upload-ergebnis.png)

![Nach dem Upload](doc/e2e/08-nach-upload-formular.png)

**Ergebnis: bestanden** (Ablehnung aus dokumentiertem Grund, korrekt angezeigt). Hinweis: Der Dialog zeigt
errorCode und errorText, aber nicht `errorDetail='Invalid code'`/`metadata='formatCode'`; für die Fehlersuche wäre
das hilfreich (Verbesserungsvorschlag, kein Fehler).

## 7. Neues Dokument in der Liste

Dokumentliste nach dem Upload: weiterhin kein Dokument im Ordner `eau` (die ePA hat abgelehnt). Öffnen aus der
Liste daher nicht möglich – dokumentierte Einschränkung.

**Ergebnis: nicht durchführbar (dokumentierte Einschränkung)**

## 8. Ansicht (Object Page)

Weil die Akte keine eAU enthält, wurde die Object Page über die MIO-Vorschau des laufenden Servers
(`/frontend/mio-preview.html`) geprüft. Alle Ansichten zeigen Titel „Arbeitsunfähigkeitsbescheinigung“, Header und
die Sektionen Arbeitsunfähigkeit, Diagnosen, Weitere Schritte, Patient, Krankenversicherung, Ausstellende Person und
Einrichtung, XML; keine Fehler- oder Quelltext-Ersatzanzeige.

Vollbeispiel eAU 1.2 (Folgebescheinigung, PKV, 6 ICD, 3 weitere Schritte): Werte plausibel (Ursache
Arbeitsunfall, ab 7. AU-Woche Ja, Berufsunfähig Ja, Seitenlokalisation links/rechts, Diagnosesicherheit V/Z).

![Ansicht Vollbeispiel](doc/e2e/09-ansicht-folge-pkv-vollbeispiel.png)

[Ganzseitig](doc/e2e/09-ansicht-folge-pkv-vollbeispiel-ganzseitig.png)

eAU 1.0.2 (Folge-/Endbescheinigung, Referenzen `Typ/id`):

![Ansicht 1.0.2](doc/e2e/10-ansicht-eau-1.0.2.png)

[Ganzseitig](doc/e2e/10-ansicht-eau-1.0.2-ganzseitig.png)

Im Test erzeugte eAU (aus dem Signatur-Request entnommen): Erstbescheinigung 10.12.–17.12.2026 (8 Tage), J06.9
gesicherte Diagnose, Klartext, Wiedereingliederung, Patient Lukas Dåmmer-Ørsted mit Anschrift, Test GKV-SV,
Versichertenart Mitglieder, Tanja Dåvid, Einrichtung der SMC-B. Umlaute korrekt.

![Ansicht erzeugte eAU](doc/e2e/11-ansicht-erzeugte-eau.png)

[Ganzseitig](doc/e2e/11-ansicht-erzeugte-eau-ganzseitig.png)

**Ergebnis: bestanden**

## Konsole

Nur die bekannten, zu ignorierenden Fehler: 500 auf `medunited/care/i18n/i18n_de_DE.properties` und 400 auf
`/fhir/MedicationRequest`. Keine modulbezogenen Fehler, keine `pageerror`.

## Überprüfung der Punkte aus Lauf 1

| Punkt aus Lauf 1 | Lauf 2 |
|---|---|
| SMC-B-Signatur scheitert bei Umlauten („Formatvalidierung fehlgeschlagen (Text)“, 4024) | behoben – Signatur HTTP 200 |
| Abgelehnter Upload wird als Erfolg gemeldet | behoben – Fehlerdialog mit errorCode |
| ePA nimmt keine eAU an (formatCode) | unverändert, dokumentierte Einschränkung |

## Bekannte Einschränkungen

- Die ePA-Referenzumgebung lehnt den formatCode jeder eAU-Version ab (`…:v1.2` „Invalid code“/A_14760, `…:v1.1`
  „Invalid metadata“, `…:r4.0` „Code is inactive“) – SPEC.md Kap. 5/9. Deshalb kann keine eAU aus der Akte
  geöffnet werden.
- Signiert wird mit der SMC-B, nicht QES mit dem eHBA; keine KBV-Prüfnummer; kein ICD-Katalog (nur Formatprüfung).
- Signierte Dokumente (pkcs7) werden von der Library nicht entpackt.
- Storno, PKV-Detailangaben, zweite Person, ASV-Rolle im Anlege-Modus nicht unterstützt.
