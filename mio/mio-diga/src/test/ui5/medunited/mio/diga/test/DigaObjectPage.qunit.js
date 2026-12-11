sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/diga/MioDescriptor",
	"medunited/mio/diga/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, MioDescriptor) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const VIEW = "medunited.mio.diga.view.DigaObjectPage";
	const KBV = "https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_DIGA_";
	const VITAL_SIGNS = "1184593002";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/diga/" + sName)).then((r) => r.text());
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

	function setValue(oView, sPath, sValue, iIndex) {
		const aControls = controls(oView, "value", sPath);
		const oControl = aControls[iIndex || 0];
		if (!oControl) {
			throw new Error("no rendered field for " + sPath + " (" + aControls.length + ")");
		}
		oControl.setValue(sValue);
	}

	function observations(oDoc) {
		return Array.prototype.slice.call(oDoc.getElementsByTagNameNS(NS, "Observation"));
	}

	/** fullUrl of the n-th entry whose resource has the KBV profile */
	function fullUrlOf(oDoc, sProfile, iIndex) {
		const aEntries = Array.prototype.filter.call(oDoc.documentElement.children, (e) => e.localName === "entry" &&
			FhirXml.value(FhirXml.child(e, "resource").firstElementChild, "meta/profile").indexOf(KBV + sProfile + "|") === 0);
		return FhirXml.value(aEntries[iIndex || 0], "fullUrl");
	}

	function vitalSignSection(oDoc) {
		return Array.prototype.find.call(oDoc.getElementsByTagNameNS(NS, "section"), (e) => FhirXml.value(e, "code/coding/code") === VITAL_SIGNS);
	}

	/** rows of the rendered tables whose binding context has a value at the path */
	function rows(oView, sPath) {
		return oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ColumnListItem") && o.getDomRef() &&
			!!o.getBindingContext("mio") && !!o.getBindingContext("mio").getProperty(sPath));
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

	/** create mode filled in as a user would do it: DiGA, body weight (decimal comma) and blood pressure */
	function fillCreate(oTest, oSubmitted) {
		const oView = oTest.oView;
		return oTest.oController.startCreate(context(oSubmitted))
			.then(() => oTest.oController.onAddReading("blood-pressure"))
			.then(nextUIUpdate).then(function () {
				setValue(oView, "resource/Device/deviceName/name/@value", "DiGA Muster");
				setValue(oView, "resource/Device/type/coding/code/@value", "17946626");
				setValue(oView, "resource/Device/identifier/value/@value", "12345678");
				setValue(oView, "resource/Organization/name/@value", "Muster DiGA GmbH", 0);
				setValue(oView, "resource/Observation/valueQuantity/value/@value", "72,5");
				setValue(oView, "valueQuantity/value/@value", "128", 0);
				setValue(oView, "valueQuantity/value/@value", "84", 1);
				setValue(oView, "resource/Observation/note/text/@value", "nach dem Aufstehen", 0);
				setValue(oView, "resource/Organization/address/postalCode/@value", "64283");
				return wait(100).then(nextUIUpdate);
			});
	}

	QUnit.module("Display", hooks);

	QUnit.test("every example is shown without error", function (assert) {
		return MioDescriptor.examples.reduce((oPromise, sName) => oPromise.then(() => example(sName)).then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const oViewModel = this.oView.getModel("view");
			assert.strictEqual(oViewModel.getProperty("/error"), "", sName + ": no error");
			assert.strictEqual(oViewModel.getProperty("/editMode"), false);
			const sDiga = this.oController.fmtParty(FhirXml.value(FhirXml.resolve(this.oController.getDocument(),
				FhirXml.fullUrl(this.oController.getDocument(), "Composition")), "author/reference"));
			assert.ok(sDiga, sName + ": author " + sDiga);
			assert.ok(this.oController.fmtHasContacts(false, "") || sName !== "examples/diga-full.xml", "contacts");
		}), Promise.resolve());
	});

	QUnit.test("full example: DiGA, vital signs, nutrition, problems, goals", function (assert) {
		return example("examples/diga-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			const oDoc = c.getDocument();
			const sComposition = FhirXml.fullUrl(oDoc, "Composition");
			assert.strictEqual(c.fmtParty(FhirXml.value(FhirXml.resolve(oDoc, sComposition), "author/reference")), "DiGA 2", "author: Device_DIGA");
			assert.strictEqual(c.fmtManufacturer(FhirXml.value(FhirXml.resolve(oDoc, fullUrlOf(oDoc, "Device")), "definition/reference")),
				"Device Hersteller", "manufacturer of the fitness watch (DeviceDefinition.manufacturerReference)");
			assert.strictEqual(c.fmtManufacturer(FhirXml.value(FhirXml.resolve(oDoc, fullUrlOf(oDoc, "Device_DIGA")), "definition/reference")),
				"", "the DiGA of the example names no manufacturer");
			assert.strictEqual(c.fmtVitalSign(KBV + "Observation_Body_Weight|1.1.0"), "Körpergewicht");
			assert.strictEqual(c.fmtObservationValue(fullUrlOf(oDoc, "Observation_Body_Weight")), "105 kg");
			assert.strictEqual(c.fmtObservationValue(fullUrlOf(oDoc, "Observation_Heart_Rate")), "120 per minute");
			assert.strictEqual(rows(this.oView, "resource/Observation/meta/profile/@value").filter((r) =>
				c.fmtVitalSign(r.getBindingContext("mio").getProperty("resource/Observation/meta/profile/@value"))).length, 3,
				"three rows of vital signs");
			assert.ok(c.fmtMembers(fullUrlOf(oDoc, "Observation_Nutrition_Intake")).indexOf("800 kcal") >= 0, "nutrients of the meal");
			["VitalSigns", "Findings", "Assessments", "Activities", "Nutrition", "Problems", "Conditions", "Allergies",
				"Goals", "GoalEntries", "CarePlans", "Appointments", "AppointmentEntries", "Encounters", "Attachments",
				"Contacts", "Practitioners", "Devices"].forEach((s) => assert.ok(c["fmtHas" + s](false, ""), s + " visible"));
			["Questionnaires", "Medication", "Reports", "Factors", "Organizations", "RelatedPersons"]
				.forEach((s) => assert.notOk(c["fmtHas" + s](false, ""), s + " hidden"));
			assert.strictEqual(rows(this.oView, "resource/Device/serialNumber/@value").length +
				rows(this.oView, "resource/Device/deviceName/name/@value").length >= 2, true, "devices besides the DiGA");
			assert.ok(Number(c.fmtEntryCount()) > 10, "entries of the Composition: " + c.fmtEntryCount());
		});
	});

	QUnit.test("medication example: medication, factors, diary, score", function (assert) {
		return example("examples/diga-medication.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			const oDoc = c.getDocument();
			["Medication", "MedicationStatements", "MedicationAdministrations", "Factors", "Reports", "Assessments", "Findings"]
				.forEach((s) => assert.ok(c["fmtHas" + s](false, ""), s + " visible"));
			assert.notOk(c.fmtHasVitalSigns(false, ""), "no vital signs");
			const oStatement = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "MedicationStatement"));
			assert.ok(c.fmtMedication(FhirXml.value(oStatement, "medicationReference/reference")), "medication name");
			assert.strictEqual(c.fmtMedicationStatus("active"), "aktiv");
			assert.ok(c.fmtObservationValue(fullUrlOf(oDoc, "Observation_Score_or_Assessment_by_Scale")).indexOf("6") === 0, "score");
			assert.ok(rows(this.oView, "resource/MedicationAdministration/id/@value").length === 2, "two intakes");
		});
	});

	QUnit.test("questionnaire example: answers with the item texts", function (assert) {
		return example("examples/diga-questionnaire.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			const oDoc = c.getDocument();
			assert.ok(c.fmtHasQuestionnaires(false, ""));
			const oResponse = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "QuestionnaireResponse"));
			const oQuestionnaire = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Questionnaire"));
			assert.ok(c.fmtQuestionnaire(FhirXml.value(oResponse, "questionnaire")), "title of the questionnaire");
			const sLinkId = FhirXml.value(FhirXml.child(oResponse, "item"), "linkId");
			assert.strictEqual(c.fmtQuestionText(sLinkId), FhirXml.value(FhirXml.child(oQuestionnaire, "item"), "text"), "question text by linkId");
			assert.ok(rows(this.oView, "linkId/@value").length >= 15, "answers rendered (growing table)");
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		this.oController.setDocument("<Bundle");
		const oViewModel = this.oView.getModel("view");
		assert.ok(oViewModel.getProperty("/error"), "error message");
		assert.strictEqual(oViewModel.getProperty("/source"), "<Bundle");
		assert.notOk(this.oController.fmtHasVitalSigns(false, oViewModel.getProperty("/error")));
	});

	QUnit.module("Create", hooks);

	QUnit.test("template filled from the context, one body weight reading", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oModel = this.oView.getModel("mio");
			const oDoc = this.oController.getDocument();
			const sPatient = FhirXml.resourcePath(oDoc, "Patient");
			const sPractitioner = FhirXml.resourcePath(oDoc, "Practitioner");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), true);
			assert.strictEqual(oModel.getProperty(sPatient + "/identifier/value/@value"), "X110485291");
			assert.strictEqual(oModel.getProperty(sPatient + "/name/family/@value"), "Musterfrau-Test");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/identifier/system/@value"), "https://gematik.de/fhir/sid/telematik-id");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/identifier/value/@value"), PRACTITIONER_ID);
			assert.strictEqual(oModel.getProperty(FhirXml.resourcePath(oDoc, "Organization") + "/name/@value"), "Praxis QUnit",
				"first Organization is the practice");
			const aReadings = observations(oDoc);
			assert.strictEqual(aReadings.length, 1, "onCreated adds the first reading");
			assert.ok(FhirXml.value(aReadings[0], "meta/profile").indexOf(KBV + "Observation_Body_Weight") === 0);
			assert.strictEqual(FhirXml.value(aReadings[0], "subject/reference"), FhirXml.fullUrl(oDoc, "Patient"));
			assert.strictEqual(vitalSignSection(oDoc).getElementsByTagNameNS(NS, "reference").length, 1, "section references the reading");
			assert.strictEqual(controls(this.oView, "value", "resource/Observation/valueQuantity/value/@value").length, 1, "value field rendered");
			assert.ok(this.oController.fmtHasVitalSigns(true, ""), "vital signs editable");
			assert.notOk(this.oController.fmtHasNutrition(true, ""), "display-only sections hidden");
		});
	});

	QUnit.test("add and delete readings", function (assert) {
		return this.oController.startCreate(context({}))
			.then(() => this.oController.onAddReadingSelected({ getParameter: () => ({ data: () => "heart-rate" }) }))
			.then(() => this.oController.onAddReading("blood-pressure"))
			.then(nextUIUpdate).then(() => {
				const oDoc = this.oController.getDocument();
				assert.strictEqual(observations(oDoc).length, 3);
				assert.strictEqual(controls(this.oView, "value", "valueQuantity/value/@value").length, 2, "systolic and diastolic fields");
				const sFullUrl = fullUrlOf(oDoc, "Observation_Heart_Rate");
				const oModel = this.oView.getModel("mio");
				const sEntry = "/entry/" + Array.prototype.filter.call(oDoc.documentElement.children, (e) => e.localName === "entry")
					.findIndex((e) => FhirXml.value(e, "fullUrl") === sFullUrl);
				this.oController.onDeleteReading({ getSource: () => ({ getBindingContext: () => oModel.createBindingContext(sEntry) }) });
				assert.strictEqual(observations(oDoc).length, 2);
				assert.strictEqual(FhirXml.resolve(oDoc, sFullUrl), undefined);
				assert.strictEqual(vitalSignSection(oDoc).getElementsByTagNameNS(NS, "reference").length, 2);
			});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			const oName = controls(this.oView, "value", "resource/Device/deviceName/name/@value")[0];
			assert.strictEqual(oName.getValueState(), "Error", "empty DiGA name marked");
			const oValue = controls(this.oView, "value", "resource/Observation/valueQuantity/value/@value")[0];
			assert.strictEqual(oValue.getValueState(), "Error", "empty reading marked");
			const oGiven = controls(this.oView, "value", "resource/Patient/name/given/@value")[0];
			assert.strictEqual(oGiven.getValueState(), "None", "prefilled patient name ok");
		});
	});

	QUnit.test("a value that is no number stops the upload", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			setValue(this.oView, "resource/Observation/valueQuantity/value/@value", "zweiundsiebzig");
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce && this.oMessageBox.args[0][0].indexOf("zweiundsiebzig") >= 0, "message names the value");
		});
	});

	QUnit.test("no reading stops the upload", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			const oDoc = this.oController.getDocument();
			observations(oDoc).map((o) => FhirXml.value(o.parentNode.parentNode, "fullUrl")).forEach((s) => FhirXml.removeEntry(oDoc, s));
			this.oView.getModel("mio").refresh(true);
			return nextUIUpdate();
		}).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
		});
	});

	QUnit.test("upload: pruned FHIR XML, Provenance targets, additional data stored per card", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			setValue(this.oView, "resource/Patient/name/family/@value", "Musterfrau-Geändert");
			setValue(this.oView, "resource/Practitioner/telecom/value/@value", "06151 1111111");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			assert.ok(oSubmitted.xml, "submitted");
			assert.ok(oSubmitted.xml.indexOf("value=\"\"") < 0, "no empty values");
			assert.ok(oSubmitted.xml.indexOf("{{") < 0, "no placeholders");
			const oDoc = FhirXml.parse(oSubmitted.xml);
			const oPatient = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Patient"));
			assert.strictEqual(FhirXml.value(oPatient, "name/family/extension/valueString"), "Musterfrau-Geändert", "own-name follows");
			const aReadings = observations(oDoc);
			assert.strictEqual(aReadings.length, 2);
			const oWeight = FhirXml.resolve(oDoc, fullUrlOf(oDoc, "Observation_Body_Weight"));
			assert.strictEqual(FhirXml.value(oWeight, "valueQuantity/value"), "72.5", "decimal point");
			assert.strictEqual(FhirXml.value(oWeight, "note/text"), "nach dem Aufstehen");
			const oPressure = FhirXml.resolve(oDoc, fullUrlOf(oDoc, "Observation_Blood_Pressure"));
			assert.strictEqual(this.oController._value(oPressure), "128/84 mm Hg", "systolic/diastolic");
			assert.strictEqual(FhirXml.child(oPressure, "note"), undefined, "empty note removed");
			const oDevice = FhirXml.resolve(oDoc, fullUrlOf(oDoc, "Device_DIGA"));
			assert.strictEqual(FhirXml.child(oDevice, "version"), undefined, "no software version: no Device.version");
			assert.strictEqual(FhirXml.value(oDevice, "type/coding/code"), "17946626");
			const oProvenance = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Provenance"));
			const aTargets = Array.prototype.filter.call(oProvenance.children, (e) => e.localName === "target");
			assert.deepEqual(aTargets.map((e) => FhirXml.value(e, "reference")).sort(),
				aReadings.map((o) => FhirXml.value(o.parentNode.parentNode, "fullUrl")).sort(), "Provenance targets the readings");
			assert.strictEqual(oProvenance.children[Array.prototype.indexOf.call(oProvenance.children, aTargets[aTargets.length - 1]) + 1].localName,
				"recorded", "target before recorded (FHIR element order)");
			assert.strictEqual(vitalSignSection(oDoc).getElementsByTagNameNS(NS, "entry").length, 2);
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false, "shows the uploaded document");
			const mPractitioner = JSON.parse(window.localStorage.getItem("medunited.mio.Practitioner." + PRACTITIONER_ID));
			assert.strictEqual(mPractitioner["telecom/value/@value"], "06151 1111111", "phone stored for the eHBA");
			const mOrganization = JSON.parse(window.localStorage.getItem("medunited.mio.Organization." + ORGANIZATION_ID));
			assert.strictEqual(mOrganization["address/postalCode/@value"], "64283", "postal code stored for the SMC-B");
			assert.notOk(Object.keys(window.localStorage).some((k) => k.indexOf("medunited.mio.Patient") === 0), "no patient data stored");
		});
	});

	QUnit.test("stored additional data prefill empty fields, card data wins", function (assert) {
		window.localStorage.setItem("medunited.mio.Organization." + ORGANIZATION_ID, JSON.stringify({
			"address/city/@value": "Gespeichert",
			"address/postalCode/@value": "64283"
		}));
		return this.oController.startCreate(context({})).then(() => {
			const oModel = this.oView.getModel("mio");
			const sOrganization = FhirXml.resourcePath(this.oController.getDocument(), "Organization");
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
