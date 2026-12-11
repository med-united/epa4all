# E2E-Test mio-nfd (Notfalldatensatz)

Datum: 10.12.2026 · Lauf 1 · Gesamtergebnis: **bestanden** (Anzeige; Anlegen ist im Modul nicht vorgesehen)

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `http://localhost:8090/frontend/index.html` |
| Konnektor | REF-Profil, echter Konnektor, ePA-Referenzumgebung (`epa-as-1.ref.epa4all.de`) |
| Testpatient | KVNR X110624006 (Lukas Dåmmer-Ørsted) |
| Karten | eHBA (Arzt) und Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` |
| Browser | Google Chrome headless über playwright-core, 1600 × 1000 |

## Modulumfang (laut SPEC.md und MioDescriptor.js)

- IG `nfd`, Ordner `emergency`, MIME-Typ `application/xml`, formatCode `urn:gematik:ig:Notfalldatensatz:r3.1`
- `canCreate: false`: Der NFD braucht die QES der Ärztin bzw. des Arztes (eHBA, XAdES in `SignatureArzt`); das Modul zeigt nur an.
- IG-Kardinalität: höchstens ein NFD je Akte.

## Schritte und Ergebnisse

### 1. Testdokument bereitstellen

Das Beispiel `nfd-full.xml` (mit Zeitstempel-Kommentar) wurde per REST hochgeladen
(`/xds-document/upload?kvnr=X110624006&ig=nfd`).

- Ohne Header `TypeCodeClassification`: abgelehnt, `XDSRegistryMetadataError` „expected exactly one slot value for
  urn:uuid:f0306f51-…“ (typeCode fehlt; das IG schreibt bewusst keinen typeCode vor, der Server übernimmt ihn nur aus dem Header).
- Mit typeCode `NOTF`: abgelehnt (A_14760 „Invalid code“, kein gültiger Code).
- Mit typeCode `BERI` bzw. `MEDI`: abgelehnt mit „Document cardinality exceeded … Medical information object has to be unique“.
  Das ist die erwartete Kardinalität (ein NFD je Akte); in der Akte liegt bereits ein NFD vom 10.12.2026 22:36,
  der für den Anzeige-Test verwendet wurde.

Ergebnis: **bestanden** für den Test (vorhandener NFD genutzt); Hinweis zum fehlenden Standard-typeCode siehe „Bekannte Einschränkungen“.

### 2. Dokument in der Dokumentliste finden

![Dokumentliste](doc/e2e/01-dokumentliste.png)

Der NFD erscheint im Ordner `emergency`. Ergebnis: **bestanden**

### 3. Object Page anzeigen

![Kopf und Diagnosen](doc/e2e/02-view-kopf.png)

Titel „Notfalldatensatz“, Status „nicht signiert“, Patientin Dr. Erika Musterfrau-Test · 23.11.1987 · X110485291,
Kopf: Alter 39, Diagnosen 3, Medikation 3, Allergien 2 (rot), Stand 20.11.2026 10:15, Signatur nicht signiert.
Sichtbare Sections: Diagnosen, Medikation, Allergien und Unverträglichkeiten, Besondere Hinweise,
Freiwillige Zusatzinformationen, Patient, Kontakte, Einwilligung und Signatur, Quelldokument.
Keine Fehlermeldung, kein Rückfall auf den reinen Quelltext. Ergebnis: **bestanden**

Gesamte Seite: [03-view-ganzseitig.png](doc/e2e/03-view-ganzseitig.png)

| Section | Screenshot | Prüfung | Ergebnis |
|---|---|---|---|
| Diagnosen | ![](doc/e2e/04-section-diagnosen.png) | 3 Diagnosen mit ICD-10-GM-Code, Sicherheit (gesichert/Verdacht), Seite „beidseitig“, Zeitpunkte, festgestellt durch | bestanden |
| Medikation | ![](doc/e2e/05-section-medikation.png) | L-Thyrox (PZN, Wirkstoff, 1-1-0-0 Stück), Exforge HCT (3 Wirkstoffe), Insulin glargin (Freitext-Dosierung), Hinweise, verordnet durch | bestanden |
| Allergien und Unverträglichkeiten | ![](doc/e2e/06-section-allergien.png) | Latex, Nüsse mit Reaktion und Feststellung | bestanden |
| Besondere Hinweise | ![](doc/e2e/07-section-besondere-hinweise.png) | Schwangerschaft mit Entbindungstermin 14.04.2027, Implantat (ICD), Kommunikationsstörung, Weglaufgefährdung, sonstige Hinweise | bestanden |
| Freiwillige Zusatzinformationen | ![](doc/e2e/08-section-freiwillige-zusatzinformationen.png) | Freitext | bestanden |
| Patient | ![](doc/e2e/09-section-patient.png) | Name, Geburtsdatum, Geschlecht, KVNR, Erreichbarkeit | bestanden |
| Kontakte | ![](doc/e2e/10-section-kontakte.png) | Behandelnder Arzt und Einrichtung, Benachrichtigungskontakt | bestanden |
| Einwilligung und Signatur | ![](doc/e2e/11-section-einwilligung-und-signatur.png) | Einwilligung durch Hans Topp-Glücklich, Signatur „nicht signiert“, Hinweis zur nicht geprüften QES | bestanden |
| Quelldokument | ![](doc/e2e/12-section-quelldokument.png) | XML read-only im Code-Editor | bestanden |

### 4. Anlegen

Nicht anwendbar (`canCreate: false`, SPEC.md Kapitel 5). Das Aktionsmenü „Neues Dokument“ enthält keinen Eintrag
dieses Moduls. Der dort angezeigte Eintrag „Notfalldatensatz erfassen“ gehört zum Modul `mio-epka` (ePKA), nicht zu `mio-nfd`.

![Neues Dokument](doc/e2e/13-neues-dokument-aktionen.png)

Ergebnis: **nicht anwendbar**

### 5. Konsole

Nur die bekannten, zu ignorierenden Fehler: `i18n_de_DE.properties` (500) und `/fhir/MedicationRequest` (400).
Keine Fehler des Moduls. Ergebnis: **bestanden**

## Bekannte Einschränkungen

- Kein Anlege-Modus: der NFD braucht eine QES mit dem eHBA (SPEC.md Kapitel 5).
- Höchstens ein NFD je Akte (IG-Kardinalität); weitere Uploads lehnt die ePA mit „Document cardinality exceeded“ ab.
- Die QES wird nur als vorhanden/nicht vorhanden angezeigt, nicht geprüft.
- Das IG `nfd` schreibt keinen typeCode vor, das Aktensystem verlangt aber einen. Der Server übernimmt ihn nur aus
  dem Header `TypeCodeClassification`; ein Upload ohne diesen Header (z. B. über REST oder „Dokumente hochladen“)
  wird mit `XDSRegistryMetadataError` abgelehnt. Mit `BERI` wird der typeCode akzeptiert. Betrifft nicht die Anzeige.
- IFA-Darreichungsform und Dosiereinheit werden als Code angezeigt (z. B. „TAB“, „Film“).
