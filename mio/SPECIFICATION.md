# Spezifikation: MIO-Module für epa4all

Status: Entwurf zur Review · Stand 2026-12-10 · Branch `feature/mio-modules`

## 1. Ziel

Für jedes strukturierte Dokument, für das die gematik im Repository
[`gematik/ePA-XDS-Document`, Branch `ePA-27`, `src/implementation_guides`](https://github.com/gematik/ePA-XDS-Document/tree/ePA-27/src/implementation_guides)
einen Implementation Guide (IG) veröffentlicht, entsteht in epa4all ein eigenes Maven-Modul, das

1. **Beispieldaten** enthält, die dem jeweiligen KBV-/gematik-Profil entsprechen und über
   `POST /xds-document/upload?kvnr=…&ig=<ig>` in die ePA hochgeladen werden können,
2. eine **UI5-Library** `medunited.mio.<name>` mitbringt, die das Dokument im
   [Object Page Floorplan](https://www.sap.com/design-system/fiori-design-web/v1-154/page-types/floorplans/object-page)
   (`sap.uxap.ObjectPageLayout`) darstellt,
3. **neue Dokumente anlegen** kann: dieselbe Object Page im Anlege-Modus; Arzt, Organisation und Patient
   werden immer aus dem Kontext gelesen (Kapitel 5.6), das Ergebnis wird als IG-konformes Dokument direkt
   in die ePA hochgeladen (Kapitel 5.5),
4. sich ohne Änderungen am Modul selbst in den Patienten-Controller
   (`frontend/webapp/medunited/care/controller/patient/Detail.controller.js`) einklinkt,
5. eine eigene **Library-Spezifikation** (`mio/<modul>/SPEC.md`) hat.

Begriff: Die gematik-Liste enthält neben echten KBV-MIOs (FHIR) auch eDMP-Datensätze (HL7 v3/CDA),
den eArztbrief, NFD/DPE/eMP (gematik-XML) und medizinische Bilder. Wir behandeln alle als „MIO-Modul“,
weil sie in der ePA gleich verwendet werden: IG wählen, hochladen, strukturiert anzeigen.

## 2. Bestandsaufnahme (was es schon gibt)

| Baustein | Ort | Bedeutung für MIO-Module |
|---|---|---|
| IG-Schemas | `api-xds/src/main/resources/ig-schema/ig-*.json` | Liefern formatCode, classCode, typeCode, mimeType je IG. `StructureDefinitionService` wählt das Schema über den Query-Parameter `ig` (Teilstring des Dateinamens). |
| Upload-REST | `rest-server/.../rest/xds/Upload.java` (`/xds-document/upload`) | Nimmt Rohdokument + `ig` entgegen, baut XDS-Metadaten aus dem IG, liefert Task-ID. Damit ist jedes Beispiel ohne weitere Backend-Änderung hochladbar. |
| Upload-Dialog | `frontend/.../base/control/fragments/uploadDialog.fragment.xml` | Statische IG-Auswahlliste. |
| Dokumentanzeige | `Detail.controller.js#_onMatched` | Wählt heute per Dateiname zwischen `VaccinationEditor`, `PdfViewer`, `CodeViewer`, `HtmlViewer`. |
| Frontend-Auslieferung | `frontend/pom.xml` kopiert `webapp/` nach `rest-server/frontend/`, das Vert.x unter `/frontend/*` ausliefert; `resourceroots` `medunited → ./medunited`. |

### Abgleich IG-Liste ePA-27 ↔ epa4all

In `api-xds` fehlen gegenüber ePA-27: `ig-eau_V_1_1-1.json`, `ig-eau_V_1_2.json`.
`ig-pdf_fallback_V_1.json` gibt es nur in epa4all. Achtung: Die Auswahl per `contains()`
würde bei `ig=eau_V_1_1` auch `ig-eau_V_1_1-1.json` treffen (HashMap-Reihenfolge, nicht deterministisch).
→ Wird im Modul `mio-eau` mit erledigt (exakter Abgleich `ig-<name>.json` vor Teilstring-Suche).

## 3. Modulliste

Ein Modul pro fachlichem Dokument; mehrere IG-Versionen desselben Dokuments landen im selben Modul
(eine Library kann mehrere Profilversionen anzeigen).

| # | Modul | UI5-Library | IG(s) | Format | Quelle Profile/Beispiele |
|---|---|---|---|---|---|
| 0 | `mio-common` | `medunited.mio.common` | – | – | gemeinsamer Code |
| 1 | `mio-vaccination` | `medunited.mio.vaccination` | `vaccination` | FHIR XML | `kbv.mio.impfpass` 1.1.0 (Simplifier) |
| 2 | `mio-childsrecord` | `medunited.mio.childsrecord` | `childsrecord`, `childsrecord_V1_0_1` | FHIR XML | `kbv.mio.kinderuntersuchungsheft` 1.0.x |
| 3 | `mio-mothersrecord` | `medunited.mio.mothersrecord` | `mothersrecord`, `mothersrecord_V_1_1_0` | FHIR XML | `kbv.mio.mutterpass` 1.0.0 / 1.1.0 |
| 4 | `mio-dentalrecord` | `medunited.mio.dentalrecord` | `dentalrecord` | FHIR XML | `kbv.mio.zaeb` 1.1.0 |
| 5 | `mio-epka` | `medunited.mio.epka` | `epka_V_1_0` | FHIR XML | `kbv.mio.patientenkurzakte` 1.0.0 |
| 6 | `mio-diga` | `medunited.mio.diga` | `diga_V_1_1` | FHIR XML / PDF | `kbv.mio.diga` 1.1.0 |
| 7 | `mio-eau` | `medunited.mio.eau` | `eau`, `eau_V_1_1`, `eau_V_1_1-1`, `eau_V_1_2` | FHIR XML | `kbv.ita.eau` 1.0.2 / 1.1.x / 1.2.x |
| 8 | `mio-eab` | `medunited.mio.eab` | `eab` | CDA XML (eArztbrief) | KBV RL eArztbrief |
| 9 | `mio-nfd` | `medunited.mio.nfd` | `nfd` | gematik XML | gematik NFDM |
| 10 | `mio-dpe` | `medunited.mio.dpe` | `dpe` | gematik XML | gematik NFDM (DPE) |
| 11 | `mio-emp` | `medunited.mio.emp` | `emp` | gematik XML | gematik eMP/AMTS |
| 12 | `mio-medical-image` | `medunited.mio.medicalimage` | `medical-image` | JPEG/PNG/TIFF/PDF | gematik |
| 13–23 | `mio-dmp-asthma`, `-brk`, `-copd`, `-cr`, `-depression`, `-dm1`, `-dm2`, `-hi`, `-khk`, `-ost`, `-rheuma` | `medunited.mio.dmp<name>` | `dmp_*_V_n` | HL7 v3 (eDMP) | [update.kbv.de › Medizinische-Dokumentationen](https://update.kbv.de/ita-update/Medizinische-Dokumentationen/) (`Schnittstelle_*.zip`, `xpm-dmp-*.zip`) |

Die elf eDMP-Module teilen sich viel (gleiches HL7-v3-Grundgerüst, gleiche Kopfdaten). Gemeinsamer
Code dafür kommt in `mio-common` (`medunited.mio.common.cda`), nicht in ein zwölftes Modul.

## 4. Aufbau eines Moduls

```
mio/
├── pom.xml                                 Aggregator (packaging pom), Parent = epa4all
├── SPECIFICATION.md                        dieses Dokument
├── mio-common/
│   ├── pom.xml                             erzeugt zusätzlich ein test-jar
│   ├── src/main/ui5/medunited/mio/common/  UI5-Library medunited.mio.common
│   ├── src/test/java/.../AbstractMioExampleTest.java   Java-Prüfung der Beispiele (HAPI strict, IG)
│   ├── src/test/java/.../AbstractUi5QUnitTest.java     QUnit-Seite in headless Chrome als JUnit-Tests
│   └── src/test/ui5/medunited/mio/common/test/         QUnit-Tests, QUnitReporter.js, Testdaten der Karten
└── mio-<name>/
    ├── pom.xml
    ├── SPEC.md                             Spezifikation der UI5-Library
    ├── src/main/resources/mio/<name>/examples/*.xml   Beispieldokumente (landen im JAR)
    ├── src/main/ui5/medunited/mio/<name>/  UI5-Library
    │   ├── library.js                      Lib.init, Name, Version, Abhängigkeiten
    │   ├── manifest.json                   sap.app/sap.ui5 + Abschnitt "medunited.mio" (s. 5.2)
    │   ├── MioDescriptor.js                Erkennung + Metadaten (s. 5.2)
    │   ├── i18n/i18n*.properties
    │   ├── view/<Name>ObjectPage.view.xml
    │   ├── controller/<Name>ObjectPage.controller.js
    │   ├── templates/*.xml                 Vorlagen für den Anlege-Modus (Dokument, wiederholbare Einträge)
    │   └── model/terminology.json          Codes aus den Value Sets des Pakets (erzeugt über tools/)
    ├── src/test/java/.../<Name>ExamplesTest.java
    ├── src/test/java/.../<Name>QUnitTest.java      erbt AbstractUi5QUnitTest
    └── src/test/ui5/medunited/mio/<name>/test/     unit.qunit.html, *.qunit.js
```

### 4.1 Maven

- `mio/pom.xml` wird im Root-`pom.xml` **nach** `frontend` und **vor** `rest-server` eingetragen.
- Jedes Modul kopiert in `process-resources` seine Library nach
  `${project.basedir}/../../rest-server/frontend/medunited/mio/<name>/` – analog zu `frontend/pom.xml`.
  Weil `frontend` beim `clean` das ganze Zielverzeichnis leert, muss die Reihenfolge im Reactor stimmen
  (bei `mvn -pl frontend clean install` die MIO-Module mitbauen: `-pl frontend,mio/...` oder `-am`).
- Beispiele liegen unter `src/main/resources/mio/<name>/examples`, damit Tests, ITs und spätere
  Demo-/Seed-Funktionen sie aus dem Classpath laden können. Zusätzlich werden sie nach
  `rest-server/frontend/medunited/mio/<name>/examples/` kopiert (Vorschauseite, manueller Upload).
- Tests (JUnit 5, HAPI FHIR `hapi-fhir-structures-r4` wie in `rest-server`):
  - jedes Beispiel ist wohlgeformt und (bei FHIR) mit HAPI parsebar,
  - das Bundle trägt das im IG erwartete Profil,
  - die im IG `ig-<name>.json` (aus `api-xds`, Classpath `ig-schema/`) vorgegebenen MIME-Typen
    passen zum Beispiel (`application/fhir+xml` usw.),
  - Pflichtinhalte, die die UI anzeigt, sind vorhanden (modulspezifisch).
- Profilvalidierung gegen das KBV-Paket (HL7 `validator_cli`) läuft während der Entwicklung
  manuell; der Befehl steht in der `SPEC.md` des Moduls. Kein Netzzugriff in normalen Builds.

### 4.2 Beispieldaten – Regeln

- Mindestens zwei Beispiele je Modul: eines „vollständig“ (alle Abschnitte, die die UI zeigt) und eines
  „minimal“ bzw. eine Variante (z. B. Nachtrag/Addendum, andere IG-Version).
- Ausschließlich fiktive Personen. Testversicherter ist `X110485291` (wie in den WireMock-ITs),
  damit Upload-Tests gegen die RU ohne Anpassung funktionieren.
- Wo die KBV offizielle Beispiele veröffentlicht, werden diese als Grundlage genommen und nur in den
  Personendaten angepasst; die Herkunft steht als XML-Kommentar im Kopf jeder Datei.
- FHIR-Beispiele werden als **XML** abgelegt, weil die IGs `application/fhir+xml` vorschreiben.
- Jedes Beispiel muss gegen die FHIR-R4-XSD validieren (`xmllint --schema fhir-single.xsd`) und sollte
  mit `validator_cli` gegen das KBV-Paket ohne `error` validieren (Terminologie-Warnungen zu
  SNOMED-Postkoordination sind zulässig und werden in der SPEC.md genannt). Ausführen des Validators
  braucht eine Freigabe; ist sie nicht erteilt, steht das in der SPEC.md unter „Offene Punkte“.

### 4.3 Tests

Jedes Modul hat zwei Testarten; beide laufen in `mvn test`:

| Test | prüft | Werkzeug |
|---|---|---|
| `<Name>ExamplesTest` (erbt `AbstractMioExampleTest`) | jedes Beispiel und die Ausgabe des Anlege-Modus (`*-created-by-ui.xml`): wohlgeformt, HAPI strict, Bundle-Profil, Pflichtelemente, MIME-Typ passt zum IG | JUnit, HAPI FHIR |
| `<Name>QUnitTest` (erbt `AbstractUi5QUnitTest`) | die UI5-Library im Browser: Erkennung (`MioDescriptor`), Anzeige der Beispiele (Formatter, Tabellen, ausgeblendete Abschnitte), Anlege-Modus (Vorlage aus dem Kontext, Auswahl von Codes, Pflichtfelder, erzeugtes XML, Zusatzdaten) | QUnit 2 aus der OpenUI5-Webjar, headless Chrome |

`AbstractUi5QUnitTest` startet einen lokalen HTTP-Server (OpenUI5 aus `org.webjars:openui5`, dazu `src/main/ui5`,
`src/test/ui5` und `src/main/resources/mio` des Moduls und von `mio-common`), öffnet
`medunited/mio/<name>/test/unit.qunit.html` in headless Chrome und meldet jeden QUnit-Test als eigenen JUnit-Test
(`QUnitReporter.js` schickt die Ergebnisse per POST zurück). Chrome wird über `-Dchrome.bin`, `CHROME_BIN` oder den
`PATH` gefunden; ohne Chrome werden die QUnit-Tests übersprungen, mit `-Dmio.qunit.required=true` (CI) schlagen sie
fehl. Zeitlimit `-Dmio.qunit.timeout=<Sekunden>` (Standard 120).

Regeln für QUnit-Tests:
- `mio-common` testet `FhirXml`, `MioContext` (mit den Testkarten unter `test/data`), `AuthorStore` und die Formatter.
- Jedes Modul testet seine Object Page als echte View (`XMLView.create`, gerendert in `#content`), bedient sie über
  ihre Controls und prüft das hochgeladene XML über den `submit`-Rückruf des Kontexts. Meldungen (`MessageBox`,
  `MessageToast`) werden mit sinon ersetzt; Local Storage wird vor und nach jedem Test geleert.
- Keine Server-Aufrufe außer den statischen Dateien der Library (wie im Betrieb, Kapitel 5.2).

## 5. UI5-Architektur

### Grundsatz: Das Dokument ist das Modell

**Keine Mapper, keine Builder.** Die View bindet direkt auf das Dokument; der Anlege-Modus bearbeitet ein
Dokument, das aus einer Vorlage entsteht, und lädt es so hoch, wie es ist. Das Modell richtet sich nach dem
Datenformat:

| Daten | UI5-Modell |
|---|---|
| FHIR-XML-Dokumente (Impfpass, Mutterpass, U-Heft, Zahnbonusheft, Patientenkurzakte, Laborbefund, …) | `sap.ui.model.xml.XMLModel` auf dem Dokument |
| andere XML-Dokumente (eAB/CDA, eDMP/HL7 v3, NFD, DPE, eMP) | `sap.ui.model.xml.XMLModel` auf dem Dokument |
| JSON-Dokumente und -Daten (Terminologie, Zustand der View) | `sap.ui.model.json.JSONModel` |
| Ressourcen eines FHIR-Servers (z. B. ePA-FHIR-Dienste über `/fhir/`) | `sap.fhir.model.r4.FHIRModel` |

Das `FHIRModel` (openui5-fhir) arbeitet gegen einen FHIR-REST-Server; ein einzelnes MIO-Dokument aus der ePA ist
kein Server, deshalb dafür das `XMLModel`.

Regeln für das `XMLModel`:
- Pfade sind die FHIR-Elementnamen, Werte stehen in `@value`: `{mio>resource/Patient/birthDate/@value}`.
- Listen eines Ressourcentyps: `items="{path: 'mio>/entry', filters: [{path: 'resource/Immunization/id/@value',
  operator: 'NE', value1: ''}]}"`; Extensions über einen Filter auf `@url`.
- Keine numerischen Indizes auf Elemente, die fehlen können (`note/1`, `extension/0`): das `XMLModel` bricht
  daran ab. Indizes nur auf garantierte Elemente (`/entry/0` = Composition).
- Referenzen (`urn:uuid:…`) und berechnete Anzeigewerte (Alter, Anzahl, letzte Impfung) über Formatter.
- Die Bindungen auf Dokumentpfade sind die Namenskonvention aus Kapitel 5.7 – es gibt keine eigenen Namen.

Anlegen mit Vorlagen (`templates/*.xml`):
- Eine Vorlage ist ein gültiges Dokument des Profils ohne fachliche Einträge, mit allen festen Werten
  (Profile, Codes, Extensions wie Entry_Type, Attester, `data-absent-reason`) und leeren Feldern (`value=""`).
- Platzhalter (`FhirXml.fill`): `{{patient.name.family}}` (Wert aus `mContext`, XML-escaped),
  `{{#a.b}}…{{/a.b}}` bzw. `{{^a.b}}…{{/a.b}}` (nur wenn vorhanden bzw. leer), `{{uuid:name}}`, `{{now}}`, `{{today}}`.
- Wiederholbare Einträge (z. B. eine Impfung) sind eigene Vorlagen, die `FhirXml.addEntry` an das Bundle und an
  die Composition-Section hängt; `removeEntry` entfernt beides.
- Vor dem Hochladen entfernt `FhirXml.prune` auf einer Kopie leere Werte, leere Elemente und Identifier/Codings
  ohne Wert und gleicht `humanname-own-name` an den bearbeiteten Nachnamen an; `beforeSave` der Library erledigt
  den Rest (z. B. `data-absent-reason` nur bei fehlender Dosis).

### 5.1 `medunited.mio.common`

| Datei | Aufgabe |
|---|---|
| `library.js` | Library-Definition, hängt von `sap.m`, `sap.uxap`, `sap.ui.layout` ab |
| `fhir/FhirXml.js` | `parse`, `serialize`, `fill` (Vorlagen), `parseElement`, `prune`, `resolve` (Referenz → Ressource), `fullUrl`, `resourcePath`, `addEntry`, `removeEntry`, `uuid`, `dateTime` |
| `controller/MioObjectPageController.js` | Basis-Controller: Modelle `mio` (XMLModel), `view` (JSONModel `{ editMode, source, error }`), i18n; `setDocument(sXml)`, `startCreate(mContext)`, `onMioSave`/`onMioCancel`, Pflichtfeldprüfung über `fieldGroupIds="mioRequired"`, Zusatzdaten; Formatter `fmtDate`, `fmtGender`, `fmtAge`, `fmtReference`, `fmtCodingKey`; `setCoding` |
| `MioContext.js` | Reine Funktionen ohne Requests: `cards(GetCardsResponse)`, `certificate(ReadCardCertificateResponse)` (DER-Leser für Subject und Admission-Extension), `practitioner(card, cert)`, `organization(card, cert)` → FHIR-Namen (Kapitel 5.7) |
| `AuthorStore.js` | Zusatzdaten im Local Storage je Karte (Kapitel 5.6) |
| `view/CreateFooter.fragment.xml` | Footer des Anlege-Modus („In ePA hochladen“, „Abbrechen“) |
| `view/SourceSection.fragment.xml` | Letzter Object-Page-Abschnitt „Quelldokument“ mit `sap.ui.codeeditor.CodeEditor` (read-only) |

### 5.2 Vertrag zwischen Library und Frontend

Jede Library liefert ein Modul `medunited/mio/<name>/MioDescriptor.js`:

```js
{
  id: "vaccination",                       // == Modulname ohne "mio-"
  title: "Impfpass",                       // für Upload-Dialog und Dokumentliste
  library: "medunited.mio.vaccination",
  igs: ["vaccination"],                    // Werte für ?ig=
  mimeType: "application/fhir+xml",        // Content-Type beim Upload
  viewName: "medunited.mio.vaccination.view.VaccinationObjectPage",
  canCreate: true,                         // Object Page unterstützt startCreate (Kapitel 5.5)
  createTitle: "Impfeintrag erfassen",
  examples: ["examples/vaccination-prime-full.xml", ...], // relativ zur Library, für Vorschau/Upload-Tests
  matches: function (oXmlDocument, sFileName) { ... }, // true, wenn diese Library das Dokument anzeigen kann
  // optional:
  igFor: function (oXmlDocument) { ... },  // IG eines angelegten Dokuments, wenn die Library mehrere Versionen hat
  binary: true,                            // Binärdokument (medizinische Bilder): der Host übergibt Bytes
  mimeTypes: ["image/jpeg", ...],          // bei binary: alle MIME-Typen des IG
  matchesContent: function (vBytes, sFileName, mDocumentEntry) { ... }, // bei binary statt matches
  signature: { required: true, mimeType: "application/pkcs7-mime", igs: [...] } // IGs, die eine QES verlangen
}
```

`matches` prüft inhaltlich (z. B. `Bundle/meta/profile` beginnt mit
`https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_Vaccination_Bundle_Entry`), nicht über Dateinamen.

Der View-Controller erbt von `MioObjectPageController` und implementiert `getI18nBundleName()`; mit `canCreate`
zusätzlich `getCreateTemplate()` (Pfad der Dokumentvorlage) und bei Bedarf die Hooks `onCreated()` (z. B. ersten
Eintrag anlegen), `beforeSave(oDocCopy)` (profilspezifische Bereinigung, Fehler per `throw`) und
`getAdditionalData()` (Zusatzdaten, Kapitel 5.6).

**Server-Daten werden injiziert.** Libraries rufen keinen Server auf: weder Konnektor noch WebDAV noch ePA.
Was sie brauchen, gibt ihnen der Host (Frontend bzw. Vorschauseite): das Dokument (`setDocument(sXml)`), den
Kontext und die Rückrufe (`startCreate({ patient, coverage, practitioner, organization, submit, cancel })`).
`submit(vContent, mOptions)`: `vContent` ist der XML-Text bzw. bei Binärdokumenten ein `Blob`; `mOptions`
(optional) `{ mimeType, fileName }`. Eigene
statische Dateien der Library (Vorlagen, `terminology.json`) lädt sie selbst.

### 5.3 Object Page – Gestaltungsregeln (gelten für alle Libraries)

Gemäß Fiori Object Page Floorplan:

- **Header Title** (`ObjectPageDynamicHeaderTitle`): Dokumenttitel (z. B. „Impfpass“), Untertitel
  Patient·Geburtsdatum, rechts Status-Kennzeichen (z. B. Erst-/Nachtrag) und Ausstellungsdatum.
- **Header Content**: 3–5 Key Facts (`ObjectStatus`/`ObjectNumber`), z. B. Anzahl Impfungen, letzte Impfung,
  ausstellende Einrichtung. Keine Tabellen im Header.
- **Anchor Bar** mit Sections in fachlicher Reihenfolge; `useIconTabBar="false"`, `upperCaseAnchorBar="false"`.
- Listen als `sap.m.Table` (responsive, `popinLayout="GridSmall"`), Einzelobjekte als `SimpleForm`/`Form`.
- Letzte Section immer „Quelldokument“ (gemeinsames Fragment).
- Anzeige und Anlegen in derselben Object Page (Fiori: Edit-/Create-Modus mit Footer-Toolbar). Ein in der
  ePA gespeichertes Dokument wird nicht verändert – Korrekturen sind fachlich neue Dokumente (z. B. Nachtrag).
- Alle Texte über i18n (`i18n.properties` = Deutsch, `i18n_en.properties`).
- Leere Abschnitte werden ausgeblendet (Formatter auf das Dokument, z. B. Anzahl der Einträge eines Typs).

### 5.4 Integration in den Patienten-Controller

Einmalige Änderungen im Frontend (Teil von Schritt 1):

1. `frontend/webapp/medunited/care/mio/MioRegistry.js`
   - Liste der Library-Namen (je Modul eine Zeile),
   - `detect(sXml, sFileName)` → lädt die `MioDescriptor`s (`sap.ui.require`), gibt den ersten Treffer zurück,
   - `detectContent(oArrayBuffer, sFileName, mDocumentEntry)` → wie `detect`, aber für Bytes: binäre Libraries
     prüfen per `matchesContent`, alle anderen bekommen den nach der XML-Deklaration dekodierten Text
     (`decodeText`, z. B. ISO-8859-15 bei NFD, DPE, eMP); Ergebnis `{ descriptor, content }`,
   - `igFor(oDescriptor, vContent)` → IG für den Upload eines angelegten Dokuments (`descriptor.igFor` oder `igs[0]`),
   - `createView(oDescriptor)` → lädt die Library (`library.js`) und erzeugt die View,
   - `getUploadOptions()` → IG-Liste für den Upload-Dialog inkl. MIME-Typ.
2. `Detail.controller.js#_onMatched`: XML-Dokumente werden zuerst der Registry angeboten; nur ohne Treffer
   fällt es auf `CodeViewer` zurück. Der bisherige Sonderweg über `indexOf("vaccination")` → `VaccinationEditor`
   entfällt (die alte View bleibt bis zur Abnahme liegen und wird danach gelöscht).
3. Upload: Ist für das gewählte IG ein MIO-Modul registriert, wird dessen `mimeType` als `Content-Type`
   gesendet (Browser liefern für `.xml` sonst `text/xml`, das IG verlangt `application/fhir+xml`).
4. `index.html`: `sap.uxap` und `sap.ui.codeeditor` in `data-sap-ui-libs` nicht nötig – werden von den Libraries
   bei Bedarf nachgeladen. Der vorhandene `resourceroots`-Eintrag `medunited` deckt `medunited.mio.*` ab.

5. `frontend/webapp/mio-preview.html` (+ `medunited/care/mio/MioPreview.js`): zeigt alle Beispiele aller
   registrierten Libraries ohne Konnektor/ePA – für Entwicklung und Review
   (`/frontend/mio-preview.html`, optional `?doc=medunited/mio/<name>/examples/<datei>.xml`).

Neue Module fügen danach **nur** ihren Descriptor (`medunited/mio/<name>/MioDescriptor`) in `MioRegistry.js` hinzu.

### 5.5 Anlegen neuer Dokumente

Ablauf (Patienten-Detailseite → Button „Neues Dokument“):

1. `MioRegistry.getCreatableDescriptors()` – bei mehreren Libraries wählt man per `ActionSheet`.
2. Der Detail-Controller lädt den Kontext (`MioRegistry.loadContext`, Kapitel 5.6) und ruft
   `MioRegistry.createNewView(oDescriptor, mContext)`; das erzeugt die View und ruft `controller.startCreate(mContext)`.
   Die View erscheint in der dritten Spalte (`ThreeColumnsEndExpanded`).
3. `startCreate` füllt die Vorlage der Library mit `mContext`, setzt das Ergebnis ins `XMLModel` und ergänzt
   leere Felder um gespeicherte Zusatzdaten. Patient, Arzt und Organisation sind damit vorbelegt und **editierbar**.
4. „In ePA hochladen“: Pflichtfelder prüfen (`fieldGroupIds="mioRequired"`, rote Felder + Meldung) → Kopie des
   Dokuments → `beforeSave` → `FhirXml.prune` → `serialize` → `mContext.submit(sXml)`.
5. `submit` im Detail-Controller lädt wie der Upload-Dialog hoch (`POST /xds-document/upload?ig=<MioRegistry.igFor>`,
   `Content-Type` = `mOptions.mimeType`, sonst Typ des `Blob`, sonst `mimeType` des Descriptors) und wartet über `_pollUploadTask` auf das Ergebnis.
   Nach Erfolg speichert die Library die Zusatzdaten und zeigt das neue Dokument im Anzeigemodus.

Regeln:
- Die Vorlage enthält nur Elemente, die das Profil erlaubt, und alle Pflichtelemente (min ≥ 1 im Differential).
- Codes ausschließlich aus den Value Sets des Pakets: `model/terminology.json`, erzeugt mit einem Skript unter
  `tools/` (reproduzierbar, im Repo).
- Ein mit dem Anlege-Modus erzeugtes Dokument liegt als `*-created-by-ui.xml` unter den Beispielen; die Java-Tests
  parsen es strikt und prüfen die Pflichtelemente. Erzeugt wird es über die Vorschauseite (`?create`).
- Die Vorschauseite bietet „<createTitle>“ ohne ePA an (`?create`); das „Hochladen“ legt das XML dort nur in
  `window.mioPreviewCreated` ab.

### 5.6 Kontext: Arzt, Organisation und Patient

**Regel: Arzt, Organisation und Patient werden immer aus dem Kontext vorbelegt und nie aus einem früheren
Dokument übernommen.** Im Anlege-Modus sind alle ihre Felder editierbar; was man ändert, gilt nur für dieses
Dokument und wird nicht auf die Karte oder die Versichertendaten zurückgeschrieben. Angaben, die ein Profil
verlangt, die aber nicht auf den Karten stehen, sind **Zusatzdaten** und werden im Local Storage gespeichert.
Das gilt für alle MIO-Module.

| Objekt | Kontextquelle | Inhalt |
|---|---|---|
| Patient | Versichertenstammdaten (`local/PersoenlicheVersichertendaten.xml` im WebDAV-Ordner, gelesen über VSDM bei gesteckter eGK) | KVNR, Vorname, Nachname, Titel, Geburtsdatum, Geschlecht |
| Organisation | **ausschließlich die SMC-B**: `GetCards` und `ReadCardCertificate` (C.AUT) der in den Einstellungen gewählten Karte | Name (Subject `O`/`CN`), Telematik-ID (Admission `registrationNumber`), Institutionstyp (`professionOID`), Anschrift, soweit im Subject (`street`, `postalCode`, `L`) |
| Arzt | **ausschließlich der eHBA**: `GetCards` und `ReadCardCertificate` (C.AUT) des gesteckten eHBA | Titel, Vorname, Nachname (Subject `title`, `givenName`, `surname`), Telematik-ID, Berufsgruppe (`professionOID`) |

Andere Quellen für Arzt und Organisation – Verzeichnisdienst (VZD), KIM-LDAP, Praxis-Konfiguration im Backend –
werden **nicht** verwendet.

Zusatzdaten (Local Storage, `AuthorStore.js`):
- Schlüssel ist die **Telematik-ID der Karte**: `medunited.mio.Practitioner.<Telematik-ID eHBA>` bzw.
  `medunited.mio.Organization.<Telematik-ID SMC-B>`; ein anderer eHBA bzw. eine andere SMC-B bringt eigene
  Zusatzdaten mit.
- Werte werden unter ihrem Dokumentpfad relativ zur Ressource gespeichert (`qualification/code/coding/code/@value`,
  `telecom/value/@value`, `address/postalCode/@value`); die Library legt die Pfade in `getAdditionalData()` fest.
- Beim Anlegen füllen sie nur leere Felder – ein Wert von der Karte hat Vorrang. Gespeichert wird nach
  erfolgreichem Hochladen.
- Keine Patientendaten im Local Storage.

Konnektor als REST: **Kein eigener Kontext-Endpunkt.** Das Backend gibt die Konnektor-Operationen 1:1 als REST
zurück; die Antworten sind die JAXB-Objekte der gematik-WSDL als XML. Die URL entsteht mechanisch aus
`<Service>#<Operation>`: Service ohne „Service“, Operation ohne „Get“, beides klein, durch `/` getrennt.

| Konnektor-Operation | REST | Parameter | Antwort | Stand |
|---|---|---|---|---|
| EventService#GetCards | `GET /event/cards` | `x-konnektor`, `cardType` (`HBA`, `SMC-B`, …) | `GetCardsResponse` | vorhanden (`serviceport/Event.java`) |
| CertificateService#ReadCardCertificate | `GET /certificate/readcardcertificate` | `x-konnektor`, `cardHandle`, `certRef` (mehrfach: `C.AUT` Standard, `C.ENC`, `C.SIG`, `C.QES`), `crypt` (`ECC` Standard, `RSA`) | `ReadCardCertificateResponse` | neu (`serviceport/Certificate.java`, `KonnektorClient#readCardCertificate`) |

Context (Mandant, Clientsystem, Arbeitsplatz) kommt aus der Benutzerkonfiguration; kein automatisches PIN-Verify,
kein stiller Wechsel ECC→RSA. Weitere Operationen folgen derselben Regel, z. B. CardService#GetPinStatus →
`card/pinstatus`, CertificateService#VerifyCertificate → `certificate/verifycertificate`.

Umsetzung im Frontend (Host, nicht in den Libraries):
- `MioRegistry.loadContext({ patient, cardsUrl, certificateUrl, hbaIccsn, smcbIccsn })` ruft `event/cards` für
  HBA und SMC-B, wählt die Karte über die ICCSN (sonst die erste), ruft `certificate/readcardcertificate` und
  wertet beides mit `MioContext` aus. Ergebnis `{ patient, practitioner, organization }` mit FHIR-Namen.
- Ohne lesbaren eHBA bzw. SMC-B (keine Telematik-ID, kein Name) bricht das Anlegen mit Meldung ab.
- Die Vorschauseite nutzt dieselbe Funktion mit festen Testantworten
  (`frontend/webapp/medunited/care/mio/test/{hba,smcb}-{getcards,readcardcertificate}.xml`, fiktive, selbst
  signierte Zertifikate) und der Testversicherten `X110485291`.

Abbildung auf die Profile (Details in der `SPEC.md` des Moduls):
- **Arzt-Identifier:** Telematik-ID des eHBA (bei KBV-Profilen Slice `id`, Typ `ESN`). Die LANR steht nicht auf
  der Karte und wird nicht erfasst.
- **Qualifikation:** Verlangt ein Profil eine Qualifikation aus einem Value Set, wird sie daraus gewählt und als
  Zusatzdatum des eHBA gespeichert.
- **Anschrift der Einrichtung:** aus dem SMC-B-Zertifikat, fehlende Teile (z. B. PLZ, Ort) als Zusatzdaten der SMC-B.

### 5.7 Namenskonvention: englische FHIR-Namen

**Variablen, Properties, Modellpfade, Parameter und Feldnamen in JavaScript und Java tragen die englischen Namen
aus FHIR R4** – keine deutschen Begriffe, keine KBV-Slice-Namen, keine eigenen Abkürzungen. Im `XMLModel` ergibt
sich das von selbst (die Pfade sind die Elementnamen); die Regeln gelten für alles, was kein Dokumentpfad ist:
Kontext (`mContext`), Vorlagen-Platzhalter, Zusatzdaten und Tests.

1. Ressourcen in camelCase: `patient`, `practitioner`, `practitionerRole`, `organization`, `immunization`.
2. Elemente wie in FHIR: `name.family`, `name.given`, `name.prefix`, `birthDate`, `gender`, `address`, `telecom`.
3. Vereinfachen ist erlaubt, Umbenennen nicht: ein Einzelwert statt eines Arrays, der Name bleibt.
4. Identifier unter `identifier`, Schlüssel nach dem NamingSystem: `identifier.kvid10`, `identifier.telematikId`,
   `identifier.lanr`, `identifier.bsnr`, `identifier.efn`.
5. Telecom nach `ContactPoint.system`: `telecom.phone`, `telecom.email`.
6. Adressen: `address.line`, `address.postalCode`, `address.city`, `address.country`
   (Teile nach ISO-21090: `streetName`, `houseNumber`).
7. Nur angezeigte, berechnete Werte heißen klar (`age`, `lastOccurrenceDateTime`) und gehen nie ins Dokument.
8. Ausnahmen: Konnektor-Rohdaten behalten die WSDL-Namen (`CardHandle`, `Iccsn`, `CardHolderName`), X.509 die
   X.500-Namen; übersetzt wird nur in `MioContext.js`.

Beispiel `mContext`:

```js
{
  patient: {
    identifier: { kvid10: "X110485291" },
    name: { family: "Musterfrau-Test", given: "Erika", prefix: "" },
    birthDate: "1987-11-23",
    gender: "female",
    address: { line: "Teststraße 1", postalCode: "10117", city: "Berlin", country: "D" } // aus der VSD
  },
  coverage: {                                // aus AllgemeineVersicherungsdaten (VSD)
    type: "GKV",
    payor: { identifier: { iknr: "109500969" }, display: "Test GKV-SV" },
    period: { start: "2020-01-23", end: "" },
    // VSD-Felder ohne FHIR-Entsprechung behalten den VSD-Namen (für eDMP):
    versichertenart: "1", wop: "38", besonderePersonengruppe: "", dmpKennzeichen: ""
  },
  practitioner: {
    identifier: { telematikId: "1-20014600000000000000-TEST" },
    name: { prefix: "Dr. med.", given: "Hans", family: "Topp-Glücklich" },
    professionOID: "1.2.276.0.76.4.30"
  },
  organization: {
    identifier: { telematikId: "1-2-ARZTPRAXIS-TEST01" },
    name: "Praxis Dr. med. Hans Topp-Glücklich",
    address: { line: "Musterstr. 1", postalCode: "64283", city: "Darmstadt", country: "D" }
  },
  submit: function (sXml) { … },   // vom Host
  cancel: function () { … }
}
```

## 6. Vorgehen

1. **Schritt 1 (dieser Stand, zur Review):** `mio/pom.xml`, `mio-common`, `mio-vaccination`
   inkl. Beispiele, Tests, Library-Spezifikation, Anzeige- und Anlege-Modus und Frontend-Integration.
2. **Review.** Anpassungen am Muster fließen in diese Spezifikation und in `mio-common` ein,
   bevor parallelisiert wird.
3. **Schritt 2:** Je Modul ein Agent (Worktree-Isolation, damit sich die Änderungen an `mio/pom.xml`
   und `MioRegistry.js` nicht überschneiden; die beiden Zeilen werden beim Zusammenführen ergänzt).
   Auftrag je Agent:
   1. *Recherche*: IG-Datei lesen, KBV-/gematik-Paket und offizielle Beispiele beschaffen
      (Simplifier, mio.kbv.de, update.kbv.de), fachliche Abschnitte des Dokuments bestimmen.
   2. `SPEC.md` der Library schreiben (Sections, Felder je Section, Mapping-Tabelle Quelle → Anzeige,
      Erkennung, offene Punkte) – nach dem Muster von `mio-vaccination/SPEC.md`.
   3. Beispiele erstellen und validieren.
   4. Library (Anzeige + Anlegen) + Tests implementieren, `mvn -pl mio/mio-<name> -am verify` grün.
   Anlegen ist Pflicht für die FHIR-MIOs (2–7) und das eDMP; für eAB, NFD, DPE, eMP und medizinische Bilder
   entscheidet die Recherche, ob ein Anlege-Modus sinnvoll ist (Signaturpflicht, Erzeugung im PVS) – das Ergebnis
   steht in der SPEC.md des Moduls.
   Empfohlene Staffelung, um Kosten und Kollisionen zu begrenzen: Welle A FHIR-MIOs (2–7),
   Welle B XML-Formate (8–12), Welle C eDMP (13–23, erst ein DMP als Vorlage, dann die übrigen zehn).
4. **Schritt 3:** Zusammenführen, Ende-zu-Ende-Test: jedes Beispiel über den Upload-Dialog gegen die RU
   hochladen, in der Dokumentliste öffnen, Object Page prüfen.

## 7. Abnahmekriterien je Modul

- [ ] `mvn -pl mio/mio-<name> -am verify` ist grün, Java-Tests und QUnit-Tests (Kapitel 4.3) laufen, nicht übersprungen.
- [ ] Beispiele validieren mit `validator_cli` gegen das offizielle Paket ohne Fehler.
- [ ] Upload eines Beispiels über den Dialog (IG vorbelegt, richtiger Content-Type) liefert Task-Status „erfolgreich“.
- [ ] Nach dem Upload öffnet die Dokumentliste das Dokument in der Object Page des Moduls.
- [ ] Alle Sections aus der `SPEC.md` sind sichtbar und mit Beispieldaten gefüllt; das Minimalbeispiel zeigt keine leeren Sections.
- [ ] Texte deutsch und englisch vorhanden.
- [ ] Variablen und Modellpfade folgen der FHIR-Namenskonvention (Kapitel 5.7).
- [ ] Kein Mapper, kein Builder: die View bindet auf das Dokument (Kapitel 5, Grundsatz), die Library ruft keinen Server.
- [ ] Anlege-Modus (falls `canCreate`): Arzt, Organisation und Patient sind aus dem Kontext vorbelegt und
      editierbar (Kapitel 5.6); fachliche Pflichtfelder werden geprüft, das erzeugte Dokument parst strikt,
      enthält alle Pflichtelemente der Profile und wird nach dem Hochladen in der Object Page angezeigt.

## 8. Offene Punkte

- Signierte Dokumente (`application/pkcs7-mime`): Anzeige setzt voraus, dass das Backend die Signatur entfernt
  bzw. den Inhalt liefert. Aktuell nicht Teil des Auftrags.
- Lokale Entwicklung mit `ui5 serve` (`frontend/ui5.yaml`) sieht die MIO-Libraries nicht; entweder per
  `rest-server` testen oder später eine `ui5.yaml`-Middleware ergänzen.
- ~~`contains()`-Auswahl im `StructureDefinitionService`~~: erledigt mit `mio-eau` (exakter Dateiname zuerst,
  Test `StructureDefinitionServiceTest`).
- Hochladen pro Dokumenttyp: `EpaFileUploader` nimmt `formatCode`/`typeCode` des ersten IG-Elements; beim U-Heft
  bekommen Teilnahmekarte und Elternnotiz damit die Werte der Untersuchung.
- Profilvalidierung (`validator_cli`) der Beispiele und der Anlege-Ausgabe: in dieser Sitzung nicht ausgeführt
  (Ausführen des heruntergeladenen Validators wurde nicht freigegeben). Geprüft sind FHIR-R4-XSD und HAPI strict.
- `certificate/readcardcertificate` gegen den echten Konnektor geprüft (2026-12-10, SMC-B der RU): C.AUT ist ohne
  PIN lesbar, das Subject enthält Name, Anschrift (`street`, `postalCode`, `L`) und Telematik-ID. Ein eHBA war
  nicht gesteckt; dessen Subject-Felder (Titel?) sind noch zu prüfen.
- Auswahl des eHBA bei mehreren gesteckten Karten: das Frontend liest die ICCSN aus Local Storage (`hbaIccsn`),
  eine Auswahl in den Einstellungen fehlt noch.
- `openapi.yaml` um `certificate/readcardcertificate` ergänzen.
- Anlegen ohne Signatur (QES/`application/pkcs7-mime`): das Dokument wird unsigniert als `application/fhir+xml`
  eingestellt, so wie es die IGs zulassen.
- QES vor dem Hochladen: eAU ab `eau_V_1_1-1` verlangt `application/pkcs7-mime` (`descriptor.signature`), NFD und
  eArztbrief fachlich eine QES. Dafür bräuchte der Host `SignatureService#SignDocument` als REST
  (`signature/signdocument`) und ein Entpacken signierter Dokumente vor `matches`.
- Nur noch lesbar: `ig-emp.json` (ePA-27, `clientReadOnlyFromDate` 2026-10-31) und `ig-eab.json` (2026-04-01);
  `mio-emp` und `mio-eab` zeigen daher nur an. Die IG-Dateien in `api-xds` sind auf älterem Stand.
- Medizinische Bilder als PDF erkennt `mio-medical-image` nur mit XDS-`classCode` `BIL`; die Dokumentliste reicht
  die XDS-Metadaten noch nicht an `detectContent` weiter, solche PDFs öffnet weiter der PDF-Viewer.
- `XMLModel` mit verschachtelten Listen nach dem Entfernen von Einträgen: mehrere Libraries fangen veraltete
  Kontexte lokal ab (`_getChildElementsByTagName`); gehört in `MioObjectPageController`.
- Ende-zu-Ende gegen die RU (2026-12-10) nicht möglich: am Konnektor steckten nur SMC-B und SMC-KT (kein eHBA,
  keine eGK), und `epa-as-*.dev.epa4all.de` war ohne TI-Namensauflösung (`/etc/hosts`-Einträge auskommentiert)
  nicht erreichbar. Geprüft sind Konnektor-REST (`event/cards`, `certificate/readcardcertificate`), Anzeige aller
  Beispiele im Frontend-Build und die Sperre des Anlegens ohne eHBA.
