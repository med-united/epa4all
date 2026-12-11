# Spezifikation UI5-Library `medunited.mio.dmpcopd` (eDMP COPD)

Modul `mio/mio-dmp-copd`, Library `medunited.mio.dmpcopd`, Descriptor `medunited/mio/dmpcopd/MioDescriptor`.
Abgeleitet aus der eDMP-Vorlage `mio/mio-dmp-dm2` (dort Kapitel 10); gemeinsamer eDMP-Code in mio-common.

## 1. Fachlicher Gegenstand

Die elektronische DMP-Dokumentation (eDMP) **Chronisch obstruktive Lungenerkrankung (COPD)** nach der
**KBV-Schnittstellenbeschreibung eDMP COPD, Version 4.07** vom 14.11.2025 (Paket `Schnittstelle_COPD_V4.07.zip`,
https://update.kbv.de/ita-update/Medizinische-Dokumentationen/COPD/) und der Plausibilitätsrichtlinie COPD
(Anlage 12 DMP-A-RL, `EXT_ITA_VGEX_Plausi_eDMP_COPD.pdf`, Version 3.1). Zwei Dokumenttypen:

| `document_type_cd/@V` | `@DN` (wie KBV-Beispiele) | Dateiendung (KBV) |
|---|---|---|
| `EDMP_COPD_EE` | Erstmalige Dokumentation COPD | `.EECO` |
| `EDMP_COPD_EV` | Verlaufsdokumentation COPD | `.EVCO` |

Format: HL7 CDA Release 1 (`<levelone xmlns="urn::hl7-org/cda">`) mit SCIPHOX-Erweiterungen. Kopf, Versicherung
(`local_header` SSU `insurance` v3) und Software (`local_header` SSU `software` v1, Schema-Version `XSD_ECOPD 4.07`,
KBV-Prüfnummer mit Indikationskennung **`105`**: `[XYZV]/105/…`) wie bei allen eDMP. Rumpf: fünf (EE) bzw. sechs
(EV) `paragraph`:

| Abschnitt | Parameter (Schnittstellenbeschreibung) | EE | EV |
|---|---|---|---|
| Administrative Daten | Einschreibung wegen (mehrfach) | x | x |
| Anamnese- und Befunddaten | Körpergröße, Körpergewicht, Blutdruck systolisch/diastolisch, Raucher, Begleiterkrankungen (mehrfach), Aktueller FEV1-Wert (alle sechs bis zwölf Monate) (Wert in „Prozent des Soll-Wertes" oder „Nicht durchgeführt"), Klinische Einschätzung des Osteoporoserisikos durchgeführt | x | x |
| Relevante Ereignisse | Häufigkeit von Exazerbationen seit der letzten Dokumentation, Ungeplante, auch notfallmäßige (ambulant und stationär) ärztliche Behandlung wegen COPD seit der letzten Dokumentation (je `Anzahl`) | – (Abschnitt fehlt, Kap. 6.1.6) | x |
| Medikamente | Kurz wirksame Beta-2-Sympathomimetika und/oder Anticholinergika, Lang wirksame Beta-2-Sympathomimetika, Lang wirksame Anticholinergika (je mehrfach: Bei Bedarf/Dauermedikation/Keine/Kontraindikation), Inhalationstechnik überprüft, Sonstige diagnosespezifische Medikation (mehrfach) | x | x |
| Schulung | COPD-Schulung empfohlen (bei aktueller Dokumentation); EE: Schulung schon vor der Einschreibung in DMP bereits wahrgenommen; EV: Empfohlene Schulung wahrgenommen | x | x |
| Behandlungsplanung | Vom Patienten gewünschte Informationsangebote der Krankenkasse (mehrfach), Dokumentationsintervall, Empfehlung zum Tabakverzicht ausgesprochen, Empfehlung zur Teilnahme an Tabakentwöhnungsprogramm ausgesprochen, EV: An einem Tabakentwöhnungsprogramm seit der letzten Empfehlung teilgenommen, Empfehlung zum körperlichen Training ausgesprochen | x | x |

Unterschiede zur Vorlage DM2: keine verschachtelten Beobachtungen (das SSUS-Schema kennt keine `Beobachtungen` in
`Beobachtung`), keine Datumsangaben, Abschnitt „Relevante Ereignisse" nur in der Verlaufsdokumentation.

ePA-IG: `ig-dmp_copd_V_4.json` (api-xds) – `formatCode urn:gematik:ig:DMP-COPD:v4`, `classCode BRI`, `typeCode FPRO`,
`eventCodeList 06` (1.2.276.0.76.5.223, „COPD"), **`mimeType application/hl7-v3`**.

Nicht Gegenstand: der pseudonymisierte a-Datensatz (`_A`) wird erkannt und angezeigt, aber nicht erzeugt; die
Übermittlung an die Datenstelle ist nicht Teil der Library.

## 2. Erkennung (`MioDescriptor.matches`)

`CdaXml.documentType(oXml)` (nur bei `levelone` im CDA-R1-Namensraum) passt auf `/^EDMP_COPD_E[EV](_A)?$/`.
Andere eDMP (DM2, Asthma, KHK, …), CDA R2 und FHIR werden nicht erkannt.

## 3. Object Page

Floorplan `sap.uxap.ObjectPageLayout`, Texte deutsch (Standard) und englisch; Aufbau wie die Vorlage DM2.

- **Header-Titel** (`medunited.mio.common.view.EdmpHeaderTitle`): Dokumenttyp, Patientin/Patient, Geburtsdatum,
  Versichertennummer, Status Erst-/Verlaufsdokumentation.
- **Header-Inhalt** (`EdmpHeaderContent`) und COPD-Kennzahlen (View): **FEV1** (Wert in Prozent des Soll-Wertes bzw.
  „Nicht durchgeführt"), **Exazerbationen seit der letzten Dokumentation** (nur EV), **Raucher**,
  **Dokumentationsintervall**.
- **Dokument** (nur Anlege-Modus), **Dokumentation** (je `paragraph` ein Unterabschnitt mit Tabelle Parameter |
  Angabe), **Patientin / Patient**, **Dokumentierende Ärztin / dokumentierender Arzt**, **XML** – alles aus den
  Fragmenten von mio-common (`EdmpDocumentSections`, `EdmpParticipantSections`, `SourceSection`, `CreateFooter`).

## 4. Bindung an das Dokument

Kein Mapper, kein Builder: Modell `mio` ist ein `sap.ui.model.xml.XMLModel` auf dem eDMP-Dokument (Namensräume CDA
und `sciphox`, gesetzt von `CdaObjectPageController`). Kopf über absolute Pfade, IDs der Ärztin/des Arztes über
gefilterte Listenbindungen, Rumpf über die Listenbindung `/body/section/paragraph` und darin
`content/local_markup/sciphox:sciphox-ssu/sciphox:Beobachtungen/sciphox:Beobachtung` – ohne Indexsegmente.
Kennzahlen über `observationText(caption, parameter)` (Controller), Formatter für Werte, Datum, Geschlecht,
Versichertenart und Telefon aus `CdaObjectPageController`.

## 5. Anlege-Modus

Pflicht für eDMP (die Dokumentation entsteht in der Praxis). `canCreate: true`, `startCreate(mContext)`:

1. Vorlage `templates/dmp-copd.xml` (generiert, Kapitel 6) wird mit `FhirXml.fill` aus dem Kontext gefüllt
   (FHIR-Namen, `CdaXml.createContext`: Patient, Coverage, Practitioner, Organization); Geschlecht FHIR → KBV.
   `DMP_Kennzeichnung` ist `06` (COPD), sofern der Kontext kein `coverage.dmpKennzeichen` liefert.
2. Kopfdaten editierbar; Zusatzdaten (`getAdditionalData`, je Karte im Browser gespeichert): eHBA → LANR,
   SMC-B → BSNR, Praxisanschrift, Telefon.
3. Rumpf: je Parameter eine Zeile (`cdaObservationFactory` aus `model/terminology.json`): Einfachauswahl,
   Mehrfachauswahl (Einschreibung, Begleiterkrankungen, die drei Bronchodilatatoren, Sonstige Medikation,
   Informationsangebote), Wert mit Einheit (FEV1 mit Alternative „Nicht durchgeführt", Anzahlen ohne Einheit).
   EE-/EV-Felder werden je nach Dokumenttyp ein-/ausgeblendet; in einer EE bleibt der Unterabschnitt
   „Relevante Ereignisse" leer („Keine Daten", siehe Offene Punkte).
4. Pflichtfelder (Pflichtfeld laut Plausibilitätsrichtlinie; EE/EV-abhängige Pflichtfelder nur im passenden
   Dokumenttyp) stoppen das Hochladen. Bedingte Pflichtfelder in Abhängigkeit von „Raucher = Ja"
   (Empfehlungen zum Tabakverzicht/zur Tabakentwöhnung, Teilnahme am Tabakentwöhnungsprogramm) sind optional.
5. `beforeSave` (Controller dieser Library): Abschnitte ohne Parameter für den Dokumenttyp (EE: „Relevante
   Ereignisse") werden entfernt; danach `CdaObjectPageController.beforeSave` (BSNR als `RT`,
   `service_tmr`, `tel:`, `CdaXml.finalize`: EE/EV-Filter, Normalisierung, z. B. FEV1 `65,4` → `065.4`
   (drei Vor-, eine Nachkommastelle), Körpergewicht dreistellig, Wertebereiche, Pflichtangaben, `prune`).
6. `submit(sXml)` mit UTF-8-XML; danach zeigt die Seite das hochgeladene Dokument.

Wertebereiche: Körpergröße 0,00–2,50 m, Körpergewicht 0–500 kg, Blutdruck systolisch 50–300 / diastolisch
30–180 mmHg (indikationsübergreifend wie DM2), FEV1 1,0–299,9 Prozent des Soll-Wertes, Anzahlen 0–99.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `src/main/ui5/medunited/mio/dmpcopd/MioDescriptor.js` | Vertrag mit MioRegistry |
| `…/library.js`, `manifest.json` | Library-Deklaration |
| `…/view/DmpCopdObjectPage.view.xml` | Object Page (eDMP-Fragmente aus mio-common + COPD-Kennzahlen) |
| `…/controller/DmpCopdObjectPage.controller.js` | erweitert `CdaObjectPageController`: Dateien, Kennzahlen, EE ohne „Relevante Ereignisse" |
| `…/model/terminology.json` | Felddefinitionen (generiert) |
| `…/templates/dmp-copd.xml` | Vorlage des Anlege-Modus (generiert) |
| `…/i18n/i18n*.properties` | Texte (de, en) |
| `tools/generate_terminology.py` | erzeugt `terminology.json` und Vorlage aus den KBV-XSD |
| `src/main/resources/mio/dmpcopd/examples/*.xml` | Beispieldaten |

Generierung (reproduzierbar, nur Standardbibliothek):

```
python3 -I tools/generate_terminology.py <entpackt>/Schema src/main/ui5/medunited/mio/dmpcopd
```

Das Skript liest Abschnitte und Dokumenttypen (`DMP_COPD.xsd`), Parameter (`ParameterCOPD.xsd`), Ergebnistexte
(`ErgebnistexteCOPD.xsd`) und Einheiten (`DMP_COPD_SSUS.xsd`). Zuordnung, Einfach/Mehrfach, EE/EV, Pflicht und
Wertebereiche stehen im Block „indication specific" (`FIELDS`), aus Schnittstellenbeschreibung V4.07 und
Plausibilitätsrichtlinie COPD 3.1 übernommen und gegen das Schema geprüft. Gegenüber der Vorlage zusätzlich:
`PRUEFNUMMER` (Platzhalter `X/105/0001/00/000`, da das COPD-Schema die Indikationskennung 105 verlangt).

## 7. Beispieldaten (`src/main/resources/mio/dmpcopd/examples`)

| Datei | Herkunft |
|---|---|
| `dmp-copd-ee-full.xml` | KBV-Beispiel `278012389_123456_20260702.EECO` (Erstdokumentation, alle EE-Parameter) |
| `dmp-copd-ev-full.xml` | KBV-Beispiel `278012389_123456_20261202.EVCO` (Verlauf mit „Relevante Ereignisse", EV-Parametern) |
| `dmp-copd-ee-minimal.xml` | KBV-Beispiel `…_20260717.EECO`, auf Pflichtangaben reduziert: Nichtraucher (bedingte Tabakfelder entfallen), FEV1 „Nicht durchgeführt", Mehrfachangaben der Medikation (Bei Bedarf + Dauermedikation, Keine + Kontraindikation), ohne WOP/Versicherungsdaten/Titel |
| `dmp-copd-created-by-ui.xml` | Ergebnis des echten Anlege-Modus (Verlaufsdokumentation, headless Chrome, wie eine Nutzerin bedient) |

Versicherte Person überall: Erika Musterfrau-Test, 1987-11-23, weiblich, Versichertennummer X110485291; alle Personen
fiktiv; Herkunft als XML-Kommentar am Dateianfang. Kodierung UTF-8 (KBV-Beispiele: ISO-8859-15).
`DMP_Kennzeichnung` wurde von `02` (KBV-Beispiele) auf `06` (COPD laut IG-eventCodeList) gesetzt.

Alle vier Beispiele (und eine im Anlege-Modus erzeugte Erstdokumentation) validieren gegen das KBV-Schema (nicht im
Repository, Lizenz ungeklärt):

```
xmllint --noout --schema <entpackt>/Schema/DMP_COPD.xsd src/main/resources/mio/dmpcopd/examples/*.xml
```

Die Beispiele wurden mit einem Skript im Scratchpad aus den KBV-Dateien abgeleitet (wie in der Vorlage DM2:
Patient ersetzen, ISO-8859-15 → UTF-8, `schemaLocation` entfernen, Herkunftskommentar). `dmp-copd-created-by-ui.xml`
entstand, indem ein Skript die echte View im headless Chrome über einen eigenen statischen Server (Mounts wie
`AbstractUi5QUnitTest`) bediente und das Argument von `submit()` speicherte.

## 8. Tests

- `DmpCopdExamplesTest` (extends `AbstractMioExampleTest`, 29 Tests): mindestens zwei Beispiele, wohlgeformt,
  MIME-Typ laut IG; je Beispiel: `levelone` im CDA-Namensraum, COPD-Dokumenttyp, DMP-Kennzeichnung 06,
  Testpatientin, Abschnitte in Schemareihenfolge (EE ohne „Relevante Ereignisse"), keine leeren Werte/Platzhalter,
  Kopf mit BSNR/LANR, Telefon-URL, Ort, DMP-Fallnummer, IK, Versichertenart, KBV-Prüfnummer `…/105/…`;
  Vollbeispiele decken alle Abschnitte und EE/EV-Parameter ab, Minimalbeispiel nutzt die Alternativen,
  created-by-ui hat BSNR als `RT`.
- `DmpCopdQUnitTest` (extends `AbstractUi5QUnitTest`, 16 QUnit-Tests in `src/test/ui5/medunited/mio/dmpcopd/test`):
  `MioDescriptor.qunit.js` (Vertrag, alle Beispiele erkannt, Abgrenzung zu DM2/Asthma/KHK/CDA R2/FHIR) und
  `DmpCopdObjectPage.qunit.js` (Anzeige jedes Beispiels über die echte View: Unterabschnitt je Abschnitt, Zeile je
  Beobachtung, Kopf, Kennzahlen, Beteiligte, EV-Ereignisse, Minimalbeispiel; Anlege-Modus: Vorbelegung aus dem
  Kontext, EE/EV-Umschaltung, Pflichtfelder, Wertebereich FEV1, Upload einer EE ohne „Relevante Ereignisse" mit
  normalisierten Werten und BSNR, Upload einer EV mit Ereignissen, Zusatzdaten je Karte, Abbrechen).

## 9. Offene Punkte

- Keine Prüfung mit dem KBV-Prüfmodul (XPM `xpm-dmp-copd`) bzw. einem Validator (nicht freigegeben); nur
  XSD-Validierung mit xmllint (manuell, Schema nicht im Repository).
- epa4all hat keine KBV-Zertifizierung: Software-Kennung mit Platzhalter `X/105/0001/00/000`; für die Übermittlung
  an die Datenstelle ungeeignet, nur für die ePA.
- Bedingte Plausibilitätsregeln (Tabakfelder bei „Raucher = Ja", Kombinationsregeln der Mehrfachauswahl wie
  „Keine/Kontraindikation" nicht zusammen mit „Bei Bedarf/Dauermedikation", „Nein" exklusiv bei Sonstiger
  Medikation) sind nicht umgesetzt.
- Im Anlege-Modus einer EE zeigt der Unterabschnitt „Relevante Ereignisse" eine leere Tabelle; beim Hochladen wird
  der Abschnitt entfernt (Controller dieser Library). Eine allgemeine Lösung gehört nach mio-common.
- Kodierung: erzeugte Dokumente sind UTF-8; die KBV fordert ISO-8859-15 für die Datenstelle.
- Besondere Personengruppe, Versichertenart, WOP, Versicherungszeitraum und DMP-Kennzeichnung liefert der
  Host-Kontext noch nicht (Standards `00` bzw. `06`; Versichertenart muss gewählt werden).
- Dateiname nach KBV (`BSNR_Fallnummer_JJJJMMTT.EECO`) wird nicht an `submit` übergeben; `CdaXml.fileName`
  liefert die Endung nur als `EE`/`EV` plus Suffix (`CO`).
- Keine qualifizierte elektronische Signatur.
