sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/vaccination/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const VIEW = "medunited.mio.vaccination.view.VaccinationObjectPage";
	const COVID = "1119349007";
	const QUALIFICATION = "https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_BAR2_WBO|010";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/vaccination/examples/" + sName)).then((r) => r.text());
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

	function immunizations(oDoc) {
		return Array.prototype.slice.call(oDoc.getElementsByTagNameNS(NS, "Immunization"));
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

	/** create mode with one immunization filled in, as a user would do it */
	function fillCreate(oTest, oSubmitted) {
		const oView = oTest.oView;
		return oTest.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(function () {
			const oComboBox = controls(oView, "selectedKey", "resource/Immunization/vaccineCode/coding/code/@value")[0];
			oComboBox.setSelectedKey(COVID);
			oComboBox.fireChange({ value: oComboBox.getValue() });
			controls(oView, "value", "resource/Immunization/lotNumber/@value")[0].setValue("FK1234");
			controls(oView, "value", "resource/Immunization/manufacturer/display/@value")[0].setValue("BioNTech Manufacturing GmbH");
			controls(oView, "value", "resource/Organization/address/postalCode/@value")[0].setValue("64283");
			const oQualification = oView.findAggregatedObjects(true, function (c) {
				return c.isA("sap.m.ComboBox") && c.getDomRef() && c.getItems().some((i) => i.getKey() === QUALIFICATION);
			})[0];
			oQualification.setSelectedKey(QUALIFICATION);
			oQualification.fireSelectionChange({ selectedItem: oQualification.getSelectedItem() });
			return wait(100).then(nextUIUpdate);
		});
	}

	QUnit.module("Display", hooks);

	QUnit.test("full example: header facts and sections", function (assert) {
		return example("vaccination-prime-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false);
			assert.strictEqual(c.fmtImmunizationCount(), "3");
			assert.strictEqual(c.fmtLastOccurrence(), "27.03.2017");
			assert.ok(c.fmtHasObservation(false, ""), "immune status section visible");
			assert.ok(c.fmtHasCondition(false, ""), "conditions section visible");
			assert.strictEqual(c.fmtReference("urn:uuid:a24c9cd2-c55e-4859-8d41-db419fc9f6b1"),
				"Dr. med. Hans Topp-Glücklich, Praxis Dr. med. Hans Topp-Glücklich", "PractitionerRole → person, organization");
			assert.deepEqual(c.fmtTargetDiseaseKeys("urn:uuid:ff258b30-915f-8905-b356-7b30e7a9393a"), ["14189004", "36989005", "36653000"]);
			const aRows = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ColumnListItem") && o.getDomRef() &&
				!!o.getBindingContext("mio").getProperty("resource/Immunization/id/@value"));
			assert.strictEqual(aRows.length, 3, "three rows in the immunization table");
		});
	});

	QUnit.test("minimal example hides empty sections", function (assert) {
		return example("vaccination-prime-minimal.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			assert.strictEqual(this.oController.fmtImmunizationCount(), "2");
			assert.notOk(this.oController.fmtHasObservation(false, ""));
			assert.notOk(this.oController.fmtHasCondition(false, ""));
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		this.oController.setDocument("<Bundle");
		const oViewModel = this.oView.getModel("view");
		assert.ok(oViewModel.getProperty("/error"), "error message");
		assert.strictEqual(oViewModel.getProperty("/source"), "<Bundle");
		assert.notOk(this.oController.fmtHasObservation(false, oViewModel.getProperty("/error")));
	});

	QUnit.module("Create", hooks);

	QUnit.test("template filled from the context, one immunization", function (assert) {
		return this.oController.startCreate(context({})).then(() => {
			const oModel = this.oView.getModel("mio");
			const oDoc = this.oController.getDocument();
			const sPatient = FhirXml.resourcePath(oDoc, "Patient");
			const sPractitioner = FhirXml.resourcePath(oDoc, "Practitioner");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), true);
			assert.strictEqual(oModel.getProperty(sPatient + "/identifier/value/@value"), "X110485291");
			assert.strictEqual(oModel.getProperty(sPatient + "/name/family/@value"), "Musterfrau-Test");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/identifier/system/@value"), "https://gematik.de/fhir/sid/telematik-id");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/identifier/value/@value"), PRACTITIONER_ID);
			assert.strictEqual(oModel.getProperty(FhirXml.resourcePath(oDoc, "Organization") + "/name/@value"), "Praxis QUnit");
			const aImmunizations = immunizations(oDoc);
			assert.strictEqual(aImmunizations.length, 1, "onCreated adds the first immunization");
			assert.strictEqual(FhirXml.value(aImmunizations[0], "occurrenceDateTime"), FhirXml.dateTime().substring(0, 10), "today");
			assert.strictEqual(FhirXml.value(aImmunizations[0], "patient/reference"), FhirXml.fullUrl(oDoc, "Patient"));
			assert.strictEqual(oDoc.getElementsByTagNameNS(NS, "section")[0].getElementsByTagNameNS(NS, "reference").length, 1,
				"Composition section references the immunization");
		});
	});

	QUnit.test("choosing a vaccine sets SNOMED, ATC, text and the target diseases", function (assert) {
		return fillCreate(this, {}).then(() => {
			const oImmunization = immunizations(this.oController.getDocument())[0];
			const aCodings = Array.prototype.filter.call(FhirXml.child(oImmunization, "vaccineCode").children, (e) => e.localName === "coding");
			assert.strictEqual(FhirXml.value(aCodings[0], "system"), "http://snomed.info/sct");
			assert.strictEqual(FhirXml.value(aCodings[0], "code"), COVID);
			assert.strictEqual(FhirXml.value(aCodings[1], "system"), "http://fhir.de/CodeSystem/dimdi/atc");
			assert.strictEqual(FhirXml.value(aCodings[1], "code"), "J07BX03");
			assert.ok(FhirXml.value(oImmunization, "vaccineCode/text"), "text: " + FhirXml.value(oImmunization, "vaccineCode/text"));
			assert.deepEqual(this.oController.fmtTargetDiseaseKeys(FhirXml.fullUrl(this.oController.getDocument(), "Immunization")), ["840539006"]);
		});
	});

	QUnit.test("add and delete immunizations", function (assert) {
		return this.oController.startCreate(context({})).then(() => this.oController.onAddImmunization()).then(() => {
			const oDoc = this.oController.getDocument();
			assert.strictEqual(immunizations(oDoc).length, 2);
			const sFullUrl = FhirXml.value(immunizations(oDoc)[0].parentNode.parentNode, "fullUrl");
			const oModel = this.oView.getModel("mio");
			const sEntry = "/entry/" + Array.prototype.filter.call(oDoc.documentElement.children, (e) => e.localName === "entry")
				.findIndex((e) => FhirXml.value(e, "fullUrl") === sFullUrl);
			this.oController.onDeleteImmunization({ getSource: () => ({ getBindingContext: () => oModel.createBindingContext(sEntry) }) });
			assert.strictEqual(immunizations(oDoc).length, 1);
			assert.strictEqual(FhirXml.resolve(oDoc, sFullUrl), undefined);
			assert.strictEqual(oDoc.getElementsByTagNameNS(NS, "section")[0].getElementsByTagNameNS(NS, "reference").length, 1);
		});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			const oLot = controls(this.oView, "value", "resource/Immunization/lotNumber/@value")[0];
			assert.strictEqual(oLot.getValueState(), "Error", "empty lot number marked");
			const oGiven = controls(this.oView, "value", "resource/Patient/name/given/@value")[0];
			assert.strictEqual(oGiven.getValueState(), "None", "prefilled patient name ok");
		});
	});

	QUnit.test("upload: pruned FHIR XML with edited context data, additional data stored per card", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			controls(this.oView, "value", "resource/Patient/name/family/@value")[0].setValue("Musterfrau-Geändert");
			controls(this.oView, "value", "resource/Practitioner/name/prefix/@value")[0].setValue("");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			assert.ok(oSubmitted.xml, "submitted");
			assert.ok(oSubmitted.xml.indexOf("value=\"\"") < 0, "no empty values");
			const oDoc = FhirXml.parse(oSubmitted.xml);
			const oPatient = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Patient"));
			assert.strictEqual(FhirXml.value(oPatient, "name/family"), "Musterfrau-Geändert");
			assert.strictEqual(FhirXml.value(oPatient, "name/family/extension/valueString"), "Musterfrau-Geändert", "own-name follows");
			const oPractitioner = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Practitioner"));
			assert.strictEqual(FhirXml.child(FhirXml.child(oPractitioner, "name"), "prefix"), undefined, "removed title");
			assert.strictEqual(FhirXml.value(oPractitioner, "qualification/code/coding/code"), "010");
			const oImmunization = immunizations(oDoc)[0];
			assert.strictEqual(FhirXml.value(oImmunization, "lotNumber"), "FK1234");
			assert.strictEqual(FhirXml.value(oImmunization, "protocolApplied/doseNumberString"), "unknown", "no dose: unknown");
			assert.strictEqual(FhirXml.value(oImmunization, "protocolApplied/doseNumberString/extension/valueCode"), "unknown", "with data-absent-reason");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false, "shows the uploaded document");
			const mPractitioner = JSON.parse(window.localStorage.getItem("medunited.mio.Practitioner." + PRACTITIONER_ID));
			assert.strictEqual(mPractitioner["qualification/code/coding/code/@value"], "010", "qualification stored for the eHBA");
			const mOrganization = JSON.parse(window.localStorage.getItem("medunited.mio.Organization." + ORGANIZATION_ID));
			assert.strictEqual(mOrganization["address/postalCode/@value"], "64283", "postal code stored for the SMC-B");
			assert.notOk(Object.keys(window.localStorage).some((k) => k.indexOf("medunited.mio.Patient") === 0), "no patient data stored");
		});
	});

	QUnit.test("a dose removes data-absent-reason", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			controls(this.oView, "value", "resource/Immunization/protocolApplied/doseNumberString/@value")[0].setValue("2");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			const oDose = FhirXml.child(FhirXml.child(immunizations(FhirXml.parse(oSubmitted.xml))[0], "protocolApplied"), "doseNumberString");
			assert.strictEqual(oDose.getAttribute("value"), "2");
			assert.strictEqual(oDose.children.length, 0, "no extension");
		});
	});

	QUnit.test("stored additional data prefill empty fields, card data wins", function (assert) {
		window.localStorage.setItem("medunited.mio.Practitioner." + PRACTITIONER_ID, JSON.stringify({
			"qualification/code/coding/system/@value": "https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_BAR2_WBO",
			"qualification/code/coding/code/@value": "010",
			"telecom/value/@value": "06151 1111111"
		}));
		window.localStorage.setItem("medunited.mio.Organization." + ORGANIZATION_ID, JSON.stringify({
			"address/city/@value": "Gespeichert",
			"address/postalCode/@value": "64283"
		}));
		return this.oController.startCreate(context({})).then(() => {
			const oModel = this.oView.getModel("mio");
			const oDoc = this.oController.getDocument();
			const sPractitioner = FhirXml.resourcePath(oDoc, "Practitioner");
			const sOrganization = FhirXml.resourcePath(oDoc, "Organization");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/qualification/code/coding/code/@value"), "010");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/telecom/value/@value"), "06151 1111111");
			assert.strictEqual(oModel.getProperty(sOrganization + "/address/postalCode/@value"), "64283");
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
