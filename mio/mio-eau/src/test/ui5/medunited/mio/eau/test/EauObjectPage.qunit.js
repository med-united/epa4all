sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/eau/MioDescriptor",
	"medunited/mio/eau/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, MioDescriptor) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const VIEW = "medunited.mio.eau.view.EauObjectPage";
	const KBV = "https://fhir.kbv.de/StructureDefinition/";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";
	const VERSICHERTENART = "http://fhir.de/StructureDefinition/gkv/versichertenart";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/eau/" + sName)).then((r) => r.text());
	}

	function wait(iMs) {
		return new Promise((resolve) => setTimeout(resolve, iMs || 50));
	}

	function isoDate(iDaysFromToday) {
		const oDate = new Date();
		oDate.setDate(oDate.getDate() + iDaysFromToday);
		return oDate.getFullYear() + "-" + String(oDate.getMonth() + 1).padStart(2, "0") + "-" + String(oDate.getDate()).padStart(2, "0");
	}

	function context(oSubmitted) {
		return {
			patient: {
				identifier: { kvid10: "X110485291" },
				name: { given: "Erika", family: "Musterfrau-Test" },
				birthDate: "1987-11-23",
				gender: "female",
				address: { line: "Musterweg 7", postalCode: "10117", city: "Berlin" }
			},
			practitioner: {
				identifier: { telematikId: PRACTITIONER_ID },
				name: { prefix: "Dr. med.", given: "Hans", family: "Topp-Glücklich" }
			},
			organization: {
				identifier: { telematikId: ORGANIZATION_ID },
				name: "Praxis QUnit",
				address: { line: "Musterstr. 1", postalCode: "64283", city: "Darmstadt" }
			},
			coverage: {
				type: "GKV",
				payor: { identifier: { iknr: "109500969" }, display: "Test GKV-SV" }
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

	/** rendered controls of the view bound with the property to the path (optionally: binding context matches) */
	function controls(oView, sProperty, sPath, fnContext) {
		return oView.findAggregatedObjects(true, function (c) {
			return c.getBindingPath && c.getBindingPath(sProperty) === sPath && !!c.getDomRef() &&
				(!fnContext || fnContext(c.getBindingContext("mio")));
		});
	}

	function byProfile(oDoc, sProfile) {
		return Array.prototype.filter.call(oDoc.getElementsByTagNameNS(NS, "profile"), (p) => (p.getAttribute("value") || "").indexOf(KBV + sProfile + "|") === 0)
			.map((p) => p.parentNode.parentNode);
	}

	function sectionCodes(oDoc) {
		const oComposition = byProfile(oDoc, "KBV_PR_EAU_Composition")[0];
		return Array.prototype.filter.call(oComposition.children, (e) => e.localName === "section").map((s) => FhirXml.value(s, "code/coding/code"));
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

	/**
	 * Create mode filled in as a user would do it: two diagnoses, AU end date, LANR, BSNR, phone,
	 * Berufsbezeichnung, Versichertenart, one further step.
	 */
	function fillCreate(oTest, oSubmitted) {
		const oView = oTest.oView;
		const oController = oTest.oController;
		return oController.startCreate(context(oSubmitted)).then(() => oController.onAddDiagnosis()).then(nextUIUpdate).then(function () {
			const aIcd = controls(oView, "value", "resource/Condition/code/coding/code/@value");
			aIcd[0].setValue("j06.9");
			aIcd[1].setValue("R50.9");
			controls(oView, "value", "resource/Condition/onsetPeriod/end/@value")[0].setValue(isoDate(4));
			const fnType = (sCode) => (c) => c.getProperty("type/coding/code/@value") === sCode;
			controls(oView, "value", "value/@value", fnType("LANR"))[0].setValue("123456628");
			controls(oView, "value", "value/@value", fnType("BSNR"))[0].setValue("031234567");
			controls(oView, "value", "resource/Organization/telecom/value/@value")[0].setValue("06151 1234567");
			controls(oView, "value", "code/text/@value")[0].setValue("Facharzt für Allgemeinmedizin");
			controls(oView, "selectedKey", "valueCoding/code/@value", (c) => c.getProperty("@url") === VERSICHERTENART)[0].setSelectedKey("1");
			return oController._setFurtherSteps(["wiedereingliederung"]);
		}).then(() => wait(100)).then(nextUIUpdate);
	}

	QUnit.module("Display", hooks);

	MioDescriptor.examples.forEach(function (sExample) {
		QUnit.test("every example renders: " + sExample, function (assert) {
			return example(sExample).then((sXml) => {
				this.oController.setDocument(sXml);
				return nextUIUpdate();
			}).then(() => {
				const oDoc = this.oController.getDocument();
				assert.notOk(this.oView.getModel("view").getProperty("/error"), "no error");
				const iIcd = byProfile(oDoc, "KBV_PR_EAU_Condition_ICD").length;
				assert.ok(iIcd > 0, iIcd + " diagnoses");
				assert.strictEqual(this.oController.fmtDiagnosisCount(), String(iIcd));
				const aRows = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ColumnListItem") && o.getDomRef() &&
					(o.getBindingContext("mio").getProperty("resource/Condition/meta/profile/@value") || "").indexOf(KBV + "KBV_PR_EAU_Condition_ICD") === 0);
				assert.strictEqual(aRows.length, iIcd, "one row per diagnosis");
				const aKvnr = controls(this.oView, "text", "resource/Patient/identifier/value/@value");
				assert.ok(aKvnr.some((c) => c.getText() === "X110485291"), "patient KVNR shown");
				const aEnd = controls(this.oView, "text", "resource/Condition/onsetPeriod/end/@value");
				assert.ok(aEnd.length > 0 && /^\d{2}\.\d{2}\.\d{4}$/.test(aEnd[0].getText()), "AU end: " + (aEnd[0] && aEnd[0].getText()));
				const aAuType = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectStatus") && o.getDomRef() &&
					["Erstbescheinigung", "Folgebescheinigung", "Erst- und Endbescheinigung", "Folge- und Endbescheinigung"].indexOf(o.getText()) >= 0);
				assert.ok(aAuType.length > 0, "AU type with display text in the header");
			});
		});
	});

	QUnit.test("full example: all sections and facts", function (assert) {
		return example("examples/eau-folge-pkv-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(c.fmtDiagnosisCount(), "6");
			assert.ok(c.fmtHasSteps(false, ""), "further steps section visible");
			assert.ok(c.fmtHasDiagnosisText(), "Diagnoseklartext visible");
			assert.notOk(c.fmtIsFirst(), "Folgebescheinigung: no AU since");
			assert.strictEqual(c.fmtVersion("https://fhir.kbv.de/StructureDefinition/KBV_PR_EAU_Bundle|1.2"), "eAU 1.2");
			const aSteps = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectIdentifier") && o.getDomRef() &&
				!!o.getBindingContext("mio") && !!o.getBindingContext("mio").getProperty("resource/ServiceRequest/id/@value"));
			assert.strictEqual(aSteps.length, 3, "three further steps");
			assert.ok(aSteps.every((o) => !/^[a-z_]+$/.test(o.getTitle())), "steps with display text: " + aSteps.map((o) => o.getTitle()).join());
			const aPayor = controls(this.oView, "text", "resource/Coverage/payor/display/@value");
			assert.ok(aPayor.length > 0 && aPayor[0].getText(), "payor shown");
		});
	});

	QUnit.test("minimal example hides empty sections, shows the ASV team number", function (assert) {
		return example("examples/eau-erst-end-asv-minimal.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			assert.notOk(this.oController.fmtHasSteps(false, ""));
			assert.notOk(this.oController.fmtHasDiagnosisText());
			assert.ok(this.oController.fmtIsFirst(), "Erst- und Endbescheinigung");
			assert.ok(controls(this.oView, "text", "resource/PractitionerRole/organization/identifier/value/@value").length === 1, "ASV team number");
		});
	});

	QUnit.test("eAU 1.0.2 (relative references, old identifier systems)", function (assert) {
		return example("examples/eau-v1_0_2-folge-end.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const aAuthor = controls(this.oView, "text", "resource/Composition/author/reference/@value");
			assert.ok(aAuthor.length > 0 && aAuthor[0].getText().indexOf("/") < 0, "author resolved: " + (aAuthor[0] && aAuthor[0].getText()));
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		this.oController.setDocument("<Bundle");
		const oViewModel = this.oView.getModel("view");
		assert.ok(oViewModel.getProperty("/error"), "error message");
		assert.strictEqual(oViewModel.getProperty("/source"), "<Bundle");
		assert.notOk(this.oController.fmtHasSteps(false, oViewModel.getProperty("/error")));
	});

	QUnit.module("Create", hooks);

	QUnit.test("template filled from the context, one diagnosis", function (assert) {
		return this.oController.startCreate(context({})).then(() => {
			const oModel = this.oView.getModel("mio");
			const oDoc = this.oController.getDocument();
			const sPatient = FhirXml.resourcePath(oDoc, "Patient");
			const sPractitioner = FhirXml.resourcePath(oDoc, "Practitioner");
			const sCoverage = FhirXml.resourcePath(oDoc, "Coverage");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), true);
			assert.strictEqual(oModel.getProperty(sPatient + "/identifier/value/@value"), "X110485291");
			assert.strictEqual(oModel.getProperty(sPatient + "/address/city/@value"), "Berlin");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/identifier/0/value/@value"), PRACTITIONER_ID);
			assert.strictEqual(oModel.getProperty(sPractitioner + "/qualification/0/code/coding/code/@value"), "00", "default: Arzt");
			assert.strictEqual(oModel.getProperty(sCoverage + "/type/coding/code/@value"), "GKV");
			assert.strictEqual(oModel.getProperty(sCoverage + "/payor/identifier/value/@value"), "109500969");
			assert.strictEqual(byProfile(oDoc, "KBV_PR_EAU_Condition_ICD").length, 1, "onCreated adds the first diagnosis");
			assert.deepEqual(sectionCodes(oDoc).sort(), ["AU_Condition", "Coverage", "ICD", "ICD_Text"]);
			assert.ok(this.oController.fmtIsFirst(), "ERST: AU since asked");
			assert.ok(controls(this.oView, "value", "resource/Condition/onsetPeriod/start/@value").length === 1, "AU since field shown");
		});
	});

	QUnit.test("add and delete diagnoses with their sections, at most six", function (assert) {
		const c = this.oController;
		return c.startCreate(context({})).then(() => c.onAddDiagnosis()).then(() => {
			const oDoc = c.getDocument();
			const aIcd = byProfile(oDoc, "KBV_PR_EAU_Condition_ICD");
			assert.strictEqual(aIcd.length, 2);
			const sFullUrl = FhirXml.value(aIcd[0].parentNode.parentNode, "fullUrl");
			const oModel = this.oView.getModel("mio");
			const sEntry = "/entry/" + Array.prototype.filter.call(oDoc.documentElement.children, (e) => e.localName === "entry")
				.findIndex((e) => FhirXml.value(e, "fullUrl") === sFullUrl);
			c.onDeleteDiagnosis({ getSource: () => ({ getBindingContext: () => oModel.createBindingContext(sEntry) }) });
			assert.strictEqual(byProfile(oDoc, "KBV_PR_EAU_Condition_ICD").length, 1);
			assert.strictEqual(FhirXml.resolve(oDoc, sFullUrl), undefined);
			assert.strictEqual(sectionCodes(oDoc).filter((s) => s === "ICD").length, 1, "section removed");
			return [1, 2, 3, 4, 5, 6].reduce((p) => p.then(() => c.onAddDiagnosis()), Promise.resolve());
		}).then(() => {
			assert.strictEqual(byProfile(c.getDocument(), "KBV_PR_EAU_Condition_ICD").length, 6, "max. 6 diagnoses");
		});
	});

	QUnit.test("Folgebescheinigung hides AU since, further steps add ServiceRequests", function (assert) {
		const c = this.oController;
		return c.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oSelect = controls(this.oView, "selectedKey", "code/@value")[0];
			oSelect.setSelectedKey("FOLGE");
			oSelect.fireChange({ selectedItem: oSelect.getSelectedItem() });
			return c._setFurtherSteps(["reha", "sonstige"]);
		}).then(nextUIUpdate).then(() => {
			const oDoc = c.getDocument();
			assert.notOk(c.fmtIsFirst());
			assert.strictEqual(controls(this.oView, "value", "resource/Condition/onsetPeriod/start/@value").length, 0, "AU since hidden");
			assert.deepEqual(c.fmtStepKeys(), ["reha", "sonstige"]);
			assert.strictEqual(sectionCodes(oDoc).filter((s) => s === "AU_weiter").length, 2);
			const oStep = byProfile(oDoc, "KBV_PR_EAU_ServiceRequest_steps")[0];
			assert.strictEqual(FhirXml.value(oStep, "reasonReference/reference"),
				FhirXml.value(byProfile(oDoc, "KBV_PR_EAU_Condition_AU")[0].parentNode.parentNode, "fullUrl"));
			return c._setFurtherSteps(["reha"]);
		}).then(() => {
			assert.deepEqual(c.fmtStepKeys(), ["reha"]);
			assert.strictEqual(sectionCodes(c.getDocument()).filter((s) => s === "AU_weiter").length, 1, "sections follow the selection");
		});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			const oEnd = controls(this.oView, "value", "resource/Condition/onsetPeriod/end/@value")[0];
			assert.strictEqual(oEnd.getValueState(), "Error", "empty AU end marked");
			const oGiven = controls(this.oView, "value", "resource/Patient/name/given/@value")[0];
			assert.strictEqual(oGiven.getValueState(), "None", "prefilled patient name ok");
		});
	});

	QUnit.test("checks of beforeSave: ICD code, LANR, PKV-only step", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			controls(this.oView, "value", "resource/Condition/code/coding/code/@value")[0].setValue("Grippe");
			this.oController.onMioSave();
			return wait(50);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(String(this.oMessageBox.lastCall.args[0]).toUpperCase().indexOf("GRIPPE") >= 0, "ICD message: " + this.oMessageBox.lastCall.args[0]);
			controls(this.oView, "value", "resource/Condition/code/coding/code/@value")[0].setValue("J06.9");
			return this.oController._setFurtherSteps(["stationaere_heilbehandlung"]);
		}).then(() => {
			this.oController.onMioSave();
			return wait(50);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "stationary treatment only with PKV");
			assert.ok(String(this.oMessageBox.lastCall.args[0]).indexOf("PKV") >= 0, "PKV message");
		});
	});

	QUnit.test("upload: pruned eAU 1.2 with split address lines, additional data stored per card", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			controls(this.oView, "value", "resource/Patient/name/family/@value")[0].setValue("Musterfrau-Test");
			this.oController.onMioSave();
			return wait(150);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			assert.ok(oSubmitted.xml, "submitted");
			window.mioCreatedXml = oSubmitted.xml;
			assert.ok(oSubmitted.xml.indexOf("value=\"\"") < 0, "no empty values");
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.ok(MioDescriptor.matches(oDoc), "descriptor recognises the created document");
			const oPatient = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Patient"));
			assert.strictEqual(FhirXml.child(oPatient, "gender"), undefined, "no gender (KBV_PR_FOR_Patient)");
			const aParts = Array.prototype.filter.call(FhirXml.child(FhirXml.child(oPatient, "address"), "line").children, (e) => e.localName === "extension")
				.map((e) => FhirXml.value(e, "valueString"));
			assert.deepEqual(aParts.sort(), ["7", "Musterweg"], "street name and house number");
			const aIcd = byProfile(oDoc, "KBV_PR_EAU_Condition_ICD");
			assert.deepEqual(aIcd.map((r) => FhirXml.value(r, "code/coding/code")), ["J06.9", "R50.9"], "codes upper case");
			assert.strictEqual(FhirXml.value(aIcd[0], "verificationStatus/coding/code"), "confirmed");
			assert.strictEqual(byProfile(oDoc, "KBV_PR_EAU_Condition_Text").length, 0, "empty Diagnoseklartext removed");
			assert.deepEqual(sectionCodes(oDoc).sort(), ["AU_Condition", "AU_weiter", "Coverage", "ICD", "ICD"]);
			const oAu = byProfile(oDoc, "KBV_PR_EAU_Condition_AU")[0];
			assert.strictEqual(FhirXml.value(oAu, "onsetPeriod/start"), isoDate(0), "AU since today");
			assert.strictEqual(FhirXml.value(oAu, "onsetPeriod/end"), isoDate(4));
			const oPractitioner = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Practitioner"));
			assert.strictEqual(Array.prototype.filter.call(oPractitioner.children, (e) => e.localName === "identifier").length, 2, "Telematik-ID and LANR");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false, "shows the uploaded document");
			const mPractitioner = JSON.parse(window.localStorage.getItem("medunited.mio.Practitioner." + PRACTITIONER_ID));
			assert.strictEqual(mPractitioner["identifier/1/value/@value"], "123456628", "LANR stored for the eHBA");
			assert.strictEqual(mPractitioner["qualification/1/code/text/@value"], "Facharzt für Allgemeinmedizin");
			const mOrganization = JSON.parse(window.localStorage.getItem("medunited.mio.Organization." + ORGANIZATION_ID));
			assert.strictEqual(mOrganization["identifier/1/value/@value"], "031234567", "BSNR stored for the SMC-B");
			assert.strictEqual(mOrganization["telecom/value/@value"], "06151 1234567");
			assert.notOk(Object.keys(window.localStorage).some((k) => k.indexOf("medunited.mio.Patient") === 0), "no patient data stored");
		});
	});

	QUnit.test("stored additional data prefill empty fields, card data wins", function (assert) {
		window.localStorage.setItem("medunited.mio.Practitioner." + PRACTITIONER_ID, JSON.stringify({
			"identifier/1/value/@value": "123456628",
			"qualification/0/code/coding/code/@value": "03"
		}));
		window.localStorage.setItem("medunited.mio.Organization." + ORGANIZATION_ID, JSON.stringify({
			"identifier/1/value/@value": "031234567",
			"address/city/@value": "Gespeichert"
		}));
		return this.oController.startCreate(context({})).then(() => {
			const oModel = this.oView.getModel("mio");
			const oDoc = this.oController.getDocument();
			const sPractitioner = FhirXml.resourcePath(oDoc, "Practitioner");
			const sOrganization = FhirXml.resourcePath(oDoc, "Organization");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/identifier/1/value/@value"), "123456628");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/qualification/0/code/coding/code/@value"), "03", "stored type wins over the default");
			assert.strictEqual(oModel.getProperty(sOrganization + "/identifier/1/value/@value"), "031234567");
			assert.strictEqual(oModel.getProperty(sOrganization + "/address/city/@value"), "Darmstadt", "value from the card is kept");
		});
	});

	QUnit.test("cancel calls the host", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(() => {
			this.oController.onMioCancel();
			assert.ok(oSubmitted.cancelled);
		});
	});
});
