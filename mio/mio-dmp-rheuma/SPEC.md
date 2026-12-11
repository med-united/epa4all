# Spezifikation UI5-Library `medunited.mio.dmprheuma` (eDMP Rheumatoide Arthritis)

Modul `mio/mio-dmp-rheuma`, Library `medunited.mio.dmprheuma`, Descriptor `medunited/mio/dmprheuma/MioDescriptor`.
Abgeleitet aus der eDMP-Vorlage `mio/mio-dmp-dm2` (dort Kapitel 10); alles eDMP-Generische liegt in mio-common (`cda/`).

## 1. Fachlicher Gegenstand

Die elektronische DMP-Dokumentation (eDMP) Rheumatoide Arthritis nach der **KBV-Schnittstellenbeschreibung eDMP
Rheumatoide Arthritis, Version 1.01** (Paket `Schnittstelle_RA_V1.01.zip`,
https://update.kbv.de/ita-update/Medizinische-Dokumentationen/Rheumatoide-Arthritis/) und der Plausibilitätsrichtlinie
Anlage 22 (`EXT_ITA_VGEX_Plausi_eDMP_Rheuma.pdf`, V1.0, anzuwenden ab 01.04.2023). Zwei Dokumenttypen:

| `document_type_cd/@V` | Bedeutung | Dateiendung (KBV) |
|---|---|---|
| `EDMP_RHEUMATOIDE_ARTHRITIS_EE` | Erstmalige Dokumentation | `.EERA` |
| `EDMP_RHEUMATOIDE_ARTHRITIS_EV` | Verlaufsdokumentation | `.EVRA` |

Format: HL7 CDA Release 1 (`<levelone xmlns="urn::hl7-org/cda">`) mit SCIPHOX-Erweiterungen. Kopf wie bei allen eDMP
(Dokument-ID, Dokumenttyp, Datum, Ärztin/Arzt mit BSNR und LANR, Patientin/Patient mit Versicherungsdaten SSU
`insurance` v3, Software SSU `software` v1 mit Schema-Version `XSD_ERA 1.01`). Rumpf: genau **fünf** `paragraph`:

| Abschnitt | Parameter |
|---|---|
| Administrative Daten | Einschreibung wegen (Mehrfach) |
| Anamnese- und Befunddaten | Körpergröße, Körpergewicht, Blutdruck systolisch/diastolisch, Raucher, Begleiterkrankungen (Mehrfach), **Aktuelle Krankheitsaktivität - DAS-28-Wert** (`U="{Punktzahl}"`, 0,0–9,9, eine Nachkommastelle), Erkrankungsdauer der rheumatoiden Arthritis, Klinische Einschätzung des Osteoporoserisikos durchgeführt |
| Medikamentöse und sonstige Maßnahmen | Aktuelle Glukokortikoidtherapie wegen rheumatoider Arthritis, Aktuelle DMARD-Therapie, Regelmäßige körperliche Aktivität (Mehrfach: „Nein“ und „Nicht möglich“ gemeinsam zulässig) |
| Schulung | Bereits vor Einschreibung in das DMP an einer Rheuma-Schulung teilgenommen (nur EE), Rheuma-Schulung empfohlen, Rheuma-Schulung wahrgenommen (nur EV) |
| Behandlungsplanung | Vom Patienten gewünschte Informationsangebote der Krankenkasse (optional, Mehrfach), Dokumentationsintervall |

„Keine Angabe" bedeutet: die Beobachtung fehlt.

ePA-IG: `ig-dmp_rheuma_V_1.json` (api-xds) – `formatCode urn:gematik:ig:DMP-Rheuma:v1`, `classCode BRI`,
`typeCode FPRO`, `eventCodeList 10` (1.2.276.0.76.5.223, „Rheuma"), **`mimeType application/hl7-v3`**.

Besonderheiten gegenüber DM2:

- `DMP_Kennzeichnung`: Die IG nennt `10` (Rheuma); die KBV-Beispieldateien tragen `02` (vermutlich aus einer anderen
  Indikation kopiert). Beispiele und Anlege-Modus verwenden `10`.
- KBV-Prüfnummer: das RA-Schema verlangt das Muster `[XYZV]/110/…` (DM2: `/100/`). Der Platzhalter ist daher
  `X/110/0001/00/000` (Konstante `PRUEFNUMMER` im Generator).

Nicht Gegenstand: der pseudonymisierte a-Datensatz (`_A`) wird erkannt, aber nicht erzeugt; die Übermittlung an die
Datenstelle ist nicht Teil der Library.

## 2. Erkennung (`MioDescriptor.matches`)

`CdaXml.documentType(oXml)` (nur `levelone` im CDA-R1-Namensraum) passt auf
`/^EDMP_RHEUMATOIDE_ARTHRITIS_E[EV](_A)?$/`. Andere eDMP, CDA R2 und FHIR werden nicht erkannt.

## 3. Object Page

Floorplan `sap.uxap.ObjectPageLayout`, Texte deutsch (Standard) und englisch; Fragmente aus mio-common wie bei DM2.

- **Header-Titel** (`EdmpHeaderTitle`): Dokumenttyp, Patientin/Patient, Geburtsdatum, Versichertennummer, Status EE/EV.
- **Header-Inhalt** (`EdmpHeaderContent`): Dokumentationsdatum, DMP-Fallnummer, Ärztin/Arzt, Kostenträger;
  Rheuma-spezifisch (View): **DAS-28** (ohne die UCUM-Annotation `{Punktzahl}`), Blutdruck, DMARD-Therapie,
  Glukokortikoidtherapie, Dokumentationsintervall.
- **Dokument** (nur Anlege-Modus), **Dokumentation** (je `paragraph` ein Unterabschnitt mit Tabelle Parameter | Angabe),
  **Patientin / Patient**, **Dokumentierende Ärztin / dokumentierender Arzt**, **XML**, Footer im Anlege-Modus.

## 4. Bindung an das Dokument

Kein Mapper, kein Builder: Modell `mio` ist ein `sap.ui.model.xml.XMLModel` auf dem eDMP-Dokument, gesetzt von
`CdaObjectPageController` (mio-common). Kopf über absolute Pfade, IDs der Ärztin/des Arztes über gefilterte
Listenbindungen, Rumpf über die Listenbindung `/body/section/paragraph` und darin
`content/local_markup/sciphox:sciphox-ssu/sciphox:Beobachtungen/sciphox:Beobachtung`. Kennzahlen über
`observationText(caption, parameter)` mit dem Part `view>/source`. Details: `mio/mio-dmp-dm2/SPEC.md` Kapitel 4.

## 5. Anlege-Modus

Pflicht für eDMP. `canCreate: true`, `startCreate(mContext)` wie bei DM2 (Kapitel 5 dort):

1. Vorlage `templates/dmp-rheuma.xml` (generiert) wird mit `FhirXml.fill` aus dem Kontext gefüllt (FHIR-Namen,
   5.6/5.7: `patient.*`, `coverage.*`, `practitioner.name.*`, `organization.address.*`); `DMP_Kennzeichnung`
   Standard `10`, Besondere Personengruppe Standard `00`; Geschlecht FHIR → KBV.
2. Kopfdaten editierbar; Zusatzdaten je Karte (eHBA → LANR; SMC-B → BSNR, Praxisanschrift, Telefon).
3. Rumpf: je Parameter eine Zeile aus `model/terminology.json`: Einfachauswahl, Mehrfachauswahl (Einschreibung wegen,
   Begleiterkrankungen, Regelmäßige körperliche Aktivität, Informationsangebote), Werte mit Einheit und Bereich
   (DAS-28 0,0–9,9). „Bereits vor Einschreibung …" nur bei EE, „Rheuma-Schulung wahrgenommen" nur bei EV; beim
   Wechsel des Dokumenttyps ein-/ausgeblendet, beim Hochladen die nicht zutreffende Beobachtung entfernt.
4. Pflichtfelder (Anlage 2 und Anlage 22, „Pflichtfeld"; die nur vom Dokumenttyp abhängigen „bedingten
   Pflichtfelder" Nr. 7 und 9 als Pflicht für ihren Dokumenttyp) stoppen das Hochladen.
5. `beforeSave` (mio-common): BSNR als `RT`, `service_tmr`, `tel:`; `CdaXml.finalize`: EE/EV-Filter, Normalisierung
   (DAS-28 mit einer Nachkommastelle, Körpergewicht dreistellig, Körpergröße zwei Nachkommastellen), Bereiche,
   `prune`, Pflichtangaben.
6. `submit(sXml)` mit UTF-8-XML; danach zeigt die Seite das hochgeladene Dokument.

Nicht umgesetzt: der Ausschluss „Ja" + weitere Angabe bei „Regelmäßige körperliche Aktivität" (Anlage 22 Nr. 6) und
andere übergreifende Abhängigkeiten; sie prüft das KBV-Prüfmodul (Offene Punkte).

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `src/main/ui5/medunited/mio/dmprheuma/MioDescriptor.js` | Vertrag mit MioRegistry |
| `…/library.js`, `manifest.json` | Library-Deklaration |
| `…/view/DmpRheumaObjectPage.view.xml` | Object Page (eDMP-Fragmente aus mio-common + Rheuma-Kennzahlen) |
| `…/controller/DmpRheumaObjectPage.controller.js` | erweitert `medunited.mio.common.cda.CdaObjectPageController` |
| `…/model/terminology.json` | Felddefinitionen (generiert) |
| `…/templates/dmp-rheuma.xml` | Vorlage des Anlege-Modus (generiert) |
| `…/i18n/i18n*.properties` | Texte (de, en) |
| `tools/generate_terminology.py` | erzeugt `terminology.json` und Vorlage aus den KBV-XSD |
| `src/main/resources/mio/dmprheuma/examples/*.xml` | Beispieldaten |

Generierung (reproduzierbar, nur Standardbibliothek):

```
python3 -I tools/generate_terminology.py <entpackt>/Schnittstelle_RA_V1.01/Schema src/main/ui5/medunited/mio/dmprheuma
```

Quellen im Paket: `DMP_Rheumatoide_Arthritis.xsd` (Abschnitte, Dokumenttypen), `ParameterRA.xsd`,
`ErgebnistexteRA.xsd`, `DMP_Rheumatoide_Arthritis_SSUS.xsd` (Einheiten `kg`, `m`, `mmHg`, `{Punktzahl}`).
Zuordnung Werteliste/Einheit, Einfach/Mehrfach, EE/EV, Pflicht und Bereiche stehen in `FIELDS` (aus PDF V1.01 und
Anlage 22) und werden gegen das Schema geprüft. Gegenüber dem DM2-Generator ist zusätzlich die Konstante
`PRUEFNUMMER` indikationsspezifisch.

## 7. Beispieldaten (`src/main/resources/mio/dmprheuma/examples`)

| Datei | Herkunft |
|---|---|
| `dmp-rheuma-ee-full.xml` | KBV-Beispiel `278012389_123_20260720.EERA` (Erstdokumentation, alle Abschnitte); ergänzt um Mehrfachangaben (Einschreibung wegen + Osteoporose, Begleiterkrankungen, Informationsangebote) |
| `dmp-rheuma-ev-full.xml` | KBV-Beispiel `278012389_123_20261020.EVRA` (Verlauf, „Rheuma-Schulung wahrgenommen") |
| `dmp-rheuma-ev-minimal.xml` | aus `…_20261020.EVRA`, auf Pflichtangaben reduziert, alternative Antworten (DMARD-Therapiepause, körperliche Aktivität „Nein" + „Nicht möglich", Erkrankungsdauer unter zwei Jahren, jedes zweite Quartal) |
| `dmp-rheuma-created-by-ui.xml` | Ergebnis des echten Anlege-Modus (headless Chrome, eigener statischer Server auf zufälligem Port, wie eine Nutzerin bedient) |

Das KBV-Paket enthält nur je ein EE- und EV-Beispiel (plus a-Datensätze); deshalb ist die Minimalvariante eine
Verlaufsdokumentation. Versicherte Person überall: Erika Musterfrau-Test, 1987-11-23, weiblich, X110485291; alle
Personen fiktiv; Herkunft als XML-Kommentar. Kodierung UTF-8 (KBV: ISO-8859-15). Die Ableitung erfolgte mit einem
Python-Skript (Textersetzungen, KBV-Layout bleibt erhalten).

Alle vier Beispiele validieren gegen das KBV-Schema (nicht im Repository, Lizenz ungeklärt):

```
xmllint --noout --schema <entpackt>/Schnittstelle_RA_V1.01/Schema/DMP_Rheumatoide_Arthritis.xsd src/main/resources/mio/dmprheuma/examples/*.xml
```

## 8. Tests

- `DmpRheumaExamplesTest` (extends `AbstractMioExampleTest`, 29 Tests): mindestens zwei Beispiele, wohlgeformt,
  MIME-Typ laut IG; je Beispiel: `levelone` im CDA-Namensraum, Rheuma-Dokumenttyp, DMP-Kennzeichnung 10,
  Testpatientin, fünf Abschnitte in Schemareihenfolge, keine leeren Werte/Platzhalter, Kopf mit BSNR/LANR, Telefon-URL,
  Ort, DMP-Fallnummer, IK, Versichertenart, KBV-Prüfnummer-Muster `/110/`; Vollbeispiele decken alle Abschnitte und
  die EE-/EV-Felder ab, Minimalbeispiel nutzt die Alternativen, created-by-ui hat BSNR als `RT`.
- `DmpRheumaQUnitTest` (extends `AbstractUi5QUnitTest`, 16 QUnit-Tests in `src/test/ui5/medunited/mio/dmprheuma/test`):
  `MioDescriptor.qunit.js` (Vertrag, alle Beispiele erkannt, Abgrenzung) und `DmpRheumaObjectPage.qunit.js`
  (Anzeige jedes Beispiels über die echte View, Kopf, Kennzahlen, Beteiligte; Anlege-Modus: Vorbelegung,
  Prüfnummer-Platzhalter, EE/EV-Umschaltung, Pflichtfelder, DAS-28-Bereich, Upload mit normalisierten Werten,
  EV-Upload ohne EE-Feld, Zusatzdaten je Karte, Abbrechen).

## 9. Offene Punkte

- Keine Prüfung mit dem KBV-Prüfmodul (`xpm-dmp-rheuma-2027.1.0.zip`) bzw. einem Validator (nicht freigegeben); nur
  XSD-Validierung mit xmllint (manuell, Schema nicht im Repository).
- `DMP_Kennzeichnung` `10` (IG) gegenüber `02` in den KBV-Beispielen: mit KBV/gematik klären.
- Plausibilitätsregel Anlage 22 Nr. 6 („Ja" schließt weitere Angaben aus) und übergreifende Abhängigkeiten sind nicht
  umgesetzt.
- Die Einheit `{Punktzahl}` wird im Anlege-Modus nicht angezeigt (UI5 interpretiert die geschweiften Klammern des
  Einheitentexts als Binding; Korrektur gehört in `CdaObjectPageController` von mio-common) und in der Anzeige-Tabelle
  als „4,1 {Punktzahl}" (CdaXml.formatValue); nur die Kennzahl im Header entfernt die Annotation.
- epa4all hat keine KBV-Zertifizierung: Software-Kennung mit Platzhalter `X/110/0001/00/000`; nur für die ePA.
- Kodierung: erzeugte Dokumente sind UTF-8; die KBV fordert ISO-8859-15 für die Datenstelle.
- Besondere Personengruppe, Versichertenart, WOP und Versicherungszeitraum liefert der Host-Kontext noch nicht.
- Dateiname nach KBV (`BSNR_Fallnummer_JJJJMMTT.EERA`) wird nicht an `submit` übergeben; keine QES.
- Das Modul ist noch nicht in `mio/pom.xml` eingetragen und nicht im Frontend registriert.
