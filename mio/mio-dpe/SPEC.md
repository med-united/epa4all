# Spezifikation UI5-Library `medunited.mio.dpe` (Datensatz Persönliche Erklärungen)

Modul `mio/mio-dpe` · nach dem Muster von `mio/mio-vaccination/SPEC.md` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Datensatz Persönliche Erklärungen (DPE): Hinweise auf Vorhandensein und Aufbewahrungsort von Erklärungen zur Organ- und Gewebespende, Vorsorgevollmacht und Patientenverfügung (§ 334 Abs. 1 Satz 2 Nr. 7 SGB V) |
| Spezifikation | gematik `gemSpec_InfoNFDM` V1.6.0, Kapitel 5 (<https://gemspec.gematik.de/downloads/gemSpec/gemSpec_InfoNFDM/gemSpec_InfoNFDM_V1.6.0.pdf>) |
| Schema | `DPE_Document.xsd` V1.1.0 + `NFDM_Common_v1_1.xsd` (gematik `api-telematik`, Branch OPB5, `fa/nfds`; im Repo als Submodul `api-telematik/fa/nfds`) |
| Namespaces | `http://ws.gematik.de/fa/nfds/DPE_Document/v1.1`, `http://ws.gematik.de/fa/nfds/common/NFDM_Common/v1.1` |
| ePA-IG | `ig-dpe.json` (igVersion 3.0.1, Ordner `emergency`), identisch mit `gematik/ePA-XDS-Document`, Branch `ePA-27` |
| formatCode | `urn:gematik:ig:DatensatzPersoenlicheErklaerungen:r3.1` |
| classCode / typeCode | `ADM` (Administratives Dokument) / `PATD` (Patienteneigene Dokumente) |
| MIME-Typ beim Upload | `application/xml` (einziger Wert im IG) |
| Kardinalität | höchstens ein DPE je Akte (`documentCardinality` 0..1) |

Ein DPE ist ein XML-Dokument `DPE_Document` (Attribut `DPE_Version`) mit genau einem Element
`Persoenliche_Erklaerungen` (Attribute `ID_DPE` = `1.2.276.0.76.7.9`, `DPE_letzte_Aktualisierung_date/_time`). Darin:

- `DPE_Versicherter/NFDM:Versicherter` (Pflicht): KVNR (`Versicherten_ID`), Geburtsdatum `JJJJMMTT` (00 für
  unbekannte Teile), Vorname, Nachname, Vorsatzwort, Namenszusatz, Titel, Geschlecht `M|W|D|X`,
- `DPE_Versicherter_Einwilligung` (optional im Schema, beim Leistungserbringer Pflicht): Arzt, bei dem die
  Einwilligung des Versicherten hinterlegt ist, und deren Ablageort,
- je optional `DPE_Gewebe_Organspendeerklaerung`, `DPE_Vorsorgevollmacht` (mit `DPE_VV_Bevollmaechtigter`),
  `DPE_Patientenverfuegung`: Beschreibung (max. 200 Zeichen), optional Ablageort (`NFDM:Adresse`), Datum der
  letzten Aktualisierung.

Der DPE enthält nur Verweise, keine rechtsverbindlichen Erklärungen. Er wird – anders als der Notfalldatensatz –
**nicht signiert** (gemSpec_InfoNFDM 1.4 und 5.2).

## 2. Erkennung (`MioDescriptor.matches`)

Wurzelelement `DPE_Document` in einem Namespace, der mit `http://ws.gematik.de/fa/nfds/DPE_Document/v1.` beginnt
(v1.1 aktuell; v1.0 hat dieselbe Struktur). Präfixe sind beliebig: der Controller registriert im `XMLModel` die
Präfixe `DPE` und `NFDM` für die Namespaces, die das Dokument tatsächlich verwendet (`setDocument`). Ein
`NFD_Document` (Notfalldatensatz) wird nicht erkannt.

## 3. Object Page

```
┌ Header Title ──────────────────────────────────────────────────────────────┐
│ Persönliche Erklärungen                          [Einwilligung liegt vor|ohne Einwilligung]
│ Dr. Erika Musterfrau-Test · 23.11.1987 · X110485291                         │
├ Header Content ────────────────────────────────────────────────────────────┤
│ KVNR, Alter │ Erklärungen n / 3 │ Hinterlegt (Liste) │ Letzte Aktualisierung, Einwilligung bei
├ Anchor Bar ────────────────────────────────────────────────────────────────┤
│ Organ- und Gewebespende · Vorsorgevollmacht · Patientenverfügung · Einwilligung · Versicherte Person · XML
└─────────────────────────────────────────────────────────────────────────────┘
```

| # | Section | Inhalt | Control | sichtbar wenn (Anzeige) |
|---|---|---|---|---|
| 1 | Organ- und Gewebespende | Beschreibung, Ablageort, letzte Aktualisierung | `SimpleForm` | Element vorhanden |
| 2 | Vorsorgevollmacht | Beschreibung, Ablageort, letzte Aktualisierung; Subsection „Bevollmächtigte Person“: Name, Telefon, Fax, E-Mail, Anschrift | `SimpleForm` | Element vorhanden |
| 3 | Patientenverfügung | Beschreibung, Ablageort, letzte Aktualisierung | `SimpleForm` | Element vorhanden |
| 4 | Einwilligung | Ärztin/Arzt, Ablageort der Einwilligung | `SimpleForm` | Element vorhanden |
| 5 | Versicherte Person | Name (Titel, Vorname, Namenszusatz, Vorsatzwort, Nachname), Geburtsdatum, Geschlecht, KVNR | `SimpleForm` | Dokument lesbar |
| 6 | Quelldokument | XML read-only | `CodeEditor` (Fragment aus `medunited.mio.common`) | immer |

Der Ablageort wird nur angezeigt, wenn er im Dokument steht. Keine Tabellen: jede Erklärungsart kommt höchstens
einmal vor. Nach dem Laden wird die erste sichtbare Section ausgewählt (ohne Dokument ist nur „Versicherte Person“
sichtbar; die Object Page bliebe sonst dort stehen). Fehler beim Lesen: `MessageStrip` (Error) im Header Content,
Sections 1–5 ausgeblendet, Quelldokument sichtbar.

## 4. Bindung an das Dokument

Kein Mapper: das Modell `mio` ist ein `XMLModel` auf dem `DPE_Document` (`mio/SPECIFICATION.md`, Kapitel 5,
Grundsatz). Mit registrierten Namespaces vergleicht das `XMLModel` Namespace und lokalen Namen, deshalb tragen alle
Pfadsegmente ein Präfix; Attribute stehen ohne Präfix (`@DPE_GO_letzte_Aktualisierung`). Es gibt keine numerischen
Indizes: fehlende optionale Elemente liefern leere Werte.

| Anzeige | Bindung bzw. Formatter |
|---|---|
| Section 1–4 | Element-Binding der Section auf `/DPE:Persoenliche_Erklaerungen/DPE:DPE_Gewebe_Organspendeerklaerung` (bzw. `DPE:DPE_Vorsorgevollmacht`, `DPE:DPE_Patientenverfuegung`, `DPE:DPE_Versicherter_Einwilligung`); Sichtbarkeit über das Pflichtattribut `@DPE_*_letzte_Aktualisierung` bzw. `DPE:DPE_VE_Arzt_Nachname` |
| Beschreibung | `DPE:DPE_GO_Beschreibung`, `DPE:DPE_VV_Beschreibung`, `DPE:DPE_PV_Beschreibung` (Text des Elements) |
| Ablageort, Anschriften | `…/NFDM:Adresse/NFDM:Strasse`, `NFDM:Hausnummer`, `NFDM:Anschriftenzusatz`, `NFDM:Postleitzahl`, `NFDM:Ort`, `NFDM:Wohnsitzlaendercode` → `fmtAddress` |
| Letzte Aktualisierung | `@DPE_GO_letzte_Aktualisierung` usw. → `fmtDate`; Kopf: `@DPE_letzte_Aktualisierung_date` + `_time` → `fmtDateTime` |
| Bevollmächtigte Person | Element-Binding `DPE:DPE_VV_Bevollmaechtigter`: `DPE:DPE_VV_Vorname_Bevollmaechtigter`, `DPE:DPE_VV_Name_Bevollmaechtigter`, `DPE:DPE_VV_Telefon_Bevollmaechtigter`, `DPE:DPE_VV_Faxnummer`, `DPE:DPE_VV_E-Mail`, `DPE:DPE_VV_Adresse_Bevollmaechtigter/NFDM:Adresse` |
| Versicherte Person, Kopf | Element-Binding `/DPE:Persoenliche_Erklaerungen/DPE:DPE_Versicherter/NFDM:Versicherter`: `NFDM:Versicherten_ID`, `NFDM:Geburtsdatum` → `fmtNfdmDate`/`fmtNfdmAge`, `NFDM:Geschlecht` → `fmtNfdmGender` |
| Kennzeichen Einwilligung | `/DPE:Persoenliche_Erklaerungen/DPE:DPE_Versicherter_Einwilligung/DPE:DPE_VE_Arzt_Nachname` vorhanden |
| Anzahl, Liste der Erklärungen | Formatter auf `/@DPE_Version` (`fmtDeclarationCount`, `fmtDeclarationList`) |

## 5. Anlege-Modus

**Entscheidung: Anlegen ja (`canCreate: true`).** Begründung aus der Recherche:

- Der DPE wird nicht signiert (gemSpec_InfoNFDM 1.4, 5.2); es entsteht keine QES-Pflicht, die das Frontend nicht
  erfüllen könnte (anders als beim NFD mit `SignatureArzt`).
- Angelegt wird er „entsprechend dem Wunsch des Versicherten“ vom Arzt im Primärsystem (gemSpec_InfoNFDM 5.2); genau
  das ist die Patientenseite von epa4all mit eHBA und SMC-B.
- Der Inhalt ist klein und vollständig aus Kontext und wenigen Eingaben herstellbar; es gibt keine Codelisten.
- Die Einwilligung muss das Primärsystem beim Leistungserbringer erzwingen (gemSpec_InfoNFDM 5.6): der Anlege-Modus
  legt sie immer an, vorbelegt mit dem Arzt des eHBA und der Anschrift der SMC-B als Ablageort.

„Neues Dokument“ (bzw. „Persönliche Erklärungen erfassen“ in der Vorschau) öffnet dieselbe Object Page im
Anlege-Modus. Alle Sections sind sichtbar; jede Erklärungsart hat einen Schalter „Erklärung hinterlegen“, der das
Element aus seiner Vorlage einfügt (in Schema-Reihenfolge) bzw. entfernt (NFDM-A_2038: getrennte Bearbeitung der
Erklärungsarten). Da je Versicherter nur ein DPE existiert und er nur als Ganzes geschrieben wird, entsteht immer ein
vollständiger neuer Datensatz.

Vorlagen (`templates/`):

| Vorlage | Inhalt |
|---|---|
| `dpe.xml` | `DPE_Document` (`DPE_Version` 1.1.0), `Persoenliche_Erklaerungen` (`ID_DPE`, Datum = heute), `NFDM:Versicherter` aus `patient` (`identifier.kvid10`, `name.given`, `name.family`, `name.prefix` → Titel, `birthDate`, `gender`), `DPE_Versicherter_Einwilligung` aus `practitioner.name.given/family` und `organization` (`address.line`, `postalCode`, `city`, `country`, `name` → Anschriftenzusatz) |
| `declaration-organ-donation.xml` | `DPE_Gewebe_Organspendeerklaerung` mit leerem Ablageort und Beschreibung, Datum = heute |
| `declaration-power-of-attorney.xml` | `DPE_Vorsorgevollmacht` mit Ablageort, Beschreibung, `DPE_VV_Bevollmaechtigter` (E-Mail, Fax, Name, Vorname, Telefon, Anschrift) |
| `declaration-advance-directive.xml` | `DPE_Patientenverfuegung` mit Ablageort und Beschreibung |

`onCreated` wandelt die FHIR-Werte des Kontexts in die NFDM-Formate des Dokuments: `birthDate` `1987-11-23` →
`19871123`, `gender` `female|male|other|unknown` → `W|M|D|X`, `address.line` „Musterstr. 1“ → Straße „Musterstr.“
+ Hausnummer „1“; der Anschriftenzusatz wird auf 40 Zeichen gekürzt.

| Section | Felder (Pflicht = *) | Herkunft |
|---|---|---|
| je Erklärung | Schalter, Beschreibung* (max. 200), letzte Aktualisierung* (heute), Ablageort (Straße, Hausnummer, PLZ, Ort, Zusatz, Land – alles oder nichts) | Eingabe |
| Vorsorgevollmacht › Bevollmächtigte Person | Vorname*, Nachname*, Telefon*, Fax, E-Mail, Anschrift* (Straße, Hausnummer, PLZ, Ort) | Eingabe |
| Einwilligung | Vorname*, Nachname* der Ärztin/des Arztes, Ablageort* (Straße, Hausnummer, PLZ, Ort) – editierbar | eHBA bzw. SMC-B |
| … Zusatzdaten | Straße + Hausnummer, PLZ, Ort des Ablageorts | `medunited.mio.Organization.<Telematik-ID>` |
| Versicherte Person | Titel, Vorname*, Vorsatzwort, Nachname*, Namenszusatz, Geburtsdatum* (`JJJJMMTT`), Geschlecht*, KVNR* – editierbar | Versichertenstammdaten |

Pflichtfelder: `fieldGroupIds="mioRequired"` (gemeinsame Prüfung). Anschriften (`fieldGroupIds="mioAddress"`, Fragment
`view/Address.fragment.xml`) prüft `onMioSave` als Ganzes, weil `NFDM:Adresse` vier Pflichtteile hat: Pflicht bei
Einwilligung und Bevollmächtigtem; ein optionaler Ablageort ist entweder leer oder vollständig.

Vor dem Hochladen (`beforeSave`, auf der Kopie): ohne Erklärung Abbruch; KVNR `[A-Z][0-9]{9}` und Geburtsdatum
`JJJJMMTT` geprüft; leere optionale Ablageorte und leere optionale Elemente (Vorsatzwort, Namenszusatz, Titel,
Anschriftenzusatz, Wohnsitzlaendercode, E-Mail, Fax) entfernt; jede verbleibende Anschrift vollständig; Dokument neu
eingerückt; `DPE_letzte_Aktualisierung_date/_time` = Zeitpunkt des Hochladens. `FhirXml.prune` ändert an einem
Nicht-FHIR-Dokument nichts.

Zusatzdaten (Kapitel 5.6): Die Anschrift der SMC-B wird unter denselben Schlüsseln wie in den FHIR-Libraries
gespeichert (`address/line/@value`, `address/postalCode/@value`, `address/city/@value`), damit eine im Impfpass
erfasste PLZ auch hier vorbelegt wird. Weil `MioObjectPageController` die Zusatzdaten über `FhirXml.resourcePath`
(Bundle-Einträge) findet, erledigt die Library das selbst: `onCreated` füllt leere Felder, `startCreate` umhüllt
`submit` und speichert nach erfolgreichem Hochladen – **zusammengeführt** mit vorhandenen Werten anderer Libraries.
`getAdditionalData()` bleibt leer. Der Arzt braucht keine Zusatzdaten (Name kommt vom eHBA). Keine Patientendaten im
Local Storage.

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library-Definition, Abhängigkeit `medunited.mio.common` |
| `MioDescriptor.js` | Vertrag mit `MioRegistry` (Erkennung, IG, MIME-Typ, View, Beispiele) |
| `view/DpeObjectPage.view.xml` | Object Page, bindet direkt auf das Dokument |
| `view/Address.fragment.xml` | Eingabefelder einer `NFDM:Adresse` (relativ gebunden) |
| `controller/DpeObjectPage.controller.js` | erbt `MioObjectPageController`: Namespaces, Erklärung an/aus, Formatumwandlung, Anschriftenprüfung, `beforeSave`, Zusatzdaten, Formatter |
| `templates/*.xml` | Vorlagen laut Kapitel 5 |
| `i18n/i18n*.properties` | Deutsch (Standard, `i18n_de`) und Englisch |
| `src/test/resources/xsd/nfds/` | Kopie von `DPE_Document.xsd` und `common/NFDM_Common_v1_1.xsd` aus `api-telematik` (für den Schema-Test) |

Keine `model/terminology.json` und kein `tools/`-Skript: der DPE hat keine Codes außer dem im Schema festen
Geschlecht (`M|W|D|X`).

## 7. Beispieldaten (`src/main/resources/mio/dpe/examples`)

| Datei | Ausprägung | Inhalt |
|---|---|---|
| `dpe-full.xml` | vollständig | Einwilligung, alle drei Erklärungen mit Ablageort, Bevollmächtigter mit E-Mail, Fax, Anschrift; Titel der Versicherten |
| `dpe-minimal.xml` | minimal | Einwilligung und nur eine Patientenverfügung ohne Ablageort; andere Präfixe (`dpe:`, `nfdm:`) |
| `dpe-without-consent.xml` | Variante | ohne Einwilligung (zulässig für AdV-Umgebungen), Organspende und Vorsorgevollmacht ohne E-Mail/Fax/Ablageort |
| `dpe-created-by-ui.xml` | Anlege-Modus | erzeugt mit der echten Object Page in headless Chrome (Testkarten aus `mio-common`), Organspende + Patientenverfügung |

Die gematik veröffentlicht keine DPE-Beispieldatensätze (gesucht: `api-telematik`, `ePA-XDS-Document`, gemSpec);
die Beispiele folgen dem Schema und den Beschreibungen in gemSpec_InfoNFDM Kapitel 5 (Herkunft im Kopfkommentar).
Fiktive Personen, Testversicherte `X110485291`. Alle Beispiele validieren gegen `DPE_Document.xsd`
(`xmllint --schema` und im Java-Test). Eine Profilvalidierung wie bei FHIR (`validator_cli`) gibt es für den DPE
nicht; die Schemaprüfung ist die maßgebliche Prüfung.

```
xmllint --noout --schema api-telematik/fa/nfds/DPE_Document.xsd mio/mio-dpe/src/main/resources/mio/dpe/examples/*.xml
```

## 8. Tests

`DpeExamplesTest` (erbt `AbstractMioExampleTest`, ohne FHIR-Teil): wohlgeformt, MIME-Typ passt zum IG `dpe`,
jedes Beispiel validiert gegen `DPE_Document.xsd` 1.1.0, Testversicherte (KVNR, Geburtsdatum, Geschlecht), mindestens
eine Erklärung und `ID_DPE`, vollständiges Beispiel füllt alle Sections, Varianten lassen die optionalen Teile weg,
Ausgabe des Anlege-Modus enthält die Einwilligung mit vollständiger Anschrift, Uhrzeit der Aktualisierung, keine
leeren Elemente und keine offenen Platzhalter.

`DpeQUnitTest` (erbt `AbstractUi5QUnitTest`, Seite `src/test/ui5/medunited/mio/dpe/test/unit.qunit.html`):

| Modul | Tests |
|---|---|
| `MioDescriptor.qunit.js` | Vertrag mit `MioRegistry`; erkennt jedes Beispiel und DPE 1.0; erkennt NFD, fremde Namespaces, FHIR, CDA nicht |
| `DpeObjectPage.qunit.js` – Anzeige | jedes Beispiel ohne Fehler mit gebundener KVNR; vollständiges Beispiel: Anzahl/Liste, alle Sections, Bevollmächtigter, formatierte Anschriften, Datum/Geschlecht, Kennzeichen Einwilligung, letzte Aktualisierung, erste Section ausgewählt; Minimalbeispiel (andere Präfixe) blendet fehlende Erklärungen und leeren Ablageort aus; Beispiel ohne Einwilligung; nicht lesbares Dokument; Formatter (unvollständiges Geburtsdatum) |
| `DpeObjectPage.qunit.js` – Anlegen | Vorlage aus dem Kontext in NFDM-Formaten (Geburtsdatum, Geschlecht, Straße/Hausnummer, Einwilligung vom eHBA); Schalter fügen Erklärungen in Schema-Reihenfolge ein und entfernen sie; ohne Erklärung kein Hochladen; Pflichtfelder und Anschrift der Einwilligung stoppen das Hochladen; optionaler Ablageort alles oder nichts; Hochladen liefert bereinigtes DPE in Schema-Reihenfolge mit geänderten Daten, Uhrzeit, ohne leere Elemente, zeigt danach das Dokument, speichert Zusatzdaten der SMC-B zusammengeführt und keine Patientendaten; gespeicherte Zusatzdaten füllen nur leere Felder; Abbrechen ruft den Host |

## 9. Offene Punkte

- **Zeichenkodierung:** NFDM-A_2080 verlangt ISO 8859-15 für den DPE (auf der eGK). Beispiele und Anlege-Modus
  erzeugen UTF-8 mit entsprechender XML-Deklaration (Browser-Strings). Ob das Aktensystem bzw. lesende Primärsysteme
  UTF-8 akzeptieren, ist an der RU zu prüfen. Fremde DPE in ISO 8859-15 zeigt die Library nur dann mit richtigen
  Umlauten, wenn der Host das Dokument gemäß XML-Deklaration dekodiert (Vorschlag für den Host, siehe unten).
- **Nur ein DPE je Akte** (`documentCardinality` 0..1): ob ein zweiter Upload abgelehnt wird oder ein vorhandener DPE
  ersetzt werden muss (XDS-Ersetzung/RPLC), ist im Upload-Pfad (`/xds-document/upload`) noch nicht berücksichtigt.
- `DPE_Version`: der Wert ist in gemSpec_InfoNFDM nicht festgelegt („Versionierung nicht Gegenstand“); verwendet wird
  `1.1.0` (Version des Schemas).
- NFDM-A_2138: Hinweis auf Prüfung der Namensangaben per Augenschein steht als Text im Info-Strip; keine eigene
  Bestätigung.
- Lesen des DPE von der eGK (`DPEService#ReadDPE`) bzw. Schreiben auf die eGK ist nicht Teil der Library (kein
  Server-Aufruf); ein Import „von eGK übernehmen“ wäre Sache des Hosts.
- Anschriften auf den AUT-Zertifikaten echter SMC-B (Straße/Hausnummer getrennt?) an der RU prüfen; die Zerlegung
  von `address.line` erkennt nur eine Hausnummer am Ende.
- Zusatzdaten: `mio-common` findet Ressourcen nur in FHIR-Bundles, und `AuthorStore.save` überschreibt die Werte
  anderer Libraries; die Library umgeht beides selbst (Kapitel 5). Vorschlag für `mio-common` siehe Rückmeldung.
