# Spezifikation UI5-Library `medunited.mio.eau` (eAU Arbeitsunfähigkeitsbescheinigung)

Modul `mio/mio-eau` · nach dem Muster von `mio/mio-vaccination` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Elektronische Arbeitsunfähigkeitsbescheinigung (eAU, Muster 1, § 295 SGB V) |
| Spezifikation | KBV Technisches Handbuch eAU – <https://update.kbv.de/ita-update/DigitaleMuster/eAU/> |
| FHIR-Pakete | `kbv.ita.eau` 1.0.2/1.0.3, 1.1.x, 1.2.x (Basis `kbv.ita.for` 1.2.x, `kbv.basis`) – <https://simplifier.net/eau> |
| ePA-IGs | `ig-eau.json` (1.0.2), `ig-eau_V_1_1.json` (1.1.0), `ig-eau_V_1_1-1.json` (1.1.1), `ig-eau_V_1_2.json` (1.2), Ordner `eau` |
| formatCode | `urn:gematik:ig:Arbeitsunfaehigkeitsbescheinigung:r4.0` (1.0), `…:v1.1` (1.1 und 1.1-1), `…:v1.2` |
| classCode / typeCode | `ADM` (Administratives Dokument) / `BESC` (Bescheinigung) |
| MIME-Typ | `eau`, `eau_V_1_1`: `application/fhir+xml` oder `application/pkcs7-mime`; `eau_V_1_1-1`, `eau_V_1_2`: **nur** `application/pkcs7-mime` |

Eine eAU ist ein FHIR-`Bundle` (type `document`, Profil `KBV_PR_EAU_Bundle`) mit:

- `Composition` (`KBV_PR_EAU_Composition`): Art der Bescheinigung in `type.coding:Art_eAU`
  (`KBV_CS_EAU_AU_Type`: ERST, FOLGE, ERST_END, FOLGE_END) plus Formularart `e010`, Rechtsgrundlage
  (`KBV_EX_FOR_Legal_basis`), Autor (Practitioner + Device mit KBV-Prüfnummer), Sektionen nach Codes aus
  `KBV_CS_FOR_Section_Type` (AU_Condition, ICD je Diagnose, ICD_Text, Coverage, AU_weiter, FOR_PractitionerRole);
- `Patient`, `Practitioner` (1–2: ausstellende, ggf. verantwortliche Person), `Organization`, optional
  `PractitionerRole` (ASV-Teamnummer), `Coverage` (Kostenträger);
- `Condition` `KBV_PR_EAU_Condition_AU` (genau 1): festgestellt am, AU seit (nur Erstbescheinigung),
  voraussichtlich bis, Ursache (Unfall, Arbeitsunfall, …), „ab 7. AU-Woche“, PKV-Angaben;
- `Condition` `KBV_PR_EAU_Condition_ICD` (1–6) mit Diagnosesicherheit und Seitenlokalisation,
  optional `KBV_PR_EAU_Condition_Text` (Diagnoseklartext);
- `ServiceRequest` `KBV_PR_EAU_ServiceRequest_steps` (0–5): weitere Schritte (D-Arzt, Reha,
  Wiedereingliederung, Sonstige, stationäre Heilbehandlung – letztere nur PKV).

Die Storno-eAU (`KBV_PR_EAU_Storno_Bundle`) wird nicht in die ePA eingestellt und von dieser Library nicht
angezeigt.

## 2. Erkennung (`MioDescriptor.matches`)

Wurzelelement `Bundle` im Namespace `http://hl7.org/fhir` und ein `meta/profile`, das gleich
`https://fhir.kbv.de/StructureDefinition/KBV_PR_EAU_Bundle` ist oder mit `…KBV_PR_EAU_Bundle|` beginnt
(alle Versionen; Storno-Bundle und ähnlich beginnende Profile sind ausgeschlossen).

`igs` (neueste zuerst): `eau_V_1_2`, `eau_V_1_1-1`, `eau_V_1_1`, `eau`. Damit `ig=eau_V_1_1` beim Upload
nicht per Teilstring `eau_V_1_1-1` trifft, wählt `StructureDefinitionService` (api-xds) jetzt zuerst die
Datei `ig-<name>.json` exakt aus (Unit-Test `StructureDefinitionServiceTest`).

## 3. Object Page (`view/EauObjectPage.view.xml`)

Fiori Object Page (`sap.uxap.ObjectPageLayout`, Dynamic Header):

- **Titel**: „Arbeitsunfähigkeitsbescheinigung“ bzw. im Anlege-Modus „Neue Arbeitsunfähigkeitsbescheinigung“;
  Name · Geburtsdatum · KVNR; rechts Art der Bescheinigung (ObjectStatus) und Version („eAU 1.2“).
- **Header**: KVNR/Alter · AU seit / voraussichtlich bis / Dauer in Tagen · Anzahl Diagnosen ·
  Kostenträger und Art · ausgestellt am, ausstellende Person, Einrichtung.
- **Sektionen**
  1. *Arbeitsunfähigkeit*: Art, festgestellt am, AU seit (nur ERST/ERST_END), bis, Ursache, ab 7. AU-Woche,
     PKV-Angaben (berufsunfähig, teilweise arbeitsfähig ab – nur Anzeige).
  2. *Diagnosen*: Tabelle ICD-10-GM, Diagnosesicherheit, Seitenlokalisation, Version; Diagnoseklartext.
  3. *Weitere Schritte* (nur wenn vorhanden oder im Anlege-Modus): Maßnahme und Datumsangaben
     (Wiedereingliederung ab, Aufnahme, Entlassung).
  4. *Patient*: Name, Geburtsdatum, KVNR, Anschrift (kein Geschlecht: in `KBV_PR_FOR_Patient` verboten).
  5. *Krankenversicherung*: Art, Name und IK des Kostenträgers, Versichertenart, besondere Personengruppe,
     DMP-Kennzeichen, WOP.
  6. *Ausstellende Person und Einrichtung*: je Practitioner Rolle (ausstellend/verantwortlich über
     `Composition.attester`), Name, Kennungen (LANR, Telematik-ID, ZANR), Qualifikation;
     Einrichtung mit BSNR/Telematik-ID/Standortnummer, Telefon, Anschrift; ASV-Teamnummer.
  7. *XML* (gemeinsames Fragment `SourceSection`).
- Codes werden mit den Anzeigetexten aus `model/terminology.json` dargestellt (die eAU enthält Codes ohne
  `display`). ICD-Codes erscheinen ohne Klartext (kein ICD-Katalog in der Library).

## 4. Bindung an das Dokument

„Das Dokument ist das Modell“: Model `mio` ist das XMLModel des FHIR-XML, kein Mapper, kein Builder.

- Listen binden an `/entry` mit Filter auf den Ressourcentyp (`resource/Patient/id/@value NE ''`) oder das
  Profil (`resource/Condition/meta/profile/@value StartsWith …KBV_PR_EAU_Condition_ICD`).
- Extensions, Identifier, Qualifikationen und Codings werden über Filter auf `@url`, `type/coding/code` oder
  `system` gewählt (keine numerischen Indizes, die bei fehlenden Elementen das XMLModel abstürzen ließen);
  einzig `/entry/0/resource/Composition` (die Composition ist immer der erste Eintrag) wird per Index adressiert.
- Formatter: `fmtDisplay(code, terminologyList)` (Parts `mio>…`, `terminology>/…`, damit er nach dem Laden
  der Terminologie neu läuft), `fmtDays`, `fmtVersion`, `fmtPractitionerRole`, `fmtIdentifierLabel`,
  `fmtQualification`, `fmtStepDateLabel` sowie Sichtbarkeits-Formatter (`fmtHasSteps`, `fmtHasDiagnosisText`,
  `fmtIsFirst`) mit `mio>/type/@value` als Part, damit sie bei `refresh` neu ausgewertet werden.
- Referenzen als `urn:uuid` (1.2-Beispiele) und als `Typ/id` mit absoluten fullUrls (KBV-Beispiele 1.0/1.1)
  werden über `FhirXml.resolve` aufgelöst.

## 5. Anlege-Modus (`canCreate: true`)

Die eAU wird in der Praxis im PVS erzeugt, vom Arzt mit dem eHBA qualifiziert signiert (QES) und per KIM an
die Krankenkasse übermittelt; in die ePA wird sie zusätzlich eingestellt. Die Spezifikation verlangt den
Anlege-Modus für FHIR-MIOs; er erzeugt eine eAU **kbv.ita.eau 1.2** (`igs[0] = eau_V_1_2`).

Ablauf (`startCreate(mContext)` aus `MioObjectPageController`):

1. `templates/eau.xml` wird mit `FhirXml.fill` und dem Kontext gefüllt (englische FHIR-Namen, 5.6/5.7):
   `patient.{identifier.kvid10, name.{prefix,given,family}, birthDate, address.{line,postalCode,city,country}}`,
   `practitioner.{identifier.{telematikId,lanr}, name.*}`,
   `organization.{identifier.{telematikId,bsnr}, name, telecom.phone, address.*}`,
   `coverage.{type, payor.{identifier.iknr, display}}`. Alle Felder bleiben editierbar.
2. Zusatzdaten (`getAdditionalData`, gespeichert je Telematik-ID im `AuthorStore`): Practitioner LANR,
   Art der ausstellenden Person, Berufsbezeichnung; Organization BSNR, Telefon, Anschrift.
   Gespeicherte Werte füllen nur leere Felder.
3. `onCreated`: Art der ausstellenden Person „00 Arzt“ (falls nicht gespeichert), Art des Kostenträgers aus
   `mContext.coverage.type`, erste Diagnose.
4. Bearbeitung: Diagnosen hinzufügen/entfernen (max. 6, je eigene ICD-Sektion), weitere Schritte per
   MultiComboBox (je ServiceRequest + Sektion AU_weiter, `reasonReference` auf Condition_AU), Art der
   Bescheinigung (bei FOLGE/FOLGE_END entfällt „AU seit“), Ursache, „ab 7. AU-Woche“ (Extension mit `true`
   oder leer), Coverage-Kennzeichen.
5. `beforeSave` (auf der Kopie):
   - entfernt optionale codierte Extensions ohne Code (WOP, Seitenlokalisation);
   - „AU seit“: Pflicht bei ERST/ERST_END, entfernt bei FOLGE/FOLGE_END; bis ≥ seit;
   - ≥ 1 Diagnose, ICD-Code-Format geprüft und groß geschrieben; Diagnosesicherheit → clinicalStatus /
     verificationStatus (G active/confirmed, V active/provisional, Z resolved/confirmed, A refuted ohne
     clinicalStatus);
   - leerer Diagnoseklartext wird samt Sektion entfernt;
   - IK, LANR, BSNR 9-stellig, KVNR `^[A-Z][0-9]{9}$`, stationäre Heilbehandlung nur bei PKV;
   - Adresszeile → Extensions `streetName`/`houseNumber` (Patient und Einrichtung).
6. `FhirXml.prune` entfernt leere Werte und Elemente (auch die leeren Platzhalter-`<entry/>`, die beim
   Entfernen von Einträgen ans Bundle-Ende gesetzt werden, damit gebundene Kontexte `/entry/n` gültig bleiben).
7. `mContext.submit(xml)` lädt hoch.

**Signaturpflicht:** `eau_V_1_1-1` und `eau_V_1_2` erlauben nur `application/pkcs7-mime`. Die Library
signiert nicht (sie ruft keinen Server auf). `MioDescriptor.signature = { required: true, mimeType:
"application/pkcs7-mime", igs: ["eau_V_1_2", "eau_V_1_1-1"] }` zeigt dem Host an, dass er das erzeugte XML vor
dem Upload signieren und mit `application/pkcs7-mime` hochladen muss. Ohne Signatur lehnt der
Aktensystem-Upload mit diesen IGs ab. Das Frontend signiert mit der SMC-B (eine QES mit dem eHBA ist für die
ePA nicht nötig) über `signature/signdocument` (SignatureService#SignDocument, CMS enveloping). Der Konnektor
erkennt das Format am MIME-Typ: `application/fhir+xml` und `text/xml` lehnt er als „Ungültiges Dokumentformat
(Binär)" ab, signiert wird deshalb als `text/plain`.

**Test gegen die ePA (Referenzumgebung, 10.12.2026):** Signieren mit der SMC-B gelingt ohne PIN-Eingabe. Den
Upload lehnt die ePA aber für jede eAU-Version mit „Invalid code" für den formatCode ab (`…:v1.2`, `…:v1.1`,
`…:r4.0`); die Referenzumgebung nimmt von einer Praxis derzeit keine eAU an.

Bewusst nicht im Anlege-Modus: Storno, zweiter Practitioner (verantwortliche Person), ASV-PractitionerRole,
PKV-Angaben (berufsunfähig, teilweise arbeitsfähig, Aufnahme/Entlassung/Wiedereingliederung-Datum),
Standortnummer/KZV/ZANR.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `MioDescriptor.js` | Vertrag mit `MioRegistry` (id `eau`, igs, mimeType, signature, examples, matches) |
| `library.js`, `manifest.json` | UI5-Library `medunited.mio.eau` |
| `view/EauObjectPage.view.xml` | Object Page |
| `controller/EauObjectPage.controller.js` | Formatter, Anlege-Logik, `beforeSave` |
| `templates/eau.xml` | Bundle-Vorlage eAU 1.2 (Composition, Patient, Practitioner, Organization, Condition_AU, Coverage, Condition_Text) |
| `templates/icd-entry.xml`, `step-entry.xml`, `section.xml` | Vorlagen für Diagnose, weiteren Schritt, Composition-Sektion |
| `model/terminology.json` | Codelisten (erzeugt) |
| `i18n/i18n*.properties` | Texte Deutsch (Standard) und Englisch |
| `tools/generate_terminology.py` | erzeugt `terminology.json` aus den Paketen |

`terminology.json` (nur Codes der Paket-ValueSets/CodeSystems): `python3 -I tools/generate_terminology.py
<kbv.ita.eau-1.2.1>/package <kbv.ita.for-1.2.1>/package <kbv.all.st-1.50.0>/package
src/main/ui5/medunited/mio/eau/model/terminology.json` – Listen auTypes, causes, furtherSteps,
qualificationTypes, payorTypes, insuredTypes, specialPersonGroups, dmp, wop, diagnosisCertainty, laterality,
legalBasis.

## 7. Beispieldaten (`src/main/resources/mio/eau/examples`)

Alle mit fiktiver Versicherter Erika Musterfrau-Test (KVNR X110485291, 23.11.1987), Herkunft als
XML-Kommentar; alle validieren gegen das FHIR-R4-XSD (xmllint, manuell geprüft) und werden von HAPI strikt geparst (Test).

| Datei | Herkunft | Inhalt |
|---|---|---|
| `eau-folge-pkv-full.xml` | KBV-Beispiel 1.2 `EEAU0_12a8e1db…` | FOLGE, PKV, 6 ICD, Klartext, 3 weitere Schritte, 7. AU-Woche, Berufsunfähigkeit, Ursache |
| `eau-erst-gkv.xml` | KBV-Beispiel 1.2 `EEAU0_6413570d…` | ERST, GKV, Referenzen `Typ/id` |
| `eau-erst-end-asv-minimal.xml` | KBV-Beispiel 1.2 `EEAU0_c038e978…` | ERST_END, ASV-Teamnummer, ohne Klartext/Schritte |
| `eau-v1_0_2-folge-end.xml` | Paket `kbv.ita.eau` 1.0.2, `EEAU0_6413570d…` (JSON → XML mit HAPI) | Version 1.0.2 |
| `eau-created-by-ui.xml` | Anlege-Modus dieser Object Page (QUnit-Test, headless Chrome) | eAU 1.2, GKV, 2 ICD, Wiedereingliederung |

## 8. Tests

- `EauExamplesTest` (erbt `AbstractMioExampleTest`: wohlgeformt, HAPI strikt, Bundle-Profil, IG-MIME-Typ
  `application/fhir+xml` für `eau`, `eau_V_1_1`) plus: Testpatientin, Composition zuerst und alle Referenzen
  auflösbar, Zeitraum passend zur Art (AU seit nur bei Erstbescheinigung), 1–6 ICD mit je einer Sektion,
  Vollbeispiel füllt alle Sektionen, Minimalbeispiel ohne optionale Sektionen, Versionen 1.0.2 und 1.2,
  `eau_V_1_1-1`/`eau_V_1_2` nur `pkcs7-mime` und Descriptor deklariert die Signaturpflicht, created-by-ui
  enthält alle Pflichtelemente der 1.2-Profile.
- `EauQUnitTest` (`AbstractUi5QUnitTest`, `src/test/ui5/medunited/mio/eau/test/unit.qunit.html`):
  `MioDescriptor.qunit.js` (Vertrag, matches für Beispiele, Versionen, Storno, fremde Dokumente) und
  `EauObjectPage.qunit.js` (Anzeige jedes Beispiels über die echte View, Vollbeispiel, Minimalbeispiel,
  1.0.2-Referenzen, Fehlerfall; Anlegen: Vorlage aus Kontext, Diagnosen hinzufügen/löschen/max. 6,
  Folgebescheinigung und weitere Schritte, Pflichtfelder, `beforeSave`-Prüfungen, Upload-XML, Zusatzdaten,
  Abbrechen).

Build: `./mvnw -q -o -f mio/mio-eau/pom.xml install` (kopiert die Library nach
`rest-server/frontend/medunited/mio/eau/`).

## 9. Offene Punkte

- **pkcs7:** Signierte Dokumente (CMS) zur Anzeige zu entpacken ist nicht Teil der Library.
- **formatCode:** Die ePA-Referenzumgebung lehnt alle eAU-formatCodes ab (siehe Kapitel 5); klären, ob eine
  Praxis die eAU in die ePA einstellen darf.
- Profilvalidierung (KBV-Profile, FHIRPath-Constraints) mit dem FHIR-Validator wurde nicht ausgeführt.
- Keine KBV-Prüfnummer: Device-Autor trägt „epa4all (ohne KBV-Pruefnummer)“; eine echte eAU braucht die
  zertifizierte Prüfnummer der Software.
- Kein ICD-10-GM-Katalog: nur Formatprüfung, keine Klartexte.
- Kostenträger und Patientenanschrift müssen vom Host aus den VSD der eGK in `mContext` injiziert werden,
  sonst sind sie manuell zu erfassen.
- Storno, PKV-Detailangaben, zweite Person, ASV-Rolle im Anlege-Modus nicht unterstützt.
- `ig-eau_V_1_1.json` im Repository weicht von ePA-27 ab (dort igVersion 3.0.1, Paket 1.1.1,
  clientReadOnlyFromDate 2025-07-15); nicht aktualisiert.
- Anzeigetexte der Codes nur deutsch (aus den KBV-Paketen).
