# E2E-Test mio-medical-image (Medizinisches Bild)

| | |
|---|---|
| Datum | 10.12.2026 |
| Lauf | 2 |
| Gesamtergebnis | **bestanden** – alle Schritte funktionieren. Wo das Aktensystem ablehnt, ist das eine in SPEC.md dokumentierte Grenze der Umgebung, und die Oberfläche meldet es jetzt richtig. |

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server, `quarkus:dev`, Profil `REF`, <http://localhost:8090/frontend/index.html> |
| Konnektor | echter Konnektor der Referenzumgebung (REF), Aktensystem der ePA-Referenzumgebung |
| Testpatient | Lukas Dåmmer-Ørsted, KVNR `X110624006`, geb. 16.05.1985 |
| Karten | eHBA Tanja Dåvid (`1-HBA-Testkarte-883110000161677`), SMC-B Praxis Lukas Freiherr Hünsch (`1-SMC-B-Testkarte-883110000141773`) |
| Browser | Google Chrome headless über playwright-core (eigene Instanz) |
| Testdaten | Beispiele aus `src/main/resources/mio/medicalimage/examples`. JPEG: Kopie von `medical-image-wound-photo.jpg` mit angehängtem Zeitstempel (damit sie eindeutig ist). PDF: `medical-image-mri-knee.pdf`, mit Ghostscript (`-dPDFA=1`, sRGB-OutputIntent) neu in PDF/A-1b umgewandelt. |

## Prüfung der Korrekturen seit Lauf 1

| Befund aus Lauf 1 | Ergebnis in Lauf 2 |
|---|---|
| F1: Eine abgelehnte Datei wurde als erfolgreich hochgeladen gemeldet | **behoben.** Es erscheint der Fehlerdialog „Die ePA hat das Dokument … abgelehnt.“ mit dem errorCode. Die Object Page bleibt im Anlege-Modus, die Eingaben bleiben erhalten (Schritte 7 und 9). |
| Rote Pflichtfeld-Markierung | **behoben.** Die Markierung verschwindet schon beim Tippen in das Feld „Dateiname“ (Schritt 6b). |
| typeCode für medizinische Bilder | **vorhanden.** Der Upload sendet `TypeCodeClassification` `BILD` (Serverlog: typeCode `BILD`, classCode `BIL`, formatCode `urn:ihe:iti:xds:2017:mimeTypeSufficient`). |
| F2: Die ePA verlangt PDF/A | Steht weiterhin nicht in SPEC.md. In REF endet jetzt aber jeder PDF-Upload mit `Internal Server Error` (SPEC.md Kapitel 9), deshalb ließ sich das in Lauf 2 nicht erneut prüfen. |
| F3: Bild aus der Akte öffnet nicht in der Library | unverändert, wie in SPEC.md Kapitel 9 beschrieben (Schritt 2e) |

## Ergebnisse

| # | Schritt | Ergebnis |
|---|---|---|
| 1 | Dokumentliste der Patientin bzw. des Patienten | bestanden |
| 2a–d | Anzeige der Object Page (JPEG, PNG, TIFF, PDF) über `mio-preview.html` des laufenden Servers | bestanden |
| 2e | Bild-PDF aus der Akte öffnen (Upload aus Lauf 1) | dokumentierte Einschränkung: öffnet im allgemeinen PDF-Viewer, nicht in dieser Library |
| 3 | „Neues Dokument“ → „Bild hochladen“: Formular mit Kontext | bestanden |
| 4 | Validierung ohne Datei („Angaben unvollständig“) | bestanden |
| 5 | Datei wählen (JPEG mit GPS-Daten): Vorschau, Bildinformationen, Warnung zu Ortsdaten | bestanden |
| 6 | Validierung mit leerem Dateinamen („Angaben unvollständig“, Feld markiert) | bestanden |
| 6b | Die Markierung verschwindet bei der Eingabe | bestanden |
| 7 | JPEG hochladen | bestanden: Die ePA lehnt ab (dokumentiert, IG 3.0.1 nur PDF). Der Fehlerdialog zeigt das richtig an, der Anlege-Modus bleibt offen. |
| 8 | Datei wählen (PDF/A): Vorschau | bestanden |
| 9 | PDF/A hochladen | bestanden: Die ePA lehnt mit `XDSRepositoryError: Internal Server Error` ab (dokumentiert, SPEC.md 9). Der Fehlerdialog zeigt das richtig an. |
| 10 | Neues Dokument in der Liste | entfällt: In REF wird derzeit kein Bild angenommen, deshalb gibt es kein neues Dokument. Die Liste ist richtig unverändert. |
| 11 | Hochgeladenes Dokument öffnen | entfällt (siehe 10). Ersatz: Schritt 2e mit dem Upload aus Lauf 1 |

## Schritte

### 1 Patientin bzw. Patient öffnen

Patientenliste → `X110624006`. Die Akte enthält 77 Dokumente, darunter drei PDFs mit classCode `BIL` im Ordner `other`
aus Lauf 1 (16 901 Byte, PDF/A). Die ePA hat bisher kein JPEG, PNG oder TIFF angenommen.

![Dokumentliste](doc/e2e/01-patient-dokumentliste.png)

### 2 Anzeige (Object Page)

Ein Bild lässt sich derzeit nicht in die Akte laden: JPEG, PNG und TIFF lehnt die ePA ab (IG 3.0.1), PDF endet in REF mit
`Internal Server Error`. Beides ist in SPEC.md Kapitel 1 und 9 beschrieben. Außerdem übergibt der Host keine
XDS-Metadaten. Die Object Page wurde deshalb wie in Lauf 1 über
`http://localhost:8090/frontend/mio-preview.html?doc=medunited/mio/medicalimage/examples/…` des laufenden Servers geprüft.
Das ist dieselbe Library, nur mit Beispieldaten.

| Beispiel | Titel | Sections | Prüfung |
|---|---|---|---|
| JPEG Wundfoto | Medizinisches Bild | Bild, Bildinformationen, Quelldokument | 320 × 240 px, Bild aus `blob:`, Aufnahmedatum 28.11.2026 10:42, Gerät, „Enthält Ortsdaten“, SHA-1, Hexdump `FF D8 FF E0` |
| PNG Röntgen Hand | Röntgen Hand links, d.p. (fiktiv) | Bild, Bildinformationen, Quelldokument | 256 × 320 px, Titel aus iTXt mit Umlaut, Autor „Topp-Glücklich“ |
| TIFF Ultraschall | Medizinisches Bild | Bild, Bildinformationen, Quelldokument | 240 × 180 px, 2 Seiten, „Angezeigt wird Seite 1 von 2.“ |
| PDF MRT Knie | MRT Knie rechts (fiktiv) | Bild, Bildinformationen, Quelldokument | eigenes iframe (`blob:`), 2 Seiten, Angaben aus dem Info-Dictionary |

![JPEG](doc/e2e/02a-ansicht-wound-photo.png)
![PNG](doc/e2e/02b-ansicht-xray-hand.png)
![TIFF](doc/e2e/02c-ansicht-ultrasound.png)
![PDF](doc/e2e/02d-ansicht-mri-knee.png)

#### 2e Bild-PDF aus der Akte

In der Dokumentliste wurde `2.2512630490928119935037.1376188631792239220.pdf` geöffnet (Ordner `other`, classCode `BIL`,
hochgeladen in Lauf 1). Es öffnet im allgemeinen `PdfViewer` des Hosts. Der `sap.m.PDFViewer` zeigt im Headless-Chrome
„Die PDF-Datei kann nicht geladen werden.“. `Detail.controller.js#_showDocument` ruft `MioRegistry.detectContent(oBuffer,
sName)` ohne `documentEntry` auf, und ein PDF gilt nur mit classCode `BIL` als medizinisches Bild (SPEC.md Kapitel 2 und
9, „Host-Integration fehlt“, „Dokumentdaten-Section“).

![Zeile in der Dokumentliste](doc/e2e/01b-dokumentliste-bild-pdf-zeile.png)
![PDF aus der Akte](doc/e2e/02e-akte-bild-pdf-geoeffnet.png)

### 3 Anlegen: leeres Formular

„Neues Dokument“ → „Bild hochladen“. Titel „Bild hochladen“, Sections „Bild“ und „Hochladen“. Patient
(Lukas Dåmmer-Ørsted · 16.05.1985 · X110624006), Ärztin (Tanja Dåvid, eHBA) und Einrichtung (SMC-B) werden nur angezeigt.
Das einzige Pflichtfeld ist „Dateiname (Titel in der ePA)“.

![Formular leer](doc/e2e/03-anlegen-formular-leer.png)

### 4 Validierung ohne Datei

„In ePA hochladen“ ohne Datei → Dialog „Angaben unvollständig – Bitte wählen Sie eine Datei aus.“

![Validierung ohne Datei](doc/e2e/04-validierung-ohne-datei.png)

### 5 JPEG mit Ortsdaten wählen

`r2-create-1796947376-wundfoto.jpg` über den FileUploader gewählt. Es erscheinen die Vorschau, die Bildinformationen
(Beschreibung, Gerät, Software, Aufnahmedatum), die Kennzeichnung „Enthält Ortsdaten“ und die Warnung „Das Bild enthält
Ortsdaten (GPS) des Aufnahmegeräts.“. „Ortsdaten vor dem Hochladen entfernen“ ist vorausgewählt, der Dateiname ist
vorbelegt.

![JPEG-Vorschau](doc/e2e/05-anlegen-jpeg-vorschau.png)

### 6 Validierung Dateiname, 6b Markierung verschwindet

Dateiname geleert → „Angaben unvollständig – Bitte füllen Sie die markierten Pflichtfelder aus.“, das Feld „Dateiname
(Titel in der ePA)“ ist rot markiert. Nach der Eingabe von `e2e-lauf2-wundfoto.jpg` ist die Markierung sofort weg, noch
vor dem Verlassen des Feldes.

![Validierung Dateiname](doc/e2e/06-validierung-dateiname-leer.png)
![Markierung weg](doc/e2e/06b-dateiname-ausgefuellt-markierung-weg.png)

### 7 JPEG hochladen: Ablehnung wird richtig angezeigt

„In ePA hochladen“ (11.12.2026, 01:05:09 MEZ). Die ePA antwortet mit `ResponseStatusType:Failure`,
`XDSRegistryMetadataError`, codeContext
`errorDetail='DocumentEntry.mimeType is not allowed for upload.';errorText='Cannot register document: Metadata do not match A_14760';metadata='mimeType'`.
Das ist die in SPEC.md Kapitel 1 und 9 beschriebene IG-Version 3.0.1, die nur noch `application/pdf` zulässt.

Die Oberfläche zeigt den Dialog „Fehler – Die ePA hat das Dokument e2e-lauf2-wundfoto.jpg abgelehnt.
XDSRegistryMetadataError: Cannot register document: Metadata do not match A_14760“. Es erscheint keine Erfolgsmeldung.
Nach dem Schließen bleibt die Object Page im Anlege-Modus. Bild, Dateiname und Ortsdaten-Option bleiben erhalten.

Hinweis (kein Fehler): Der Dialog zeigt nur `errorText`. Den eigentlichen Grund nennt `errorDetail` („DocumentEntry.mimeType is
not allowed for upload.“), und der wird nicht angezeigt (`Detail.controller.js`, `_pollUploadTask`).

![Upload JPEG abgelehnt](doc/e2e/07-upload-jpeg-abgelehnt.png)
![Anlege-Modus nach Ablehnung](doc/e2e/07b-nach-ablehnung-anlegemodus.png)

### 8 PDF/A wählen

Neues „Bild hochladen“ mit der Datei `r2-create-1796947376-mrt-knie-pdfa.pdf` (PDF/A-1b, 16 922 Byte). Die Vorschau
erscheint im eigenen iframe, außerdem 2 Seiten und der Titel „MRT Knie rechts (fiktiv)“ aus den Metadaten.

![PDF-Vorschau](doc/e2e/08-anlegen-pdf-vorschau.png)

### 9 PDF/A hochladen

„In ePA hochladen“ (01:05:30 MEZ). Die ePA antwortet mit `ResponseStatusType:Failure`, `XDSRepositoryError`, codeContext
`errorText='Internal Server Error'`. Die Metadaten waren vollständig: classCode `BIL`, typeCode `BILD`, mimeType
`application/pdf`. Das ist die in SPEC.md Kapitel 9 beschriebene Grenze der Referenzumgebung: „Jeder PDF-Upload endet mit
XDSRepositoryError: Internal Server Error“. In Lauf 1 wurde eine gleichartige PDF/A-Datei noch angenommen. Die Oberfläche
zeigt „Die ePA hat das Dokument r2-create-1796947376-mrt-knie-pdfa.pdf abgelehnt. XDSRepositoryError: Internal Server
Error“, und der Anlege-Modus bleibt offen.

![Upload PDF](doc/e2e/09-upload-pdf-ergebnis.png)

### 10/11 Dokumentliste nach dem Upload

Die ePA hat kein Dokument angenommen, deshalb gibt es weder vor noch nach „Dokumente runter laden“ ein neues
Dokument mit 16 922 Byte. Die neuesten Einträge stammen von parallel laufenden Tests anderer Module. Schritt 11 entfällt,
ersatzweise siehe 2e.

![Dokumentliste](doc/e2e/10-dokumentliste-nach-upload.png)

## Konsole

Diese Library hat keine Fehler ausgegeben. Gefunden wurden nur `i18n_de_DE.properties` 500 und `/fhir/MedicationRequest`
400/429 (zu ignorieren) sowie `Cannot read properties of null (reading 'setItem')` auf `mio-preview.html`. Letzteres kommt
aus dem Init-Skript des Testwerkzeugs (localStorage im `blob:`-iframe), nicht aus dem Produkt.

## Einschränkungen und Hinweise

- **Dokumentiert (SPEC.md 1, 9):** Das Aktensystem der RU nimmt für `ig-medical-image` nur `application/pdf` an
  (IG 3.0.1). JPEG, PNG und TIFF bietet der Anlege-Modus an, das Aktensystem lehnt sie aber mit `XDSRegistryMetadataError` (A_14760) ab.
- **Dokumentiert (SPEC.md 9):** Jeder PDF-Upload endet in REF derzeit mit `XDSRepositoryError: Internal Server Error`.
- **Dokumentiert (SPEC.md 2, 9):** Der Host übergibt keine XDS-Metadaten. Ein PDF mit classCode `BIL` aus der Akte öffnet
  deshalb im allgemeinen PDF-Viewer, nicht in dieser Library. Zusammen mit den beiden vorigen Punkten zeigt die Library
  heute kein Dokument aus der echten Akte an. Die Anzeige wurde über `mio-preview.html` geprüft.
- **Nicht in SPEC.md:** Das Aktensystem verlangt PDF/A (Lauf 1: `InvalidDocumentContent`, validatePDF). Das Beispiel
  `medical-image-mri-knee.pdf` ist kein PDF/A, und der Anlege-Modus prüft das nicht.
- **SPEC.md 9 ist teilweise veraltet:** „`_showDocument` dekodiert Dokumente als UTF-8“ stimmt nicht mehr, der Host
  übergibt jetzt einen ArrayBuffer an `MioRegistry.detectContent`. Es fehlt nur noch der `documentEntry` (classCode).
- **Hinweis Host:** Der Fehlerdialog zeigt `errorText` statt `errorDetail`. Bei A_14760 sieht die Nutzerin deshalb nicht,
  dass der MIME-Typ der Grund ist.
- `upload.sh` setzt keinen Header `TypeCodeClassification`. Für diesen IG ist er Pflicht, die Oberfläche setzt ihn.
- Die Einrichtung erscheint als „Praxis Lukas Freiherr HünschNOT-VALID“. Das ist der Name aus dem Zertifikat der
  SMC-B-Testkarte, kein Fehler dieses Moduls.
