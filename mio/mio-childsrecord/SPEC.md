# Spezifikation UI5-Library `medunited.mio.childsrecord` (MIO Kinderuntersuchungsheft)

Modul `mio/mio-childsrecord` · aufgebaut nach dem Muster `mio/mio-vaccination` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Kinderuntersuchungsheft (U-Heft, Früherkennungsuntersuchungen U1 bis U9 nach Kinder-Richtlinie des G-BA) |
| Spezifikation | KBV MIO U-Heft 1.0.0 / 1.0.1 – <https://mio.kbv.de/display/UH1X0X1> |
| FHIR-Paket | `kbv.mio.u-heft` 1.0.0 und 1.0.1 (<https://packages.simplifier.net/kbv.mio.u-heft>), Basis `kbv.basis` 1.1.3 |
| ePA-IGs | `ig-childsrecord.json` (Profilversion 1.0.0) und `ig-childsrecord_V1_0_1.json` (Profilversion 1.0.1) |
| classCode | `AUS` (Medizinischer Ausweis) |
| MIME-Typ beim Upload | `application/fhir+xml` (die IGs erlauben für Untersuchungen und Teilnahmekarte zusätzlich `application/pkcs7-mime`) |

Das U-Heft besteht aus drei Dokumentarten, jede ein FHIR-`Bundle` (type `document`) mit eigenem Profil,
eigenem `Bundle.identifier.system` und eigenem formatCode/typeCode in den IGs:

| Dokumentart | Bundle-Profil | identifier.system | formatCode (`…:v1.0.0` bzw. `…:v1.0.1`) | typeCode |
|---|---|---|---|---|
| Untersuchung (U1…U9, Screenings) | `KBV_PR_MIO_CMR_Bundle` | `urn:ietf:rfc:3936` | `urn:gematik:ig:KinderuntersuchungsheftUntersuchungen` | `BERI` |
| Teilnahmekarte | `KBV_PR_MIO_PC_Bundle` | `urn:ietf:rfc:3937` | `urn:gematik:ig:KinderuntersuchungsheftTeilnahmekarte` | `BESC` |
| Elternnotiz | `KBV_PR_MIO_PN_Bundle` | `urn:ietf:rfc:3938` | `urn:gematik:ig:KinderuntersuchungsheftNotizen` | `PATD` (nur `application/fhir+xml`) |

Eine Untersuchung enthält eine `Composition` je U (`KBV_PR_MIO_CMR_Composition_U1` … `_U9`, außerdem
Screening-Compositions), deren Abschnitte (`section`, nach `title` geschnitten, geschlossen) auf die Befunde
verweisen: `Observation`s (Ja/Nein-Befunde, Körpermaße, Bemerkungen, Impfstatus), `DiagnosticReport`
(Körpermaße), `Procedure`, `MedicationStatement` (Vitamin-K/D-Gaben), `Appointment` (nächste U),
`CarePlan`/`ServiceRequest`. Abschnitte ohne Angaben tragen `emptyReason` (`list-empty-reason`).
Die Composition-Extensions enthalten die festen Elterninformations- und Hinweistexte der KBV.

Beide Profilversionen werden von derselben Library angezeigt. Der Anlege-Modus schreibt Version 1.0.1.

## 2. Erkennung (`MioDescriptor.matches`)

Wurzelelement `Bundle` im Namespace `http://hl7.org/fhir` und ein `meta/profile`, das gleich
`https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_CMR_Bundle`, `…_PC_Bundle` oder `…_PN_Bundle` ist oder
mit einem davon gefolgt von `|` beginnt (jede Version). `MioDescriptor.igs = ["childsrecord_V1_0_1", "childsrecord"]`:
`igs[0]` gilt für neu angelegte Dokumente (Version 1.0.1).

## 3. Object Page

Fiori Object Page (`sap.uxap.ObjectPageLayout`, Dynamic Header), Texte deutsch (Default) und englisch.

- **Header**: Titel „Kinderuntersuchungsheft“ (Anlege-Modus: „Neue U-Untersuchung“), ObjectStatus mit der
  Dokumentart (Titel der Composition, z. B. „U2“, bzw. „Teilnahmekarte“ / „Elternnotiz“); Patient (Name,
  Geburtsdatum, KVNR); Kennzahlen Untersuchung (Encounter-Typ, deutscher Anzeigename), Untersuchungsdatum
  (`Encounter.period.start`), Anzahl der Einträge der Abschnitte, Ausgestellt am (`Composition.date`),
  Verantwortlich (`Composition.author` → Name bzw. `author.display`, z. B. „Eltern“), Profilversion.
- **Untersuchung**: Encounter (Untersuchung, Datum, untersuchende Person, Einrichtung). Im Anlege-Modus
  Auswahl der Untersuchung (U4 … U9, Pflicht) und Datum (Pflicht).
- **Befunde** (nur Anzeige, ausgeblendet ohne Abschnitte, z. B. Teilnahmekarte): je Abschnitt der Composition
  eine Unterabschnitt mit Tabelle Befund / Ergebnis / Datum; Unterabschnitte eine Ebene tiefer
  (z. B. „Prüfung, Aufklärung und ggf. Veranlassung der Durchführung von:“); „Keine Angaben“ bei `emptyReason`.
- **Ergebnisse** (nur Anlege-Modus): Körperlänge*, Körpergewicht* (g bei U4–U6, kg bei U7–U9),
  Kopfumfang (nur U4–U6), BMI (nur U7–U9, berechnet), keine Auffälligkeiten, Bemerkungen, Impfstatus vollständig
  (ja/nein, bei „nein“ fehlende Impfungen), nächste U-Untersuchung am.
- **Hinweise für Eltern**: die Texte der Composition-Extensions.
- **Patient**, **Beteiligte Personen** (Ärztin/Arzt, Einrichtung; ausgeblendet bei der Elternnotiz).
- **XML**: gemeinsames Fragment `medunited.mio.common.view.SourceSection`.

## 4. Bindung an das Dokument

Kein Mapper, kein Builder: Modell `mio` ist das FHIR-XML (`XMLModel`, `MioObjectPageController`).

- Ressourcen werden über gefilterte Listenbindungen gefunden, z. B.
  `items="{path: 'mio>/entry', filters: [{path: 'resource/Patient/meta/profile/@value', operator: 'NE', value1: ''}]}"`.
  Der Filter verwendet `meta/profile`, weil die KBV-Beispiele keine `Resource.id` tragen (alle Ressourcen der
  KBV-Profile haben ein Profil).
- Die Abschnitte werden direkt gebunden: `subSections="{path: 'mio>/entry/0/resource/Composition/section'}"`
  (die Composition ist in einem FHIR-Dokument immer der erste Eintrag), Tabellenzeilen an `entry` des Abschnitts.
- Titel, Wert und Datum eines Eintrags liefern Formatter, die `entry/reference` im Dokument auflösen
  (`FhirXml.resolve`): deutscher Anzeigename (`KBV_EX_Base_Terminology_German`) der Codierung; `value[x]`
  (Boolean → ja/nein, Quantity mit Einheit, CodeableConcept, String, DateTime, Period), `component`,
  `interpretation`, `note`; DiagnosticReport → seine `result`s; Procedure (`not-done`), MedicationStatement,
  Appointment (`requestedPeriod.start`), CarePlan, ServiceRequest.
- Für Kennzahlen ohne eigenen Pfad wird `mio>/type/@value` als Auslöser gebunden; nach `setDocument` erzwingt
  der Controller `refresh(true)`, weil sich die gebundenen Referenzen beim gespeicherten Dokument nicht ändern.

## 5. Anlege-Modus

`canCreate: true`, `createTitle: "U-Untersuchung erfassen"`. Begründung: die U-Untersuchungen werden in der
Praxis (PVS) dokumentiert, eine Signatur ist nach KBV-Spezifikation nur „wenn notwendig“ vorgesehen
(Untersuchung, Teilnahmekarte; QES oder nicht-qualifiziert, CAdES enveloping), die Elternnotiz wird nie signiert.
Ein unsigniertes Hochladen als `application/fhir+xml` ist laut IG zulässig.

Umfang: neue **Untersuchung U4 bis U9 (einschließlich U7a)** mit den Pflichtabschnitten der jeweiligen
Composition und den Ergebnissen aus Kapitel 3. U1–U3 (Neugeborenen-, Hör-, Pulsoxymetrie-Screening, Vitamin-K),
Teilnahmekarte und Elternnotiz werden nur angezeigt (Offene Punkte).

Ablauf:

1. `startCreate(mContext)` füllt `templates/cmr-examination.xml` (`FhirXml.fill`): Bundle (`urn:ietf:rfc:3936`),
   Encounter (AMB, PPRF, Datum heute), Patient (GKV, KVNR, Name mit own-name, Geschlecht, Geburtsdatum aus
   `mContext.patient`), Practitioner (Telematik-ID aus dem HBA, Identifier-Typ `PRN`, Name, Qualifikation),
   Organization (Telematik-ID der SMC-B, Name, Adresse), alle Ergebnis-Ressourcen mit leeren Werten.
   Patient, Ärztin/Arzt und Einrichtung sind editierbar.
2. Auswahl der Untersuchung (`onExaminationChange`) lädt `templates/composition-<U>.xml` (aus dem Paket
   generiert, `tools/generate_templates.py`), füllt die fullUrls und setzt sie als ersten Eintrag ein (eine vorher
   gewählte Composition wird ersetzt). Gesetzt werden Encounter-Typ (SNOMED, deutscher Anzeigename),
   Profile von DiagnosticReport (`U2_U6_Body_Measures` / `U7_U9_Body_Measures`) und Gewicht, Gewichtseinheit
   (g/kg, ein eingegebener Wert wird umgerechnet) aus `model/terminology.json`.
3. Zusatzdaten (`getAdditionalData`) je Karte im Browser: Qualifikation (System, Version, Code, Anzeige,
   deutscher Anzeigename) und Telefon der Ärztin/des Arztes, Straße, PLZ, Ort und Telefon der Einrichtung.
4. `beforeSave`: Fehler ohne Untersuchung; alle `effectiveDateTime` = Untersuchungsdatum; entfernt werden leere
   bzw. für die U nicht vorgesehene Ergebnisse (Kopfumfang ab U7, BMI bis U6, „keine Auffälligkeiten“ wenn nicht
   angehakt, leere Bemerkungen, Impfstatus ohne Angabe, Termin ohne Datum, `component` fehlende Impfungen bei
   vollständigem Impfstatus) samt aller Referenzen darauf; DiagnosticReport ohne Ergebnis entfällt. Abschnitte mit
   Einträgen verlieren `emptyReason` und erhalten eine Narrative (Liste der Einträge), Abschnitte ohne Einträge
   behalten `emptyReason` und den Text „keine Angaben“. Danach `FhirXml.prune`.

Terminologie: `model/terminology.json` (`tools/generate_terminology.py`, `python3 -I`, aus dem Paket 1.0.1):
Untersuchungen U4–U9 (Code, Anzeigename, Profile, Einheit) und Qualifikationen aus
`KBV_VS_MIO_CMR_Practitioner_Speciality` (SNOMED-Arzt und BAR2-WBO-Fachrichtungen). Für BAR2-WBO enthält
das Paket keine Version; verwendet wird „1.15“ wie im KBV-Beispiel U2.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `MioDescriptor.js` | Vertrag mit `MioRegistry` (id `childsrecord`, igs, matches, examples) |
| `library.js`, `manifest.json` | UI5-Library |
| `view/ChildsRecordObjectPage.view.xml` | Object Page |
| `controller/ChildsRecordObjectPage.controller.js` | Formatter, Anlege-Modus, beforeSave |
| `templates/cmr-examination.xml` | Vorlage der neuen Untersuchung ohne Composition |
| `templates/composition-U4.xml` … `composition-U9.xml` (incl. `U7a`) | generierte Compositions je U |
| `model/terminology.json` | generierte Code-Listen |
| `i18n/i18n*.properties` | Texte deutsch/englisch |
| `tools/generate_terminology.py`, `tools/generate_templates.py` | reproduzierbare Erzeugung aus dem FHIR-Paket |

## 7. Beispieldaten (`src/main/resources/mio/childsrecord/examples`)

Alle mit der fiktiven Versicherten X110485291 (Erika Musterfrau-Test, 23.11.1987, weiblich), Herkunft als
XML-Kommentar am Dateianfang. Umwandlung JSON → XML mit HAPI FHIR.

| Datei | Herkunft |
|---|---|
| `childsrecord-u2-full.xml` | KBV-Beispiel `KBV_PR_MIO_CMR_Bundle_U2.json` (1.0.1), vollständig mit Screenings |
| `childsrecord-u3.xml` | KBV-Beispiel `KBV_PR_MIO_CMR_Bundle_U3.json` (1.0.1) |
| `childsrecord-u9-v1.0.0.xml` | KBV-Beispiel `ExampleU9-KBV_PR_MIO_CMR_Bundle.json` (1.0.0), fullUrls auf `urn:uuid:` korrigiert |
| `childsrecord-participation-card.xml` | Teilnahmekarte 1.0.1, neu aufgebaut nach dem 1.0.0-Beispiel (feste Texte) |
| `childsrecord-parental-notes.xml` | Elternnotiz 1.0.1, neu aufgebaut nach dem 1.0.0-Beispiel |
| `childsrecord-created-by-ui.xml` | Ergebnis des Anlege-Modus (U7, headless Chrome, Testkarten aus mio-common) |

Die 1.0.0-Beispiele der KBV für U1, Teilnahmekarte und Elternnotiz haben nicht auflösbare Referenzen
(fullUrl `http://test.local/fhir/…`, Referenzen `urn:uuid:…`) und wurden deshalb nicht übernommen.

Alle Beispiele validieren gegen das FHIR-R4-XSD und werden von HAPI strikt gelesen. Hinweis: das offizielle
`fhir-single.xsd` (R4 4.0.1) typisiert `MedicationStatement.status` fälschlich mit `MedicationStatusCodes`
und lehnt `completed` ab (U2-Beispiel, Vitamin-K-Gabe); validiert wurde mit einer lokal korrigierten Kopie
(`MedicationStatementStatusCodes`).

## 8. Tests

- `ChildsrecordExamplesTest` (erweitert `AbstractMioExampleTest`): wohlgeformt, HAPI strikt, Bundle-Profil
  `KBV_PR_MIO_…`, MIME-Typ in beiden IGs erlaubt; je Beispiel Dokumentart und Version passend zu einem
  formatCode des zugehörigen IG, `identifier.system` je Dokumentart, gleiche Profilversion aller Ressourcen,
  Testpatientin, Composition als erster Eintrag, alle Referenzen auflösbar; beide Versionen und alle drei
  Dokumentarten vorhanden; Pflichtelemente des `created-by-ui`-Beispiels (Abschnitte der U7, Einträge oder
  `emptyReason`, Encounter, Telematik-ID, Qualifikation mit Version, Körpermaße ohne Kopfumfang).
- `ChildsrecordQUnitTest` (erweitert `AbstractUi5QUnitTest`, `src/test/ui5/.../test/unit.qunit.html`):
  `MioDescriptor.qunit.js` (Vertrag, alle Beispiele erkannt, alle drei Bundle-Typen beider Versionen, keine
  fremden Dokumente) und `ChildsRecordObjectPage.qunit.js` (Anzeige jedes Beispiels durch die echte View:
  Dokumentart, Version, Abschnitte, eine Tabellenzeile je Eintrag, Werte der U2, Elternnotiz; unlesbares Dokument;
  Anlege-Modus: Vorbelegung, Untersuchungswahl U5 → U8 mit Umrechnung g → kg, Pflichtfelder, Upload U7 mit
  allen Ergebnissen, Upload U4 nur mit Pflichtwerten, Zusatzdaten, Abbrechen).

## 9. Offene Punkte

- Profilvalidierung gegen `kbv.mio.u-heft` (z. B. HL7 Validator) wurde nicht ausgeführt.
- Anlege-Modus nur für U4–U9 mit den Ergebnissen; Befunde der anderen Abschnitte (Anamnese, Untersuchung,
  Beratung, Entwicklung), U1–U3, Screenings, Teilnahmekarte und Elternnotiz werden nicht angelegt.
- Backend: `StructureDefinitionService` wählt das IG per `contains(igFileName)` – `childsrecord` passt auch auf
  `childsrecord_V1_0_1` (zufällige Auswahl); `EpaFileUploader` nimmt die Metadaten des ersten IG-Elements, so dass
  Teilnahmekarte und Elternnotiz mit dem formatCode/typeCode der Untersuchungen hochgeladen würden.
- Die Testpatientin ist erwachsen (Vorgabe), das U-Heft betrifft Kinder; Alter und Untersuchung passen fachlich nicht.
- Version „1.15“ von BAR2-WBO ist aus dem KBV-Beispiel übernommen.
- Signierte Dokumente (`application/pkcs7-mime`) werden nicht angezeigt (wie bei allen MIOs).
