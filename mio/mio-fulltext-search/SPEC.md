# Spezifikation `mio-fulltext-search` – Volltextsuche über die ePA-MHD-Schnittstelle (EPA-580)

Status: umgesetzt · Stand 2026-12-11 · Branch `feature/fulltext-search`

## 1. Ziel

Die Ärztin sucht auf der Patientenseite im Text **aller Dokumente der ePA** des Patienten (z. B. „Impfstoff“,
„Diabetes AND Insulin“), sieht die Treffer mit Titel, Typ, Datum, Autor, Relevanz und Textausschnitten
(Fundstellen hervorgehoben), blättert durch die Treffer und öffnet einen Treffer in der passenden MIO-Library
(Impfpass, eDMP, Mutterpass, …) wie aus der Dokumentliste.

Grundlage ist die MHD-Schnittstelle des ePA-Aktensystems:
[gemSpec ePA MHD IG 1.1.2](https://gemspec.gematik.de/ig/fhir/epa-mhd/1.1.2/index.html),
Kapitel [Find Document References](https://gemspec.gematik.de/ig/fhir/epa-mhd/1.1.2/InterfaceFindDocumentReferences.html),
[Retrieve Document](https://gemspec.gematik.de/ig/fhir/epa-mhd/1.1.2/InterfaceRetrieveDocument.html),
[Indexing](https://gemspec.gematik.de/ig/fhir/epa-mhd/1.1.2/Indexing.html).

## 2. Die ePA-Schnittstelle (MHD IG 1.1.2)

| Thema | Festlegung im IG | in epa4all |
|---|---|---|
| Basis-URL | `[epa-backend]/epa/mhd/api/v1/fhir` (Extension `extension-base-url` des CapabilityStatement), über VAU | `mhd-service.api.url=https+vau://[epa-backend]/epa/mhd/api/v1/fhir` |
| Suche | `GET [base]/DocumentReference?…` oder `POST [base]/DocumentReference/_search` (Formular), Server MUSS beides | UI nutzt GET; beide werden durchgereicht |
| Lesen | `GET [base]/DocumentReference/{id}` | durchgereicht |
| Pflichtparameter (Client) | `patient.identifier=http://fhir.de/sid/gkv/kvid-10\|<KVNR>` und `status=current` | immer gesetzt |
| Volltextsuche | `_content` (string), Responder SHALL, Client MAY | Suchfeld |
| weitere Suchparameter | `_id`, `_lastUpdated`, `author.given`, `author.family`, `author.organization.name`, `category`, `contenttype`, `creation`, `date`, `description`, `event`, `facility`, `format`, `identifier`, `language`, `patient`, `period`, `related`, `security-label`, `setting`, `title`, `type` | über `/mhd` nutzbar, UI nutzt sie (noch) nicht |
| Syntax `_content` | Groß-/Kleinschreibung egal, Treffer auch in Wortteilen, Operatoren `AND`, `OR`, `NOT`, Phrasen in `"…"`, keine Verschachtelung, Levenshtein-Distanz 1 pro Wort | UI verbindet Begriffe ohne Operator mit `AND` (Kap. 4.3) |
| Indexiert | PDF/A, Text-, XML-, JSON-Formate (`text/plain`, `application/xml`, `application/json`, `application/fhir+xml`, `application/fhir+json`, `application/hl7-v3`), OCR für Bilder; nur deutschsprachige Dokumente; nicht Ordner `technical` | – |
| Paging | Server MUSS paginieren; `_count`, `_offset`, Links `self`, `first`, `previous`, `next`, `last` | `_count=10`, `_offset` |
| Sortierung | nach `content.attachment.creation` absteigend | Reihenfolge der ePA |
| Treffer-Infos | `Bundle.entry.search.score` (BM25, SOLL), Extensions `ihe-full-text-search-match-total-hits` (Anzahl Fundstellen) und `ihe-full-text-search-match-snippet` (max. 10 Snippets, Fundstelle in `<mark>`) | Relevanz, Fundstellen, Snippets |
| Header | `x-insurantid`, `x-useragent`, `X-Request-ID` | `x-insurantid`/`x-useragent` setzt epa4all wie bei `/fhir` |
| Dokumentinhalt | `GET [base]/epa/mhd/retrieve/v1/content/<entryUUID>.<ext>` (= `content.attachment.url`) | nicht genutzt, s. 4.4 |
| Fehler | `400 MSG_PARAM_UNKNOWN`, `400 MSG_BAD_SYNTAX`, `400 MSG_BAD_FORMAT`, `404 MSG_UNKNOWN_TYPE` als OperationOutcome | unverändert durchgereicht, UI zeigt Code und Text |

### 2.1 Was die ePA-Referenzumgebung (REF) tatsächlich antwortet

Gemessen am 11.12.2026 mit `epa-as-1.ref.epa4all.de` und Testpatient `X110624006` (83 Dokumente):

- Die MHD-Suche funktioniert, **die Volltextsuche (`_content`) ist in REF verfügbar** und liefert Score, Anzahl
  der Fundstellen und Snippets mit `<mark>` (z. B. `_content=Impfstoff` → 4 Impfpass-Dokumente,
  `Diabetes AND Insulin` → 9, `"Diabetes mellitus"` → 15, `Diabetes OR FSME` → 21).
- `Bundle.total` fehlt, außer bei `_total=accurate`. Das FHIRModel braucht `total`, deshalb sendet die UI
  immer `_total=accurate` (wird von der ePA akzeptiert, obwohl nicht im CapabilityStatement).
- `_format=json` (sendet das FHIRModel immer) wird akzeptiert, `_sort=-date` wird ignoriert,
  `_summary` und unbekannte Parameter → `400 MSG_PARAM_UNKNOWN`.
- Mehrere Begriffe ohne Operator (`Diabetes Insulin`) und `Diabetes NOT Insulin` → `400 MSG_BAD_SYNTAX`
  („full-text search query is invalid“); `Diabetes AND NOT Insulin` und `NOT Insulin` funktionieren.
- Wortteile: `FSME` findet „Bedar**fsme**dikation“ (eDMP Asthma). Tippfehler `Impfng` → 0 Treffer
  (die verlangte Levenshtein-Toleranz greift hier nicht).
- `Impfung` findet nur 3 Dokumente (Kinderuntersuchungsheft, Mutterpass), nicht die Impfpässe: dort steht
  „Impfstoff“, „Impfung“ kommt im indexierten Text nicht vor.
- `DocumentReference.masterIdentifier.value` ist die XDS-uniqueId (ohne `urn:oid:`), zusätzlich als
  `identifier` mit System `https://gematik.de/fhir/sid/epa-document-unique-id`.
- Paging: `next`/`previous`/`last` als relative URLs mit `_offset`; `_count=100` liefert alle 83 Dokumente.
- `POST …/DocumentReference/_search` (Formular) und `GET …/DocumentReference/{id}` funktionieren.
- Autoren ohne Namen liefert die ePA als `"display": "null"` (Text) – die UI blendet sie aus.

## 3. Backend (rest-server)

Regel des Projekts: entfernte APIs werden 1:1 als REST abgebildet, keine Fachlogik im Backend.

| Baustein | Änderung |
|---|---|
| `EpaConfig` | `mhd-service.api.url` (Default `https+vau://[epa-backend]/epa/mhd/api/v1/fhir`) |
| `application.properties` | `mhd-service.api.url=https+vau://[epa-backend]/epa/mhd/api/v1/fhir`; `application-plain-local-test.properties`: `http://[epa-backend]/epa/mhd/api/v1/fhir` |
| `FhirProxyService` | zweiter Konstruktor mit Basis-URL und Pfad-Präfix; Präfix wird nur am Anfang entfernt (`toBackendPath`) |
| `EpaMultiService`, `EpaAPI(Aggregator)` | zusätzlicher Proxy `getMhdProxy()` je ePA-Backend |
| `rest/Mhd.java` | Route `GET/POST /mhd/{pfad}` → `[mhd-service.api.url]/{pfad}`, Parameter `x-insurantid` (Pflicht), `x-konnektor`, `subject`; Antwort (Status, Header, Body) unverändert |
| `HTTPClientVauConduit` | **Fehlerbehebung:** die innere HTTP-Anfrage verwendete Pfad und Query **dekodiert** (`URI.getPath()/getQuery()`). Ein Leerzeichen in `_content=Diabetes AND Insulin` landete roh in der Request-Zeile, die ePA antwortete unverschlüsselt mit einem Fehler (Client: „Invalid version byte“, epa4all: 500). Jetzt `getRawPath()/getRawQuery()`. Betrifft alle VAU-REST-Aufrufe; `/fhir` (Medikation) getestet. |

Zusätzlich behoben, weil das Öffnen von Treffern den XDS-Download nutzt: `ExtrinsicHelper.getExtrinsicObject(response, uniqueId)`
(api-xds) lieferte für jede uniqueId den **ersten** Registry-Eintrag (`map(…).isPresent()`); `GET /xds-document/download/{uniqueId}`
legte dadurch ein Dokument unter Ordner und Namen eines anderen ab. Jetzt Vergleich der uniqueId (mit/ohne `urn:oid:`).

`Mhd` reicht die Query **roh** (`getRawQuery()`) weiter, damit ein `&`, `+` oder `#` im Suchtext den Query-String
nicht verändert. epa4all entfernt nur seine eigenen Parameter (`x-insurantid`, `x-konnektor`, `subject`,
`x-workplace`).

Beispiel:
```
GET /mhd/DocumentReference?patient.identifier=http://fhir.de/sid/gkv/kvid-10%7CX110624006&status=current
    &_content=Diabetes%20AND%20Insulin&_count=10&_total=accurate&x-insurantid=X110624006
→ GET https+vau://epa-as-1.ref.epa4all.de/epa/mhd/api/v1/fhir/DocumentReference?patient.identifier=…&status=current
    &_content=Diabetes%20AND%20Insulin&_count=10&_total=accurate   (Header x-insurantid, x-useragent)
```

## 4. UI5-Library `medunited.mio.fulltextsearch`

Kein MIO im engeren Sinn (kein `MioDescriptor`, nicht in der `MioRegistry`), aber gleiche Modulstruktur und
Auslieferung wie die MIO-Module (`/frontend/medunited/mio/fulltextsearch/`).

### 4.1 Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library `medunited.mio.fulltextsearch` |
| `DocumentSearch.js` | UI-freie Helfer: Query-Normalisierung, Request-Parameter, Auswertung von `Bundle.entry.search`, Snippet-HTML, Felder der DocumentReference |
| `view/FulltextSearch.view.xml`, `controller/FulltextSearch.controller.js` | Suchfeld, Hinweis-Button, Fehlermeldung, Trefferliste, Blättern |
| `i18n/i18n*.properties` | Texte de/en |

### 4.2 Modelle

- `mhd`: `sap.fhir.model.r4.FHIRModel` für `/mhd/`. Die App definiert es in `medunited/care/manifest.json`
  (dataSource `mhd`, `defaultQueryParameters: {_total: "accurate"}`); fehlt es, legt der Controller ein eigenes an.
  Die Liste bindet `mhd>/DocumentReference` mit `length: 10` (→ `_count=10`) und den Suchparametern als
  `parameters.request`.
- `search` (JSON): Patient, Suchtext, gesendete Anfrage, `offset`, `total`, Fehlertext und `matches`
  (Score/Fundstellen/Snippets je DocumentReference-ID aus `dataReceived`, weil das FHIRModel nur Ressourcen speichert).

### 4.3 Bedienung

- **Suchfeld** (Enter/Lupe): sucht ab Seite 1. Ohne Suchtext werden alle Dokumente gelistet
  (MHD-Suche ohne `_content`).
- **Normalisierung** (Frontend, nicht Backend): Begriffe ohne Operator werden mit `AND` verbunden, `NOT` nach einem
  Begriff wird zu `AND NOT`, offene Anführungszeichen werden geschlossen, Operatoren am Anfang/Ende entfallen.
  Weicht die gesendete Anfrage vom Eingabetext ab, steht sie unter dem Suchfeld.
- **Treffer**: Titel (`content.attachment.title`, sonst `description`), Typ · Format · Datum (`date`, sonst
  `attachment.creation`), Autoren (ohne „null“), Relevanz (Score) und Anzahl Fundstellen, Snippets
  (HTML escaped, `<mark>` → `<strong>`, weil `sap.m.FormattedText` kein `mark` erlaubt).
- **Blättern**: Kopfzeile „17 Treffer, angezeigt 1–10“, Buttons Zurück/Weiter mit „Seite x von y“ (`_offset`).
- **Fehler**: OperationOutcome der ePA als MessageStrip, z. B.
  „Suche fehlgeschlagen (HTTP 400): MSG_BAD_SYNTAX – Bad Syntax in _content – …“.
- **Treffer öffnen**: der Controller übergibt `{ id, uniqueId, title, contentType, url }` an den Handler der Seite
  (`setOpenHandler`).

### 4.4 Einbindung in die Patientenseite

- `Detail.view.xml`: neuer Abschnitt „Volltextsuche“ (`fulltextSearchSection`, zwischen Dokumente und Versicherung),
  erst sichtbar, wenn die Library geladen ist.
- `Detail.controller.js`: lädt die Library, erzeugt die View, setzt bei jedem Patientenwechsel die KVNR
  (`setPatient`) und öffnet Treffer (`_openFulltextHit`):
  1. Dokument mit Namen `<uniqueId>.<ext>` in der WebDAV-Dokumentliste des Patienten → Navigation wie aus der
     Dokumentliste (`patient-detail` mit `document`), Anzeige über `MioRegistry`/Viewer.
  2. Sonst `GET /xds-document/download/{uniqueId}?kvnr=…` (bestehender XDS-Download, legt das Dokument im
     WebDAV-Ordner ab), Dokumentliste neu laden, dann wie 1.
- Der MHD-Retrieve-Endpunkt (`/epa/mhd/retrieve/v1/content/…`) wird bewusst nicht genutzt: der XDS-Weg legt das
  Dokument mit Metadaten im WebDAV ab, alle Viewer arbeiten auf diesen Dateien.

## 5. Tests

| Test | prüft |
|---|---|
| `api-epa` `FhirProxyServiceTest` (+3) | Pfadumsetzung `fhir/…`, `mhd/…`; `_format` auch percent-encodiert |
| `api-xds` `ExtrinsicHelperTest` (3) | Registry-Eintrag zur uniqueId (nicht der erste), kein Teilstring-Treffer |
| `cxf-rt-transports-http-vau` `HTTPClientVauConduitTest` (4) | Request-Ziel der inneren Anfrage bleibt percent-encodiert |
| `rest-server` `MhdIT` (4, WireMock/VAU-Mock) | GET mit `_content` kommt exakt encodiert bei der ePA an, OperationOutcome 400 wird durchgereicht, POST `_search`, `x-insurantid` Pflicht |
| `FulltextSearchQUnitTest` (16 QUnit-Tests, headless Chrome) | `DocumentSearch` (Normalisierung, Parameter, Snippets/Escaping, Felder) und die View mit echtem FHIRModel gegen einen sinon-Fake-Server: Parameter, Treffer, Paging, Fehler, keine Treffer, leere Suche, Öffnen, Patientenwechsel |
| E2E (`E2E-TEST.md`) | echte ePA (REF) über den rest-server |

`FulltextSearchQUnitTest` mountet zusätzlich `frontend/webapp/sap/fhir` unter `/sap/fhir/` (sap.fhir ist nicht Teil
der OpenUI5-Webjar).

## 6. Offene Punkte

- Filter auf Metadaten (Typ, Kategorie, Zeitraum, Autor) – die ePA kann sie (`type`, `category`, `date`,
  `author.family`, …), die UI bietet sie noch nicht an.
- Sortierung nach Relevanz: die ePA sortiert nach Erstellungsdatum, `_sort` wird ignoriert.
- Tippfehler-Toleranz (Levenshtein 1) liefert in REF keine Treffer (`Impfng`) – bei der gematik/beim Hersteller klären.
- `Bundle.total` nur mit `_total=accurate` – nicht im IG beschrieben; bei Wegfall müsste das Paging auf
  `next`-Links umgestellt werden.
- `pageNumber` der Snippets (PDF) wird nicht angezeigt; PDF-Treffer gab es im Testdatenbestand nicht.
- Das Öffnen findet lokale Dokumente über den Dateinamen `<uniqueId>.<ext>`. Der XDS-Download benennt die Datei nach
  dem Slot `URI` des Registry-Eintrags; bei Dokumenten, die epa4all hochgeladen hat, ist das `<uniqueId>.xml`. Setzt
  ein anderes System einen anderen `URI`, findet die UI das Dokument nach dem Download nicht und meldet
  „Dokument … nach dem Download nicht gefunden“. Abhilfe wäre ein Download-Endpunkt, der den Dateipfad zurückgibt,
  oder der MHD-Retrieve (`content.attachment.url`) über `/mhd`.
- Der Fix in `HTTPClientVauConduit` ändert die innere Request-Zeile aller VAU-REST-Aufrufe auf die encodierte Form
  (z. B. `_include=MedicationRequest%3Amedication`); die Medikationsliste funktioniert damit in REF unverändert.
