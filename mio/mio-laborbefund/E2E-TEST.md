# E2E-Test MIO Laborbefund (`mio-laborbefund`)

- **Datum:** 10.12.2026
- **Ergebnis:** bestanden – Anzeige und Anlegen funktionieren gegen die echte ePA; die ePA nimmt den Befund aber
  nur mit den Übergangs-Metadaten an (formatCode `mimeTypeSufficient`, KDL 2025), die Zielwerte des IG lehnt sie ab
  (siehe Schritt 1 und `SPEC.md`, Kapitel 2)

## Umgebung

| | |
|---|---|
| Server | epa4all rest-server (Worktree `feature/laborbefund`), `quarkus:dev`, `http://localhost:8110`, IG-Schemas aus einer Kopie von `/opt/epa4all/ig-schema` plus `ig-laboratory_V_1_0.json` (`-Dig.schema.folder.path`) |
| Profil | REF (echter Konnektor, ePA-Referenzumgebung `epa-as-1/2.ref.epa4all.de`, 10× CONNECTION OK) |
| Testpatient | Lukas Dåmmer-Ørsted, KVNR X110624006, geb. 16.05.1985 |
| Karten | Praxis-SMC-B `1-SMC-B-Testkarte-883110000141773` (ICCSN 80276883110000141773), eHBA Tanja Dåvid |
| Browser | Google Chrome headless über playwright-core (eigene Instanz), Viewport 1600×1000, Locale de-DE |
| Modul | `medunited.mio.laborbefund`, IG `laboratory_V_1_0`, MIME-Typ `application/fhir+xml`, Ordner `reports` |

## Testschritte und Ergebnisse

### 1. Hochladen per REST und Klärung der Metadaten – bestanden (mit Umgebungsbefund)

`POST /xds-document/upload?kvnr=X110624006&ig=<IG>` mit `laborbefund-full.xml` (KVNR auf X110624006 gesetzt,
je Lauf mit Kommentar eindeutig gemacht):

| IG-Schema-Variante | formatCode | eventCode (KDL) | Antwort der ePA |
|---|---|---|---|
| Zielwerte laut IG | `urn:gematik:ig:laboratory:v1.0` | LB120107, KDL 2026 (1.2.276.0.76.5.562) | Failure: `XDSRegistryMetadataError`, „Cannot register document: Metadata do not match A_14760“, `metadata='eventCodeList'`, `metadata='formatCode'` |
| A | Ziel | – | Failure, `metadata='formatCode'` |
| E | Ziel | KDL 2025 (1.2.276.0.76.5.553) | Failure, `metadata='formatCode'` |
| B | `urn:ihe:iti:xds:2017:mimeTypeSufficient` | KDL 2026 | Failure, `metadata='eventCodeList'` |
| C | mimeTypeSufficient | KDL 2025 | **Success** |
| D | mimeTypeSufficient | – | **Success** |

Ergebnis: Das Aktensystem der Referenzumgebung kennt den Labor-formatCode und die KDL-Version 2026 noch nicht.
`ig-laboratory_V_1_0.json` verwendet deshalb Variante C (LAB, BEFU, mimeTypeSufficient, LB120107/KDL 2025). Mit
dem endgültigen Schema danach:

| Datei | Antwort | Dokument |
|---|---|---|
| `laborbefund-full.xml` (IG-Beispiel, 28 Ergebnisse) | `ResponseStatusType:Success` | `2.2510290063743198545034.10395444138973413384` |
| `laborbefund-urine.xml` (vorläufig, qualitativ) | `ResponseStatusType:Success` | `2.259553699795935909828.17438723312966060845` |

Die beiden erfolgreichen Varianten C und D liegen ebenfalls in der Akte (gleicher Inhalt wie das IG-Beispiel).

### 2. Anzeige aus der Dokumentliste – bestanden

„Dokumente runter laden“ lädt die neuen Dokumente in den lokalen Ordner `reports` (Zuordnung über formatCode und
MIME-Typ zu `ig-laboratory_V_1_0.json`); in der Dokumentliste das IG-Beispiel geöffnet.

- Titel „Laborbefund“, Status „Endgültig“ (grün); Kopf: Günther Hansen · 30.03.2002 · X110624006, Analysen 28,
  Auffällige Werte 10, Befunddatum 16.11.2026 16:55, Labor Dr. Burkhard Bungalow, MVZ für Laboratoriumsmedizin,
  Version 1.
- Ergebnisse in vier Gruppentabellen (Klinische Chemie, Hämatologie, …); Werte mit Dezimalkomma, Einheit,
  Referenzbereich mit Geltungsbereich („Männlicher Referenzbereich (Testosterontherapie)“), ≤-Grenzen,
  Bewertung „Erhöht“ orange, Methode als Hinweis (z. B. „Jaffe-Methode“, „Berechnet mit dem Koeffizienten …“).
- Befundbericht (mehrzeilig), Untersuchungsmaterial (Serum/Plasma, Blutprobe mit EDTA, Entnahme/Eingang),
  Auftrag (Auftragsnummer 20261116-127, Anlass Therapiekontrolle, Hinweis, Einsender/Empfänger, 3 Diagnosen mit
  ICD-10), Patient, Beteiligte, Befund-PDF („PDF öffnen“ öffnet eine Blob-URL im neuen Fenster), Quelldokument.

![Dokumentliste mit geöffnetem Befund](doc/e2e/01-dokumentliste-reports.png)
![Kopf und Ergebnisse](doc/e2e/02-anzeige-kopf-ergebnisse.png)
![Gesamtansicht](doc/e2e/03-anzeige-gesamt.png)
![Ergebnisse](doc/e2e/04-anzeige-ergebnisse.png)
![Befundbericht](doc/e2e/05-anzeige-befundbericht.png)
![Untersuchungsmaterial](doc/e2e/06-anzeige-material.png)
![Auftrag](doc/e2e/07-anzeige-auftrag.png)
![Beteiligte](doc/e2e/08-anzeige-beteiligte.png)
![Befund-PDF](doc/e2e/09-anzeige-pdf.png)

### 3. Anlegen – Vorbelegung – bestanden

„Neues Dokument“ → „Laborbefund erfassen“ öffnet „Laborbefund erfassen“ mit Hinweistext, einer leeren
Ergebniszeile, Status „Endgültig“, Auftragsnummer `JJJJMMTT-hhmm`, Patient aus den Versichertenstammdaten,
Ärztin Tanja Dåvid mit Telematik-ID der eHBA, Praxis mit Telematik-ID und Anschrift der SMC-B.

![Vorbelegtes Formular](doc/e2e/10-anlegen-vorbelegt.png)
![Vorbelegtes Formular, gesamt](doc/e2e/11-anlegen-vorbelegt-gesamt.png)

### 4. Anlegen – Pflichtfelder – bestanden

„In ePA hochladen“ ohne Analyse: Dialog „Angaben unvollständig – Bitte füllen Sie die markierten Pflichtfelder
aus.“, Analyse und Ergebnis der leeren Zeile rot markiert; nichts wird hochgeladen.

![Pflichtfelder](doc/e2e/12-anlegen-pflichtfelder.png)

### 5. Anlegen – Ausfüllen und Hochladen – bestanden

Eingaben über die echten Controls (Tippen in die ComboBox, Auswahl in der Liste): Glucose (Suche „Gluc“,
14749-6) 6,4 mmol/L, Bereich 3,9–5,6, alternative Einheit 115 mg/dL (70–100); HbA1c (Suche „HbA1c“ – findet
„Hämoglobin A1c (HbA1c)“ dank Wortsuche) 48 mmol/mol, 20–53; Leukozyten 11,4 /nL, 3,9–10,2; Nitrit
(qualitativ) Negativ; Anlass, Befundtext, Telefon von Praxis und Ärztin. Die Bewertung wurde vorgeschlagen
(Erhöht, Normal, Erhöht; Negativ → Normal); Gruppen und Proben entstanden automatisch.

Hochladen: `POST /xds-document/upload?kvnr=X110624006&ig=laboratory_V_1_0`, `application/fhir+xml`;
Meldung „Datei erfolgreich hochgeladen … Dokument wurde in die ePA hochgeladen.“; Registry-Antwort
`ResponseStatusType:Success`, Dokument `2.2510179830794525242961.1898998928049852277` (Metadaten im Request:
LAB, BEFU, mimeTypeSufficient, LB120107). Danach zeigt die Seite das hochgeladene Dokument an (alle Sections,
PDF, Quelldokument). Ein erster Lauf vor der Layout-Überarbeitung lud ebenfalls erfolgreich hoch
(`2.2512295413892949389814.12626065214053958429`).

![Ergebnisse erfasst](doc/e2e/13-anlegen-ergebnisse.png)
![Befundbericht und Material](doc/e2e/14-anlegen-befundbericht-material.png)
![Auftrag und Patient](doc/e2e/15-anlegen-auftrag-patient.png)
![Beteiligte](doc/e2e/16-anlegen-beteiligte.png)
![Ergebnis des Hochladens](doc/e2e/17-hochladen-ergebnis.png)
![Anzeige nach dem Hochladen](doc/e2e/18-nach-hochladen-anzeige.png)

### 6. Wieder öffnen aus der ePA – bestanden

„Dokumente runter laden“, danach in der Dokumentliste (Ordner `reports`, jetzt 6 Laborbefunde) den neuen Befund
geöffnet: Lukas Dåmmer-Ørsted · 16.05.1985 · X110624006, Endgültig, Analysen 4, Auffällige Werte 2, Labor Tanja
Dåvid, Praxis …; Gruppen in Katalogreihenfolge (Hämatologie, Diabetesdiagnostik, Urindiagnostik), Glucose mit
„Alternative Einheit: 115 mg/dL (70 – 100)“, Befundbericht, drei Proben (EDTA-Blut, Serum/Plasma, Urin), PDF.
Das eingebettete PDF (Seite 1 mit `pdftoppm` gerendert) enthält Kopf, Gruppen mit Analyse/Ergebnis/Einheit/
Referenzbereich/Kennzeichen, Material und Befundtext.

![Dokumentliste nach dem Herunterladen](doc/e2e/20-dokumentliste-nach-download.png)
![Neuer Befund: Kopf und Ergebnisse](doc/e2e/21-neuer-befund-kopf-ergebnisse.png)
![Neuer Befund, gesamt](doc/e2e/22-neuer-befund-gesamt.png)
![Neuer Befund: Befundbericht](doc/e2e/23-neuer-befund-befundbericht.png)
![Neuer Befund: Material](doc/e2e/24-neuer-befund-material.png)
![Neuer Befund: Auftrag](doc/e2e/25-neuer-befund-auftrag.png)
![Neuer Befund: Beteiligte](doc/e2e/26-neuer-befund-beteiligte.png)
![Neuer Befund: PDF-Section](doc/e2e/27-neuer-befund-pdf.png)
![PDF des Befunds, Seite 1](doc/e2e/28-befund-pdf-seite1.png)

## Beobachtungen

- **Umgebung:** formatCode `urn:gematik:ig:laboratory:v1.0` und KDL 2026 werden vom Aktensystem abgelehnt
  (A_14760); Übergangswerte siehe `SPEC.md`, Kapitel 2.
- **Kartenkonflikt:** Zwischen zwei Läufen meldete der Konnektor kurzzeitig nur `SMC-B-4`; „Neues Dokument“
  schlug mit „Could not get SMC-B card for ICCSN: 80276883110000141773“ fehl. Nach etwa zwei Minuten war die
  Praxiskarte wieder verfügbar (paralleler Zugriff anderer Tests auf denselben Konnektor); keine Kartenaktion
  durch diesen Test.
- Während der Entwicklung gefunden und behoben: indizierte Bindungspfade auf die optionale Extension
  „alternative Einheit“ ließen das XMLModel bei Dokumenten ohne diese Extension abbrechen; Löschen einer Zeile
  lief auf veraltete `/entry/<n>`-Kontexte (jetzt `_refresh()`).
- Eingaben im Anlege-Modus zeigen nach der Eingabe den FHIR-Wert mit Dezimalpunkt (6.4); die Anzeige verwendet
  das Dezimalkomma.
- Konsolenfehler ohne Bezug zum Modul: `GET /fhir/MedicationRequest` 400 und drei 500er der Patientenseite
  (auch ohne Laborbefund).
