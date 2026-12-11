# E2E-Test Volltextsuche (`mio-fulltext-search`, EPA-580)

**Datum:** 11.12.2026 · **Testlauf:** 3 (Läufe 1–2: Skript-Korrekturen, s. unten) · **Gesamtergebnis: bestanden**

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server (Branch `feature/fulltext-search`), `http://localhost:8120`, Profil `REF`, Frontend `/frontend/index.html` |
| ePA | Referenzumgebung, Aktensystem `epa-as-1.ref.epa4all.de` (VAU), MHD-Basis `/epa/mhd/api/v1/fhir` |
| Konnektor | echter Konnektor der REF, Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` |
| Testpatient | KVNR `X110624006` – Lukas Dåmmer-Ørsted, geb. 16.05.1985, 83–87 Dokumente in der ePA (andere Tests laden parallel hoch) |
| Browser | Google Chrome headless über playwright-core, Viewport 1600×1000, Locale de-DE, Zeitzone Europe/Berlin |

## Schritte und Ergebnisse

| # | Schritt | Anfrage an die ePA (`/mhd/DocumentReference?…`) | Ergebnis | Screenshot |
|---|---|---|---|---|
| 1 | Patientenseite öffnen, Abschnitt „Volltextsuche“ | – | bestanden: Abschnitt zwischen Dokumente und Versicherung | [01](doc/e2e/01-volltextsuche-leer.png) |
| 2 | Suche `Impfstoff` | `_content=Impfstoff` | bestanden: 4 Treffer (Impfausweise), Relevanz, Fundstellen, Snippets mit hervorgehobenem Treffer | [02](doc/e2e/02-suche-impfstoff.png) |
| 3 | Suche `Diabetes Insulin` | `_content=Diabetes AND Insulin` | bestanden: UI ergänzt `AND` (ohne: 400 von der ePA), Hinweis „Gesendete Suchanfrage“, 9 Treffer (eDMP DM1/DM2) | [03](doc/e2e/03-suche-diabetes-and-insulin.png) |
| 4 | Suche `FSME` | `_content=FSME` | bestanden: 4 Treffer, u. a. Wortteil „Bedar**fsme**dikation“ (eDMP Asthma) | [04](doc/e2e/04-suche-fsme.png) |
| 5 | Phrase `"Diabetes mellitus"` | `_content="Diabetes mellitus"` | bestanden: 15 Treffer | – |
| 6 | Ausschluss `Diabetes NOT Insulin` | `_content=Diabetes AND NOT Insulin` | bestanden: 8 Treffer (17 − 9) | – |
| 7 | Keine Treffer `Impfng` (Tippfehler) | `_content=Impfng` | bestanden: „0 Treffer / Keine Treffer“ (keine Levenshtein-Toleranz in REF) | [05](doc/e2e/05-keine-treffer.png) |
| 8 | Verschachtelung `(Diabetes AND (Insulin))` | `_content=(Diabetes AND (Insulin))` | bestanden: ePA antwortet 400 `MSG_BAD_SYNTAX`, UI zeigt „Suche fehlgeschlagen (HTTP 400): MSG_BAD_SYNTAX – Bad Syntax in _content – full-text search query is invalid: Invalid query syntax“ | [06](doc/e2e/06-syntaxfehler.png) |
| 9 | Paging `Diabetes`: Weiter, Zurück | `_count=10`, dann `_offset=10`, dann ohne `_offset` | bestanden: 17 Treffer, Seite 1: 10, Seite 2: 7 („Seite 2 von 2“, Weiter deaktiviert), zurück wieder 10 | [07](doc/e2e/07-diabetes-seite-2.png) |
| 10 | Leere Suche = normale MHD-DocumentReference-Suche | ohne `_content` | bestanden: alle Dokumente (87), 10 pro Seite, ohne Relevanz | [08](doc/e2e/08-alle-dokumente.png) |
| 11 | Treffer öffnen: eDMP Diabetes Typ 2 (Suche `Insulin`) | – | bestanden: eDMP-Object-Page „Erstmalige Dokumentation Diabetes Typ 2“ (lokales WebDAV-Dokument `<uniqueId>.xml`) | [09](doc/e2e/09-treffer-edmp-dm2.png) |
| 12 | Treffer öffnen: Impfpass (Suche `Impfstoff`) | – | bestanden: Object Page „Impfpass“ | [10](doc/e2e/10-treffer-impfpass.png) |
| 13 | Treffer öffnen, der **nicht lokal** liegt: Mutterpass (Suche `Röteln`); vorher Datei und Prüfsumme aus der WebDAV-Kopie entfernt | `GET /xds-document/download/2.2512475304302947212714.11320927486494199490?kvnr=X110624006` → 200 | bestanden: Dokument wird geladen, im Ordner `pregnancy_childbirth` abgelegt (byte-gleich zum Original) und als Mutterpass angezeigt | [11](doc/e2e/11-treffer-mutterpass.png) |
| 14 | denselben Treffer erneut öffnen | – | bestanden: kein zweiter Download | [12](doc/e2e/12-treffer-mutterpass-lokal.png) |
| 15 | Konsolenfehler | – | bestanden: nur der erwartete 400-Log des FHIRModel aus Schritt 8 (dazu bekannte, nicht zu diesem Modul gehörende: `i18n_de_DE.properties` 500, `/fhir/MedicationRequest` ohne `x-insurantid` 400) | – |

Antwortzeiten der ePA über VAU: 1–3 s pro Suche.

## Gefundene und behobene Fehler

1. **Leerzeichen im Suchtext → HTTP 500.** `HTTPClientVauConduit` baute die innere HTTP-Anfrage aus dem dekodierten
   Pfad/Query (`URI.getQuery()`); `_content=Diabetes AND Insulin` stand mit Leerzeichen in der Request-Zeile, die
   ePA antwortete unverschlüsselt („Invalid version byte. Expected 2, got 32“), epa4all lieferte 500
   (`ClassCastException ResponseImpl → BuiltResponse`). Behoben (`getRawPath()/getRawQuery()`), Test
   `HTTPClientVauConduitTest`, `MhdIT`.
2. **XDS-Download eines bestimmten Dokuments lud fremde Metadaten.** `ExtrinsicHelper.getExtrinsicObject(response, uniqueId)`
   lieferte immer den ersten Registry-Eintrag (`map(...).isPresent()` statt Vergleich). Im Testlauf 1 wurde der
   Mutterpass deshalb als ePKA-Dokument (`emergency/<andere uniqueId>.xml`) abgelegt (Log „uniqueId mismatch“).
   Behoben (Vergleich der uniqueId), Test `ExtrinsicHelperTest`.
3. Testlauf 2: das Skript wartete beim Öffnen des Mutterpasses nicht auf die neue Object Page (der Download dauert einige Sekunden)
   – Skript korrigiert, kein Produktfehler.

## Was die ePA (REF) zur Volltextsuche antwortet

Die Volltextsuche (`_content`) ist in der Referenzumgebung **verfügbar**. Details (fehlendes `Bundle.total` ohne
`_total=accurate`, `MSG_BAD_SYNTAX` bei Begriffen ohne Operator, keine Tippfehler-Toleranz, Sortierung) in
[SPEC.md, Kapitel 2.1](SPEC.md).
