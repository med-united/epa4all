# Spezifikation UI5-Library `medunited.mio.medicalimage` (Medizinische Bilder)

Modul `mio/mio-medical-image` · nach dem Muster von `mio/mio-vaccination/SPEC.md` (siehe `mio/SPECIFICATION.md`)

## 1. Fachlicher Gegenstand

| | |
|---|---|
| Dokument | Medizinisches Bild: Röntgen-, CT-, MRT-, Ultraschallaufnahme, Foto einer Wunde o. Ä. (frühere Anforderung A_17540) |
| Spezifikation | gematik-IG `ig-medical-image.json` – <https://github.com/gematik/ePA-XDS-Document/tree/ePA-27/src/implementation_guides> |
| ePA-IG in epa4all | `api-xds/src/main/resources/ig-schema/ig-medical-image.json`, **igVersion 3.0.0** |
| classCode | `BIL` „Bilddaten“ (`1.3.6.1.4.1.19376.3.276.1.5.8`) |
| typeCode / formatCode | bewusst keiner (README der gematik: „Für medizinische Bilder wurde bewusst kein typeCode festgelegt“) |
| eventCodeList | Modalität aus DICOM PS3.16 CID 29 „Acquisition Modality“ (25 Codes, `1.2.840.10008.2.16.4`, z. B. `CT`, `MR`, `US`, `XC`) |
| MIME-Typen | `image/jpeg`, `image/png`, `image/tiff`, `application/pdf` |
| Größengrenze | 25 MB je Dokument (gematik-Informationen für Praxen zur ePA für alle) |

Das Dokument ist **binär**: die Bilddatei selbst, ohne FHIR- oder XML-Hülle. Patient, Ärztin/Arzt und Einrichtung
stehen nicht im Dokument, sondern in den XDS-Metadaten, die das Backend beim Hochladen setzt.

**Abweichung ePA-27:** Seit ePA 3.1.2 (Release Notes: „fix mimetypes for images in ig-medical-images.json“) hat der
IG der gematik igVersion 3.0.1 und erlaubt nur noch `application/pdf`. Im Branch `ePA-27` kommt
`clientReadOnlyFromDate` 2027-10-20 dazu: Ab diesem Tag lehnt das Aktensystem neue Dokumente dieses IG ab. epa4all
liefert noch 3.0.0 aus. Die Library zeigt alle vier Formate an (ältere Dokumente in der ePA können JPEG/PNG/TIFF sein)
und lädt die Formate hoch, die der IG in `api-xds` erlaubt. Der Test `descriptorAndTerminologyMimeTypesAreThoseOfTheIg`
schlägt fehl, sobald `api-xds` aktualisiert wird; dann sind `MioDescriptor.MIME_TYPES` und `terminology.json`
anzupassen (siehe Kapitel 9).

## 2. Erkennung (`MioDescriptor`) und Vertragserweiterung für Binärdokumente

Der Vertrag aus `SPECIFICATION.md` 5.2 kennt nur Text bzw. XML (`matches(oXml)`, `setDocument(sXml)`,
`submit(sXml)`). Die Library erweitert ihn lokal, ohne `mio-common` zu ändern:

| Element | Bedeutung |
|---|---|
| `binary: true` | Der Host übergibt die Bytes (`ArrayBuffer`, `Uint8Array` oder `Blob`), nicht dekodierten Text. |
| `mimeTypes` | alle MIME-Typen des IG; der tatsächliche Content-Type ist der des Inhalts |
| `mimeType: "application/pdf"` | nur Vorgabewert (in jeder IG-Version erlaubt); angelegte Dokumente kommen als `Blob` mit eigenem Typ |
| `maxSize` | 25 MB |
| `matches(oXml)` | immer `false` (XML ist nie ein Bild dieses IG) |
| `matchesContent(vBytes, sFileName, mDocumentEntry)` | Erkennung über die Magic Bytes: JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, TIFF `II*\0`/`MM\0*`, PDF `%PDF-` (in den ersten 1024 Byte). JPEG, PNG und TIFF → `true`. **PDF nur mit `classCode` `BIL`** aus den XDS-Metadaten: Die meisten PDFs in der ePA sind Briefe und Befunde, die weiter im PDF-Viewer des Hosts erscheinen sollen. |
| `setDocument(vContent, { fileName, documentEntry })` | `vContent`: Bytes, `Blob`, `data:`-URL oder Binärstring (Zeichen 0–255). Ein als UTF-8 dekodierter Text ist unwiderruflich beschädigt und wird mit Meldung abgelehnt. Gibt ein Promise zurück (Vorschau und Hash fertig). |
| `startCreate(mContext)` | wie bisher; `mContext.submit(oBlob, { mimeType, fileName })` statt `submit(sXml)` |

Der Dateiname entscheidet nie über das Format.

## 3. Object Page

```
┌ Header Title ──────────────────────────────────────────────────────────────┐
│ <Titel aus den Bild-Metadaten | „Medizinisches Bild“>   [JPEG] [Enthält Ortsdaten]
│ Dateiname · Format                                                          │
├ Header Content ────────────────────────────────────────────────────────────┤
│ Format │ Abmessungen (px) │ Seiten (PDF, mehrseitiges TIFF) │ Dateigröße │ Aufnahmedatum
├ Anchor Bar ────────────────────────────────────────────────────────────────┤
│ Bild · Bildinformationen · Dokumentdaten · Quelldokument   (Anlegen: Bild · Bildinformationen · Hochladen)
└─────────────────────────────────────────────────────────────────────────────┘
```

| # | Section | Inhalt | Control | sichtbar wenn |
|---|---|---|---|---|
| 1 | Bild | JPEG/PNG direkt; TIFF: erste Seite, in der Library dekodiert und als PNG angezeigt (Chrome, Firefox und Edge stellen TIFF nicht dar), Hinweis „Seite 1 von n“; PDF im PDF-Viewer des Browsers. Im Anlege-Modus darüber die Dateiauswahl. | `sap.m.Image` (natürliche Größe, höchstens 960 px breit), `core:HTML` mit eigenem `iframe`, `sap.ui.unified.FileUploader` | kein Lesefehler bzw. Anlege-Modus |
| 2 | Bildinformationen | Titel, Beschreibung, Autor, Erstellt/aufgenommen, Gerät (Hersteller, Modell), Software, Ortsdaten (GPS) vorhanden | `SimpleForm` | mindestens eine Angabe vorhanden |
| 3 | Dokumentdaten | XDS-Metadaten des Hosts: Titel, Dokumentklasse (`BIL – Bilddaten`), Modalität (`MR – Magnetic Resonance`), Erstellt am, Autor | `SimpleForm` | Anzeige-Modus und Host übergibt `documentEntry` |
| 4 | Hochladen | Dateiname (Pflicht), „Ortsdaten vor dem Hochladen entfernen“, Patient/Ärztin/Einrichtung aus dem Kontext (nur Anzeige), Hinweise | `SimpleForm`, `CheckBox`, `MessageStrip` | Anlege-Modus |
| 5 | Quelldokument | MIME-Typ (aus dem Inhalt), Größe in Byte, SHA-1 (= `documentEntry.hash` in XDS), Dateianfang als Hexdump, „Herunterladen“ | `SimpleForm`, `CodeEditor` (read-only) | Anzeige-Modus mit Inhalt |

Das gemeinsame Fragment `SourceSection` (XML im CodeEditor) passt für Binärdaten nicht; Section 5 ersetzt es und trägt
denselben Titel „Quelldokument“.

Fehler beim Lesen (kein JPEG/PNG/TIFF/PDF, Text statt Bytes): `MessageStrip` (Error) im Header Content, Sections 1–3
ausgeblendet, Quelldokument (Hexdump, Download) sichtbar. TIFF, das sich nicht dekodieren lässt (CCITT, JPEG-in-TIFF,
Kacheln, 16 Bit, planar): Warnung „Keine Vorschau möglich: <Grund>“, Download bleibt möglich.

## 4. Bindung an das Dokument

Kein Mapper im Sinne von `SPECIFICATION.md` Kapitel 5: Das Dokument sind die Bytes, sie bleiben unverändert
(`getDocument()`). Es gibt kein XML, an das ein `XMLModel` binden könnte. Deshalb ist das Modell `mio` ein
`JSONModel` mit dem, was `ImageInfo.read` aus den Bytes liest, plus Object-URLs auf die Bytes (Kapitel 5 der
SPECIFICATION: „JSON-Dokumente und -Daten → JSONModel“).

| Anzeige | Quelle in der Datei | Modellpfad |
|---|---|---|
| Format, MIME-Typ | Magic Bytes | `mio>/format`, `mio>/mimeType` |
| Abmessungen | JPEG SOFn, PNG IHDR, TIFF-Tags 256/257 | `mio>/width`, `mio>/height` |
| Seiten | Anzahl IFDs (TIFF), `/Count` des Seitenbaums bzw. Anzahl `/Type /Page` (PDF) | `mio>/pages` |
| Titel | PNG `Title` (iTXt/tEXt), PDF `/Title` | `mio>/title` |
| Beschreibung | EXIF/TIFF `ImageDescription` (0x010E), PNG `Description`/`Comment`, JPEG `COM`, PDF `/Subject` | `mio>/description` |
| Autor | TIFF `Artist` (0x013B), PNG `Author`, PDF `/Author` | `mio>/author` |
| Erstellt bzw. aufgenommen | EXIF `DateTimeOriginal` (0x9003), sonst `DateTime` (0x0132), PNG `Creation Time`, PDF `/CreationDate` | `mio>/created` (ISO) |
| Gerät, Software, Ausrichtung | EXIF/TIFF `Make`, `Model`, `Software`, `Orientation`; PDF `/Creator` | `mio>/make`, `mio>/model`, `mio>/software`, `mio>/orientation` |
| Ortsdaten | GPS-IFD (0x8825) mit Breite/Länge in einem IFD (JPEG APP1, TIFF, PNG `eXIf`) | `mio>/hasLocation` |
| Bild | Object-URL der Bytes (JPEG/PNG) bzw. eines PNG aus `decodeTiff` (TIFF) | `mio>/imageUrl` |
| PDF | Object-URL der Bytes | `mio>/pdfUrl` |
| Download | Object-URL der Bytes | `mio>/downloadUrl` |
| SHA-1, Hexdump | WebCrypto (nur im sicheren Kontext; sonst leer) | `mio>/sha1`, `mio>/hexDump` |
| Dokumentdaten | `setDocument(…, { documentEntry })` vom Host, `eventCodeList` als Codes oder `{ code, display }` | `mio>/documentEntry/…` |

Texte in Metadaten: UTF-8, wenn gültig, sonst Latin-1; PDF-Strings mit Escapes, Oktal, Hex und UTF-16BE mit BOM.
Der PDF-Leser ist bewusst einfach (keine Objekt-Streams, keine Verschlüsselung): Fehlt eine Angabe, bleibt das Feld leer.

PDF: kein `sap.m.PDFViewer`. Der prüft `blob:`-URLs gegen den globalen `URLListValidator` und rendert im
HeadlessChrome kein iframe. Die Library zeigt das PDF in einem eigenen `iframe` (`core:HTML`, nur `blob:`-URLs,
XML-escaped) und ändert keine globale Konfiguration.

## 5. Anlege-Modus

**Entscheidung: Anlegen ja, als „Bild hochladen“.**

Begründung:
- Keine Signaturpflicht: Der IG kennt nur unsignierte Bildformate. Anders als eAU oder eArztbrief gibt es keine QES,
  ohne die ein Upload aus dem Browser unvollständig wäre.
- Bilder entstehen nicht im PVS, sondern am Gerät (Kamera, Röntgen, Sonographie) und liegen als Datei vor. Ein
  „Erzeugen“ wie bei den FHIR-MIOs gibt es nicht. Fachlich sinnvoll ist das Einstellen einer vorhandenen Datei für die
  aktuelle Patientin bzw. den aktuellen Patienten, mit Prüfungen, die der generische Upload-Dialog nicht macht:
  - Format aus dem Inhalt statt aus der Endung oder dem Browser-MIME-Typ (Browser liefern für `.tif` oft keinen Typ,
    Kamera-Apps benennen PNG als `.jpg`), nur Formate des IG,
  - Größe ≤ 25 MB, keine leere Datei,
  - Vorschau vor dem Hochladen (richtiges Bild, richtige Patientin bzw. richtiger Patient),
  - Ortsdaten: Fotos von Smartphones tragen oft die GPS-Position der Praxis oder der Wohnung im EXIF. Die Library
    warnt und entfernt sie auf Wunsch (Vorgabe: entfernen), siehe unten.
- Patient, Ärztin/Arzt und Einrichtung stehen nicht im Dokument. Sie werden aus dem Kontext (Kapitel 5.6) **nur
  angezeigt**, nicht bearbeitet: Eine Änderung hätte keinen Ort im Dokument. Das ist eine bewusste Abweichung von
  „editierbar“ in 5.5/5.6. Zusatzdaten gibt es nicht (`getAdditionalData()` = `{}`), im Local Storage wird nichts
  gespeichert.

Ablauf:
1. `startCreate(mContext)` → leeres Modell, Anlege-Modus, Kontexttexte (Patient · Geburtsdatum · KVNR; Ärztin/Arzt ·
   Telematik-ID; Einrichtung · Telematik-ID).
2. Dateiauswahl (`FileUploader`, `change`) → `loadFile(bytes, name)`: Prüfungen (Meldung im `MessageStrip`), Vorschau
   und Bildinformationen wie im Anzeige-Modus, Dateiname vorbelegt.
3. „In ePA hochladen“: Datei vorhanden, keine Prüffehler, Pflichtfeld Dateiname (`fieldGroupIds="mioRequired"`) →
   `beforeSave(bytes)` → `mContext.submit(new Blob([bytes], { type }), { mimeType, fileName })` → Anzeige-Modus mit dem
   hochgeladenen Dokument. Bei Fehler bleibt der Anlege-Modus offen.

`beforeSave` ist die einzige Stelle, an der die Bytes verändert werden: Ist „Ortsdaten entfernen“ gewählt, entfernt
`ImageInfo.removeLocation` den GPS-IFD-Zeiger aus jedem IFD und überschreibt GPS-IFD und Werte mit Nullen. Es wird
nichts neu kodiert: gleiche Länge, gleiche Pixel, übrige EXIF-Daten (Datum, Ausrichtung, Gerät) bleiben. Das geht für
JPEG (APP1), TIFF und PNG (`eXIf`, CRC neu berechnet). PDF hat kein EXIF.

Der Dateiname bekommt die Endung des erkannten Formats, wenn sie fehlt oder nicht passt (`.jpg`/`.jpeg`, `.tif`/`.tiff`
gelten beide). Eine Modalität (`eventCodeList`) wird nicht abgefragt: `POST /xds-document/upload` setzt keine
eventCodeList (`Upload.java`: `eventCodeList = null`), die Angabe hätte keine Wirkung (Kapitel 9).

## 6. Dateien

| Datei | Inhalt |
|---|---|
| `library.js`, `manifest.json` | Library-Definition, Abhängigkeiten `sap.ui.unified` (FileUploader), `sap.ui.codeeditor`, `medunited.mio.common` |
| `MioDescriptor.js` | Vertrag mit `MioRegistry` inkl. Erweiterung für Binärdokumente (Kapitel 2) |
| `ImageInfo.js` | reine Funktionen ohne UI und ohne Server: `sniff`, `read`, `removeLocation`, `decodeTiff` (unkomprimiert, LZW, PackBits, Deflate, Prädiktor 2; 8 Bit Grau/RGB(A)/Palette), `sha1`, `hexDump` |
| `view/MedicalImageObjectPage.view.xml` | Object Page |
| `controller/MedicalImageObjectPage.controller.js` | erbt `MioObjectPageController`: `setDocument`/`startCreate`/`onMioSave` für Binärinhalt, Dateiauswahl, Prüfungen, `beforeSave`, Download, Formatter |
| `model/terminology.json` | classCode, Modalitäten (eventCodeList), MIME-Typen des IG (generiert) |
| `i18n/i18n*.properties` | Deutsch (Standard) und Englisch |
| `tools/generate_terminology.py` | `python3 -I mio/mio-medical-image/tools/generate_terminology.py api-xds/src/main/resources/ig-schema/ig-medical-image.json mio/mio-medical-image/src/main/ui5/medunited/mio/medicalimage/model/terminology.json` |
| `tools/generate_examples.py` | erzeugt die fiktiven Beispielbilder (Pillow, reproduzierbar), siehe Kapitel 7 |

## 7. Beispieldaten (`src/main/resources/mio/medicalimage/examples`)

Die gematik und die KBV veröffentlichen für diesen IG keine Beispielbilder. Die Bilder sind deshalb synthetisch
gezeichnet (Formen, keine echten Aufnahmen) und ausschließlich fiktiv. Erzeugt werden sie mit
`python3 -I mio/mio-medical-image/tools/generate_examples.py mio/mio-medical-image/src/main/resources/mio/medicalimage/examples`
(byte-gleich reproduzierbar mit Pillow 10.4). Binärdateien können keinen XML-Kommentar tragen; Herkunft und
Testperson stehen in den Metadaten jeder Datei („Fiktives Testbild epa4all (tools/generate_examples.py)“,
Erika Musterfrau-Test, KVNR `X110485291`).

| Datei | Format | Modalität (fachlich) | Inhalt | prüft |
|---|---|---|---|---|
| `medical-image-wound-photo.jpg` | JPEG 320×240 | XC (Foto) | Wunde mit Maßband; EXIF: Beschreibung, Hersteller/Modell, Ausrichtung, `DateTimeOriginal`, **fiktive GPS-Position** | vollständiges Beispiel: alle Bildinformationen, Ortsdaten-Warnung |
| `medical-image-xray-hand.png` | PNG 256×320, Graustufen | DX | Hand mit eingebrannter Patientenbeschriftung; `iTXt` Title (UTF-8, Umlaut), `tEXt` Description/Author/Creation Time/Software | Titel im Kopf, UTF-8 und Latin-1 |
| `medical-image-ultrasound.tif` | TIFF 240×180, 2 Seiten, LZW | US | zwei Ultraschallbilder; TIFF-Tags ImageDescription, Make, Model, Software, DateTime | TIFF-Dekodierung, Seitenzahl |
| `medical-image-mri-knee.pdf` | PDF 1.4, 2 Seiten | MR | zwei MRT-Schichten; Info: Title, Author, Subject, Creator, CreationDate (UTF-16BE) | PDF-Anzeige, Seitenzahl, Info-Strings |
| `medical-image-minimal.png` | PNG 32×32 | – | ohne Metadaten | Minimalbeispiel: Bildinformationen ausgeblendet |
| `medical-image-created-by-ui.jpg` | JPEG | XC | **Ausgabe des Anlege-Modus**: `medical-image-wound-photo.jpg` über den FileUploader der Object Page gewählt, „Ortsdaten entfernen“ gewählt, „In ePA hochladen“. Erzeugt headless (Chrome, echte View, Kontext aus den Testkarten von `mio-common`); das Blob aus `submit` ist die Datei. | GPS entfernt, sonst unverändert (gleiche Länge, gleiche Pixel, 42 Byte geändert) |

Alle Beispiele sind < 12 KB. Geprüft mit `exiftool -validate`: Die Warnungen (fehlende Pflicht-Tags wie ExifVersion,
weil Pillow nur die gesetzten Tags schreibt) sind bei Quelle und Anlege-Ausgabe gleich; das Entfernen der GPS-Daten
erzeugt keine neuen. Eine FHIR-XSD- oder HAPI-Prüfung entfällt (kein FHIR). `validator_cli` ist für Bilddaten nicht
anwendbar.

## 8. Tests

`MedicalImageExamplesTest` (erbt `AbstractMioExampleTest`, `bundleProfilePrefix()` = `null`, also ohne FHIR-Prüfungen):
mindestens zwei Beispiele, MIME-Typ des Descriptors vom IG erlaubt; je Beispiel: Format aus dem Inhalt ist ein
MIME-Typ des IG und passt zur Endung, < 25 MB, Bilder mit ImageIO dekodierbar, PDF vollständig (`%PDF-1.`, `%%EOF`,
Seite), Testversicherte in den Metadaten (außer Minimalbeispiel); Descriptor listet genau die Beispieldateien;
`MIME_TYPES` des Descriptors und `terminology.json` = MIME-Typen des IG; Modalitäten in `terminology.json` =
eventCodeList des IG; TIFF hat 2 Seiten 240×180; Anlege-Ausgabe = Quellfoto ohne GPS-IFD (gleiche Länge, gleiche
Pixel, Datum und Beschreibung erhalten).

`MedicalImageQUnitTest` (erbt `AbstractUi5QUnitTest`, Seite `src/test/ui5/medunited/mio/medicalimage/test/unit.qunit.html`):

| Modul | Tests |
|---|---|
| `MioDescriptor.qunit.js` | Vertrag inkl. `binary`, `maxSize`, created-by-ui gelistet; MIME-Typen = IG (über `terminology.json`); erkennt jedes Beispiel (PDF nur mit classCode `BIL`, als Code oder Objekt; nicht als `BRI`); erkennt XML, GIF, CDA, leere Daten, Text und `null` nicht |
| `ImageInfo.qunit.js` | `sniff` (auch Big-Endian-TIFF, PDF nach Vorspann); `read` für JPEG/EXIF/GPS, PNG iTXt/tEXt, mehrseitiges LZW-TIFF, PDF-Info, PDF-Strings (Escapes, Oktal, Zeilenfortsetzung, UTF-16-Hex) und Seitenzahl ohne `/Pages`, beschädigte Dateien; `removeLocation` für JPEG (byte-gleich mit `medical-image-created-by-ui.jpg`, idempotent) und PNG `eXIf` (gültige CRC); `decodeTiff` für das LZW-Beispiel (Pixelwerte), unkomprimiertes RGB, PackBits WhiteIsZero, Deflate mit Prädiktor, Ablehnung nicht unterstützter Varianten; `sha1`, `hexDump` |
| `MedicalImageObjectPage.qunit.js` – Anzeige | JPEG: Kopfdaten, Sections, Bild aus den Bytes des Dokuments, Ortsdaten-Status, SHA-1, Hexdump; PNG: Titel im Kopf; TIFF: PNG-Vorschau, Seitenhinweis; nicht dekodierbares TIFF: Warnung, Download; PDF: eigenes iframe, Dokumentdaten (Klasse, Modalitäten), nur `blob:`-URLs; Minimalbeispiel als `Blob` blendet Bildinformationen aus; `data:`-URL und Binärstring werden gelesen, aus Binärdaten dekodierter Text wird abgelehnt; unbekannter Inhalt: Fehler, nur Quelldokument |
| `MedicalImageObjectPage.qunit.js` – Anlegen | Kontext nur angezeigt, Sections; ohne Datei kein Upload; Format nach Inhalt (GIF als `.jpg` abgelehnt, PNG als `.jpg` angenommen); > 25 MB abgelehnt; Foto mit GPS über den FileUploader: Option gewählt, Upload liefert Blob `image/jpeg`, Dateiname, Bytes = `medical-image-created-by-ui.jpg`, Anzeige-Modus, nichts im Local Storage; Ortsdaten behalten → unverändert, Endung ergänzt; PDF unverändert mit `application/pdf`, Pflichtfeld Dateiname; fehlgeschlagener Upload bleibt im Anlege-Modus; Abbrechen ruft den Host |

## 9. Offene Punkte

- **PDF in der ePA-Referenzumgebung (Stand 11.12.2026):** Jeder PDF-Upload endet mit
  `XDSRepositoryError: Internal Server Error`, auch ein mit Ghostscript erzeugtes PDF/A-2b und auch über
  das IG `pdf_fallback_V_1`. Das ist eine Grenze der Umgebung, kein Fehler der Library. Das Aktensystem
  verlangt PDF/A; das Beispiel `medical-image-mri-knee.pdf` ist kein PDF/A (Umwandlung z. B. mit
  `gs -dPDFA=2 -dPDFACompatibilityPolicy=1 -sColorConversionStrategy=RGB -sDEVICE=pdfwrite`).

- **Host-Integration fehlt (Änderungen außerhalb dieses Moduls):** `MioRegistry.detect` nimmt nur XML-Text an,
  `Detail.controller.js#_showDocument` dekodiert Dokumente als UTF-8 (zerstört Binärdaten) und schickt PDFs per Name
  direkt in den PdfViewer, `_uploadMioDocument` sendet `descriptor.mimeType` und einen `.xml`-Dateinamen,
  `MioPreview.js` lädt Beispiele als Text. Bis das geändert ist, zeigt das Frontend medizinische Bilder nicht mit
  dieser Library an. Die nötigen Änderungen stehen im Ergebnis des Auftrags (proposedCommonChanges).
- **IG-Version:** epa4all (`api-xds`) hat igVersion 3.0.0 (JPEG/PNG/TIFF/PDF), die gematik seit ePA 3.1.2 igVersion
  3.0.1 (nur `application/pdf`), ePA-27 zusätzlich `clientReadOnlyFromDate` 2027-10-20. Gegen ein aktuelles
  Aktensystem ist zu prüfen, ob JPEG/PNG/TIFF mit classCode `BIL` noch angenommen werden. Nach einem Update von `api-xds`
  `MIME_TYPES` und `terminology.json` anpassen (der Java-Test erzwingt das) und den Anlege-Modus ab 2027-10-20
  abschalten.
- **Modalität (eventCodeList):** Das Backend setzt beim Upload keine eventCodeList. Sobald es einen Header dafür gibt,
  kann der Anlege-Modus die Modalität aus `terminology.json` wählen lassen und über `submit(…, { eventCodeList })`
  weitergeben.
- **Dokumentdaten-Section:** wird erst sichtbar, wenn der Host die XDS-Metadaten (`documentEntry`) übergibt; heute
  übergibt kein Host sie.
- **Größengrenze 25 MB:** aus den gematik-Informationen für Praxen („Dokumente bis 25 MB“), die genaue Anforderung im
  gemSpec_Aktensystem_ePAfueralle ist nicht nachgeschlagen.
- **DICOM** gehört nicht zu diesem IG und wird nicht unterstützt (keine Erkennung, kein Upload).
- **TIFF-Vorschau:** nur Baseline (8 Bit, Strips, chunky; unkomprimiert, LZW, PackBits, Deflate). CCITT, JPEG-in-TIFF,
  Kacheln und 16 Bit zeigen eine Warnung, die Datei bleibt herunterladbar.
- **Ausrichtung:** Browser wenden die EXIF-Ausrichtung bei JPEG an. Bei TIFF wird `Orientation` in der Vorschau nicht
  berücksichtigt.
- **SHA-1** braucht WebCrypto (sicherer Kontext: HTTPS oder localhost); über `http://<IP>` bleibt das Feld leer.
- **Sehr große TIFFs** (nahe 25 MB, LZW) werden im Hauptthread dekodiert und können die Oberfläche kurz blockieren.
- **Signierte Dokumente** (`application/pkcs7-mime`) sind für diesen IG nicht vorgesehen.
