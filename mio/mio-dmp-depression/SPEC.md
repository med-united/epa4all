# Spezifikation UI5-Library `medunited.mio.dmpdepression` (eDMP Depression)

Modul `mio/mio-dmp-depression`, Library `medunited.mio.dmpdepression`, Descriptor `medunited/mio/dmpdepression/MioDescriptor`.
Abgeleitet aus der eDMP-Vorlage `mio/mio-dmp-dm2` (dort Kapitel 10); alles eDMP-Allgemeine liegt in mio-common
(`cda/`, `view/Edmp*`).

## 1. Fachlicher Gegenstand

Die elektronische DMP-Dokumentation (eDMP) Depression nach der **KBV-Schnittstellenbeschreibung eDMP Depression,
Version 1.03 (14.11.2025)** (Paket `Schnittstelle_Depression_V1.03.zip`,
https://update.kbv.de/ita-update/Medizinische-Dokumentationen/Depression/) und der Plausibilitätsrichtlinie
Depression (Anlage 18 DMP-A-RL, `EXT_ITA_VGEX_Plausi_eDMP_Depression.pdf`). Zwei Dokumenttypen:

| `document_type_cd/@V` | Bedeutung | Dateiendung (KBV) |
|---|---|---|
| `EDMP_DEPRESSION_EE` | Erstmalige Dokumentation (Erstdokumentation) | `.EEDE` |
| `EDMP_DEPRESSION_EV` | Verlaufsdokumentation (Folgedokumentation) | `.EVDE` |

Format: HL7 CDA Release 1 (`<levelone xmlns="urn::hl7-org/cda">`) mit SCIPHOX-Erweiterungen. Kopf wie bei allen eDMP
(Dokument-ID, Typ, Datum, Ärztin/Arzt mit BSNR/LANR, Patientin/Patient mit Versicherungsdaten SSU `insurance` v3,
Software SSU `software` v1 mit Schema-Version `XSD_EDE 1.03`; das KBV-Prüfnummer-Muster ist hier
`[XYZV]/108/JJMM/NN/XXX`). Rumpf: genau **fünf** `paragraph`:

| Abschnitt | Parameter (Pflicht `*`, nur EE / nur EV) |
|---|---|
| Administrative Daten | Einschreibung wegen* (Mehrfach) |
| Anamnese- und Befunddaten | Körpergröße*, Körpergewicht*, Blutdruck systolisch*/diastolisch*, Raucher*, Begleiterkrankungen* (Mehrfach), Aktuelle Symptomatik - PHQ-9 Summenwert* (0–27, `{Punktzahl}`), Schweregrad zu Beginn der aktuellen depressiven Episode*, Dauer der aktuellen depressiven Episode (bedingt), Suizidalität eingeschätzt* |
| Nicht-medikamentöse und medikamentöse Behandlung | Aktuelle Psychotherapie*, Aktuelle medikamentöse Therapie mit Antidepressiva* |
| Schulung | Bereits vor Einschreibung … Schulung teilgenommen* (nur EE), Depressionsspezifische Schulung empfohlen*, Depressionsspezifische Schulung wahrgenommen* (nur EV) |
| Behandlungsplanung | Vom Patienten gewünschte Informationsangebote der Krankenkasse (Mehrfach, optional), Dokumentationsintervall* |

Anders als DM2 gibt es keine verschachtelten Beobachtungen und keine Datumsangaben. „Keine Angabe" = Beobachtung fehlt.

Hinweis: Die PDF-Beschreibung schreibt „PHQ-9" mit Halbgeviertstrich („Aktuelle Symptomatik – PHQ-9 Summenwert"),
Schema und KBV-Beispiele mit Bindestrich; maßgeblich ist das Schema (`ParameterDE.xsd`).

ePA-IG: `ig-dmp_depression_V_1.json` (api-xds) – `formatCode urn:gematik:ig:DMP-Depression:v1`, `classCode BRI`,
`typeCode FPRO`, `eventCodeList 08` (1.2.276.0.76.5.223, „Depression"), **`mimeType application/hl7-v3`**.

Nicht Gegenstand: der pseudonymisierte a-Datensatz (`DMP_A_Depression.xsd`) wird erkannt, aber nicht erzeugt; die
Übermittlung an die Datenstelle ist nicht Teil der Library.

## 2. Erkennung (`MioDescriptor.matches`)

`CdaXml.documentType(oXml)` (nur `levelone` im CDA-R1-Namensraum) passt auf `/^EDMP_DEPRESSION_E[EV](_A)?$/`.
Andere eDMP, CDA R2 (eArztbrief) und FHIR werden nicht erkannt.

## 3. Object Page

Floorplan `sap.uxap.ObjectPageLayout`, Texte deutsch (Standard) und englisch; Aufbau wie DM2 (gemeinsame Fragmente):

- **Header-Titel** (`EdmpHeaderTitle`): Dokumenttyp, Patientin/Patient, Geburtsdatum, Versichertennummer, Status EE/EV.
- **Header-Inhalt** (`EdmpHeaderContent`) und Depression-Kennzahlen (View): **PHQ-9-Summenwert** (ObjectNumber, Einheit
  „Punkte"), Schweregrad der Episode, Dokumentationsintervall, Psychotherapie, Antidepressiva.
- **Dokument** (nur Anlege-Modus), **Dokumentation** (je `paragraph` ein Unterabschnitt mit Tabelle Parameter | Angabe),
  **Patientin / Patient**, **Dokumentierende Ärztin / dokumentierender Arzt**, **XML** (`SourceSection`), Footer im
  Anlege-Modus (`CreateFooter`).

## 4. Bindung an das Dokument

Kein Mapper, kein Builder: Modell `mio` ist ein `sap.ui.model.xml.XMLModel` auf dem eDMP-Dokument (Namensräume CDA und
`sciphox`, gesetzt von `CdaObjectPageController`). Pfade, gefilterte Listenbindungen (LANR/BSNR) und Zeilen je
Beobachtung wie in `mio-dmp-dm2/SPEC.md` Kapitel 4.

Depression-spezifisch (Controller `DmpDepressionObjectPage`):
- `fmtCdaValue` überschrieben: die UCUM-Annotation `{Punktzahl}` erscheint als „Punkte" (i18n `unitScore`),
  alle anderen Einheiten wie bisher.
- Kennzahlen über `observationText(caption, parameter)` bzw. `fmtPhq9` (Wert ohne Einheit); Bindung an
  `view>/source`, damit sie bei jedem Dokument neu laufen.

## 5. Anlege-Modus

Pflicht für eDMP (Dokumentation entsteht in der Praxis). `canCreate: true`, Ablauf wie DM2 (`CdaObjectPageController`):

1. Vorlage `templates/dmp-depression.xml` (generiert, Kapitel 6) mit `FhirXml.fill` aus dem Kontext (FHIR-Namen,
   `CdaXml.createContext`); `DMP_Kennzeichnung` Standard **`08`**; Geschlecht FHIR → KBV in `onCreated`.
2. Kopfdaten editierbar; Zusatzdaten: eHBA → LANR, SMC-B → BSNR, Praxisanschrift, Telefon (Local Storage je Karte).
3. Rumpf: je Parameter eine Zeile aus `model/terminology.json` (Select, MultiComboBox, Wert mit Einheit). Felder nur für
   EE („Bereits vor Einschreibung …") bzw. EV („… Schulung wahrgenommen") werden je Dokumenttyp ein-/ausgeblendet.
   Neben dem PHQ-9-Feld steht „Punkte": die Zeilen-Factory wird überschrieben, weil der generische Einheitentext
   `{Punktzahl}` sonst als Binding gelesen würde.
4. Pflichtfelder (`mioRequired`) stoppen das Hochladen.
5. `beforeSave` (Depression, vor den allgemeinen Prüfungen; alle Meldungen gesammelt):
   - PHQ-9-Summenwert ganzzahlig (sonst würde die allgemeine Normalisierung runden); Bereich 0–27 prüft `CdaXml.finalize`.
   - Schweregrad „Aktuell keine depressive Episode" nur in der Verlaufsdokumentation (Plausi Feld 2/3; das Schema hat
     nur eine Werteliste für beide).
   - Dauer der aktuellen depressiven Episode: Pflicht in der EE und in der EV mit Episode (Leicht/Mittelgradig/Schwer);
     in der EV ohne Episode nicht zulässig (Plausi Feld 4).
   - danach `CdaObjectPageController.beforeSave` (BSNR als `RT`, `service_tmr`, `tel:`, `CdaXml.finalize`).
6. `submit(sXml)` mit UTF-8-XML; danach Anzeige des hochgeladenen Dokuments.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `src/main/ui5/medunited/mio/dmpdepression/MioDescriptor.js` | Vertrag mit MioRegistry |
| `…/library.js`, `manifest.json` | Library-Deklaration |
| `…/view/DmpDepressionObjectPage.view.xml` | Object Page (eDMP-Fragmente aus mio-common + Depression-Kennzahlen) |
| `…/controller/DmpDepressionObjectPage.controller.js` | erweitert `CdaObjectPageController`: Kennzahlen, Einheit Punkte, Plausibilitäten |
| `…/model/terminology.json` | Felddefinitionen (generiert) |
| `…/templates/dmp-depression.xml` | Vorlage des Anlege-Modus (generiert) |
| `…/i18n/i18n*.properties` | Texte (de, en) |
| `tools/generate_terminology.py` | erzeugt `terminology.json` und Vorlage aus den KBV-XSD |
| `src/main/resources/mio/dmpdepression/examples/*.xml` | Beispieldaten |

Generierung (reproduzierbar, nur Standardbibliothek):

```
python3 -I tools/generate_terminology.py <entpackt>/Schema src/main/ui5/medunited/mio/dmpdepression
```

Liest Abschnitte und Dokumenttypen (`DMP_Depression.xsd`), Parameter (`ParameterDE.xsd`), Ergebnistexte
(`ErgebnistexteDE.xsd`) und Einheiten (`DMP_Depression_SSUS.xsd`); Zuordnung, Pflicht, EE/EV und Wertebereiche stehen
im Block „indication specific" (`FIELDS`, `PRUEFNUMMER`, `DMP_INDICATOR`) und werden gegen das Schema geprüft.
Wertebereiche: Körpergröße 0–2,50 m (2 Nachkommastellen), Körpergewicht 0–500 kg (dreistellig), Blutdruck wie DM2
(Werte aus der übergreifenden Plausibilität, wie in der Vorlage), PHQ-9 0–27 ganzzahlig (Plausi Feld 1).

## 7. Beispieldaten (`src/main/resources/mio/dmpdepression/examples`)

| Datei | Herkunft |
|---|---|
| `dmp-depression-ee-full.xml` | KBV-Beispiel `278012389_123_20260720.EEDE` (alle zehn Befunde, Begleiterkrankungen und Informationsangebote mit je zwei Werten) |
| `dmp-depression-ev-full.xml` | KBV-Beispiel `278012389_123_20261020.EVDE`; „Schulung wahrgenommen" `Ja` → `Präsenzgruppenschulung` (das KBV-Beispiel nutzt einen Wert, der nicht in Tabelle 17 steht; das Schema lässt ihn nur über die Union aller Schulungstexte zu) |
| `dmp-depression-ev-minimal.xml` | KBV-Beispiel `…_20261020.EVDE`, auf Pflichtangaben reduziert: „Aktuell keine depressive Episode" ohne Dauer, keine Informationsangebote, ohne WOP/Versicherungszeitraum/Titel/Postanschrift, andere Werte der Wertelisten |
| `dmp-depression-created-by-ui.xml` | Ergebnis des echten Anlege-Modus (headless Chrome, wie eine Nutzerin bedient: Formular ausgefüllt, `onMioSave`, Argument von `submit`) |

Versicherte Person überall: Erika Musterfrau-Test, 1987-11-23, weiblich, Versichertennummer X110485291;
`DMP_Kennzeichnung` 08 (die KBV-Beispiele haben 02); alle Personen fiktiv; Herkunft als XML-Kommentar; UTF-8.

Alle vier Beispiele validieren gegen das KBV-Schema (nicht im Repository, Lizenz ungeklärt):

```
xmllint --noout --schema <entpackt>/Schema/DMP_Depression.xsd src/main/resources/mio/dmpdepression/examples/*.xml
```

## 8. Tests

- `DmpDepressionExamplesTest` (extends `AbstractMioExampleTest`, 33 Tests): Grundprüfungen der Basisklasse (MIME-Typ laut
  IG usw.); je Beispiel: `levelone`, Depression-Dokumenttyp, DMP-Kennzeichnung 08, Testpatientin, fünf Abschnitte in
  Schemareihenfolge, keine leeren Werte/Platzhalter, Kopf mit BSNR/LANR, Telefon-URL, IK, Versichertenart,
  Prüfnummer-Muster `/108/`; Plausibilitäten (PHQ-9 0–27, ein Schweregrad, „keine Episode" nur EV, Dauer genau
  dann wenn Episode, EE-/EV-Schulungsfelder, Werte aus Tabelle 17); Vollbeispiele, Minimalbeispiel, created-by-ui
  (BSNR als `RT`, Herkunftskommentar).
- `DmpDepressionQUnitTest` (extends `AbstractUi5QUnitTest`, 16 QUnit-Tests in `src/test/ui5/medunited/mio/dmpdepression/test`):
  `MioDescriptor.qunit.js` (Vertrag, alle Beispiele erkannt, Abgrenzung) und `DmpDepressionObjectPage.qunit.js`
  (Anzeige jedes Beispiels über die echte View inkl. Kennzahlen und „8 Punkte"; Anlege-Modus: Vorbelegung, EE/EV-Umschaltung
  mit Wertelisten, Pflichtfelder, PHQ-9-Bereich, Plausibilitäten Schweregrad/Dauer bis zum erfolgreichen EV-Upload,
  Upload mit normalisierten Werten, BSNR und Zusatzdaten je Karte, gespeicherte Zusatzdaten, Abbrechen).

## 9. Offene Punkte

- Keine Prüfung mit dem KBV-Prüfmodul (`xpm-dmp-depression-2027.1.0.zip`) bzw. einem Validator (nicht freigegeben);
  nur XSD-Validierung mit xmllint (manuell, Schema nicht im Repository).
- epa4all hat keine KBV-Zertifizierung: Software-Kennung mit Platzhalter `X/108/0001/00/000`; nur für die ePA geeignet.
- Plausibilitäten der übergreifenden Anlage 2 (Alter, „Keine"-Ausschlüsse in Mehrfachauswahlen, Wertebereiche der
  Blutdruck-/Größenangaben) sind wie in der Vorlage nur teilweise umgesetzt; im Anlege-Modus wird die Zeile „Dauer"
  in der EV ohne Episode nicht ausgeblendet, sondern beim Hochladen gemeldet.
- Kodierung UTF-8 statt ISO-8859-15 (KBV-Vorgabe für die Datenstelle); keine qualifizierte elektronische Signatur.
- Versichertenart, WOP, Besondere Personengruppe und Versicherungszeitraum liefert der Host-Kontext noch nicht.
- Der Text der generischen Einheitenanzeige in `CdaObjectPageController` wird als Binding interpretiert, sobald eine
  Einheit geschweifte Klammern enthält (UCUM-Annotation); hier lokal umgangen (Vorschlag für mio-common siehe
  Ergebnisbericht).
- Registrierung in `MioRegistry.js` und `mio/pom.xml` steht aus (gemeinsame Dateien, nicht Teil dieses Moduls).
