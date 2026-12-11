sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/laborbefund/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const VIEW = "medunited.mio.laborbefund.view.LaborbefundObjectPage";
	const LAB = "https://gematik.de/fhir/mio-lab/StructureDefinition/";
	const GLUCOSE = "14749-6|mmol/L";
	const HBA1C = "4548-4|mmol/mol{hb}";
	const NITRITE = "50558-6|";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/laborbefund/examples/" + sName)).then((r) => r.text());
	}

	function wait(iMs) {
		return new Promise((resolve) => setTimeout(resolve, iMs || 50));
	}

	function context(oSubmitted) {
		return {
			patient: {
				identifier: { kvid10: "X110485291" },
				name: { given: "Erika", family: "Musterfrau-Test" },
				birthDate: "1987-11-23",
				gender: "female"
			},
			practitioner: {
				identifier: { telematikId: PRACTITIONER_ID },
				name: { prefix: "Dr. med.", given: "Hans", family: "Topp-Glücklich" }
			},
			organization: {
				identifier: { telematikId: ORGANIZATION_ID },
				name: "Praxis QUnit",
				address: { line: "Musterstr. 1", city: "Darmstadt" }
			},
			submit: function (sXml) {
				oSubmitted.xml = sXml;
				return Promise.resolve();
			},
			cancel: function () {
				oSubmitted.cancelled = true;
			}
		};
	}

	/** rendered controls of the view bound with the property to the path */
	function controls(oView, sProperty, sPath) {
		return oView.findAggregatedObjects(true, function (c) {
			return c.getBindingPath && c.getBindingPath(sProperty) === sPath && !!c.getDomRef();
		});
	}

	/** rendered inputs of the alternative result (sPart: value, low, high) */
	function alternativeInputs(oView, sPart) {
		return oView.findAggregatedObjects(true, (c) => c.isA("sap.m.Input") && c.data("alternative") === sPart && !!c.getDomRef());
	}

	function analysisComboBoxes(oView) {
		return controls(oView, "selectedKey", "resource/Observation/code/coding/code/@value").filter((c) => c.isA("sap.m.ComboBox"));
	}

	/** fullUrl of the result with the LOINC code */
	function result(oDoc, sCode) {
		const oEntry = Array.prototype.find.call(oDoc.documentElement.children, (e) => {
			const oObservation = e.getElementsByTagNameNS(NS, "Observation")[0];
			return oObservation && FhirXml.value(oObservation, "code/coding/code") === sCode;
		});
		return oEntry ? FhirXml.value(oEntry, "fullUrl") : "";
	}

	function resources(oDoc, sType, sProfile) {
		return Array.prototype.filter.call(oDoc.getElementsByTagNameNS(NS, sType), (r) =>
			r.parentNode.localName === "resource" && (!sProfile || FhirXml.value(r, "meta/profile") === LAB + sProfile));
	}

	function clearStorage() {
		["Practitioner." + PRACTITIONER_ID, "Organization." + ORGANIZATION_ID].forEach(function (s) {
			window.localStorage.removeItem("medunited.mio." + s);
		});
	}

	const hooks = {
		beforeEach: function () {
			clearStorage();
			this.oMessageBox = sinon.stub(MessageBox, "error");
			this.oToast = sinon.stub(MessageToast, "show");
			return XMLView.create({ viewName: VIEW }).then((oView) => {
				this.oView = oView;
				this.oController = oView.getController();
				oView.placeAt("content");
				return Promise.all([oView.getModel("terminology").dataLoaded(), nextUIUpdate()]);
			});
		},
		afterEach: function () {
			this.oMessageBox.restore();
			this.oToast.restore();
			this.oView.destroy();
			clearStorage();
		}
	};

	/** chooses the analysis in the row (index of the analysis ComboBox) as a user would do it */
	function chooseAnalysis(oView, iRow, sKey) {
		const oComboBox = analysisComboBoxes(oView)[iRow];
		oComboBox.setSelectedKey(sKey);
		oComboBox.fireSelectionChange({ selectedItem: oComboBox.getSelectedItem() });
		return wait(150).then(nextUIUpdate);
	}

	function setValue(oControl, sValue) {
		oControl.setValue(sValue);
		oControl.fireChange({ value: sValue });
	}

	/** create mode: glucose 6,4 (range 3,9 – 5,6, alternative 115 mg/dL 70 – 100) and HbA1c 48 */
	function fillCreate(oTest, oSubmitted) {
		const oView = oTest.oView;
		return oTest.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(function () {
			return chooseAnalysis(oView, 0, GLUCOSE);
		}).then(function () {
			setValue(controls(oView, "value", "resource/Observation/valueQuantity/value/@value")[0], "6,4");
			setValue(controls(oView, "value", "resource/Observation/referenceRange/low/value/@value")[0], "3,9");
			setValue(controls(oView, "value", "resource/Observation/referenceRange/high/value/@value")[0], "5.6");
			setValue(alternativeInputs(oView, "value")[0], "115");
			setValue(alternativeInputs(oView, "low")[0], "70");
			setValue(alternativeInputs(oView, "high")[0], "100");
			return oTest.oController.onAddResult();
		}).then(nextUIUpdate).then(function () {
			return chooseAnalysis(oView, 1, HBA1C);
		}).then(function () {
			setValue(controls(oView, "value", "resource/Observation/valueQuantity/value/@value")[1], "48");
			controls(oView, "value", "resource/Organization/address/postalCode/@value")[0].setValue("64283");
			controls(oView, "value", "resource/DiagnosticReport/conclusion/@value")[0].setValue("Nüchternglucose leicht erhöht (Kontrolle).");
			return nextUIUpdate();
		});
	}

	QUnit.module("Display", hooks);

	QUnit.test("full example (IG example ex1-1): groups, results, sections", function (assert) {
		return example("laborbefund-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false);
			assert.strictEqual(c.fmtResultCount(), "28");
			assert.ok(Number(c.fmtAbnormalCount()) > 0, "abnormal results counted");
			assert.ok(c.fmtHasConclusion(false, ""), "conclusion section");
			assert.ok(c.fmtHasSpecimen(false, ""), "specimen section");
			assert.ok(c.fmtHasOrder(false, ""), "order section");
			assert.ok(c.fmtHasCondition(), "diagnoses of the order");
			assert.ok(c.fmtHasPdf(false, ""), "PDF section");
			assert.strictEqual(c.fmtStatus("final"), "Endgültig");
			const aTables = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Table") && o.getDomRef() &&
				o.getBindingInfo("items") && o.getBindingInfo("items").path === "resource/Observation/hasMember");
			assert.strictEqual(aTables.length, 4, "one table per group");
			const iRows = aTables.reduce((i, t) => i + t.getItems().length, 0);
			assert.strictEqual(iRows, 28, "28 result rows");
			assert.ok(aTables.every((t) => !!t.getHeaderToolbar().getContent()[0].getText()), "group titles");
		});
	});

	QUnit.test("minimal example: values, units, alternative unit, interpretation", function (assert) {
		return example("laborbefund-minimal.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			const c = this.oController;
			const oDoc = c.getDocument();
			const sGlucose = result(oDoc, "14749-6");
			assert.strictEqual(c.fmtResultCount(), "2");
			assert.strictEqual(c.fmtAbnormalCount(), "1");
			assert.strictEqual(c.fmtResultName(sGlucose), "Glucose (nüchtern)");
			assert.strictEqual(c.fmtResultCode(sGlucose), "LOINC 14749-6");
			assert.strictEqual(c.fmtResultDisplay(sGlucose), "Glucose [Mol/Volumen] in Serum oder Plasma");
			assert.strictEqual(c.fmtResultValue(sGlucose), "6,4");
			assert.strictEqual(c.fmtResultUnit(sGlucose), "mmol/L");
			assert.strictEqual(c.fmtResultRange(sGlucose), "3,9 – 5,6");
			assert.strictEqual(c.fmtResultInterpretation(sGlucose), "Erhöht");
			assert.strictEqual(c.fmtResultState(sGlucose), "Warning");
			assert.strictEqual(c.fmtResultAlternative(sGlucose), "115 mg/dL (70 – 100)");
			assert.strictEqual(c.fmtResultState(result(oDoc, "4548-4")), "None", "normal");
			assert.strictEqual(c.fmtResultAlternative(result(oDoc, "4548-4")), "", "no alternative unit");
		});
	});

	QUnit.test("urine example: preliminary, qualitative, comparator, upper limit only", function (assert) {
		return example("laborbefund-urine.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			const c = this.oController;
			const oDoc = c.getDocument();
			assert.strictEqual(c.fmtStatus(FhirXml.value(resources(oDoc, "DiagnosticReport")[0], "status")), "Vorläufig");
			assert.strictEqual(c.fmtStatusState("preliminary"), "Warning");
			assert.strictEqual(c.fmtResultValue(result(oDoc, "60026-2")), "Positiv");
			assert.strictEqual(c.fmtResultRange(result(oDoc, "60026-2")), "negativ");
			assert.strictEqual(c.fmtResultValue(result(oDoc, "59156-0")), "< 2,8");
			assert.strictEqual(c.fmtResultStatus(result(oDoc, "59156-0")), "Vorläufig");
			assert.strictEqual(c.fmtResultRange(result(oDoc, "58805-3")), "≤ 25");
			assert.strictEqual(c.fmtResultNote(result(oDoc, "58805-3")), "Teststreifen; Sediment folgt.");
			assert.notOk(c.fmtHasConclusion(false, ""), "no conclusion: section hidden");
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		this.oController.setDocument("<Bundle");
		const oViewModel = this.oView.getModel("view");
		assert.ok(oViewModel.getProperty("/error"), "error message");
		assert.strictEqual(oViewModel.getProperty("/source"), "<Bundle");
		assert.notOk(this.oController.fmtHasSpecimen(false, oViewModel.getProperty("/error")));
		assert.notOk(this.oController.fmtHasPdf(false, oViewModel.getProperty("/error")));
	});

	QUnit.module("Create", hooks);

	QUnit.test("template filled from the context, one empty result row", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oDoc = this.oController.getDocument();
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), true);
			assert.strictEqual(FhirXml.value(resources(oDoc, "Patient")[0], "identifier/value"), "X110485291");
			assert.strictEqual(FhirXml.value(resources(oDoc, "Practitioner")[0], "identifier/value"), PRACTITIONER_ID);
			assert.strictEqual(FhirXml.value(resources(oDoc, "Organization")[0], "identifier/value"), ORGANIZATION_ID);
			assert.ok(/^\d{8}-\d{4}$/.test(FhirXml.value(resources(oDoc, "ServiceRequest")[0], "identifier/value")), "order number");
			assert.strictEqual(resources(oDoc, "Observation", "mio-lab-observation-laboratory-study").length, 1, "one result row");
			assert.strictEqual(analysisComboBoxes(this.oView).length, 1, "analysis ComboBox rendered");
			assert.strictEqual(this.oView.getModel("terminology").getProperty("/analyses").length, 124, "catalog");
		});
	});

	QUnit.test("choosing an analysis creates group and specimen and sets codes and units", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => chooseAnalysis(this.oView, 0, GLUCOSE)).then(() => {
			const oDoc = this.oController.getDocument();
			const oObservation = resources(oDoc, "Observation", "mio-lab-observation-laboratory-study")[0];
			assert.strictEqual(FhirXml.value(oObservation, "code/coding/code"), "14749-6");
			assert.strictEqual(FhirXml.value(oObservation, "valueQuantity/code"), "mmol/L");
			const aGroups = resources(oDoc, "Observation", "mio-lab-observation-laboratory-study-group");
			assert.strictEqual(aGroups.length, 1, "group created");
			assert.strictEqual(aGroups[0].getElementsByTagNameNS(NS, "hasMember").length, 1);
			const aSpecimens = resources(oDoc, "Specimen");
			assert.strictEqual(aSpecimens.length, 1, "specimen created");
			assert.strictEqual(FhirXml.value(aSpecimens[0], "type/coding/code"), "122590004", "serum");
			assert.strictEqual(this.oController.fmtAnalysisKey("14749-6", "mmol/L"), GLUCOSE);
			assert.ok(this.oController.fmtHasAlternative("14749-6"), "alternative unit offered");
			assert.strictEqual(this.oController.fmtAlternativeUnit("14749-6"), "mg/dL");
			// a qualitative analysis in the same row: no unit, other group and specimen, old ones removed
			return chooseAnalysis(this.oView, 0, NITRITE).then(() => {
				assert.strictEqual(FhirXml.value(oObservation, "valueQuantity/code"), "", "no unit");
				assert.ok(this.oController.fmtQualitative("50558-6"));
				assert.strictEqual(resources(oDoc, "Observation", "mio-lab-observation-laboratory-study-group").length, 1, "one group");
				assert.strictEqual(FhirXml.value(resources(oDoc, "Specimen")[0], "type/coding/code"), "122575003", "urine");
			});
		});
	});

	QUnit.test("interpretation follows value and reference range", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			const oDoc = this.oController.getDocument();
			const oGlucose = FhirXml.resolve(oDoc, result(oDoc, "14749-6"));
			assert.strictEqual(FhirXml.value(oGlucose, "valueQuantity/value"), "6.4", "decimal comma → point");
			assert.strictEqual(FhirXml.value(oGlucose, "interpretation/coding/code"), "H");
			const oInput = controls(this.oView, "value", "resource/Observation/valueQuantity/value/@value")[0];
			setValue(oInput, "4.2");
			assert.strictEqual(FhirXml.value(oGlucose, "interpretation/coding/code"), "N");
			setValue(oInput, "3");
			assert.strictEqual(FhirXml.value(oGlucose, "interpretation/coding/code"), "L");
		});
	});

	QUnit.test("save: sorted groups, references, provenance, narrative and PDF", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.ok(this.oMessageBox.notCalled, "no validation error: " + (this.oMessageBox.firstCall && this.oMessageBox.firstCall.args[0]));
			assert.ok(oSubmitted.xml, "submitted");
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.notOk(/value=""/.test(oSubmitted.xml), "no empty values");
			const oReport = resources(oDoc, "DiagnosticReport")[0];
			const aResults = Array.prototype.filter.call(oReport.children, (e) => e.localName === "result");
			assert.strictEqual(aResults.length, 1, "one group (Diabetesdiagnostik)");
			const oGroup = FhirXml.resolve(oDoc, FhirXml.value(aResults[0], "reference"));
			const aMembers = Array.prototype.filter.call(oGroup.children, (e) => e.localName === "hasMember");
			assert.deepEqual(aMembers.map((m) => FhirXml.value(FhirXml.resolve(oDoc, FhirXml.value(m, "reference")), "code/coding/code")),
				["14749-6", "4548-4"], "catalog order");
			assert.deepEqual(aMembers.map((m) => FhirXml.value(m, "extension/valuePositiveInt")), ["1", "2"], "sorting numbers");
			assert.strictEqual(Array.prototype.filter.call(oReport.children, (e) => e.localName === "specimen").length, 2, "serum and EDTA blood");
			assert.strictEqual(oReport.lastElementChild.localName, "presentedForm", "FHIR element order");
			assert.strictEqual(window.atob(FhirXml.value(oReport, "presentedForm/data")).substring(0, 5), "%PDF-", "PDF");
			assert.ok(window.atob(FhirXml.value(oReport, "presentedForm/data")).indexOf("Glucose") > 0, "PDF lists the results");
			assert.strictEqual(FhirXml.value(oReport, "conclusion"), "Nüchternglucose leicht erhöht (Kontrolle).");
			const oProvenance = resources(oDoc, "Provenance")[0];
			assert.strictEqual(oProvenance.getElementsByTagNameNS(NS, "target").length, 2, "Provenance.target = results");
			const oGlucose = FhirXml.resolve(oDoc, result(oDoc, "14749-6"));
			assert.strictEqual(FhirXml.value(oGlucose, "effectiveDateTime"),
				FhirXml.value(FhirXml.resolve(oDoc, FhirXml.value(oGlucose, "specimen/reference")), "collection/collectedDateTime"),
				"effectiveDateTime = collection time");
			const oHba1c = FhirXml.resolve(oDoc, result(oDoc, "4548-4"));
			assert.notOk(oHba1c.getElementsByTagNameNS(NS, "referenceRange").length, "empty reference range removed");
			assert.strictEqual(Array.prototype.filter.call(oHba1c.children, (e) => e.localName === "extension").length, 1,
				"alternative result without value removed");
			assert.ok(oGlucose.getElementsByTagNameNS(NS, "extension").length > 3, "alternative result kept");
			const oDiv = oDoc.getElementsByTagNameNS("http://www.w3.org/1999/xhtml", "div")[0];
			assert.ok(oDiv.textContent.indexOf("Erika Musterfrau-Test") > 0, "narrative");
			assert.strictEqual(FhirXml.value(resources(oDoc, "Patient")[0], "name/text"), "Erika Musterfrau-Test");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false, "display mode after upload");
			assert.strictEqual(this.oView.getModel("view").getProperty("/error"), "", "uploaded document is displayed");
			assert.strictEqual(this.oController.fmtResultAlternative(result(this.oController.getDocument(), "14749-6")), "115 mg/dL (70 – 100)",
				"alternative result entered in the create mode");
		});
	});

	QUnit.test("save without analysis or with an inverted range is refused", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			controls(this.oView, "value", "resource/Organization/address/postalCode/@value")[0].setValue("64283");
			this.oController.onMioSave();
			assert.ok(this.oMessageBox.calledOnce, "required analysis missing");
			assert.notOk(oSubmitted.xml);
			return chooseAnalysis(this.oView, 0, GLUCOSE);
		}).then(() => {
			setValue(controls(this.oView, "value", "resource/Observation/valueQuantity/value/@value")[0], "5");
			setValue(controls(this.oView, "value", "resource/Observation/referenceRange/low/value/@value")[0], "9");
			setValue(controls(this.oView, "value", "resource/Observation/referenceRange/high/value/@value")[0], "3");
			this.oController.onMioSave();
			assert.ok(this.oMessageBox.calledTwice, "range refused");
			assert.ok(this.oMessageBox.secondCall.args[0].indexOf("Referenzbereich") === 0, this.oMessageBox.secondCall.args[0]);
			assert.notOk(oSubmitted.xml);
		});
	});

	QUnit.test("deleting a result removes its group and specimen", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => chooseAnalysis(this.oView, 0, GLUCOSE)).then(() => {
			const oButton = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Button") && o.getIcon() === "sap-icon://delete" &&
				!!o.getDomRef())[0];
			oButton.firePress();
			return nextUIUpdate();
		}).then(() => {
			const oDoc = this.oController.getDocument();
			assert.strictEqual(resources(oDoc, "Observation").length, 0, "result and group removed");
			assert.strictEqual(resources(oDoc, "Specimen").length, 0, "specimen removed");
		});
	});
});
