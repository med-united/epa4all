# E2E-Test MIO-Modul `mio-emp` (Elektronischer Medikationsplan)

- **Datum:** 10.12.2026
- **Testlauf:** 1
- **Gesamtergebnis:** bestanden (Anzeige geprüft; Upload und Anlegen sind laut `SPEC.md` nicht möglich bzw. nicht vorgesehen)

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090`, Frontend `/frontend/index.html` |
| Konnektor | Profil REF (echter Konnektor), ePA-Referenzumgebung |
| Testpatient | KVNR X110624006, Lukas Dåmmer-Ørsted (16.05.1985) |
| Karten | eHBA (Arzt), Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (ICCSN 80276883110000141773) |
| Browser | Google Chrome headless über playwright-core, Viewport 1600 × 1000, Locale de-DE |

## Modul-Eigenschaften (aus `SPEC.md` und `MioDescriptor.js`)

- IG `emp`, Ordner `emp`, MIME-Typ `application/xml`, formatCode `urn:gematik:ig:Medikationsplan:r3.1`
- `canCreate: false` – kein Eintrag im Menü „Neues Dokument“, kein Anlege-Modus
- Das Aktensystem nimmt seit `clientReadOnlyFromDate` 31.10.2026 keine eMP-Dokumente mehr an (SPEC Kap. 5 und 9)

## Schritte und Ergebnisse

### 0. Beispiel per REST in die ePA hochladen – erwartete Ablehnung

`emp-full.xml` (KVNR auf X110624006 gesetzt, Zeitstempel-Kommentar angehängt) über
`/xds-document/upload?kvnr=X110624006&ig=emp` hochgeladen (10.12.2026 18:09).

Antwort der ePA: `ResponseStatusType:Failure`

- `XDSInactiveCode`: `code='urn:gematik:ig:Medikationsplan:r3.1^^1.3.6.1.4.1.19376.3.276.1.5.6'; errorText='Cannot update metadata: Code is inactive'`
- `errorText='Cannot register document: Version of submitted structured document is not supported'; metadata='formatCode'`

**Ergebnis:** erwartet (dokumentierte Einschränkung, SPEC Kap. 9 „Upload abgelehnt“) – kein Fehler des Moduls.

### 1. Dokumentliste des Patienten

Patient X110624006 geöffnet, Liste über „Mehr anzeigen“ vollständig geladen (40 Dokumente in den Ordnern
child, vaccination, dental, pregnancy_childbirth, other, emergency, local). Ein eMP-Dokument (Ordner `emp`) ist
in der Akte nicht vorhanden und kann wegen Schritt 0 auch nicht angelegt werden. Die Anzeige aus der Akte heraus
ist damit in dieser Umgebung nicht prüfbar.

![Dokumentliste ohne eMP](doc/e2e/01-dokumentliste-ohne-emp.png)

**Ergebnis:** nicht durchführbar wegen dokumentierter Einschränkung; ersatzweise Schritt 3.

### 2. „Neues Dokument“ bietet keinen eMP an

Das Action Sheet „Neues Dokument“ enthält 19 Einträge (Impfeintrag, U-Untersuchung, Vorsorge, Bonusheft, NFD,
eAU, Persönliche Erklärungen, Bild, 11 × eDMP), aber keinen Medikationsplan – wie für `canCreate: false` gefordert.

![Neues Dokument ohne eMP](doc/e2e/02-neues-dokument-ohne-emp.png)

**Ergebnis:** bestanden

### 3. Anzeige der Object Page (über `/frontend/mio-preview.html?doc=…` am laufenden Server)

Die Vorschauseite nutzt denselben Weg wie die Dokumentansicht (`MioRegistry.detectContent` → `createView`).

#### 3.1 Vollständiges Beispiel `emp-full.xml`

- Titel „Elektronischer Medikationsplan“, Badge „eMP 1.6.0“, Untertitel „Erika Musterfrau-Test · 23.11.1987 · X110485291“
- Hinweis „Der eMP ist in der ePA nur noch lesbar (IG emp, seit 31.10.2026) …“
- Kopf: KVNR, Alter 39, Aktuelle Einträge 9, Allergie Penicillin (Warnung), Letzte Aktualisierung 02.11.2026 10:15 durch Dr. med. Hans Topp-Glücklich
- Sections: Aktuelle Medikation (Blöcke Medikation, Bedarfsmedikation, Besondere Anwendung …), Historisierte Medikation, Allergien und Unverträglichkeiten, Parameter, Patient, Aktualisierung und Dokument, Quelldokument (XML)
- Werte plausibel: Ramipril 5 mg Tabletten 1–0–0–0 Dauermedikation, PZN-Einträge achtstellig, Freitextdosierung „max. 3“, Einheiten (Stück, IE, Hub), Freitextzeile als MessageStrip, historisierte Einträge mit Zeitraum und Kommentar, Parameter (68,5 kg, 172 cm, Kreatinin 0,9 mg/dl 28.10.2026)

![Übersicht](doc/e2e/03-ansicht-emp-full.png)
![Aktuelle Medikation](doc/e2e/03a-ansicht-emp-full-aktuelle-medikation.png)
![Historisierte Medikation](doc/e2e/03b-ansicht-emp-full-historisierte-medikation.png)
![Allergien](doc/e2e/03c-ansicht-emp-full-allergien-und-unvertraeglichkeiten.png)
![Parameter](doc/e2e/03d-ansicht-emp-full-parameter.png)
![Patient](doc/e2e/03e-ansicht-emp-full-patient.png)
![Aktualisierung und Dokument](doc/e2e/03f-ansicht-emp-full-aktualisierung-und-dokument.png)
![Quelldokument](doc/e2e/03g-ansicht-emp-full-quelldokument.png)

**Ergebnis:** bestanden

#### 3.2 Minimalbeispiel `emp-minimal.xml`

Nur Aktuelle Medikation (1 Eintrag Ramipril, Form-Freitext „Tabl.“), Patient, Aktualisierung und Dokument, Quelldokument;
leere Sections ausgeblendet.

![Minimalbeispiel](doc/e2e/04-ansicht-emp-minimal.png)

**Ergebnis:** bestanden

#### 3.3 Apotheken-Variante `emp-pharmacy.xml`

Titel der Patientin („Dr. Erika Musterfrau-Test“), Aktualisierung durch „Apotheke am Markt-Test“, Handelsnamen mit
Wirkstoff (Folsäure, Kaliumiodid), strukturierte Wirkstärke `gwe` („130,8µg/1St“), Selbstmedikation, Parameter
(Schwangerschaft) sichtbar.

![Apotheken-Variante](doc/e2e/05-ansicht-emp-pharmacy.png)

**Ergebnis:** bestanden

### 4. Konsole

Nur die bekannten, zu ignorierenden Fehler: `medunited/care/i18n/i18n_de_DE.properties` (HTTP 500) und
`/fhir/MedicationRequest?_count=10…` (HTTP 400). Keine Fehler des Moduls `medunited.mio.emp`.

**Ergebnis:** bestanden

## Bekannte Einschränkungen

- **Kein Upload möglich:** Die ePA lehnt eMP-Dokumente seit 31.10.2026 ab (`XDSInactiveCode`, formatCode
  `urn:gematik:ig:Medikationsplan:r3.1` inaktiv). Dadurch gibt es kein eMP-Dokument in der Akte des Testpatienten,
  und die Anzeige aus der Dokumentliste heraus konnte nur über die Vorschauseite (gleicher Code-Pfad) geprüft werden.
- **Kein Anlege-Modus** (`canCreate: false`, SPEC Kap. 5); neue Medikationspläne gehören in den ePA-Medikationsdienst (FHIR).
- PZN-Einträge zeigen nur die PZN (keine Arzneimitteldatenbank).
- Druckkennzeichen werden nicht angezeigt; Codes der KBV-Schlüsseltabellen nur deutsch.
- `api-xds/.../ig-emp.json` ist noch auf igVersion 3.0.1 (ohne `clientReadOnlyFromDate`), deshalb erreicht der
  Upload überhaupt das Aktensystem, statt vorher abgewiesen zu werden.
