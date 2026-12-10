# Spezifikation UI5-Library `medunited.mio.dmpbrk` (eDMP Brustkrebs)

Modul `mio/mio-dmp-brk`, Library `medunited.mio.dmpbrk`, Descriptor `medunited/mio/dmpbrk/MioDescriptor`.
Abgeleitet aus der eDMP-Vorlage `mio/mio-dmp-dm2` (dort Kapitel 10); dieses Dokument beschreibt vor allem, worin
Brustkrebs von den übrigen eDMP abweicht.

## 1. Fachlicher Gegenstand

Die elektronische DMP-Dokumentation (eDMP) Brustkrebs nach der **KBV-Schnittstellenbeschreibung DMP Brustkrebs,
Version 4.25 (18.06.2024)** (Paket `Schnittstelle_Brustkrebs_V4.25.zip`,
https://update.kbv.de/ita-update/Medizinische-Dokumentationen/Brustkrebs/) und den Plausibilitätsrichtlinien
Version 8.0 (`EXT_ITA_VGEX_Plausi_ED_DMP_Brustkrebs.pdf`, `EXT_ITA_VGEX_Plausi_BK_Folgedoku.pdf`, gültig ab 01.10.2024).

Anders als die übrigen eDMP hat Brustkrebs **zwei Schemata mit verschiedenen Abschnitten**:

| `document_type_cd/@V` | `@DN` (fest im Schema) | Schema | Dateiendung (KBV) |
|---|---|---|---|
| `DMP_BRK_EE` | Erst-Dokumentation Brustkrebs | `DMP_Brustkrebs_ED.xsd`, Parameter `Parameter_EBK.xsd` | `.EBK` |
| `DMP_BRK_EF` | Folge-Dokumentation Brustkrebs | `DMP_Brustkrebs_FD.xsd`, Parameter `Parameter_FBK.xsd` | `.FBK` |
| `DMP_BRK_EE_4A`, `DMP_BRK_EF_4A` | „4a-Datensatz" (gekürzt, für die Datenstelle) | `DMP_Brustkrebs_4a_*.xsd` | – |

Abschnitte (`paragraph/caption/caption_cd/@DN`, Reihenfolge der KBV-Beispiele; im Schema nur Aufzählung, eindeutig):

- **EE**: Einschreibung · Anamnese und Behandlungsstatus des Primärtumors/kontralateralen Brustkrebses · Aktueller
  Befundstatus des Primärtumors/kontralateralen Brustkrebses · Behandlung des Primärtumors/kontralateralen
  Brustkrebses · Befunde und Therapie von Fernmetastasen · Sonstige Befunde · Behandlungsplanung
- **EF**: Einschreibung erfolgte wegen · Behandlungsstatus nach operativer Therapie des Primärtumors/kontralateralen
  Brustkrebses (adjuvante Therapie) · Seit der letzten Dokumentation neu aufgetretene Ereignisse · Behandlung bei
  fortgeschrittener Erkrankung (lokoregionäres Rezidiv/Fernmetastasen) · Sonstige Befunde · Behandlungsplanung

Abschnitte sind laut Schema optional (`minOccurs="0"`); die KBV-Beispiele lassen Abschnitte ohne Angabe weg. Weitere
Besonderheiten: Datumsangaben in Beobachtungen (`sciphox:Zeitpunkt_dttm`, EE auch `JJJJ`/`JJJJ-MM`), Beobachtungen mit
Datum **und/oder** Ergebnistext (EF: „TT.MM.JJJJ / Nein", Fernmetastasen „TT.MM.JJJJ / Knochen / viszeral / … / Nein"),
Einheiten nur `m` und `kg`, KBV-Prüfnummer mit Bereich `101` (`[XYZV]/101/…`), Schema-Software `XSD_BK 4.25`.
Kopf (`clinical_document_header`), Versicherung und Software wie bei allen eDMP (siehe `mio-dmp-dm2/SPEC.md`).

ePA-IG: `ig-dmp_brk_V_4.json` (api-xds) – `formatCode urn:gematik:ig:DMP-BRK:v4`, `classCode BRI`, `typeCode FPRO`,
`eventCodeList 02` (1.2.276.0.76.5.223, „BRK"), **`mimeType application/hl7-v3`**. `DMP_Kennzeichnung` im Kopf: `02`.

Nicht Gegenstand: der 4a-Datensatz wird erkannt und angezeigt, aber nicht erzeugt; die Übermittlung an die Datenstelle
(Verschlüsselung, Begleitdatei, Prüfmodul XPM) ist nicht Teil der Library.

## 2. Erkennung (`MioDescriptor.matches`)

`CdaXml.documentType(oXml)` (nur bei `levelone` im CDA-R1-Namensraum `urn::hl7-org/cda`) passt auf
`/^DMP_BRK_E[EF](_4A)?$/`. Andere eDMP (`EDMP_*`), CDA R2 (eArztbrief) und FHIR werden nicht erkannt.

## 3. Object Page

Floorplan `sap.uxap.ObjectPageLayout`, Texte deutsch (Standard) und englisch.

- **Header-Titel** (`medunited.mio.common.view.EdmpHeaderTitle`): `document_type_cd/@DN`, Patientin, Geburtsdatum,
  Versichertennummer, Status „Erstdokumentation"/„Folgedokumentation" (`fmtCdaKind`, im Controller überschrieben).
- **Header-Inhalt** (`EdmpHeaderContent`): Dokumentationsdatum, DMP-Fallnummer, Ärztin/Arzt, Kostenträger;
  Brustkrebs-Kennzahlen (View): Einschreibung (EE: Datumsangaben „Primärtumor: 02.11.2026", EF: „Einschreibung erfolgte
  wegen"), TNM (z. B. „pTX N3 M0" aus TNM-Klassifizierung, T, N, M), adjuvante endokrine Therapie,
  Dokumentationsintervall.
- **Dokument** (nur Anlege-Modus): Dokumenttyp EE/EF, Dokumentationsdatum.
- **Dokumentation** (`view/BrkDocumentSections.fragment.xml`, Kopie von `EdmpDocumentSections`): je `paragraph` ein
  Unterabschnitt, Tabelle Parameter | Angabe (Ergebnistexte, Wert mit Einheit, Datum, verschachtelte Beobachtungen).
  Einzige Änderung gegenüber der gemeinsamen Vorlage: `visible` des Unterabschnitts über
  `fmtBrkParagraphVisible(caption, document_type_cd/@V, view>/source)` – im Anlege-Modus werden Abschnitte der anderen
  Dokumentationsart ausgeblendet.
- **Patientin / Patient**, **Dokumentierende Ärztin / dokumentierender Arzt** (`EdmpParticipantSections`), **XML**
  (`SourceSection`), Footer im Anlege-Modus (`CreateFooter`).

## 4. Bindung an das Dokument

Kein Mapper, kein Builder: Modell `mio` ist ein `sap.ui.model.xml.XMLModel` auf dem eDMP-Dokument (Namensräume CDA
als Standard, `sciphox`), gesetzt von `CdaObjectPageController` (mio-common). Kopf über absolute Pfade, IDs der
Ärztin/des Arztes über gefilterte Listenbindungen, Rumpf über die Listenbindung `/body/section/paragraph` und darin
`content/local_markup/sciphox:sciphox-ssu/sciphox:Beobachtungen/sciphox:Beobachtung` (wie `mio-dmp-dm2`). Keine
Indexsegmente außer in der Vorlage. Kennzahlen über Formatter mit dem Teil `view>/source`
(`observationText(caption, parameter)` aus mio-common).

## 5. Anlege-Modus

Pflicht für eDMP (Dokumentation entsteht in der Praxis). `canCreate: true`, `startCreate(mContext)` wie in
`mio-dmp-dm2/SPEC.md` Kapitel 5 (Vorlage füllen mit `FhirXml.fill`, Kontext über `CdaXml.createContext`, Geschlecht
FHIR → KBV, Zusatzdaten LANR per eHBA, BSNR/Praxisanschrift/Telefon per SMC-B, Pflichtfelder `mioRequired`).
Brustkrebs-spezifisch (`DmpBrkObjectPage.controller.js`):

1. **Eine Vorlage für beide Arten**: `templates/dmp-brk.xml` enthält die Abschnitte von EE und EF (gemeinsame Abschnitte
   „Sonstige Befunde" und „Behandlungsplanung" einmal, mit der Vereinigung der Parameter). In `terminology.json` tragen
   Abschnitte und Parameter einer Art `documentKinds` (`EE`/`EF`). Standard ist EE; die Auswahl EE/EF blendet Abschnitte
   (`fmtBrkParagraphVisible`) und Zeilen (`isApplicable`, überschrieben) der anderen Art aus. „Symptomatisches
   Lymphödem" steht bei EE in „Sonstige Befunde", bei EF in den neu aufgetretenen Ereignissen.
2. **Feldart `dateText`** (`_createField`, überschrieben): DatePicker (`Zeitpunkt_dttm`) und Select bzw. MultiComboBox
   (`Ergebnistext`, über `CdaXml.setTexts` vor dem Datum eingefügt, Schemareihenfolge). Pflicht ist „eines von beiden":
   geprüft über die fehlende Beobachtung nach dem Bereinigen.
3. **`beforeSave`** (überschrieben, gleiche Kopfbehandlung wie `CdaObjectPageController.beforeSave`): Abschnitte und
   Beobachtungen der anderen Art entfernen; `CdaXml.prune`; leere Abschnitte, deren Felder alle bedingt sind
   (`optional` in `terminology.json`: Anamnese, Befundstatus, Behandlung des Primärtumors, Fernmetastasen,
   Behandlungsstatus, Behandlung bei fortgeschrittener Erkrankung), entfernen; dann `CdaXml.finalize` mit der
   Terminologie **nur dieser Art** (Werte normalisieren: Körpergröße zwei Nachkommastellen 0,00–2,50 m, Körpergewicht
   ganzzahlig 000–300 kg dreistellig; Pflichtangaben; leere Pflichtabschnitte, z. B. „Einschreibung" ohne Datum →
   „mindestens eine Angabe ist erforderlich"). Grund: `CdaXml.documentKind` kennt nur EE/EV.
4. Pflichtfelder (Plausibilitätsrichtlinie „Pflichtfeld"): EE „Sonstige Befunde" (Lymphödem, Training, kardiotoxische
   Therapie, Größe, Gewicht), Dokumentationsintervall, mindestens ein Datum der Einschreibung; EF zusätzlich
   „Einschreibung erfolgte wegen", lokoregionäres Rezidiv, kontralateraler Brustkrebs, Fernmetastasen, Lymphödem.
   Bedingte Pflichtfelder (TNM, Hormonrezeptorstatus, endokrine Therapie, Knochenmetastasen-Therapie, …) sind optional;
   sie prüft das KBV-Prüfmodul (Offene Punkte).
5. `submit(sXml)` mit UTF-8-XML; danach zeigt die Seite das hochgeladene Dokument.

Erzeugte Dokumente beider Arten validieren gegen `DMP_Brustkrebs_ED.xsd` bzw. `DMP_Brustkrebs_FD.xsd` (geprüft mit
xmllint, siehe Kapitel 7).

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `src/main/ui5/medunited/mio/dmpbrk/MioDescriptor.js` | Vertrag mit MioRegistry |
| `…/library.js`, `manifest.json` | Library-Deklaration |
| `…/view/DmpBrkObjectPage.view.xml` | Object Page (eDMP-Fragmente aus mio-common + Kennzahlen) |
| `…/view/BrkDocumentSections.fragment.xml` | Abschnitte je Dokumentationsart (Kopie von `EdmpDocumentSections`) |
| `…/controller/DmpBrkObjectPage.controller.js` | erweitert `medunited.mio.common.cda.CdaObjectPageController` (EE/EF, `dateText`, `beforeSave`, Kennzahlen) |
| `…/model/terminology.json` | Felddefinitionen (generiert) |
| `…/templates/dmp-brk.xml` | Vorlage des Anlege-Modus (generiert) |
| `…/i18n/i18n*.properties` | Texte (de, en) |
| `tools/generate_terminology.py` | erzeugt `terminology.json` und Vorlage aus den KBV-XSD |
| `src/main/resources/mio/dmpbrk/examples/*.xml` | Beispieldaten |

Generierung (reproduzierbar, nur Standardbibliothek):

```
python3 -I tools/generate_terminology.py <entpackt>/Schema src/main/ui5/medunited/mio/dmpbrk
```

Das Skript liest je Art Abschnittsnamen und Dokumenttyp (`DMP_Brustkrebs_ED.xsd`/`_FD.xsd`), Parameternamen
(`Parameter_EBK.xsd`/`Parameter_FBK.xsd`), Einheiten (`DMP_Brustkrebs_ED_SSUS.xsd`/`_FD_SSUS.xsd`) und die gemeinsamen
Ergebnistexte (`Ergebnistexte_EFBK.xsd`). Zuordnung Parameter → Werteliste, Einfach/Mehrfach, Art, Pflicht, optionale
Abschnitte und Wertebereiche stehen in `FIELDS` (aus Schnittstellenbeschreibung und Plausibilitätsrichtlinien) und
werden gegen das Schema der jeweiligen Art geprüft. Gegenüber der DM2-Vorlage erweitert: `SCHEMAS` je Art,
`paragraph(…, kinds, optional)`, Feldarten `date` und `dateText`, `PRUEFNUMMER` (Bereich 101).

## 7. Beispieldaten (`src/main/resources/mio/dmpbrk/examples`)

| Datei | Herkunft |
|---|---|
| `dmp-brk-ee-full.xml` | KBV-Beispiel `278012389_1234567_20241012.EBK` (Erstdokumentation, kontralateraler Brustkrebs, sechs Abschnitte) |
| `dmp-brk-ee-metastases.xml` | Kopf aus demselben KBV-Beispiel, Rumpf nach Plausibilitätsrichtlinie ED: Einschreibung wegen Fernmetastasen (Primärtumor nur Jahr `2019`), Abschnitt „Befunde und Therapie von Fernmetastasen" |
| `dmp-brk-ef-full.xml` | KBV-Beispiel `278012389_1234567_20250312.FBK` (Folgedokumentation, alle sechs Abschnitte, Datum + Ergebnistexte) |
| `dmp-brk-ef-minimal.xml` | Kopf aus dem KBV-FBK-Beispiel, Rumpf auf Pflichtangaben reduziert (lokoregionäres Rezidiv, keine neuen Ereignisse) |
| `dmp-brk-created-by-ui.xml` | Ergebnis des echten Anlege-Modus (headless Chrome, wie eine Nutzerin bedient; Erstdokumentation wegen Primärtumor) |

Versicherte Person überall: Erika Musterfrau-Test, 1987-11-23, weiblich, Versichertennummer X110485291; alle
Personen fiktiv; Herkunft als XML-Kommentar am Dateianfang. Kodierung UTF-8 (KBV-Beispiele: ISO-8859-15). Die
Beispiele wurden mit einem Python-Skript (Textersetzung, `python3 -I`) aus dem Paket abgeleitet; das created-by-ui-Beispiel
mit einem Skript, das die Object Page in headless Chrome (eigener statischer Server wie `AbstractUi5QUnitTest`)
bedient, `onMioSave` aufruft und das `submit`-Argument speichert. Ebenso wurde eine Folgedokumentation über den
Anlege-Modus erzeugt und gegen `DMP_Brustkrebs_FD.xsd` geprüft (nicht als Beispiel abgelegt).

Alle Beispiele validieren gegen das KBV-Schema ihrer Art (nicht im Repository, Lizenz ungeklärt):

```
xmllint --noout --schema <entpackt>/Schema/DMP_Brustkrebs_ED.xsd src/main/resources/mio/dmpbrk/examples/dmp-brk-ee-*.xml src/main/resources/mio/dmpbrk/examples/dmp-brk-created-by-ui.xml
xmllint --noout --schema <entpackt>/Schema/DMP_Brustkrebs_FD.xsd src/main/resources/mio/dmpbrk/examples/dmp-brk-ef-*.xml
```

## 8. Tests

- `DmpBrkExamplesTest` (extends `AbstractMioExampleTest`, 36 Tests): mindestens zwei Beispiele, wohlgeformt, MIME-Typ
  laut IG; je Beispiel: `levelone` im CDA-Namensraum, BRK-Dokumenttyp, DMP-Kennzeichnung 02, Testpatientin, Abschnitte
  der eigenen Art in KBV-Reihenfolge und alle Abschnitte mit Pflichtfeldern, keine leeren Werte/Platzhalter, Kopf mit
  BSNR/LANR, Telefon-URL, Ort, DMP-Fallnummer, IK, Versichertenart, KBV-Prüfnummer-Muster (Bereich 101);
  Vollbeispiele (TNM, Datum + Ergebnistexte), Metastasen-Beispiel (Jahresangabe), Minimalbeispiel, created-by-ui
  (BSNR als `RT`, Herkunftskommentar).
- `DmpBrkQUnitTest` (extends `AbstractUi5QUnitTest`, 19 QUnit-Tests in `src/test/ui5/medunited/mio/dmpbrk/test`):
  `MioDescriptor.qunit.js` (Vertrag, alle Beispiele erkannt, EE/EF/4A, Abgrenzung) und `DmpBrkObjectPage.qunit.js`
  (Anzeige jedes Beispiels über die echte View: Unterabschnitt je Abschnitt, Zeile je Beobachtung, Kopf, Kennzahlen,
  Beteiligte; Anlege-Modus: Vorbelegung aus dem Kontext, Abschnitte je Art, Feldart `dateText`, Pflichtfelder,
  fehlendes Einschreibungsdatum, fehlende Ereignisse (EF), Wertebereich, Upload EE und EF mit normalisierten Werten,
  BSNR, Schemareihenfolge Ergebnistext/Datum, Weglassen leerer optionaler Abschnitte, Zusatzdaten je Karte, Wechsel
  EE/EF und zurück, Abbrechen).

## 9. Offene Punkte

- Keine Prüfung mit dem KBV-Prüfmodul (`xpm-dmp-bkr-2027.1.0.zip`) bzw. einem Validator (nicht freigegeben); nur
  XSD-Validierung mit xmllint (manuell, Schema nicht im Repository).
- epa4all hat keine KBV-Zertifizierung: die Software-Kennung enthält den Platzhalter `X/101/0001/00/000`.
- Bedingte Plausibilitätsregeln (Abhängigkeiten zwischen Einschreibungsdaten, OP-Angaben, TNM, Hormonrezeptorstatus,
  endokriner Therapie, „Nein" schließt andere Angaben aus, Datum ≤ Erstelldatum, 10-Jahres-Regel der Einschreibung)
  sind nicht umgesetzt. Datumsangaben im Anlege-Modus nur als vollständiges Datum (Schema erlaubt bei EE auch `JJJJ`,
  `JJJJ-MM`; Anzeige unterstützt sie).
- Geschlecht: die Plausibilitätsrichtlinie lässt nur „w" zu; der Anlege-Modus übernimmt das Geschlecht des Kontexts.
- Header-Status: `EdmpHeaderTitle` färbt nur `_EV` als „Success"; die Folgedokumentation (`_EF`) erscheint als
  „Information" (Text korrekt).
- Kodierung UTF-8 statt ISO-8859-15, Besondere Personengruppe/Versichertenart/WOP aus dem Host-Kontext, Dateiname nach
  KBV (`.EBK`/`.FBK`; `CdaXml.fileName` kennt EF nicht), keine qualifizierte elektronische Signatur – wie bei DM2.
- Vorgeschlagene Änderungen an mio-common (würden die Überschreibungen in `DmpBrkObjectPage.controller.js` und die
  Fragment-Kopie überflüssig machen): `CdaXml.documentKind` um `EF` erweitern (`/_(E[EVF])(?:_|$)/`) samt i18n
  `kindEF`; `documentKinds` und `optional` auf Abschnittsebene in `CdaXml.finalize` und `isApplicable` auswerten;
  Sichtbarkeit der Unterabschnitte in `EdmpDocumentSections`; Feldart `dateText` in `_createField`.
