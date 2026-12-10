sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"medunited/mio/emp/library"
], function (XMLView, nextUIUpdate) {
	"use strict";

	const VIEW = "medunited.mio.emp.view.EmpObjectPage";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/emp/examples/" + sName)).then((r) => r.text());
	}

	/** rendered controls of a type */
	function rendered(oView, sType, fnFilter) {
		return oView.findAggregatedObjects(true, function (c) {
			return c.isA(sType) && !!c.getDomRef() && (!fnFilter || fnFilter(c));
		});
	}

	/** rendered table rows whose element (binding context) has the name, current or historised */
	function rows(oView, sName, bHistorised) {
		return rendered(oView, "sap.m.ColumnListItem", function (c) {
			const oElement = c.getBindingContext("mio") && c.getBindingContext("mio").getObject();
			return oElement && oElement.localName === sName && (oElement.getAttribute("hi") === "true") === bHistorised;
		});
	}

	function titles(oView, sSection) {
		const oSection = oView.findAggregatedObjects(true, (c) => c.isA("sap.uxap.ObjectPageSection") &&
			c.getTitle() === oView.getModel("mioI18n").getResourceBundle().getText(sSection))[0];
		// block headings: titles bound to an MP/S element of a visible block
		return oSection.findAggregatedObjects(true, (c) => c.isA("sap.m.Title") && c.getVisible() && c.getParent().getVisible() &&
			!!c.getBindingContext("mio") && c.getBindingContext("mio").getObject().localName === "S")
			.map((c) => c.getText());
	}

	function texts(oView) {
		return rendered(oView, "sap.m.Text").map((c) => c.getText()).concat(
			rendered(oView, "sap.m.ObjectIdentifier").map((c) => c.getTitle() + "|" + c.getText()));
	}

	function show(oTest, sXml) {
		oTest.oController.setDocument(sXml);
		return nextUIUpdate().then(() => new Promise((resolve) => setTimeout(resolve, 50))).then(nextUIUpdate);
	}

	const hooks = {
		beforeEach: function () {
			return XMLView.create({ viewName: VIEW }).then((oView) => {
				this.oView = oView;
				this.oController = oView.getController();
				oView.placeAt("content");
				return Promise.all([oView.getModel("terminology").dataLoaded(), nextUIUpdate()]);
			});
		},
		afterEach: function () {
			this.oView.destroy();
		}
	};

	QUnit.module("Display", hooks);

	QUnit.test("full example: header facts and visible sections", function (assert) {
		return example("emp-full.xml").then((sXml) => show(this, sXml)).then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/error"), "");
			assert.strictEqual(c.fmtCurrentCount(), "9", "8 current medications + 1 compounding");
			assert.ok(c.fmtHasCurrent(""), "current medication");
			assert.ok(c.fmtHasHistorised(""), "historised medication");
			assert.ok(c.fmtHasAllergies(""), "allergies");
			assert.ok(c.fmtHasParameters(""), "parameters");
			const oModel = this.oView.getModel("mio");
			assert.strictEqual(oModel.getProperty("/P/@egk"), "X110485291", "XMLModel in the AMTS namespace");
			assert.strictEqual(oModel.getProperty("/A/@n"), "Dr. med. Hans Topp-Glücklich");
			const aTexts = texts(this.oView);
			assert.ok(aTexts.indexOf("Erika Musterfrau-Test · 23.11.1987 · X110485291") >= 0, "header subtitle");
			assert.ok(aTexts.indexOf("Penicillin") >= 0, "drug allergy");
			assert.ok(aTexts.indexOf("68,5 kg") >= 0, "weight with decimal comma");
			assert.ok(aTexts.indexOf("LANR 999999900") >= 0, "identifier of the last update");
			assert.ok(aTexts.indexOf("2.6") >= 0, "BMP version");
		});
	});

	QUnit.test("full example: blocks, medication rows and codes", function (assert) {
		return example("emp-full.xml").then((sXml) => show(this, sXml)).then(() => {
			assert.strictEqual(rows(this.oView, "M", false).length, 8, "current medication rows");
			assert.strictEqual(rows(this.oView, "M", true).length, 2, "historised medication rows");
			assert.strictEqual(rows(this.oView, "R", false).length, 1, "compounding row");
			assert.strictEqual(rows(this.oView, "U", false).length, 2, "allergy rows");
			assert.deepEqual(titles(this.oView, "sectionCurrent"),
				["Medikation", "Bedarfsmedikation", "Besondere Anwendung", "Wichtige Angaben"], "current blocks (424 only historised)");
			assert.deepEqual(titles(this.oView, "sectionHistorised"),
				["Medikation", "zeitlich befristet anzuwendende Medikamente"], "historised blocks");
			const aTexts = texts(this.oView);
			["Ramipril", "5 mg", "Tabletten", "Stück", "IE", "Hub", "während der Mahlzeit", "Bluthochdruck",
				"2x täglich dünn auf die betroffenen Stellen auftragen"].forEach(function (s) {
				assert.ok(aTexts.indexOf(s) >= 0, s);
			});
			assert.ok(aTexts.indexOf("1 – 0 – 0 – 0|Dauermedikation") >= 0, "dosage scheme with long-term flag");
			assert.ok(aTexts.indexOf("max. 3|") >= 0, "free text dosage");
			assert.ok(aTexts.indexOf("PZN 06453174|seit 01.04.2025") >= 0, "PZN with leading zero and period");
			assert.ok(aTexts.indexOf("01.04.2025 – 30.06.2026") >= 0, "period of a historised entry");
			assert.ok(aTexts.indexOf("0 – 0 – 1 – 0 Stück") >= 0, "historised dosage with unit");
			const aStrips = rendered(this.oView, "sap.m.MessageStrip", (s) => s.getText() === "Bitte messen Sie Ihren Blutdruck täglich!");
			assert.strictEqual(aStrips.length, 1, "free text line");
		});
	});

	QUnit.test("formatters", function (assert) {
		const c = this.oController;
		assert.strictEqual(c.fmtBirthDate("19871123"), "23.11.1987");
		assert.strictEqual(c.fmtBirthDate("19870000"), "1987", "unknown day and month");
		assert.strictEqual(c.fmtBmpGender("W"), "weiblich");
		assert.strictEqual(c.fmtBmpGender("D"), "divers");
		assert.strictEqual(c.fmtPersonName("Dr.", "von", "Michaela", "Freifrau", "Musterhausen"), "Dr. Michaela Freifrau von Musterhausen");
		assert.strictEqual(c.fmtDateTime("2026-11-02T10:15:00"), "02.11.2026 10:15");
		assert.strictEqual(c.fmtDosage("1", "", "1", "", ""), "1 – 0 – 1 – 0");
		assert.strictEqual(c.fmtDosage("1", "", "", "", "max. 3"), "max. 3", "free text wins");
		assert.strictEqual(c.fmtDosage(null, null, null, null, null), "");
		const mTerminology = this.oView.getModel("terminology").getData();
		assert.strictEqual(c.fmtHeading(null, "424", mTerminology.headings), "zeitlich befristet anzuwendende Medikamente");
		assert.strictEqual(c.fmtHeading("Eigene", null, mTerminology.headings), "Eigene");
		assert.strictEqual(c.fmtHeading(null, null, mTerminology.headings), "Medikation", "first block without heading");
		assert.strictEqual(c.fmtDoseForm("FTA", null, mTerminology.doseForms), "Filmtabletten");
		assert.strictEqual(c.fmtDoseForm(null, "Tabl.", mTerminology.doseForms), "Tabl.");
		assert.strictEqual(c.fmtDoseUnit("p", null, mTerminology.doseUnits), "IE");
		assert.strictEqual(c.fmtDoseUnit(null, "Stück", mTerminology.doseUnits), "Stück");
		assert.strictEqual(c.fmtMedicationName(null, "232207"), "PZN 00232207");
		assert.strictEqual(c.fmtLines("a~b"), "a\nb");
		assert.strictEqual(c.fmtBmpVersion("026"), "2.6");
	});

	QUnit.test("minimal example hides empty sections", function (assert) {
		return example("emp-minimal.xml").then((sXml) => show(this, sXml)).then(() => {
			const c = this.oController;
			assert.strictEqual(c.fmtCurrentCount(), "1");
			assert.ok(c.fmtHasCurrent(""));
			assert.notOk(c.fmtHasHistorised(""), "no historised medication");
			assert.notOk(c.fmtHasAllergies(""), "no allergies");
			assert.notOk(c.fmtHasParameters(""), "no parameters");
			assert.strictEqual(rows(this.oView, "M", false).length, 1);
			const aTexts = texts(this.oView);
			assert.ok(aTexts.indexOf("Tabl.") >= 0, "free text dose form");
			assert.ok(aTexts.indexOf("Stück") >= 0, "free text dose unit");
			assert.deepEqual(titles(this.oView, "sectionCurrent"), ["Medikation"]);
		});
	});

	QUnit.test("pharmacy example: pharmacy identifier, self-medication, pregnancy", function (assert) {
		return example("emp-pharmacy.xml").then((sXml) => show(this, sXml)).then(() => {
			const c = this.oController;
			assert.ok(c.fmtHasParameters(""), "parameters");
			assert.notOk(c.fmtHasAllergies(""));
			assert.deepEqual(titles(this.oView, "sectionCurrent"), ["Medikation", "Selbstmedikation"]);
			const aTexts = texts(this.oView);
			assert.ok(aTexts.indexOf("IDF 3012345") >= 0, "pharmacy IDF");
			assert.ok(aTexts.indexOf("ja") >= 0, "pregnant");
			assert.ok(aTexts.indexOf("15.03.2027") >= 0, "due date");
			assert.ok(aTexts.indexOf("Dr. Erika Musterfrau-Test") >= 0, "patient title");
			assert.ok(aTexts.indexOf("130,8µg/1St") >= 0, "structured strength");
			assert.ok(aTexts.indexOf("Abstand mind. 6 Stunden\nmax. 3 Tage ohne ärztlichen Rat") >= 0, "~ is a line break");
			assert.ok(aTexts.indexOf("Paracetamol-Test 500 mg Tabletten|seit 01.12.2026") >= 0, "trade name");
		});
	});

	QUnit.test("document with namespace prefix", function (assert) {
		const sXml = "<AMTS:MP xmlns:AMTS=\"http://ws.gematik.de/fa/amtss/AMTS_Document/v1.6\" v=\"025\" U=\"67ED02F1641D4D50AD167C28BF98E166\" l=\"de-DE\">" +
			"<AMTS:P g=\"Erika\" f=\"Musterfrau-Test\" egk=\"X110485291\" b=\"19871123\" s=\"W\" sd=\"true\"/>" +
			"<AMTS:A n=\"Praxis\" lanr=\"999999900\" t=\"2026-01-01T00:00:00\"/>" +
			"<AMTS:S><AMTS:M ied=\"2026-01-01\" bmp=\"true\" hi=\"false\" p=\"6453174\" ps=\"1.2.276.0.76.4.6\" m=\"1\"/></AMTS:S></AMTS:MP>";
		return show(this, sXml).then(() => {
			assert.strictEqual(this.oView.getModel("mio").getProperty("/P/@g"), "Erika");
			assert.strictEqual(this.oController.fmtCurrentCount(), "1");
			assert.strictEqual(rows(this.oView, "M", false).length, 1);
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		this.oController.setDocument("<MP");
		const oViewModel = this.oView.getModel("view");
		assert.ok(oViewModel.getProperty("/error"), "error message");
		assert.strictEqual(oViewModel.getProperty("/source"), "<MP");
		assert.notOk(this.oController.fmtHasCurrent(oViewModel.getProperty("/error")));
		assert.notOk(this.oController.fmtHasParameters(oViewModel.getProperty("/error")));
	});

	QUnit.test("no create mode", function (assert) {
		assert.throws(() => this.oController.startCreate({}), /does not support creating/);
	});
});
