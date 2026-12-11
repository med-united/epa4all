# Spezifikation UI5-Library `medunited.mio.emp` (Elektronischer Medikationsplan)

Modul `mio/mio-emp` · nach dem Muster von `mio/mio-vaccination` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Elektronischer Medikationsplan (eMP/AMTS-Daten nach § 334 Abs. 1 Satz 2 Nr. 4 SGB V) |
| Spezifikation | gematik Informationsmodell eMP/AMTS-Datenmanagement (`gemSpec_Info_AMTS`, <https://gemspec.gematik.de/docs/gemSpec/gemSpec_Info_AMTS/latest/>), Datenmodell auf Basis des Bundeseinheitlichen Medikationsplans (BMP, KBV Anlage 3, <https://update.kbv.de/ita-update/Verordnungen/Arzneimittel/BMP/EXT_ITA_VGEX_BMP_Anlage3.pdf>) |
| Schema | `AMTS_Document_v1_6.xsd`, Namespace `http://ws.gematik.de/fa/amtss/AMTS_Document/v1.6` (<https://github.com/gematik/api-telematik/tree/OPB5/fa/amtss>, im Repo unter `api-telematik/fa/amtss/`) |
| ePA-IG | `ig-emp.json` (Ordner `emp`; epa4all igVersion 3.0.1, gematik ePA-27 igVersion 3.1.3 mit `clientReadOnlyFromDate` 2026-10-31) |
| formatCode | `urn:gematik:ig:Medikationsplan:r3.1` |
| classCode / typeCode | `PLA` (Planungsdokument) / `MEDI` (Medikamentöse Therapien) |
| MIME-Typ beim Upload | `application/xml` (einziger Wert des IG) |

Der eMP ist ein XML-Dokument im „Ultrakurzformat“ des BMP (einbuchstabige Element- und Attributnamen), erweitert
um eMP-Attribute (`iv`, `oid`, `on`, `so`, `egk`, `sd`, `ied`, `bmp`, `hi`, Code-Systeme `ps`/`fs`/`dus`/`cs`):

| Element | Bedeutung |
|---|---|
| `MP` | Wurzel: BMP-Version `v`, Instanz-ID `U`, eMP-Version `iv`, Kommentar `ko` |
| `MP/P` | Versicherte(r): Vorname `g`, Nachname `f`, Titel `t`, Vorsatzwort `v`, Namenszusatz `z`, KVNR `egk`, Geburtsdatum `b` (YYYYMMDD), Geschlecht `s` (M/W/D/X) |
| `MP/A` | letzte Aktualisierung: Name `n`, Anschrift `s`/`z`/`c`, Telefon `p`, E-Mail `e`, genau eine Kennung `lanr`/`idf`/`kik`, Zeitpunkt `t` |
| `MP/O` | Parameter: Allergien `ai`, schwanger `p`, stillend `b`, Gewicht `w`, Größe `h`, Kreatinin `c` (+ `cda`), Freitext `x`, Entbindungstermin `et`, Druckkennzeichen `*d` |
| `MP/U` (0..10) | Arzneimittelallergie/-unverträglichkeit: Substanz `su`, Reaktion `re`, Quelle `q` |
| `MP/S` | Block mit Zwischenüberschrift (Freitext `t` oder Code `c`, S_BMP_ZWISCHENUEBERSCHRIFT) und Einträgen `M`, `X`, `R` |
| `S/M` | Medikation: PZN `p` **oder** Handelsname `a`/Darreichungsform `f`/Wirkstoffe `W` (`w`, Stärke `s` oder `gwe`), Darreichungsform-Freitext `fd`, Dosierschema `m`/`d`/`v`/`h` oder Freitext `t`, Dosiereinheit `du` oder `dud`, Hinweise `i`, Grund `r`, Zusatzzeile `x` |
| `S/R`, `S/X` | Rezeptur (`t`, `x`) bzw. Freitextzeile (`t`) |
| alle Einträge | Ersterfassung `ied`, Änderung `icd`, Ende `ed`, Dauermedikation `dm`, Kommentar `ko`, BMP-relevant `bmp`, historisiert `hi` |

## 2. Erkennung (`MioDescriptor.matches`)

Wurzelelement `MP` in einem Namespace, der mit `http://ws.gematik.de/fa/amtss/AMTS_Document/` beginnt – damit werden
auch Dokumente älterer bzw. späterer Versionen des Informationsmodells (v1.5, …) und Dokumente mit Präfix
(`<AMTS:MP xmlns:AMTS="…">`) angezeigt. Nicht erkannt: BMP-Barcode-Inhalt ohne Namespace, die eMP-Einwilligung
(`AMTS_Einwilligung_Document`), NFD/DPE, FHIR, CDA.

## 3. Object Page

```
┌ Header Title ───────────────────────────────────────────────────────────┐
│ Elektronischer Medikationsplan                                  [eMP 1.6.0]
│ Erika Musterfrau-Test · 23.11.1987 · X110485291                          │
├ Header Content ─────────────────────────────────────────────────────────┤
│ Hinweis „nur noch lesbar“ │ KVNR, Alter │ Aktuelle Einträge │ Allergien │ Letzte Aktualisierung, durch
├ Anchor Bar ─────────────────────────────────────────────────────────────┤
│ Aktuelle Medikation · Historisierte Medikation · Allergien und Unverträglichkeiten · Parameter · Patient ·
│ Aktualisierung und Dokument · XML
└──────────────────────────────────────────────────────────────────────────┘
```

| # | Section | Inhalt | Control | sichtbar wenn |
|---|---|---|---|---|
| 1 | Aktuelle Medikation | je Block (Zwischenüberschrift, erster Block „Medikation“): Medikationen (Wirkstoff, Handelsname bzw. PZN + Zeitraum, Stärke, Form, Dosierung Mo–Mi–Ab–zN bzw. Freitext + Dauermedikation/„nicht im BMP-Ausdruck“, Einheit, Hinweise + Zusatzzeile + Kommentar, Grund), Rezepturen, Freitextzeilen (`MessageStrip`) | `sap.m.Table` je Block | ≥ 1 Eintrag mit `hi` ≠ `true` |
| 2 | Historisierte Medikation | je Block: Medikation (Name/PZN, Wirkstoffe, Form), Dosierung + Einheit, Grund, Zeitraum, Zusatzzeile/Kommentar; Rezepturen, Freitextzeilen | `sap.m.Table` je Block | ≥ 1 Eintrag mit `hi="true"` |
| 3 | Allergien und Unverträglichkeiten | Freitext `O/@ai`; Tabelle `U` (Substanz, Reaktion, Quelle) | `ObjectAttribute`, `sap.m.Table` | `O/@ai` oder ≥ 1 `U` |
| 4 | Parameter | Gewicht, Größe, Kreatinin (+ Datum), schwanger, Entbindungstermin, stillend, weitere Parameter | `SimpleForm` (leere Felder ausgeblendet) | `O` mit mind. einem Wert |
| 5 | Patient | Name (Titel, Vorname, Namenszusatz, Vorsatzwort, Nachname), Geburtsdatum, Geschlecht, KVNR | `SimpleForm` | Dokument lesbar |
| 6 | Aktualisierung und Dokument | Letzte Aktualisierung (Name, LANR/IDF/IK, Anschrift, Telefon, E-Mail, Zeitpunkt); Dokument (Kommentar, Version eMP/AMTS, Version BMP, Instanz-ID) | 2 × `SimpleForm` | Dokument lesbar |
| 7 | Quelldokument | XML read-only | `CodeEditor` (Fragment aus `medunited.mio.common`) | immer |

Fehler beim Lesen: `MessageStrip` (Error) im Header Content, Sections 1–6 ausgeblendet, Quelldokument sichtbar.
Nach `setDocument` wird die erste sichtbare Section ausgewählt (sonst bliebe die Object Page auf der Section stehen,
die sie gewählt hatte, solange die dokumentabhängigen Sections noch ausgeblendet waren).

## 4. Bindung an das Dokument

Kein Mapper: das Modell `mio` ist ein `XMLModel` auf dem `MP`-Dokument. Der Controller setzt per
`XMLModel#setNameSpace` den Namespace des Dokuments als Standard-Namespace; damit lösen die Pfade über
`localName` + Namespace auf und funktionieren mit und ohne Präfix.

| Anzeige | Bindung bzw. Formatter |
|---|---|
| Patient | `/P/@g`, `/P/@f`, `/P/@t`, `/P/@v`, `/P/@z` (`fmtPersonName`), `/P/@b` (`fmtBirthDate`, `fmtBirthDateAge`), `/P/@s` (`fmtBmpGender`), `/P/@egk` |
| Letzte Aktualisierung | `/A/@n`, `/A/@t` (`fmtDateTime`), `/A/@lanr|@idf|@kik` (`fmtAuthorIdentifier`), `/A/@s`, `/A/@z`, `/A/@c` (`fmtAddress`), `/A/@p`, `/A/@e` |
| Dokument | `/@ko`, `/@iv`, `/@v` (`fmtBmpVersion`: „026“ → „2.6“), `/@U` |
| Anzahl aktuelle Einträge | Formatter auf `/@U` (`fmtCurrentCount`: `M` und `R` mit `hi` ≠ `true`) |
| Blöcke | Liste `/S`; Überschrift `@t`, sonst `@c` über `terminology>/headings` (`fmtHeading`) |
| Einträge eines Blocks | Listen `M`, `R`, `X` gefiltert auf `@hi` (`NE`/`EQ` `true`); Wirkstoffe Liste `W` (`@w`, `@s`/`@gwe`); Form `@f` über `terminology>/doseForms` bzw. `@fd`; Einheit `@du` über `terminology>/doseUnits` bzw. `@dud`; Dosierung `@m @d @v @h` bzw. `@t` (`fmtDosage`); `~` in Freitexten als Zeilenumbruch (`fmtLines`); PZN achtstellig (`fmtMedicationName`) |
| Sichtbarkeit eines Blocks | `modelContextChange=".onBlockContextChange"` mit Custom Data `entries` (z. B. `M R X:false`): sichtbar, wenn das `S`-Element passende Einträge hat |
| Allergien | `/O/@ai`, Liste `/U` (`@su`, `@re`, `@q`) |
| Parameter | `/O/@w`, `@h`, `@c` + `@cda`, `@p`, `@b`, `@et`, `@x` (`fmtQuantity`, `fmtYes`, `fmtDate`) |

Codes werden mit den KBV-Schlüsseltabellen angezeigt, auf die das Schema per OID verweist
(`model/terminology.json`, erzeugt mit `tools/generate_terminology.py`):

| Schlüssel | Tabelle | OID | Inhalt |
|---|---|---|---|
| `headings` | S_BMP_ZWISCHENUEBERSCHRIFT 1.02 | 1.2.276.0.76.3.1.1.5.2.42 | Code → Bezeichnung |
| `doseForms` | S_BMP_DARREICHUNGSFORM 1.03 | 1.2.276.0.76.3.1.1.5.2.40 | IFA-Code → `print` (Abkürzung im Ausdruck), `name` (IFA-Bezeichnung, wird angezeigt) |
| `doseUnits` | S_BMP_DOSIEREINHEIT 1.01 | 1.2.276.0.76.3.1.1.5.2.41 | Code → Bezeichnung |

```
# Tabellen von https://applications.kbv.de/keytabs/ita/schluesseltabellen.asp (XML: https://applications.kbv.de/xml/<Name>_V<Version>.xml)
python3 -I tools/generate_terminology.py <ordner-mit-den-xml> src/main/ui5/medunited/mio/emp/model/terminology.json
```

## 5. Anlege-Modus: nicht vorgesehen (`canCreate: false`)

Entscheidung der Recherche:

1. **Die ePA nimmt keine neuen eMP-Dokumente mehr an.** Die IG `ig-emp.json` der gematik (ePA-27, igVersion 3.1.3)
   setzt `clientReadOnlyFromDate` auf **2026-10-31**: „Date from which the structured document is accepted (only
   download) by ePA-server. The upload is rejected by ePA-server“. Ein in epa4all erzeugter eMP würde vom
   Aktensystem abgelehnt.
2. Der Medikationsplan wird in der ePA für alle seit ePA 3.x im **ePA-Medikationsdienst** (FHIR, eML/eMP) geführt;
   ein Nachfolge-Modul gehört dorthin, nicht in diese XML-Library.
3. Fachlich wird der eMP im Primärsystem mit Arzneimitteldatenbank erstellt (PZN → Wirkstoffe, Darreichungsform,
   patiententaugliche Angaben laut Referenzdatenbank § 31b SGB V) und nach einer Aktualisierung als Ganzes
   fortgeschrieben (`A` = letzte Aktualisierung, `ied`/`icd`/`hi` je Eintrag). Ein freies Neuanlegen ohne
   Arzneimitteldatenbank und ohne Vorversion widerspricht diesem Ablauf.

Die Library zeigt deshalb nur an und blendet im Header den Hinweis „nur noch lesbar“ ein. Der Basis-Controller
wirft bei `startCreate` „This MIO library does not support creating documents“; der Descriptor meldet
`canCreate: false`, sodass `MioRegistry.getCreatableDescriptors()` den eMP nicht anbietet.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library-Definition, Abhängigkeit `medunited.mio.common` |
| `MioDescriptor.js` | Vertrag mit `MioRegistry` (Erkennung, IG, MIME-Typ, View, Beispiele, `canCreate: false`) |
| `view/EmpObjectPage.view.xml` | Object Page, bindet direkt auf das Dokument |
| `controller/EmpObjectPage.controller.js` | erbt `MioObjectPageController`: Namespace des Modells, Auswahl der ersten Section, Sichtbarkeit der Blöcke, Formatter |
| `model/terminology.json` | Zwischenüberschriften, Darreichungsformen, Dosiereinheiten (generiert) |
| `tools/generate_terminology.py` | Generator der Terminologie aus den KBV-Schlüsseltabellen |
| `i18n/i18n*.properties` | Deutsch (Standard) und Englisch |

## 7. Beispieldaten (`src/main/resources/mio/emp/examples`)

| Datei | Ausprägung | Grundlage | Inhalt |
|---|---|---|---|
| `emp-full.xml` | vollständig | KBV BMP Anlage 3 (V2.8), Abbildung 3 (Dateninhalt des 2D-Barcodes) | 4 Blöcke (ohne Überschrift, „Bedarfsmedikation“ als Freitext, Codes 424, 414, 422), PZN- und Wirkstoffeinträge, Freitextdosierung, Freitext-Einheit, Rezeptur, Freitextzeile, 2 historisierte Einträge, Parameter, 2 Arzneimittelallergien, Kommentar |
| `emp-minimal.xml` | minimal | erster Eintrag aus Abbildung 3 | nur Pflichtangaben: `P`, `A` (LANR), ein Block mit einem Eintrag (Wirkstoff, Darreichungsform und Einheit als Freitext) |
| `emp-pharmacy.xml` | Variante | Struktur nach Abbildung 3 | Aktualisierung durch eine Apotheke (`idf`), Titel der Patientin, Handelsnamen mit Wirkstoff, strukturierte Wirkstärke `gwe`, Selbstmedikation (418) mit Freitextdosierung und `~`, Schwangerschaft mit Entbindungstermin |

Abweichungen vom KBV-Beispiel: Patientin `X110485291` (Erika Musterfrau-Test, 23.11.1987, weiblich), Arzt/Praxis
wie im Kontext der Vorschauseite (Dr. med. Hans Topp-Glücklich, Darmstadt, Pseudo-LANR 999999900), fiktive
Apotheke; ergänzt um die Pflichtattribute des eMP (`iv`, `oid`, `on`, `so`, `egk`, `sd`, `ied`, `bmp`, `hi`) und die
nach `gemSpec_Info_AMTS` paarweise geforderten Code-Systeme (`ps`, `fs`, `dus`, `cs`). Die PZN stammen aus dem
KBV-Beispiel. Ein Anlege-Beispiel `*-created-by-ui.xml` gibt es nicht (Kapitel 5).

Alle Beispiele validieren gegen `AMTS_Document_v1_6.xsd`:

```
xmllint --noout --schema api-telematik/fa/amtss/AMTS_Document_v1_6.xsd mio/mio-emp/src/main/resources/mio/emp/examples/*.xml
```

## 8. Tests

`EmpExamplesTest` (erbt `AbstractMioExampleTest`, ohne FHIR-Teil): wohlgeformt, MIME-Typ passt zum IG,
XSD-Validierung gegen `fa/amtss/AMTS_Document_v1_6.xsd` (Classpath aus `de.servicehealth:api-telematik`, Testscope),
Testversicherte, Validitätskriterien aus `gemSpec_Info_AMTS`, die das XSD nicht ausdrückt (genau eine Kennung in
`A`; `t` oder `c` ab dem 2. Block; Paare `p/ps`, `f/fs`, `du/dus`, `c/cs`, `O/@x`/`@xd` …; PZN schließt `a`, `f`, `W`
aus; Freitextdosierung schließt `m d v h` aus; höchstens ein `~`), Codes der Beispiele stehen in den
Schlüsseltabellen, Terminologie enthält die drei Tabellen, vollständiges Beispiel füllt alle Sections,
Minimalbeispiel, Apotheken-Variante.

`EmpQUnitTest` (erbt `AbstractUi5QUnitTest`, Seite `src/test/ui5/medunited/mio/emp/test/unit.qunit.html`):

| Modul | Tests |
|---|---|
| `MioDescriptor.qunit.js` | Vertrag mit `MioRegistry` (`canCreate: false`); erkennt jedes Beispiel; erkennt Präfix-Dokumente und andere Versionen; erkennt BMP ohne Namespace, Einwilligung, NFD, FHIR, CDA nicht |
| `EmpObjectPage.qunit.js` – Anzeige | vollständiges Beispiel: Kopfdaten, sichtbare Sections, Texte (Untertitel, Allergie, Gewicht, LANR, BMP-Version); Blöcke der aktuellen und historisierten Medikation (Block 424 nur historisiert), Zeilenanzahl je Tabelle, Codes (Form, Einheit), Dosierung, PZN, Zeiträume, Freitextzeile; Formatter; Minimalbeispiel blendet leere Sections aus; Apotheken-Variante; Dokument mit Namespace-Präfix; nicht lesbares Dokument zeigt Fehler und Quelltext; kein Anlege-Modus |

Manuelle Prüfung ohne Konnektor: `/frontend/mio-preview.html`, sobald der Descriptor in `MioRegistry.js` eingetragen ist.

## 9. Offene Punkte

- **Upload abgelehnt:** Nach `clientReadOnlyFromDate` (2026-10-31) lehnt das Aktensystem den Upload der Beispiele
  über `/xds-document/upload?ig=emp` ab; das Abnahmekriterium „Upload liefert Task-Status erfolgreich“ ist für den
  eMP nur mit einem Aktensystem vor diesem Datum prüfbar. Anzeige vorhandener eMP-Dokumente aus der ePA bleibt
  der Zweck der Library. `api-xds/.../ig-emp.json` ist noch auf igVersion 3.0.1 (ohne `clientReadOnlyFromDate`).
- Code-System der PZN (`ps`): das Schema verweist auf „BMP v2.5, Kapitel 8.3.1, Tabelle 3“, dort steht kein Wert;
  die Beispiele nutzen die OID der PZN `1.2.276.0.76.4.6`. Gegen echte eMP-Daten aus Primärsystemen prüfen.
- Reihenfolge innerhalb eines Blocks: `M`, `R` und `X` werden als getrennte Listen (in dieser Reihenfolge)
  angezeigt; sind sie im Dokument verschachtelt, geht die Mischreihenfolge verloren (das `XMLModel` bindet Listen
  je Elementname).
- PZN-Einträge zeigen nur die PZN: Wirkstoff, Handelsname und Form kämen aus einer Arzneimitteldatenbank, die die
  Library nicht aufruft.
- Druckkennzeichen (`sd`, `aid`, `wd`, …) werden nicht angezeigt.
- Codes der Schlüsseltabellen werden nur deutsch angezeigt (die KBV-Tabellen sind einsprachig).
- Zwischenüberschrift 425 („Wöchentliche Anwendung“, BMP 2.8) ist in der Terminologie, aber im XSD v1.6 nicht
  erlaubt.
- Signierte Dokumente (`application/pkcs7-mime`) sind für den eMP im IG nicht vorgesehen.
- Ältere Informationsmodelle (v1.0–v1.5) werden erkannt und angezeigt, sind aber nicht mit Beispielen getestet.
