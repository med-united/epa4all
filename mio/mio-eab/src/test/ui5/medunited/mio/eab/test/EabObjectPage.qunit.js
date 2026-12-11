sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/eab/cda/Cda",
	"medunited/mio/eab/library"
], function (XMLView, nextUIUpdate, FhirXml, Cda) {
	"use strict";

	const VIEW = "medunited.mio.eab.view.EabObjectPage";
	/** order of the Object Page sections (SPEC.md, chapter 3) */
	const LETTER = 0, CONTENT = 1, DIAGNOSES = 2, PATIENT = 3, PERSONS = 4, DOCUMENT = 5, SOURCE = 6;

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/eab/examples/" + sName)).then((r) => r.text());
	}

	function sections(oView) {
		return oView.byId("eabObjectPage").getSections();
	}

	/** rendered controls of a type, optionally with a bound context */
	function rendered(oView, sType, fnFilter) {
		return oView.findAggregatedObjects(true, (o) => o.isA(sType) && !!o.getDomRef() && (!fnFilter || fnFilter(o)));
	}

	function texts(oView) {
		return rendered(oView, "sap.m.Text").map((o) => o.getText());
	}

	function show(oTest, sName) {
		return example(sName).then((sXml) => {
			oTest.oController.setDocument(sXml);
			return nextUIUpdate();
		});
	}

	const hooks = {
		beforeEach: function () {
			return XMLView.create({ viewName: VIEW }).then((oView) => {
				this.oView = oView;
				this.oController = oView.getController();
				oView.placeAt("content");
				return nextUIUpdate();
			});
		},
		afterEach: function () {
			this.oView.destroy();
		}
	};

	QUnit.module("Display", hooks);

	QUnit.test("full example: container unwrapped, header facts", function (assert) {
		return show(this, "eab-consultation-full.xml").then(() => {
			const oState = this.oView.getModel("view").getData();
			const c = this.oController;
			assert.strictEqual(oState.error, "", "no error");
			assert.strictEqual(oState.editMode, false);
			assert.strictEqual(oState.container, true, "DischargeLetterContainer");
			assert.strictEqual(oState.level, "3", "CDA level from the container");
			assert.ok(oState.pdfUrl.indexOf("blob:") === 0, "PDF as blob URL");
			assert.ok(oState.source.indexOf("<ClinicalDocument") > 0, "source section shows the decoded CDA");
			assert.strictEqual(c.getDocument().documentElement.localName, "ClinicalDocument", "model mio is the CDA");
			assert.strictEqual(c.fmtKvnr(), "X110485291");
			assert.strictEqual(c.fmtDiagnosisCount(), "3");
			assert.strictEqual(c.fmtTs(c.getView().getModel("mio").getProperty("/effectiveTime/@value")), "29.08.2005");
			assert.strictEqual(rendered(this.oView, "sap.m.ObjectStatus")[0].getText(), "Arztbrief", "document type (LOINC 11488-4)");
		});
	});

	QUnit.test("full example: every section filled", function (assert) {
		return show(this, "eab-consultation-full.xml").then(() => {
			const aSections = sections(this.oView);
			[LETTER, CONTENT, DIAGNOSES, PATIENT, PERSONS, DOCUMENT, SOURCE].forEach((i) => {
				assert.ok(aSections[i].getVisible(), "section " + aSections[i].getTitle() + " visible");
			});
			const aHtml = rendered(this.oView, "medunited.mio.eab.cda.Narrative");
			assert.strictEqual(aHtml.length, 5, "five CDA sections with narrative");
			const sHtml = aHtml.map((o) => o.getDomRef().innerHTML).join("");
			assert.ok(sHtml.indexOf("<strong>chronische Bronchitiden</strong>") >= 0, "styleCode Bold");
			assert.ok(sHtml.indexOf("<li>Cor: oB</li>") >= 0, "list");
			assert.ok(sHtml.indexOf("<table") >= 0 && sHtml.indexOf("<td>J45.0</td>") >= 0, "table");
			const aDiagnoses = rendered(this.oView, "sap.m.ColumnListItem",
				(o) => !!o.getBindingContext("mio").getProperty("observation/value/@code"));
			assert.strictEqual(aDiagnoses.length, 3, "three coded diagnoses");
			const aTexts = texts(this.oView);
			assert.ok(aTexts.indexOf("Ausschluss Lungenemphysem") >= 0, "diagnosis text from the referenced narrative");
			assert.ok(aTexts.indexOf("Erika Musterfrau-Test") >= 0, "patient name");
			assert.ok(aTexts.indexOf("X110485291") >= 0, "KVNR (OID 1.2.276.0.76.4.8)");
			assert.ok(aTexts.indexOf("987654321") >= 0, "Kostenträger-IK");
			assert.ok(aTexts.indexOf("Mitglied") >= 0, "Versichertenart");
			assert.ok(aTexts.indexOf("Dr. med. Klara Hausarzt-Test") >= 0, "recipient");
			assert.ok(aTexts.indexOf("Dr. med. Theo Phyllin") >= 0, "author");
			assert.ok(aTexts.indexOf("Teststraße 12, 51371 Leverkusen") >= 0, "patient address");
			assert.ok(aTexts.indexOf("Tel. 0214.2127070") >= 0 && aTexts.indexOf("Fax 0214.212707122") >= 0, "telecom");
			assert.ok(aTexts.some((s) => s.indexOf("Nachtrag zu: 463957847") === 0), "relatedDocument APND");
			const aCertainty = rendered(this.oView, "sap.m.ObjectStatus").map((o) => o.getText() + "/" + o.getState());
			assert.ok(aCertainty.indexOf("ausgeschlossen/Warning") >= 0 && aCertainty.indexOf("Verdacht/Information") >= 0, aCertainty.join());
		});
	});

	QUnit.test("full example: the PDF of the container", function (assert) {
		return show(this, "eab-consultation-full.xml").then(() => {
			const oState = this.oView.getModel("view").getData();
			assert.ok(oState.pdfSize > 1000, "size " + oState.pdfSize);
			assert.ok(rendered(this.oView, "sap.m.PDFViewer").length + this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.PDFViewer") && o.getVisible()).length > 0, "PDF viewer");
			return fetch(oState.pdfUrl).then((r) => r.arrayBuffer());
		}).then((oBuffer) => {
			assert.strictEqual(new TextDecoder("latin1").decode(new Uint8Array(oBuffer).subarray(0, 5)), "%PDF-");
		});
	});

	QUnit.test("discharge letter: recipients, copy, stay, timestamps", function (assert) {
		return show(this, "eab-discharge.xml").then(() => {
			const c = this.oController;
			const aTexts = texts(this.oView);
			assert.ok(aTexts.indexOf("Empfänger") >= 0 && aTexts.indexOf("Kopie an") >= 0, "PRCP and TRC");
			assert.ok(aTexts.indexOf("12.12.2005 – 16.12.2005") >= 0, "encompassingEncounter");
			assert.strictEqual(c.fmtTs("200512160042"), "16.12.2005 00:42");
			assert.strictEqual(rendered(this.oView, "sap.m.ObjectStatus")[0].getText(), "Entlassbrief");
			assert.strictEqual(c.fmtDiagnosisCount(), "2");
			assert.ok(aTexts.indexOf("Aufnahmediagnosen") >= 0 && aTexts.indexOf("Entlassdiagnosen") >= 0, "kind of diagnosis");
			assert.strictEqual(rendered(this.oView, "medunited.mio.eab.cda.Narrative").length, 8, "eight sections");
		});
	});

	QUnit.test("header-only example: CDA level 1, content in the PDF, empty sections hidden", function (assert) {
		return show(this, "eab-header-only.xml").then(() => {
			const oState = this.oView.getModel("view").getData();
			const aSections = sections(this.oView);
			assert.strictEqual(oState.level, "1");
			assert.ok(oState.pdfUrl, "PDF");
			assert.notOk(aSections[CONTENT].getVisible(), "no content section");
			assert.notOk(aSections[DIAGNOSES].getVisible(), "no diagnoses section");
			assert.ok(aSections[LETTER].getVisible() && aSections[PATIENT].getVisible() && aSections[SOURCE].getVisible());
			const aStrips = rendered(this.oView, "sap.m.MessageStrip").map((o) => o.getText());
			assert.ok(aStrips.some((s) => s.indexOf("Der Inhalt des Briefes steht im PDF-Dokument") === 0), aStrips.join());
			const aRecipients = aSections[PERSONS].getSubSections().filter((s) => s.getVisible()).map((s) => s.getTitle());
			assert.deepEqual(aRecipients, ["Verfasser", "Verwahrende Einrichtung"], "no recipients, no legal authenticator");
		});
	});

	QUnit.test("switching documents updates the sections and revokes the old PDF", function (assert) {
		let sOldUrl;
		return show(this, "eab-consultation-full.xml").then(() => {
			sOldUrl = this.oView.getModel("view").getProperty("/pdfUrl");
			return show(this, "eab-header-only.xml");
		}).then(() => {
			assert.notOk(sections(this.oView)[CONTENT].getVisible(), "content hidden for the second document");
			assert.notStrictEqual(this.oView.getModel("view").getProperty("/pdfUrl"), sOldUrl);
			return fetch(sOldUrl).then(() => false, () => true);
		}).then((bRevoked) => {
			assert.ok(bRevoked, "old blob URL revoked");
		});
	});

	QUnit.test("bare CDA without container", function (assert) {
		return example("eab-consultation-full.xml").then((sXml) => {
			this.oController.setDocument(Cda.unwrap(FhirXml.parse(sXml)).cda);
			return nextUIUpdate();
		}).then(() => {
			const oState = this.oView.getModel("view").getData();
			assert.strictEqual(oState.error, "");
			assert.strictEqual(oState.container, false);
			assert.strictEqual(oState.level, "3", "level derived from the body");
			assert.strictEqual(oState.pdfUrl, "");
			assert.ok(this.oController.fmtPdfMissing("", ""), "hint: no PDF");
			assert.strictEqual(this.oController.fmtDiagnosisCount(), "3");
		});
	});

	QUnit.test("CDA level 1 with an embedded PDF (nonXMLBody, B64)", function (assert) {
		const sPdf = btoa("%PDF-1.4\n%%EOF\n");
		this.oController.setDocument("<ClinicalDocument xmlns=\"urn:hl7-org:v3\">" +
			"<typeId root=\"2.16.840.1.113883.1.3\" extension=\"POCD_HD000040\"/>" +
			"<code code=\"11488-4\" codeSystem=\"2.16.840.1.113883.6.1\"/><title>Brief</title>" +
			"<component><nonXMLBody><text mediaType=\"application/pdf\" representation=\"B64\">" + sPdf + "</text></nonXMLBody></component>" +
			"</ClinicalDocument>");
		const oState = this.oView.getModel("view").getData();
		assert.strictEqual(oState.level, "1");
		assert.ok(oState.pdfUrl.indexOf("blob:") === 0);
		assert.strictEqual(oState.pdfSize, 15);
	});

	QUnit.test("unreadable or foreign documents show the error and the source", function (assert) {
		this.oController.setDocument("<DischargeLetterContainer");
		let oState = this.oView.getModel("view").getData();
		assert.ok(oState.error, "parse error");
		assert.strictEqual(oState.source, "<DischargeLetterContainer");
		assert.notOk(this.oController.fmtHasBody(oState.error), "content hidden");

		this.oController.setDocument("<Bundle xmlns=\"http://hl7.org/fhir\"/>");
		oState = this.oView.getModel("view").getData();
		assert.ok(oState.error.indexOf("Kein eArztbrief") === 0, oState.error);
		assert.strictEqual(this.oController.fmtKvnr(), "");

		this.oController.setDocument("<DischargeLetterContainer xmlns=\"http://ws.gematik.de/fa/phr/v1.1\"><PDF>JVBERg==</PDF><CDA>!!!</CDA></DischargeLetterContainer>");
		assert.ok(this.oView.getModel("view").getProperty("/error"), "invalid base64");
		return nextUIUpdate().then(() => {
			assert.notOk(sections(this.oView)[PATIENT].getVisible(), "patient section hidden");
			assert.ok(rendered(this.oView, "sap.m.MessageStrip").some((o) => o.getType() === "Error"), "error strip");
		});
	});

	QUnit.module("Cda");

	QUnit.test("narrative block → HTML: escaping, ordered list, styles, links", function (assert) {
		const oDoc = FhirXml.parse("<text xmlns=\"urn:hl7-org:v3\">a &lt;script&gt; b<paragraph styleCode=\"Bold Italics\">p</paragraph>" +
			"<list listType=\"ordered\"><item>x</item></list><br/><linkHtml href=\"javascript:alert(1)\">j</linkHtml>" +
			"<linkHtml href=\"https://example.org\">l</linkHtml><unknown>u</unknown></text>");
		const sHtml = Cda.toHtml(oDoc.documentElement);
		assert.ok(sHtml.indexOf("a &lt;script&gt; b") === 0, "text escaped");
		assert.ok(sHtml.indexOf("<p><em><strong>p</strong></em></p>") >= 0, "Bold and Italics");
		assert.ok(sHtml.indexOf("<ol><li>x</li></ol><br/>") >= 0, "ordered list, br");
		assert.ok(sHtml.indexOf("<a>j</a>") >= 0, "no javascript: link");
		assert.ok(sHtml.indexOf("href=\"https://example.org\"") >= 0, "http link");
		assert.ok(sHtml.indexOf("<span>u</span>") >= 0, "unknown element as span");
	});

	QUnit.test("container: level attribute qualified or not, ISO-8859-15 CDA", function (assert) {
		const aHead = new TextEncoder().encode("<?xml version=\"1.0\" encoding=\"ISO-8859-15\"?><ClinicalDocument xmlns=\"urn:hl7-org:v3\"><title>M");
		const aTail = new TextEncoder().encode("ller</title></ClinicalDocument>");
		const aBytes = new Uint8Array(aHead.length + 1 + aTail.length);
		aBytes.set(aHead);
		aBytes[aHead.length] = 0xFC; // ü in ISO-8859-15
		aBytes.set(aTail, aHead.length + 1);
		const sCda = btoa(String.fromCharCode.apply(null, aBytes));
		const mQualified = Cda.unwrap(FhirXml.parse("<c:DischargeLetterContainer xmlns:c=\"http://ws.gematik.de/fa/phr/v1.1\">" +
			"<c:PDF></c:PDF><c:CDA c:level=\"2\">" + sCda + "</c:CDA></c:DischargeLetterContainer>"));
		assert.strictEqual(mQualified.level, "2");
		assert.strictEqual(mQualified.pdf, null, "empty PDF");
		assert.ok(mQualified.cda.indexOf("<title>Müller</title>") > 0, mQualified.cda);
		const mPlain = Cda.unwrap(FhirXml.parse("<DischargeLetterContainer xmlns=\"http://ws.gematik.de/fa/phr/v1.1\">" +
			"<PDF>JVBERg==</PDF><CDA level=\"3\">" + sCda + "</CDA></DischargeLetterContainer>"));
		assert.strictEqual(mPlain.level, "3");
		assert.strictEqual(mPlain.pdf.length, 4);
	});
});
