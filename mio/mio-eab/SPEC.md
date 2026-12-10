# Spezifikation UI5-Library `medunited.mio.eab` (eArztbrief)

Modul `mio/mio-eab` · nach dem Muster von `mio/mio-vaccination/SPEC.md` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Elektronischer Arztbrief (eArztbrief) nach § 383 SGB V |
| Rechtsgrundlage | KBV Richtlinie eArztbrief (17.05.2024) – <https://www.kbv.de/documents/infothek/rechtsquellen/weitere-vertraege/praxen/telemedizin/rl-earztbrief.pdf> |
| Systemvorgaben | KBV Anforderungskatalog eArztbrief 2.14 (13.02.2026), Prüfpaket eArztbrief – <https://update.kbv.de/ita-update/Abrechnung/eArztbrief/> |
| Format der XML-Datei | VHitG „Implementierungsleitfaden Arztbrief auf Basis der HL7 CDA Release 2“ 1.50 (12.05.2006, Dokumenten-OID 1.2.276.0.76.3.1.13.7.5) – <https://wiki.hl7.de/index.php?title=IG:Arztbrief_2006>; Schema: unverändertes HL7 CDA R2 (`POCD_MT000040`) |
| Ablage in der ePA | gematik `DischargeLetterContainer` (`PHR_Common.xsd`, Namespace `http://ws.gematik.de/fa/phr/v1.1`) mit `PDF` und `CDA` (beide base64, Attribut `level` 1–3) – <https://github.com/gematik/ePA-XDS-Document/blob/ePA-27/src/schema/PHR_Common.xsd> |
| ePA-IG | `ig-eab.json` (epa4all: igVersion 3.0.0; ePA-27: 3.0.3) |
| formatCode | `urn:gematik:ig:Arztbrief:r3.1` |
| classCode / typeCode | `BRI` (Brief) / `BERI` (Arztberichte) |
| MIME-Typ beim Upload | `application/xml` (einziger Wert des IG) |

Ein eArztbrief besteht laut Richtlinie aus einem **PDF/A** (enthält alle Informationen des Briefes, QES mit dem eHBA)
und einer **XML-Datei** nach VHitG 1.50, die sich auf Patient, Versicherung und Absender beschränken darf (leerer Body
zulässig). In der ePA liegen beide in einem `DischargeLetterContainer`. Die CDA kann auf drei Ebenen vorliegen:

- **Level 1**: nur Kopfdaten; der Body (`nonXMLBody`) verweist auf das PDF oder trägt es selbst (base64),
- **Level 2**: `structuredBody` mit Abschnitten (`section`: LOINC-Code, Titel, Narrative `text`),
- **Level 3**: zusätzlich kodierte Einträge, im Arztbrief vor allem Diagnosen (`observation`, `value` ICD-10-GM mit
  Diagnosesicherheit als `qualifier`).

## 2. Erkennung (`MioDescriptor.matches`)

- Wurzelelement `DischargeLetterContainer` in einem Namespace, der mit `http://ws.gematik.de/fa/phr/v` beginnt, oder
- Wurzelelement `ClinicalDocument` im Namespace `urn:hl7-org:v3` mit `typeId/@extension = POCD_HD000040` (CDA R2) und
  entweder der vorläufigen Arztbrief-templateId (`root` `1.2.276.0.76.3.1.13.10`, `extension` `CDA-R2-AB100`) oder einem
  LOINC-Dokumentcode eines Briefes (`11488-4`, `11490-0`, `11492-6`, `18842-5`, `34105-7`, `34106-5`, `34133-9`, `57133-1`).

Nicht erkannt werden FHIR, eDMP (CDA R1, `levelone`) und CDA-R2-Dokumente ohne Brief-Code.

## 3. Object Page

```
┌ Header Title ───────────────────────────────────────────────────────────┐
│ <ClinicalDocument/title>                                   [Arztbrief|Entlassbrief|…]
│ Erika Musterfrau-Test · 23.11.1987                                       │
├ Header Content ─────────────────────────────────────────────────────────┤
│ KVNR, Alter │ Datum, CDA-Level │ Kodierte Diagnosen (Anzahl) │ Verfasst von, Einrichtung
├ Anchor Bar ─────────────────────────────────────────────────────────────┤
│ Brief · Inhalt · Diagnosen · Patient · Beteiligte · Dokument · XML       │
└──────────────────────────────────────────────────────────────────────────┘
```

| # | Section | Inhalt | Control | sichtbar wenn |
|---|---|---|---|---|
| 1 | Brief | PDF/A des Containers (bzw. eines Level-1-Body mit eingebettetem PDF), Größe, „PDF öffnen“; Hinweis bei Level 1 („Inhalt steht im PDF“) bzw. wenn kein PDF vorhanden ist | `sap.m.PDFViewer` (Blob-URL) | Dokument lesbar |
| 2 | Inhalt | je CDA-Abschnitt Titel und Narrative (Absatz, Liste, Tabelle, Hervorhebungen) | `VBox` je `structuredBody/component`, `medunited.mio.eab.cda.Narrative` | `structuredBody` vorhanden |
| 3 | Diagnosen | je Abschnitt mit ICD-Einträgen eine Tabelle: ICD-10 (+ Codesystem), Diagnose (Text aus der referenzierten Narrative, sonst `displayName`), Sicherheit (G/V/A/Z, „ausgeschlossen“ hervorgehoben), Art (Aufnahme-/Entlassdiagnose), Datum | `sap.m.Table` | ≥ 1 Diagnose |
| 4 | Patient | Name, Geburtsdatum, Geschlecht, KVNR, Anschrift, Kontakt; Unterabschnitt Versicherung: Kostenträger, IK, Versichertenart, Gültigkeit | `SimpleForm` | Dokument lesbar (Versicherung: `participant[@typeCode=HLD]`) |
| 5 | Beteiligte | Verfasser (Name, Kennung, Einrichtung, Anschrift, Kontakt, Datum); Empfänger (Rolle Empfänger/Kopie an, Name, Einrichtung, Anschrift); Unterzeichnet von; Verwahrende Einrichtung | `SimpleForm`, `sap.m.Table` | Dokument lesbar (Empfänger, Unterzeichner nur wenn vorhanden) |
| 6 | Dokument | Dokumenttyp (LOINC), Titel, Datum, Dokument-ID, Version/Set-ID, Vertraulichkeit, CDA-Level, Aufenthalt (`encompassingEncounter`), Bezug (`relatedDocument`) | `SimpleForm` | Dokument lesbar |
| 7 | Quelldokument | die CDA als Text (aus dem Container dekodiert; der Container selbst besteht nur aus base64) | `CodeEditor` (Fragment aus `medunited.mio.common`) | immer, sobald Text vorhanden |

Fehler beim Lesen (kein XML, kein Arztbrief, ungültiges base64): `MessageStrip` (Error) im Header Content, Sections 1–6
ausgeblendet, Quelldokument zeigt den gelieferten Text.

## 4. Bindung an das Dokument

Kein Mapper: Modell `mio` ist ein `XMLModel` auf dem CDA-`ClinicalDocument` (`mio/SPECIFICATION.md`, Kapitel 5,
Grundsatz). Der Container ist nur eine Hülle: `setDocument` dekodiert `CDA` (base64, Zeichensatz laut XML-Deklaration)
und legt das Ergebnis ins `XMLModel`; das PDF wird als Blob-URL im Modell `view` abgelegt (`pdfUrl`, `pdfSize`), ebenso
`level` (Attribut `phr:level` des Containers, sonst aus dem Body abgeleitet), `container` und `source`.

Das `XMLModel` arbeitet ohne Namespace-Präfixe (der CDA-Namespace ist Default-Namespace); Pfade sind die CDA-Elementnamen,
Werte stehen in Attributen (`@value`, `@code`, `@extension`) oder im Elementtext.

| Anzeige | Bindung bzw. Formatter |
|---|---|
| Titel, Typ | `/title`; `/code/@code` + `/code/@displayName` → `fmtDocumentType` |
| Patient | `/recordTarget/patientRole/patient/name/{prefix,given,family}` → `fmtName` (unstrukturierter Name als Fallback), `…/birthTime/@value` → `fmtTs`, `fmtCdaAge`, `…/administrativeGenderCode/@code` → `fmtCdaGender` |
| KVNR | Liste `/recordTarget/patientRole/id` gefiltert auf `@root` `1.2.276.0.76.4.8` (Versicherten-ID) oder `1.2.276.0.76.4.1` (alte KV-Nummer), `@extension`; im Kopf `fmtKvnr` |
| Anschrift, Kontakt | `addr/{streetAddressLine,streetName,houseNumber,postalCode,city}` → `fmtAddress`; Liste `telecom` (gefiltert auf `@value`) → `fmtTelecom` (`tel:`, `fax:`, `mailto:`) |
| Versicherung | Liste `/participant` gefiltert auf `@typeCode = HLD`: `associatedEntity/scopingOrganization/name`, `…/id[@root=1.2.276.0.76.4.5]/@extension` (IK), `associatedEntity/code/translation/@code` → `fmtInsuranceStatus` (S_KBV_VERSICHERTENSTATUS), `time/low|high` → `fmtPeriod` |
| Verfasser, Unterzeichner, Verwahrer | Listen `/author`, `/legalAuthenticator`; `/custodian/assignedCustodian/representedCustodianOrganization`; Kennungen `id/@root` + `@extension` → `fmtId` |
| Empfänger | Liste `/informationRecipient`: `@typeCode` → `fmtRecipientType`, `intendedRecipient/informationRecipient/name`, `intendedRecipient/receivedOrganization/{name,addr}` |
| Inhalt | Liste `/component/structuredBody/component`: `section/title`; `section/text` → Control `cda/Narrative` (rendert das Element selbst, siehe unten) |
| Diagnosen | äußere Liste `/component/structuredBody/component` gefiltert auf `section/entry/observation/value/@codeSystem` beginnt mit `1.2.276.0.76.5.` (ICD-10-GM-OIDs von DIMDI/BfArM); innere Tabelle `section/entry` mit demselben Filter: `observation/value/@code`, `@codeSystemName`, `originalText/reference/@value` → `fmtDiagnosisText` (Element mit passender `ID`), `qualifier/value/@code` → `fmtCertainty`, `fmtCertaintyState` (mit `@negationInd`), `observation/code/@displayName`, `effectiveTime/low/@value` |
| Dokument | `/id`, `/setId`, `/versionNumber`, `/confidentialityCode/@code` → `fmtConfidentiality`, `/componentOf/encompassingEncounter/effectiveTime/{low,high}`, Liste `/relatedDocument` (`@typeCode` → `fmtRelation`, `parentDocument/id`) |
| Sichtbarkeit, Anzahl | Formatter mit den Teilen `view>/error` und `view>/source` (laufen bei jedem neuen Dokument): `fmtHasBody`, `fmtHasDiagnoses`, `fmtHasRecipients`, `fmtHasLegalAuthenticator`, `fmtHasInsurance`, `fmtPdfMissing`, `fmtDiagnosisCount` |

**Narrative (`cda/Narrative.js`)**: Eine Property-Bindung des `XMLModel` liefert nur den Textinhalt eines Elements, die
Narrative braucht aber das Markup. Das Control `medunited.mio.eab.cda.Narrative` bindet `value` an `section/text`
(Textinhalt, nur zur Erkennung von Änderungen) und liest beim Rendern das Element selbst über seinen Binding-Kontext
(`path`, Modell `mio`). `Cda.toHtml` übersetzt die CDA-Elemente auf eine feste Liste von HTML-Elementen (`paragraph` → `p`,
`list` → `ul`/`ol`, `item`, `table` …, `content` → `span`, `styleCode` Bold/Italics/Underline, `linkHtml` nur mit `http(s):`
oder `#`), Text wird escaped; das Ergebnis läuft zusätzlich durch `sap/base/security/sanitizeHTML`.

## 5. Anlege-Modus: nicht vorgesehen (`canCreate: false`)

Ergebnis der Recherche:

1. **Signaturpflicht**: Die Richtlinie (1. (3)) verlangt, dass der Vertragsarzt den eArztbrief vor dem Versand mit dem
   eHBA qualifiziert elektronisch signiert; der Anforderungskatalog (P41-01, P42-01) verlangt ein **signiertes PDF/A**.
   Eine QES-Signatur über den Konnektor ist nicht Teil der MIO-Libraries (sie rufen keinen Server, Kapitel 5.2).
2. **Erzeugung im PVS**: Inhalt des Briefes ist das PDF/A; ein im Browser erzeugtes PDF/A mit Briefinhalt, Layout und
   Signatur wäre ein eigenes Produkt. Nur zertifizierte Systeme (§ 383 Abs. 4 SGB V, KBV-Bestätigung) dürfen eArztbriefe
   erstellen und versenden; der Weg ist KIM, nicht die ePA.
3. **IG nur noch lesend**: Im aktuellen gematik-Stand (`ePA-XDS-Document`, Branch `ePA-27`, `ig-eab.json` igVersion
   3.0.3) gilt `clientReadOnlyFromDate` **2026-04-01**: Seitdem lehnt das Aktensystem neue Dokumente dieses IG ab
   (README der IGs, Abschnitt „Gültigkeitszeitraum“). Ein Anlege-Modus könnte heute nicht hochladen.

Die Library zeigt daher nur an. Die Beispiele lassen sich (bis zum Stichtag bzw. gegen Testsysteme mit älterem IG-Stand)
über `POST /xds-document/upload?ig=eab` mit `Content-Type: application/xml` hochladen.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library-Definition, Abhängigkeit `medunited.mio.common`, Control `cda/Narrative` |
| `MioDescriptor.js` | Vertrag mit `MioRegistry` (Erkennung, IG `eab`, MIME-Typ `application/xml`, View, Beispiele, `canCreate: false`) |
| `view/EabObjectPage.view.xml` | Object Page, bindet direkt auf die CDA |
| `controller/EabObjectPage.controller.js` | erbt `MioObjectPageController`: `setDocument` (Container entpacken, PDF als Blob-URL), „PDF öffnen“, Formatter |
| `cda/Cda.js` | Container entpacken (`unwrap`, base64, Zeichensatz), PDF eines Level-1-Body, CDA-Level, Narrative → HTML, Element per `ID` |
| `cda/Narrative.js` | Control für den Narrative Block eines Abschnitts |
| `i18n/i18n*.properties` | Deutsch (Standard) und Englisch |
| `tools/build_examples.py` | erzeugt die Container aus `tools/source/*.cda.xml` (PDF/A-2b mit LibreOffice) |
| `tools/source/*.cda.xml`, `*.letter.html` | lesbare CDA der Beispiele, Brieftext des Kopfdaten-Beispiels |
| `src/test/resources/cda-schema/` | HL7 CDA R2 Schema (normative, `HL7/CDA-core-2.0`) für die Java-Tests |

## 7. Beispieldaten (`src/main/resources/mio/eab/examples`)

Alle Beispiele sind `DischargeLetterContainer` (so liegen sie in der ePA) mit einem PDF/A-2b und der CDA.

| Datei | CDA-Level | Grundlage | Inhalt |
|---|---|---|---|
| `eab-consultation-full.xml` | 3 | VHitG 1.50, `vhitg-POCD_EX000001.xml` (Storyboard POCD_SN000001DE) | Arztbrief Facharzt → Hausarzt: Anamnese, Befund (Liste), Pricktest, Diagnosen (Tabelle + 3 ICD-Einträge G/A/V), Laborwerte (Tabelle); Empfänger, Unterzeichner, Bezug (Nachtrag), Versicherung |
| `eab-discharge.xml` | 3 | VHitG 1.50, `vhitg-POCD_EX000006.xml` (Storyboard POCD_SN000006DE) | Entlassbrief Krankenhaus: 8 Abschnitte, Aufnahme- und Entlassdiagnose, Empfänger und „Kopie an“, Aufenthalt, Version/Set-ID |
| `eab-header-only.xml` | 1 | KBV Anforderungskatalog P41-02 (Parametertabelle) | nur Kopfdaten (Patient, Versicherung, Absender), `nonXMLBody` verweist auf das PDF, Brieftext nur im PDF |

Die VHitG-Beispiele stammen aus dem ART-DECOR-Repository (`hl7/CDAr2/examples/DE_Arztbrief`), dem Begleitmaterial des
Leitfadens. Abweichungen: Patientin durch die Testversicherte `X110485291` (Erika Musterfrau-Test, 23.11.1987) mit der
OID der Versicherten-ID `1.2.276.0.76.4.8` ersetzt (der Anforderungskatalog weist darauf hin, dass die VHitG-Beispiele
noch die alte OID `…4.1` tragen), ein realer Name unter den Empfängern durch einen fiktiven ersetzt, `participant HLD`
nach P41-02 ergänzt, ungültige Codes `????` und leere Abschnitte des Originals entfernt. Alle Personen sind fiktiv.

Erzeugung (im Modulordner):

```
python3 -I tools/build_examples.py tools/source src/main/resources/mio/eab/examples
```

Geprüft: Container gegen `PHR_Common.xsd` (xmllint und Java-Test), CDA gegen das HL7-CDA-R2-Schema (xmllint und
Java-Test). Das PDF ist nicht signiert (siehe Kapitel 5); eine Prüfung der PDF/A-Konformität mit einem Validator
(z. B. veraPDF) steht aus. Eine Schematron-Prüfung nach VHitG gibt es nicht (der Leitfaden hat nur „testweise“ Regeln).

## 8. Tests

`EabExamplesTest` (erbt `AbstractMioExampleTest`; keine FHIR-Prüfung, `bundleProfilePrefix() == null`): wohlgeformt,
MIME-Typ passt zum IG, Container gültig nach `PHR_Common.xsd` (aus `api-xds`), CDA gültig nach CDA-R2-Schema, PDF ist
PDF/A (XMP `pdfaid`), Kopfdaten nach KBV P41-02 (Versicherten-ID, Name, Geburtsdatum, PLZ, Versichertenart, IK,
Absender, Verwahrer), `level` des Containers passt zum Body, vollständiges Beispiel füllt alle Sections (Referenzen der
Diagnosen lösen auf), Entlassbrief mit „Kopie an“ und Aufenthalt, Kopfdaten-Beispiel ohne `structuredBody`.

`EabQUnitTest` (erbt `AbstractUi5QUnitTest`, Seite `src/test/ui5/medunited/mio/eab/test/unit.qunit.html`):

| Modul | Tests |
|---|---|
| `MioDescriptor.qunit.js` | Vertrag mit `MioRegistry` (`canCreate: false`); erkennt jedes Beispiel und die CDA darin; erkennt FHIR, CDA ohne Brief-Code, eDMP (`levelone`), CDA ohne Namespace, fremde Container nicht; erkennt CDA mit Arztbrief-templateId |
| `EabObjectPage.qunit.js` – Display | vollständiges Beispiel: Container entpackt, Level, Blob-URL, Quelltext = CDA, KVNR, Anzahl Diagnosen, Dokumenttyp; alle Sections sichtbar, Narrative (fett, Liste, Tabelle), drei Diagnosezeilen mit Text aus der Narrative, Sicherheit mit Status, Patient, IK, Versichertenart, Empfänger, Verfasser, Anschrift, Telefon/Fax, Bezug; PDF beginnt mit `%PDF-`; Entlassbrief (Empfänger/Kopie an, Aufenthalt, Uhrzeit, Diagnosearten, acht Abschnitte); Kopfdaten-Beispiel (Level 1, Hinweis „Inhalt im PDF“, Inhalt/Diagnosen/Empfänger ausgeblendet); Dokumentwechsel aktualisiert Sections und gibt die alte Blob-URL frei; CDA ohne Container; Level 1 mit eingebettetem PDF; nicht lesbare/fremde Dokumente und ungültiges base64 |
| `EabObjectPage.qunit.js` – Cda | Narrative → HTML (Escaping, `ol`, Stile, keine `javascript:`-Links, unbekannte Elemente); Container mit qualifiziertem und unqualifiziertem `level`, leeres PDF, CDA in ISO-8859-15 |

Manuelle Prüfung der Oberfläche ohne Konnektor: `/frontend/mio-preview.html`, sobald der Descriptor in `MioRegistry.js`
eingetragen ist (siehe Offene Punkte).

## 9. Offene Punkte

- Eintragen in `mio/pom.xml` (`<module>mio-eab</module>`) und in `MioRegistry.js` (`medunited/mio/eab/MioDescriptor`)
  beim Zusammenführen.
- `api-xds/src/main/resources/ig-schema/ig-eab.json` ist auf igVersion 3.0.0; ePA-27 hat 3.0.3 mit
  `clientReadOnlyFromDate` 2026-04-01 und `eventCodeList` `ED110104` (KDL). Uploads mit `ig=eab` werden vom
  Aktensystem seit dem Stichtag abgelehnt; der Upload-Dialog sollte das IG nicht mehr anbieten.
- Signierte Dokumente: Der Container trägt das PDF so, wie es eingestellt wurde; eine eingebettete PDF-Signatur wird
  nicht geprüft und nicht angezeigt. `application/pkcs7-mime` ist für dieses IG nicht vorgesehen.
- `sap.m.PDFViewer` zeigt das PDF nur in Browsern mit PDF-Anzeige (im headless Chrome der Tests erscheint die
  Fehlermeldung des Controls); „PDF öffnen“ bleibt als Ausweg. In einem normalen Browser noch zu prüfen.
- Mehrere Vornamen (`given` mehrfach) werden nur mit dem ersten angezeigt; CDA mit Namespace-Präfix
  (`<v3:ClinicalDocument>`) wird erkannt, aber vom `XMLModel` ohne Namespace-Konfiguration nicht gebunden.
- Weitere Level-3-Einträge (Medikation `substanceAdministration`, Laborwerte `act`/`observation` mit LOINC,
  `observationMedia`) erscheinen nur als Narrative im Abschnitt „Inhalt“, nicht als eigene Tabellen.
- Anhänge (`renderMultiMedia`, weitere Dateien der eArztbrief-Lieferung) werden nicht angezeigt.
- PDF/A-Validierung der Beispiel-PDFs (veraPDF) nicht ausgeführt.
- `Cda.js` und `Narrative.js` sind Kandidaten für `medunited.mio.common.cda` (eDMP-Module, Kapitel 3 der Spezifikation).
