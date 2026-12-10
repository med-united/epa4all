# Spezifikation UI5-Library `medunited.mio.dentalrecord` (MIO Zahnbonusheft)

Modul `mio/mio-dentalrecord` · nach dem Muster von `mio/mio-vaccination` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Elektronisches Zahn-Bonusheft: Nachweis der regelmäßigen Inanspruchnahme zahnärztlicher Vorsorgeuntersuchungen (§ 55 Abs. 1 i. V. m. § 92 Abs. 1 Satz 2 Nr. 2 SGB V) |
| Spezifikation | KBV MIO Zahnärztliches Bonusheft 1.1.0 – <https://mio.kbv.de/display/ZB1X1X0> |
| FHIR-Paket | `kbv.mio.zaeb` 1.1.0 (<https://simplifier.net/packages/kbv.mio.zaeb/1.1.0>), Abhängigkeit `KBV.Basis` 1.1.3, `de.basisprofil.r4` 0.9.13 |
| ePA-IG | `ig-dentalrecord.json` (Ordner `dental`, igVersion 3.0.0) |
| formatCode | `urn:gematik:ig:Zahnbonusheft:v1.1.0` |
| classCode / typeCode | `AUS` (Medizinischer Ausweis) / `ABRE` (Abrechnungsdokumente; `PATD` ist seit 2023 deprecated) |
| MIME-Typ beim Upload | `application/fhir+xml` (IG erlaubt zusätzlich `application/pkcs7-mime`) |

Ein Zahnbonusheft-Dokument ist **ein Bonusheft-Eintrag**: ein FHIR-`Bundle` (type `document`, Profil
`KBV_PR_MIO_ZAEB_Bundle|1.1.0`, 4–5 Einträge) mit

- `Composition` (`KBV_PR_MIO_ZAEB_Composition`, SNOMED 371525003, Titel „Bonushefteintrag“, genau eine Section mit 1–2 Verweisen),
- `Patient` (`KBV_PR_MIO_ZAEB_Patient`: KVNR, Name, Geburtsdatum, Anschrift Pflicht; **kein Geschlecht**, `gender` 0..0),
- `Organization` (`KBV_PR_MIO_ZAEB_Organization`, Autor = Zahnarztpraxis; genau **eine** Kennung, Straßenanschrift Pflicht),
- höchstens einer **Vorsorgeuntersuchung** (`Observation_Dental_Check_Up`: Art SNOMED 2115003 „Individualprophylaxe (Kind)“
  bzw. 63963009 „Zahnärztliche Untersuchung (Erwachsen)“, Datum mindestens tagesgenau, `valueBoolean` fest `true`),
- höchstens einem **Übertrag aus dem Papier-Bonusheft** (`Observation_Gapless_Documentation`: Datum, seit dem das Papierheft
  eine lückenlose Dokumentation belegt, fester Text und Haftungsausschluss `KBV_EX_MIO_ZAEB_Disclaimer`).

Das Profil kennt **keinen Practitioner**: Autor ist die Einrichtung. Die ePA enthält beliebig viele solcher Dokumente
(documentCardinality 0..n), je Untersuchung eines.

## 2. Erkennung (`MioDescriptor.matches`)

Wurzelelement `Bundle` im Namespace `http://hl7.org/fhir` und ein `meta/profile`, das mit
`https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_ZAEB_Bundle` beginnt (Versionsanhang wird ignoriert).

## 3. Object Page

```
┌ Header Title ───────────────────────────────────────────────────────────┐
│ Zahnbonusheft                                   [Erwachsene|Kind|Übertrag Papierheft]
│ Erika Musterfrau-Test · 23.11.1987 · X110485291                          │
├ Header Content ─────────────────────────────────────────────────────────┤
│ KVNR, Alter │ Vorsorgeuntersuchung (Datum) │ Art │ Lückenlos seit │ Ausgestellt am, Zahnarztpraxis
├ Anchor Bar ─────────────────────────────────────────────────────────────┤
│ Vorsorgeuntersuchung · Lückenlose Dokumentation · Patient · Zahnarztpraxis · XML
└──────────────────────────────────────────────────────────────────────────┘
```

| # | Section | Inhalt | Control | sichtbar wenn |
|---|---|---|---|---|
| 1 | Vorsorgeuntersuchung | Datum, Art (deutsche Anzeige), „Untersuchung durchgeführt: ja“ | `SimpleForm` | Check-up vorhanden (Anlegen: immer) |
| 2 | Lückenlose Dokumentation | Lückenlos dokumentiert seit, Bedeutung (fester Text), Haftungsausschluss (`MessageStrip`) | `SimpleForm` | Übertrag vorhanden (Anlegen: immer) |
| 3 | Patient | Name, Geburtsdatum, KVNR, Anschrift | `SimpleForm` | Dokument lesbar |
| 4 | Zahnarztpraxis | Name, Kennung mit Art (KZV-Abrechnungsnummer, Telematik-ID, BSNR, IK), Anschrift, Telefon | `SimpleForm`s | Dokument lesbar |
| 5 | Quelldokument | XML read-only | `CodeEditor` (Fragment aus `medunited.mio.common`) | immer |

Weil ein Eintrag höchstens eine Untersuchung und einen Übertrag enthält, sind beide Sections Formulare, keine Tabellen.
Fehler beim Lesen: `MessageStrip` (Error) im Header Content, Sections 1–4 ausgeblendet, Quelldokument sichtbar.

## 4. Bindung an das Dokument

Kein Mapper: das Modell `mio` ist ein `XMLModel` auf dem Bundle.

| Anzeige | Bindung bzw. Formatter |
|---|---|
| Patient (Kopf, Section 3) | `/entry` gefiltert auf `resource/Patient/id/@value`; Name `name/text` oder `prefix given family`, `birthDate` (`fmtDate`, `fmtAge`), `identifier/value`; Anschrift `fmtAddress(fullUrl)` (alle `line`, PLZ Ort) |
| Ausgestellt am, Zahnarztpraxis | `…/Composition/date/@value`, `…/author/reference/@value` → `fmtReference` |
| Key Facts, Kennzeichen | Formatter auf `/type/@value`: `fmtCheckUpDate`, `fmtCheckUpType`, `fmtGaplessSince`, `fmtKind`/`fmtKindState` (über Code der Untersuchung) |
| Vorsorgeuntersuchung | `/entry` gefiltert auf `resource/Observation/meta/profile/@value` *Contains* `KBV_PR_MIO_ZAEB_Observation_Dental_Check_Up`: `effectiveDateTime`, `code/coding/display/extension/extension/valueString` bzw. `display` (`fmtCodingText`), `valueBoolean` |
| Lückenlose Dokumentation | Filter *Contains* `…_Gapless_Documentation`: `valueDateTime` (`fmtDate`, auch nur Jahr), `code/text`, Extension-Filter `@url` = `KBV_EX_MIO_ZAEB_Disclaimer` → `valueString` |
| Zahnarztpraxis | `/entry` gefiltert auf Organization: `name`, Liste `identifier` (Bezeichnung `fmtIdentifierLabel(system)`), `address/line|postalCode|city`, `telecom/value` |

Hinweis: `SimpleForm` mit `ColumnLayout` akzeptiert keine `VBox` als Inhalt; listengebundene Kennungen sind
deshalb je ein eigenes kleines Formular.

## 5. Anlege-Modus

„Neues Dokument“ (bzw. „Bonusheft-Eintrag erfassen“ in der Vorschau) öffnet dieselbe Object Page im Anlege-Modus.

Vorlagen (`templates/`):

| Vorlage | Inhalt |
|---|---|
| `dentalrecord.xml` | Bundle (ohne `meta/lastUpdated`, 0..0), Composition (feste Werte, Autor → Organization, leere Section), Patient (KVNR `GKV`/`kvid-10`, Name mit `humanname-own-name`, Titel mit `AC`, Geburtsdatum, Anschrift mit `streetName`/`houseNumber`, Land „D“; **ohne** `gender`), Organization (Kennungen KZV-Abrechnungsnummer `KZVA` leer und Telematik-ID `PRN` der SMC-B, Name, Telefon, Anschrift, Land „D“) – gefüllt aus `mContext` |
| `dental-check-up-entry.xml` | Bundle-Eintrag Vorsorgeuntersuchung: SNOMED mit Version und deutscher Anzeige (leer), `effectiveDateTime` = heute, `valueBoolean` true |
| `gapless-documentation-entry.xml` | Bundle-Eintrag Übertrag: Disclaimer, `code/text`, `valueDateTime` leer |

| Section | Felder (Pflicht = *) | Herkunft |
|---|---|---|
| Vorsorgeuntersuchung | Datum*, Art* (ComboBox aus `KBV_VS_MIO_ZAEB_Preventive_Check_Up_Type`); hinzufügen/entfernen | `onCreated` legt sie an; Art vorbelegt nach Alter der Patientin/des Patienten (unter 18: Individualprophylaxe Kind, sonst Erwachsene), Datum = heute |
| Lückenlose Dokumentation | Lückenlos seit*; hinzufügen/entfernen (optional) | Eingabe |
| Patient | Titel, Vorname*, Nachname*, Geburtsdatum*, KVNR*, Straße und Hausnummer, PLZ, Ort* – editierbar | VSD; Anschrift aus `mContext.patient.address` (`line`, `postalCode`, `city`), falls der Host sie liefert, sonst Eingabe (keine Speicherung) |
| Zahnarztpraxis | Name* , Telematik-ID – editierbar | SMC-B |
| … Zusatzdaten | KZV-Abrechnungsnummer, Straße*, PLZ*, Ort*, Telefon | Zertifikat der SMC-B, sonst `medunited.mio.Organization.<Telematik-ID>` (`identifier/0/value/@value`, `address/…`, `telecom/value/@value`) |

Der eHBA (`mContext.practitioner`) wird nicht verwendet, weil das Profil keinen Practitioner enthält.

Vor dem Hochladen (`beforeSave`):
- ohne Vorsorgeuntersuchung und ohne Übertrag Abbruch mit Meldung (Bundle braucht mindestens eine Observation),
- `Organization.identifier` ist 1..1: mit KZV-Abrechnungsnummer wird die Telematik-ID entfernt, sonst die leere KZVA-Kennung,
- jede Anschriftenzeile bekommt `streetName`/`houseNumber` (Zerlegung „Straße Nr“, sonst ganze Zeile als Straße; Pflicht-Extension `Strasse` der KBV-Basis),
- danach `FhirXml.prune` (leere Titel, Zeilen, Telefon, Kennungen entfallen).

Terminologie: `model/terminology.json` (`checkUpTypes` mit deutscher Anzeige aus `KBV_CM_MIO_ZAEB_Preventive_Check_Up_German`,
feste Texte von Übertrag und Disclaimer), erzeugt mit
`python3 -I tools/generate_terminology.py <kbv.mio.zaeb-1.1.0>/package src/main/ui5/medunited/mio/dentalrecord/model/terminology.json`.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library-Definition, Abhängigkeit `medunited.mio.common` |
| `MioDescriptor.js` | Vertrag mit `MioRegistry` (Erkennung, IG, MIME-Typ, View, Beispiele, `canCreate`) |
| `view/DentalRecordObjectPage.view.xml` | Object Page, bindet direkt auf das Dokument |
| `controller/DentalRecordObjectPage.controller.js` | erbt `MioObjectPageController`: Einträge hinzufügen/entfernen, Art der Untersuchung, `beforeSave`, Formatter |
| `templates/*.xml` | Vorlagen laut Kapitel 5 |
| `model/terminology.json` | Arten der Vorsorgeuntersuchung, feste Texte (generiert) |
| `tools/generate_terminology.py` | Generator der Terminologie |
| `i18n/i18n*.properties` | Deutsch (Standard, `_de`) und Englisch |

## 7. Beispieldaten (`src/main/resources/mio/dentalrecord/examples`)

| Datei | Ausprägung | Grundlage | Inhalt |
|---|---|---|---|
| `dentalrecord-full.xml` | Untersuchung + Übertrag | KBV `KBV_PR_MIO_ZAEB_Bundle_Example.json` | Untersuchung Erwachsene 02.01.2020, lückenlos seit 02.01.2015, Praxis mit KZV-Abrechnungsnummer |
| `dentalrecord-checkup-minimal.xml` | nur Untersuchung | KBV-Bundle- und Check-up-Beispiel, auf Pflichtangaben reduziert | Untersuchung Erwachsene 20.11.2025 |
| `dentalrecord-gapless-only.xml` | nur Übertrag | KBV-Bundle- und Gapless-Beispiel | lückenlos seit 2012 (Jahresangabe) |
| `dentalrecord-created-by-ui.xml` | Anlege-Modus | echter Ablauf `startCreate` → `onMioSave` in headless Chrome mit den Testkarten von `mio-preview.html?create` | Untersuchung Erwachsene, Praxis mit Telematik-ID der Test-SMC-B |

Abweichung von den KBV-Beispielen: nur Personendaten der Patientin (`X110485291`, Erika Musterfrau-Test, 23.11.1987;
das KBV-Beispiel hat zusätzlich Namenszusatz/Vorsatzwort/Titel). Die KBV-Beispiele nutzen Land „DE“, der Anlege-Modus
„D“ (Schlüssel `KBV_VS_BASE_GemRS_Anlage_8`, extensible). Geprüft mit der FHIR-R4-XSD (`xmllint`) und im Test mit dem
strikten HAPI-Parser. Profilvalidierung steht aus (nicht freigegeben):

```
java -jar validator_cli.jar -version 4.0.1 -ig kbv.mio.zaeb#1.1.0 \
  mio/mio-dentalrecord/src/main/resources/mio/dentalrecord/examples/*.xml
```

## 8. Tests

`DentalRecordExamplesTest` (erbt `AbstractMioExampleTest`): wohlgeformt, strikt parsebar, Bundle-Profil, MIME-Typ passt
zum IG, Testversicherte; Bundle-Constraints (genau eine Composition, je höchstens eine Observation-Art, 4–5 Einträge,
kein `lastUpdated`); Composition (feste Werte, Autor = Organization, Section verweist genau auf die Observations);
Observations (Codes aus dem Value Set, deutsche Anzeige, tagesgenaues Datum, `valueBoolean` true, Disclaimer, kein
`effective` beim Übertrag); Patient ohne `gender`, mit Anschrift; Organization mit genau einer Kennung und
`streetName`; vollständiges Beispiel füllt beide Sections; Ausgabe des Anlege-Modus (Telematik-ID, zerlegte Anschrift, Erwachsenen-Code).

`DentalRecordQUnitTest` (erbt `AbstractUi5QUnitTest`, Seite `src/test/ui5/medunited/mio/dentalrecord/test/unit.qunit.html`):

| Modul | Tests |
|---|---|
| `MioDescriptor.qunit.js` | Vertrag mit `MioRegistry`; erkennt jedes Beispiel; erkennt andere MIOs, FHIR ohne Namespace/Profil, CDA nicht |
| `DentalRecordObjectPage.qunit.js` – Anzeige | vollständiges Beispiel (Key Facts, Kennzeichen, Praxis, Kennung mit Bezeichnung, Disclaimer, Anschrift); Minimal- und Übertrag-Beispiel blenden die jeweils andere Section aus; jedes Beispiel des Descriptors wird angezeigt; Anlege-Beispiel mit Telematik-ID; nicht lesbares Dokument |
| `DentalRecordObjectPage.qunit.js` – Anlegen | Vorlage aus dem Kontext (ohne `gender`, ohne Practitioner, Autor), Untersuchung nach Alter (Erwachsene/Kind); ComboBox setzt Coding; Einträge hinzufügen/entfernen samt Section-Verweis und Begrenzung auf je einen; Pflichtfelder; ohne Observation kein Hochladen; Hochladen liefert bereinigtes XML (own-name folgt, eine Kennung, zerlegte Anschrift) und speichert Zusatzdaten der SMC-B, keine Patientendaten; KZV-Abrechnungsnummer ersetzt die Telematik-ID; gespeicherte Zusatzdaten füllen nur leere Felder; Patientenanschrift aus dem Kontext; Abbrechen |

## 9. Offene Punkte

- Profilvalidierung der Beispiele und der Anlege-Ausgabe mit `validator_cli` gegen `kbv.mio.zaeb#1.1.0` (Kapitel 7).
- Telematik-ID als Organization-Kennung: das Profil slict `identifier` offen nach `type.coding.code` (IKNR, BSNR,
  KZV-Abrechnungsnummer); eine Telematik-ID (Typ `PRN`) ist kein eigener Slice. Erlaubt, aber vom Validator zu bestätigen;
  fachlich erwartet die KBV für Zahnarztpraxen die KZV-Abrechnungsnummer (Zusatzdatum der SMC-B).
- Der Host liefert heute keine Patientenanschrift (`mContext.patient.address`), obwohl das Profil sie verlangt
  (`Patient.address` 1..1, `city` Pflicht); die Versichertenstammdaten (`vsdm:StrassenAdresse`) enthalten sie.
- Das Frontend verlangt für das Anlegen einen eHBA, obwohl dieses MIO keinen Practitioner hat.
- Signierte Dokumente (`application/pkcs7-mime`) werden nicht entpackt; das Narrative (`text`) wird nicht angezeigt.
- Der Descriptor ist noch nicht in `MioRegistry.js` und das Modul nicht in `mio/pom.xml` eingetragen.
