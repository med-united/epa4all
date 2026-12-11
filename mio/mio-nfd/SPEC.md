# Spezifikation UI5-Library `medunited.mio.nfd` (Notfalldatensatz)

Modul `mio/mio-nfd` · nach dem Muster von `mio/mio-vaccination` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Notfalldatensatz (NFD) des Notfalldaten-Managements (NFDM), § 334 Abs. 1 Satz 2 Nr. 5 SGB V |
| Spezifikation | gematik `gemSpec_InfoNFDM` (Informationsmodell, V1.6.0: <https://gemspec.gematik.de/downloads/gemSpec/gemSpec_InfoNFDM/gemSpec_InfoNFDM_V1.6.0.pdf>), `gemSpec_FM_NFDM` |
| Schema | `NFD_Document_v1_4.xsd` + `common/NFDM_Common_v1_1.xsd` aus [gematik/api-telematik `fa/nfds`](https://github.com/gematik/api-telematik/tree/OPB5/fa/nfds) (im Repo: `api-telematik/fa/nfds/`) |
| Namespaces | `http://ws.gematik.de/fa/nfds/NFD_Document/v1.4`, `http://ws.gematik.de/fa/nfds/common/NFDM_Common/v1.1`, Signatur `http://www.w3.org/2000/09/xmldsig#` |
| ePA-IG | `ig-nfd.json` (Ordner `emergency`, igVersion 3.0.1, guideline TI-Baseline 2022-1, Version 1.4.0) |
| formatCode | `urn:gematik:ig:Notfalldatensatz:r3.1` |
| classCode / typeCode | `AUS` (Medizinischer Ausweis) / – (laut IG-README bewusst kein typeCode) |
| MIME-Typ beim Upload | `application/xml` (einziger Wert im IG) |

Ein NFD ist ein `NFD_Document` (Attribut `NFD_Version`, z. B. `1.4.0`) mit genau zwei Kindern:

- `Notfalldaten` (Attribute `ID`, `ID_NFD` = `1.2.276.0.76.7.8`, `NFD_letzte_Aktualisierung_date/_time`) mit
  `NFD_Versicherter` (Versichertendaten, bis zu 3 behandelnde Ärzte/Einrichtungen, Benachrichtigungskontakt,
  Erreichbarkeit), `NFD_Versicherter_Einwilligung` (Pflicht), `NFD_Befunddaten` (Besondere Hinweise, bis zu
  10 Allergien/Unverträglichkeiten, bis zu 20 Diagnosen), bis zu 20 `NFD_Medikationseintrag` (`M` nach BMP 2.5
  oder Rezeptur `R`) und `NFD_Freiwillige_Zusatzinformationen`;
- `SignatureArzt` mit der QES der Ärztin bzw. des Arztes (`ds:Signature`, XAdES detached; laut Schema optional,
  d. h. ein leeres `SignatureArzt` ist schemakonform – so übergibt das PVS den NFD zum Signieren an den Konnektor).

## 2. Erkennung (`MioDescriptor.matches`)

Wurzelelement `NFD_Document` in einem Namespace, der mit `http://ws.gematik.de/fa/nfds/NFD_Document/v1.` beginnt.
Damit werden auch ältere NFD-Versionen (1.2, 1.3 auf älteren eGKs) angezeigt; die Präfixe des Dokuments spielen
keine Rolle. Der Datensatz persönlicher Erklärungen (`DPE_Document`) gehört zu `mio-dpe`.

## 3. Object Page

```
┌ Header Title ───────────────────────────────────────────────────────────┐
│ Notfalldatensatz                                       [QES-signiert|nicht signiert]
│ Dr. Erika Musterfrau-Test · 23.11.1987 · X110485291                      │
├ Header Content ─────────────────────────────────────────────────────────┤
│ KVNR, Alter │ Diagnosen │ Medikation │ Allergien (rot bei > 0) │ Stand, Signatur
├ Anchor Bar ─────────────────────────────────────────────────────────────┤
│ Diagnosen · Medikation · Allergien · Besondere Hinweise · Zusatzinformationen · Patient · Kontakte · Einwilligung und Signatur · XML
└──────────────────────────────────────────────────────────────────────────┘
```

| # | Section | Inhalt | Control | sichtbar wenn |
|---|---|---|---|---|
| 1 | Diagnosen | Text, Code (+ Code-System, Version), Sicherheit (A/G/V/Z), Seite (L/R/B), Zeitpunkt, festgestellt durch | `sap.m.Table` | ≥ 1 `Diagnosen` |
| 2 | Medikation | Arzneimittel bzw. Rezeptur, PZN, Darreichungsform, Wirkstoffe mit Wirkstärke, Dosierung (Schema m-d-v-h oder Freitext + Einheit), Hinweise, verordnet/indiziert durch | `sap.m.Table` | ≥ 1 `NFD_Medikationseintrag` |
| 3 | Allergien und Unverträglichkeiten | Substanz, Reaktion, festgestellt durch | `sap.m.Table` | ≥ 1 `Allergien_Unvertraeglichkeiten` |
| 4 | Besondere Hinweise | Subsections Schwangerschaft (Form), Implantate (Tabelle), Kommunikationsstörungen (Tabelle), Weglaufgefährdung (Form), Sonstige Hinweise (Tabelle) – jeweils nur, wenn vorhanden | `SimpleForm`/`Table` | `Besondere_Hinweise` mit Inhalt |
| 5 | Freiwillige Zusatzinformationen | Freitext | `Text` | Text vorhanden |
| 6 | Patient | Name (Titel, Vorname, Vorsatzwort, Nachname, Namenszusatz), Geburtsdatum, Geschlecht (M/W/D/X), KVNR, Erreichbarkeit (bis 3) | `SimpleForm` + Liste | Dokument lesbar |
| 7 | Kontakte | Behandelnde Ärzte/Einrichtungen (bis 3: Name, Bezeichnung, Art, Einrichtung, Anschrift, Erreichbarkeit); Benachrichtigungskontakt (Name, Beziehung, Erreichbarkeit) | `SimpleForm` je Eintrag | ≥ 1 von beiden |
| 8 | Einwilligung und Signatur | Einwilligung dokumentiert durch (Arzt, Anschrift); Signatur vorhanden/nicht vorhanden, Signaturzeitpunkt (XAdES `SigningTime`), Stand; Hinweis, dass die Signatur nicht geprüft wird | `SimpleForm`, `MessageStrip` | Dokument lesbar |
| 9 | Quelldokument | XML read-only | `CodeEditor` (Fragment aus `medunited.mio.common`) | immer |

Fehler beim Lesen: `MessageStrip` (Error) im Header Content, Sections 1–8 ausgeblendet, Quelldokument sichtbar.
Nach dem Laden wird die erste sichtbare Section ausgewählt (sonst bliebe die Object Page auf der Section stehen,
die vor dem Laden als erste sichtbar war).

## 4. Bindung an das Dokument

Kein Mapper: das Modell `mio` ist ein `XMLModel` auf dem `NFD_Document` (`mio/SPECIFICATION.md`, Kapitel 5, Grundsatz).
Der Controller registriert im `XMLModel` feste Präfixe (`setNameSpace`), damit die Bindungen unabhängig von den
Präfixen des Dokuments sind (`ns2:` bei JAXB, Default-Namespace, `NFD:` …):

| Präfix im Pfad | Namespace |
|---|---|
| (keiner) | Namespace der Wurzel (`NFD_Document/v1.4`, bei älteren Dokumenten deren Version) |
| `NFDM:` | `NFDM_Common` (Version wie im Dokument, Standard `v1.1`) |
| `ds:`, `xades:` | XML-DSig, XAdES 1.3.2 |

| Anzeige | Bindung bzw. Formatter |
|---|---|
| Patient (Kopf, Section 6) | `/Notfalldaten/NFD_Versicherter/NFDM:Versicherter/NFDM:Vorname` usw.; `NFDM:Geburtsdatum` (`JJJJMMTT`) → `fmtNfdDate`, `fmtNfdAge`; `NFDM:Geschlecht` → `fmtNfdGender` |
| Stand | `/Notfalldaten/@NFD_letzte_Aktualisierung_date`, `…_time` → `fmtUpdated` |
| Anzahlen, Sichtbarkeit | Formatter auf `view>/error`, `view>/source` (laufen für jedes Dokument neu) und zählen Elemente im DOM |
| Diagnosen | Liste `/Notfalldaten/NFD_Befunddaten/Diagnosen`: `Diagnose_Text`, `Diagnose_Code`, `Diagnose_Code_System/Kennzeichen_Code_System`, `…/@DC_Version`, `Diagnosesicherheit` → `fmtCertainty`, `Seitenlokalisation` → `fmtSide`, `Diagnose_Zeitpunkt` → `fmtNfdDate` |
| Festgestellt durch | `diagnostiziert_indiziert/DI_Arzt/DI_Arzt_Name`, `…_Fachgebiet`, `…_Ort` bzw. `DI_Institution/…` → `fmtDiagnosedBy` |
| Medikation | Liste `/Notfalldaten/NFD_Medikationseintrag`: `M/@a`, `R/@t`, `M/@p` (PZN), `M/@f`/`@fd`, Liste `M/W` (`@w`, `@s`, `@gwe`), `M/@m,@d,@v,@h,@t,@du,@dud` → `fmtDosage`, `M/@i` |
| Allergien | Liste `/Notfalldaten/NFD_Befunddaten/Allergien_Unvertraeglichkeiten`: `Substanz`, `Reaktion` |
| Besondere Hinweise | `/Notfalldaten/NFD_Befunddaten/Besondere_Hinweise/…` (`Schwangerschaft/Schwangerschaft`, `Entbindungstermin_Errechnet`, Listen `Implantate`, `Kommunikationsstoerungen`, `Sonstige_Hinweise`, `Weglaufgefaehrdung/…`) |
| Kontakte | Liste `/Notfalldaten/NFD_Versicherter/NFD_Behandelnder_Arzt_Institution` (`@BAI_Art`, `NFD_BAI_*`, `NFD_BAI_Adresse/NFDM:Adresse/…`, Liste `NFD_BAI_Kommunikation`); `NFD_Benachrichtigungskontakt/NFD_BK_*` |
| Einwilligung | `/Notfalldaten/NFD_Versicherter_Einwilligung/NFD_VE_*` |
| Signatur | `ds:Signature` unter `SignatureArzt` vorhanden → `fmtSignatureText`/`fmtSignatureState`; `xades:SigningTime` → `fmtSigningTime` |

Optionale Einzelelemente werden mit Property-Bindings gelesen (fehlende Elemente ergeben `""`); numerische Indizes
werden nicht verwendet. Wertelisten (Geschlecht, Diagnosesicherheit, Seitenlokalisation, Art) stehen in i18n.
Darreichungsform (IFA-Code) und Dosiereinheit (BMP Anhang 4) werden als Code bzw. Freitext angezeigt.

## 5. Anlege-Modus: nicht vorgesehen (`canCreate: false`)

Entscheidung nach Recherche:

- Der NFD muss von der Ärztin bzw. dem Arzt **qualifiziert elektronisch signiert** werden (`gemSpec_InfoNFDM`
  Kap. 4.2, NFDM-A_114/NFDM-A_167): XAdES-Signatur (detached) im Element `SignatureArzt`, erzeugt vom Konnektor
  mit dem eHBA (QES-PIN), nachdem der Ärztin bzw. dem Arzt alle signaturrelevanten Daten angezeigt wurden.
  Ersatzweise ist laut gematik nur eine SMC-B-Signatur zulässig, wenn kein eHBA verfügbar ist.
- Erstellung, Signatur und Schreiben auf die eGK (`WriteNFD`) sind ein Ablauf des PVS mit dem Fachmodul NFDM
  (Einwilligung, Einverständnis, PIN der eGK). Die ePA-Kopie im Ordner `emergency` stammt aus diesem Ablauf.
- Eine Library darf keinen Server aufrufen (Kapitel 5.2); sie kann daher weder signieren noch das Dokument
  der eGK lesen oder schreiben. Ein unsigniertes NFD-Dokument wäre zwar schemakonform (leeres `SignatureArzt`),
  fachlich aber kein gültiger Notfalldatensatz.

Die Library zeigt deshalb nur an. Ein späterer Anlege-Modus bräuchte einen Signatur-Rückruf des Hosts
(z. B. `mContext.sign(sXml)` → Konnektor `SignDocument`, XAdES, eHBA, Signaturrichtlinie NFDM) vor `submit`
(siehe Kapitel 9).

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library-Definition, Abhängigkeit `medunited.mio.common` |
| `MioDescriptor.js` | Vertrag mit `MioRegistry` (Erkennung, IG, MIME-Typ, View, Beispiele, `canCreate: false`) |
| `view/NfdObjectPage.view.xml` | Object Page, bindet direkt auf das Dokument |
| `controller/NfdObjectPage.controller.js` | erbt `MioObjectPageController`: Namespaces des `XMLModel` je Dokument, Auswahl der ersten Section, Formatter |
| `i18n/i18n*.properties` | Deutsch (Standard) und Englisch |

Keine `templates/`, keine `model/terminology.json`, kein `tools/` (kein Anlege-Modus).

## 7. Beispieldaten (`src/main/resources/mio/nfd/examples`)

| Datei | Ausprägung | Grundlage | Inhalt |
|---|---|---|---|
| `nfd-full.xml` | NFD 1.4.0, unsigniert, Präfixe wie JAXB (`ns2:`, Default = NFDM_Common) | `NFD_sample_1.4.xml` ([spilikin/koap-python, `tests/`](https://github.com/spilikin/koap-python/tree/master/tests); dieselben Daten in med-united/nfdm-quarkus `testdata/nfd-variante-2.xml`) | 2 behandelnde (Arzt, Institution), Benachrichtigungskontakt, Erreichbarkeit, alle Besonderen Hinweise, 2 Allergien, 3 Diagnosen, 3 Medikationseinträge, Zusatzinformationen |
| `nfd-minimal.xml` | NFD 1.4.0, unsigniert, Default-Namespace = NFD_Document, Präfix `NFDM` | reduziert aus `nfd-full.xml` | Pflichtteile, 1 Einrichtung, 1 Diagnose, 1 Rezeptur (`R`) |

Abweichung von der Vorlage: alle Personen, Einrichtungen und Produktbezeichnungen der Implantate fiktiv,
Versicherte `X110485291` (Erika Musterfrau-Test, 23.11.1987, W), Datumsangaben aktualisiert, die in der Vorlage
doppelt kodierten Umlaute korrigiert, Kodierung UTF-8 (die Vorlage ist ISO-8859-15). Eine offizielle
Beispieldatei der gematik zum NFD wurde nicht gefunden. Beide Beispiele validieren gegen das gematik-Schema:

```
xmllint --noout --schema api-telematik/fa/nfds/NFD_Document_v1_4.xsd mio/mio-nfd/src/main/resources/mio/nfd/examples/*.xml
```

Ein Beispiel mit echter QES gibt es nicht (fiktive Daten lassen sich nicht gültig signieren); die Anzeige einer
Signatur prüft der QUnit-Test mit einer eingefügten `ds:Signature`.

## 8. Tests

`NfdExamplesTest` (erbt `AbstractMioExampleTest`; keine FHIR-Prüfungen): wohlgeformt, MIME-Typ passt zum IG,
gültig gegen `fa/nfds/NFD_Document_v1_4.xsd` (aus der Test-Abhängigkeit `api-telematik`), NFD 1.4.0 mit `ID_NFD`,
Testversicherte, Einwilligung vorhanden, unsigniert; vollständiges Beispiel füllt alle Sections; Minimalbeispiel
enthält nur Pflichtteile und eine Rezeptur.

`NfdQUnitTest` (erbt `AbstractUi5QUnitTest`, Seite `src/test/ui5/medunited/mio/nfd/test/unit.qunit.html`):

| Modul | Tests |
|---|---|
| `MioDescriptor.qunit.js` | Vertrag mit `MioRegistry` (`canCreate: false`); erkennt jedes Beispiel und NFD 1.3; erkennt DPE, NFD ohne Namespace, FHIR, CDA nicht |
| `NfdObjectPage.qunit.js` – Anzeige | vollständiges Beispiel: Kopf (Anzahlen, Stand, Patient, Alter), alle Sections und Subsections sichtbar, Zeilen je Tabelle, angezeigte Werte (Codes, Sicherheit, Seite, Datumsformate, Dosierschema, Wirkstoffe, Kontakte, Anschrift); Minimalbeispiel blendet leere Sections aus, andere Präfixe, Rezeptur, erste sichtbare Section ausgewählt; signierter NFD zeigt QES und Signaturzeitpunkt; NFD 1.3/NFDM_Common 1.0 wird angezeigt; nicht lesbares Dokument zeigt Fehler und Quelltext |
| `NfdObjectPage.qunit.js` – Formatter | Datumsformen (`JJJJMMTT`, `JJJJMM`, `JJJJ`, `xs:date`, Freitext), Geschlecht, Sicherheit, Seite, Dosierung, Medikationsname, Erreichbarkeit |

Manuelle Prüfung ohne Konnektor: `/frontend/mio-preview.html` (sobald `MioRegistry.js` den Descriptor enthält).

## 9. Offene Punkte

- Eintrag `medunited/mio/nfd/MioDescriptor` in `frontend/webapp/medunited/care/mio/MioRegistry.js` und
  `<module>mio-nfd</module>` in `mio/pom.xml` (gemeinsame Dateien, beim Zusammenführen).
- Die QES wird nur als vorhanden/nicht vorhanden angezeigt, nicht geprüft (dafür Konnektor `VerifyDocument`
  über den Host, z. B. REST `signature/verifydocument` nach Kapitel 5.6 der Spezifikation).
- Anlege-Modus mit QES: Signatur-Rückruf des Hosts (Konnektor `SignDocument`, XAdES, eHBA) vor dem Upload;
  ggf. zusätzlich Schreiben auf die eGK (`WriteNFD`) – nicht Teil dieses Moduls.
- Signierte NFDs aus der Praxis sind ISO-8859-15 kodiert; die Anzeige setzt voraus, dass der Host das Dokument
  mit der deklarierten Kodierung dekodiert (z. B. `TextDecoder` nach XML-Deklaration bzw. Parsen aus Bytes).
- Codes der Darreichungsform (IFA) und der Dosiereinheit (BMP Anhang 4) werden nicht in Text übersetzt.
- Keine Profilvalidierung im engeren Sinn nötig (kein FHIR); die Prüfung ist die XSD-Validierung. Fachliche
  Plausibilitätsprüfungen aus `gemSpec_InfoNFDM` (z. B. Pflichtangaben je Element) sind nicht implementiert.
- An einem echten, aus der eGK bzw. ePA gelesenen NFD (RU) prüfen, ob das Dokument in der ePA mit eingebetteter
  QES und in welcher Kodierung vorliegt.
