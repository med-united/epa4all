sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/epka/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const VIEW = "medunited.mio.epka.view.EpkaObjectPage";
	const KBV = "https://fhir.kbv.de/StructureDefinition/";
	const ANAPHYLAXIS = "39579001";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";
	const STREET = "http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-streetName";
	const HOUSE_NUMBER = "http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-houseNumber";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/epka/examples/" + sName)).then((r) => r.text());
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
				address: { line: "Musterstr. 1a", city: "Darmstadt" }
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

	function input(oView, sPath, i) {
		return controls(oView, "value", sPath)[i || 0];
	}

	function enter(oControl, sValue) {
		oControl.setValue(sValue);
		oControl.fireChange({ value: sValue });
	}

	function medicationInput(oView, sField) {
		return controls(oView, "value", "resource/MedicationStatement/medicationReference/reference/@value")
			.find((c) => c.data("field") === sField);
	}

	function resources(oDoc, sType) {
		return Array.prototype.filter.call(oDoc.getElementsByTagNameNS(NS, sType), (e) => e.parentNode.localName === "resource");
	}

	function sectionCodes(oDoc) {
		const oComposition = resources(oDoc, "Composition")[0];
		return Array.prototype.filter.call(oComposition.children, (e) => e.localName === "section")
			.map((s) => FhirXml.value(s, "code/coding/code"));
	}

	function extensionValue(oElement, sUrl) {
		const oExtension = Array.prototype.find.call(oElement.children, (e) => e.localName === "extension" && e.getAttribute("url") === sUrl);
		return oExtension ? FhirXml.value(oExtension, "valueString") : undefined;
	}

	function rows(oView, sProperty) {
		return oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ColumnListItem") && o.getDomRef() &&
			!!o.getBindingContext("mio").getProperty(sProperty));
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

	function show(oTest, sName) {
		return example(sName).then((sXml) => {
			oTest.oController.setDocument(sXml);
			return nextUIUpdate();
		});
	}

	/** create mode with a diagnosis, an allergy and a medication filled in, as a user would do it */
	function fillCreate(oTest, oSubmitted) {
		const oView = oTest.oView;
		const oController = oTest.oController;
		return oController.startCreate(context(oSubmitted))
			.then(() => oController.onAddAllergy())
			.then(() => oController.onAddMedication())
			.then(nextUIUpdate).then(function () {
				enter(input(oView, "resource/Condition/code/text/@value"), "Asthma bronchiale");
				enter(input(oView, "resource/AllergyIntolerance/reaction/substance/text/@value"), "Penicillin");
				const oReaction = controls(oView, "selectedKey", "resource/AllergyIntolerance/reaction/manifestation/coding/code/@value")[0];
				oReaction.setSelectedKey(ANAPHYLAXIS);
				oReaction.fireChange({ value: oReaction.getValue() });
				enter(medicationInput(oView, "name"), "Delix 5 mg");
				enter(medicationInput(oView, "pzn"), "01097987");
				enter(input(oView, "resource/MedicationStatement/dosage/text/@value"), "bei Bedarf 1-2 Hübe");
				enter(input(oView, "resource/Patient/telecom/value/@value"), "06151 2222222");
				enter(input(oView, "resource/Practitioner/telecom/value/@value"), "06151 1111111");
				enter(input(oView, "resource/Practitioner/address/postalCode/@value"), "64283");
				enter(input(oView, "resource/Consent/sourceReference/display/extension/valueAddress/postalCode/@value"), "64283");
				const oNote = oView.findAggregatedObjects(true, (c) => c.isA("sap.m.TextArea") && c.getDomRef() &&
					c.getBindingContext("mio").getProperty("resource/Observation/meta/profile/@value").indexOf("Observation_Note") >= 0)[0];
				enter(oNote, "Notfallspray in der Handtasche");
				return wait(100).then(nextUIUpdate);
			});
	}

	QUnit.module("Display", hooks);

	QUnit.test("NFD full example: header facts, all sections, formatters", function (assert) {
		return show(this, "epka-nfd-full.xml").then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false);
			assert.strictEqual(c.fmtKind(this.oView.getModel("mio").getProperty("/entry/0/resource/Composition/meta/profile/@value")), "Notfalldatensatz");
			assert.strictEqual(c.fmtConditionCount(), "4");
			assert.strictEqual(c.fmtMedicationCount(), "2");
			assert.strictEqual(c.fmtAllergyCount(), "1");
			["fmtHasConsent", "fmtHasCondition", "fmtHasMedication", "fmtHasAllergy", "fmtHasRisk", "fmtHasDevice", "fmtHasProcedure",
				"fmtHasPregnancy", "fmtHasNote", "fmtHasPractitionerRole"].forEach((s) => assert.ok(c[s](false, ""), s));
			assert.notOk(c.fmtHasRelatedPerson(false, ""), "no RelatedPerson in the NFD");
			assert.strictEqual(c.fmtAuthor("urn:uuid:d0117f4a-685c-4659-aa94-14e3514bc86b"), "Dr. T. Hausarzt", "author is a Practitioner");
			assert.strictEqual(c.fmtAuthor("urn:uuid:6f1c2d4e-3b5a-4c7d-8e9f-0a1b2c3d4e53"), "Dr. T. Hausarzt, Hausarztpraxis Dr. T. Hausarzt",
				"PractitionerRole: person and organization.display");
			assert.strictEqual(c.fmtMedicationName("urn:uuid:846a5feb-840f-4232-8750-6f4cd40f3174"), "Delix");
			assert.strictEqual(c.fmtMedicationProduct("urn:uuid:846a5feb-840f-4232-8750-6f4cd40f3174"), "DELIX 5 mg Tabletten");
			assert.strictEqual(c.fmtMedicationPzn("urn:uuid:846a5feb-840f-4232-8750-6f4cd40f3174"), "01097987");
			assert.strictEqual(c.fmtIcd("urn:uuid:9ddb500a-2f32-480b-a435-683c27ef444e"), "I10.11 G");
			assert.strictEqual(c.fmtIcd("urn:uuid:13bf04ee-f633-11eb-9a03-0242ac130003"), "", "diagnosis as text only");
			assert.strictEqual(c.fmtImplantDate("urn:uuid:7d261218-8678-11eb-8dcd-0242ac130003"), "05.02.2020");
			assert.strictEqual(c.fmtPolicyRule("57016-8", "Einwilligung", "Patient Consent"), "Einwilligung der versicherten Person");
			assert.strictEqual(rows(this.oView, "resource/Condition/code/text/@value").length, 4, "four diagnosis rows");
			assert.strictEqual(rows(this.oView, "resource/MedicationStatement/id/@value").length, 2, "two medication rows");
			const aTexts = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && o.getDomRef()).map((o) => o.getText());
			assert.ok(aTexts.indexOf("1*tgl p.o.") >= 0, "dosage text shown");
			assert.ok(aTexts.indexOf("schwanger") >= 0, "pregnancy status shown (German display)");
			assert.ok(aTexts.indexOf("15.01.2022") >= 0, "calculated delivery date shown");
			assert.ok(aTexts.indexOf("Ausgeprägte Presbyakusis; Hörgerat vorhanden") >= 0, "communication disorder shown");
		});
	});

	QUnit.test("NFD minimal example hides empty sections", function (assert) {
		return show(this, "epka-nfd-minimal.xml").then(() => {
			const c = this.oController;
			assert.strictEqual(c.fmtConditionCount(), "2");
			assert.strictEqual(c.fmtMedicationCount(), "1");
			assert.ok(c.fmtHasConsent(false, "") && c.fmtHasCondition(false, "") && c.fmtHasMedication(false, ""));
			["fmtHasAllergy", "fmtHasRisk", "fmtHasDevice", "fmtHasProcedure", "fmtHasPregnancy", "fmtHasNote", "fmtHasPractitionerRole",
				"fmtHasRelatedPerson"].forEach((s) => assert.notOk(c[s](false, ""), s));
		});
	});

	QUnit.test("DPE example: kind, unknown author, two declarations", function (assert) {
		return show(this, "epka-dpe-vorsorgevollmacht.xml").then(() => {
			const c = this.oController;
			const oModel = this.oView.getModel("mio");
			assert.strictEqual(c.fmtKind(oModel.getProperty("/entry/0/resource/Composition/meta/profile/@value")), "Persönliche Erklärungen");
			assert.strictEqual(c.fmtAuthor(oModel.getProperty("/entry/0/resource/Composition/author/reference/@value")), "unbekannt",
				"author with data-absent-reason");
			assert.notOk(c.fmtHasCondition(false, "") || c.fmtHasMedication(false, "") || c.fmtHasAllergy(false, ""));
			assert.strictEqual(rows(this.oView, "resource/Consent/id/@value").length, 2, "consent and declaration");
			const aTitles = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectIdentifier") && o.getDomRef()).map((o) => o.getTitle());
			assert.ok(aTitles.indexOf("Vorsorgevollmacht") >= 0, "declaration type: " + aTitles.join());
			const aTexts = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && o.getDomRef()).map((o) => o.getText());
			assert.ok(aTexts.some((s) => s.indexOf("Notar") >= 0), "description of the declaration (KBV_EX_MIO_DPE_Consent_Description)");
		});
	});

	QUnit.test("DPE organ donation example", function (assert) {
		return show(this, "epka-dpe-organspende.xml").then(() => {
			const aTitles = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectIdentifier") && o.getDomRef()).map((o) => o.getTitle());
			assert.ok(aTitles.indexOf("Gewebe- und Organspendeerklärung") >= 0, aTitles.join());
			const aTexts = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && o.getDomRef()).map((o) => o.getText());
			assert.ok(aTexts.indexOf("in Geldbörse") >= 0, "storage location");
		});
	});

	QUnit.test("document of the create mode is displayed", function (assert) {
		return show(this, "epka-nfd-created-by-ui.xml").then(() => {
			const c = this.oController;
			assert.notOk(this.oView.getModel("view").getProperty("/error"));
			assert.ok(Number(c.fmtConditionCount()) >= 1 && Number(c.fmtMedicationCount()) >= 1 && Number(c.fmtAllergyCount()) >= 1);
			const oDoc = c.getDocument();
			assert.ok(c.fmtAuthor(FhirXml.value(resources(oDoc, "Composition")[0], "author/reference")).indexOf(", ") > 0,
				"author: person and organization");
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		this.oController.setDocument("<Bundle");
		const oViewModel = this.oView.getModel("view");
		assert.ok(oViewModel.getProperty("/error"), "error message");
		assert.strictEqual(oViewModel.getProperty("/source"), "<Bundle");
		assert.notOk(this.oController.fmtHasCondition(false, oViewModel.getProperty("/error")));
	});

	QUnit.module("Create", hooks);

	QUnit.test("template filled from the context, one diagnosis", function (assert) {
		return this.oController.startCreate(context({})).then(() => {
			const oModel = this.oView.getModel("mio");
			const oDoc = this.oController.getDocument();
			const sPatient = FhirXml.resourcePath(oDoc, "Patient");
			const sPractitioner = FhirXml.resourcePath(oDoc, "Practitioner");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), true);
			assert.strictEqual(oModel.getProperty(sPatient + "/identifier/value/@value"), "X110485291");
			assert.strictEqual(oModel.getProperty(sPatient + "/gender/@value"), "female");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/identifier/system/@value"), "https://gematik.de/fhir/sid/telematik-id");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/identifier/value/@value"), PRACTITIONER_ID);
			assert.strictEqual(oModel.getProperty(FhirXml.resourcePath(oDoc, "PractitionerRole") + "/organization/display/@value"), "Praxis QUnit");
			const oLine = resources(oDoc, "Practitioner")[0].getElementsByTagNameNS(NS, "line")[0];
			assert.strictEqual(extensionValue(oLine, STREET), "Musterstr.", "street name from the SMC-B line");
			assert.strictEqual(extensionValue(oLine, HOUSE_NUMBER), "1a", "house number from the SMC-B line");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/address/city/@value"), "Darmstadt");
			const oConsent = resources(oDoc, "Consent")[0];
			assert.strictEqual(FhirXml.value(oConsent, "dateTime"), FhirXml.dateTime().substring(0, 10), "consent today");
			assert.strictEqual(FhirXml.value(oConsent, "provision/actor/reference/display"), "Dr. med. Hans Topp-Glücklich");
			assert.strictEqual(FhirXml.value(oConsent, "sourceReference/display/extension/valueAddress/city"), "Darmstadt", "Ablageort: the practice");
			assert.strictEqual(resources(oDoc, "Condition").length, 1, "onCreated adds the first diagnosis");
			assert.strictEqual(FhirXml.value(resources(oDoc, "Condition")[0], "subject/reference"), FhirXml.fullUrl(oDoc, "Patient"));
			assert.strictEqual(FhirXml.value(resources(oDoc, "Composition")[0], "author/reference"), FhirXml.fullUrl(oDoc, "PractitionerRole"));
		});
	});

	QUnit.test("add and delete diagnoses, allergies and medications with their section references", function (assert) {
		const c = this.oController;
		return c.startCreate(context({})).then(() => c.onAddCondition()).then(() => c.onAddAllergy()).then(() => c.onAddMedication()).then(() => {
			const oDoc = c.getDocument();
			const oModel = this.oView.getModel("mio");
			assert.strictEqual(resources(oDoc, "Condition").length, 2);
			assert.strictEqual(resources(oDoc, "AllergyIntolerance").length, 1);
			assert.strictEqual(resources(oDoc, "MedicationStatement").length, 1);
			assert.strictEqual(resources(oDoc, "Medication").length, 1, "the Medication of the statement");
			const sMedication = FhirXml.value(resources(oDoc, "MedicationStatement")[0], "medicationReference/reference");
			assert.ok(FhirXml.resolve(oDoc, sMedication), "statement references its Medication");
			const fnDelete = (sType) => {
				const sFullUrl = FhirXml.value(resources(oDoc, sType)[0].parentNode.parentNode, "fullUrl");
				this.oController.onDeleteEntry({ getSource: () => ({ getBindingContext: () => oModel.createBindingContext(c._entryPath(sFullUrl)) }) });
				return sFullUrl;
			};
			const sCondition = fnDelete("Condition");
			assert.strictEqual(resources(oDoc, "Condition").length, 1);
			assert.notOk(FhirXml.resolve(oDoc, sCondition));
			assert.notOk(oDoc.querySelector("reference[value='" + sCondition + "']"), "section reference removed");
			fnDelete("MedicationStatement");
			assert.strictEqual(resources(oDoc, "MedicationStatement").length, 0);
			assert.strictEqual(resources(oDoc, "Medication").length, 0, "Medication removed with the statement");
		});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			assert.strictEqual(input(this.oView, "resource/Condition/code/text/@value").getValueState(), "Error", "empty diagnosis marked");
			assert.strictEqual(input(this.oView, "resource/Patient/telecom/value/@value").getValueState(), "Error", "patient phone (1..1) marked");
			assert.strictEqual(input(this.oView, "resource/Practitioner/telecom/value/@value").getValueState(), "Error", "practitioner phone marked");
			assert.strictEqual(input(this.oView, "resource/Patient/name/given/@value").getValueState(), "None", "prefilled patient name ok");
		});
	});

	QUnit.test("upload: pruned FHIR XML of the profiles, additional data stored per card", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			enter(input(this.oView, "resource/Patient/name/family/@value"), "Musterfrau-Geändert");
			enter(input(this.oView, "resource/Practitioner/name/prefix/@value"), "");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			assert.ok(oSubmitted.xml, "submitted");
			assert.ok(oSubmitted.xml.indexOf("value=\"\"") < 0, "no empty values");
			const oDoc = FhirXml.parse(oSubmitted.xml);
			const oPatient = resources(oDoc, "Patient")[0];
			assert.strictEqual(FhirXml.value(oPatient, "name/family"), "Musterfrau-Geändert");
			assert.strictEqual(FhirXml.value(oPatient, "name/family/extension/valueString"), "Musterfrau-Geändert", "own-name follows");
			assert.strictEqual(FhirXml.value(oPatient, "telecom/value"), "06151 2222222");
			const oPractitioner = resources(oDoc, "Practitioner")[0];
			assert.strictEqual(FhirXml.child(FhirXml.child(oPractitioner, "name"), "prefix"), undefined, "removed title");
			assert.strictEqual(FhirXml.value(oPractitioner, "address/line"), "Musterstr. 1a", "line from street and house number");
			assert.strictEqual(FhirXml.value(oPractitioner, "address/postalCode"), "64283");
			const oConsent = resources(oDoc, "Consent")[0];
			assert.strictEqual(FhirXml.value(oConsent, "sourceReference/display"), "Musterstr. 1a, 64283 Darmstadt, D", "Ablageort as text");
			const oAllergy = resources(oDoc, "AllergyIntolerance")[0];
			assert.strictEqual(FhirXml.value(oAllergy, "reaction/substance/text"), "Penicillin");
			assert.strictEqual(FhirXml.value(oAllergy, "reaction/manifestation/coding/code"), ANAPHYLAXIS);
			assert.strictEqual(FhirXml.value(oAllergy, "reaction/manifestation/coding/display/extension/extension/valueString"), "Anaphylaxie");
			const oManifestation = oAllergy.getElementsByTagNameNS(NS, "manifestation")[0];
			assert.notOk(Array.prototype.some.call(oManifestation.children, (e) => e.localName === "extension"), "no data-absent-reason with a reaction");
			const oMedication = FhirXml.resolve(oDoc, FhirXml.value(resources(oDoc, "MedicationStatement")[0], "medicationReference/reference"));
			assert.strictEqual(FhirXml.value(oMedication, "code/coding/code"), "01097987");
			assert.strictEqual(FhirXml.value(oMedication, "code/coding/display"), "Delix 5 mg");
			assert.strictEqual(FhirXml.value(oMedication, "extension/valueString"), "Delix 5 mg");
			const oDosage = resources(oDoc, "MedicationStatement")[0].getElementsByTagNameNS(NS, "dosage")[0];
			assert.strictEqual(FhirXml.value(oDosage, "text"), "bei Bedarf 1-2 Hübe");
			assert.strictEqual(oDosage.getElementsByTagNameNS(NS, "extension").length, 0, "no data-absent-reason with a dosage");
			const aObservations = resources(oDoc, "Observation");
			assert.strictEqual(aObservations.length, 1, "empty voluntary information removed");
			assert.ok(FhirXml.value(aObservations[0], "meta/profile").indexOf(KBV + "KBV_PR_MIO_NFD_Observation_Note|") === 0);
			assert.deepEqual(sectionCodes(oDoc), ["722446000", "866144008", "29548-5", "736378000", "57016-8"],
				"sections in profile order, without the empty one");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false, "shows the uploaded document");
			const mPractitioner = JSON.parse(window.localStorage.getItem("medunited.mio.Practitioner." + PRACTITIONER_ID));
			assert.strictEqual(mPractitioner["telecom/value/@value"], "06151 1111111", "phone stored for the eHBA");
			const mOrganization = JSON.parse(window.localStorage.getItem("medunited.mio.Organization." + ORGANIZATION_ID));
			assert.strictEqual(mOrganization["address/postalCode/@value"], "64283", "postal code stored for the SMC-B");
			assert.notOk(Object.keys(window.localStorage).some((k) => k.indexOf("medunited.mio.Patient") === 0), "no patient data stored");
		});
	});

	QUnit.test("without allergy reaction and dosage: data-absent-reason; empty sections removed", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			const oReaction = controls(this.oView, "selectedKey", "resource/AllergyIntolerance/reaction/manifestation/coding/code/@value")[0];
			oReaction.setSelectedKey("");
			this.oView.getModel("mio").setProperty(oReaction.getBindingContext("mio").getPath() +
				"/resource/AllergyIntolerance/reaction/manifestation/coding/code/@value", "");
			enter(input(this.oView, "resource/MedicationStatement/dosage/text/@value"), "");
			const oNote = this.oView.findAggregatedObjects(true, (c) => c.isA("sap.m.TextArea") && c.getDomRef())[0];
			enter(oNote, "");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.ok(oSubmitted.xml, "submitted: " + (this.oMessageBox.args[0] || []).join());
			const oDoc = FhirXml.parse(oSubmitted.xml);
			const oManifestation = resources(oDoc, "AllergyIntolerance")[0].getElementsByTagNameNS(NS, "manifestation")[0];
			assert.strictEqual(FhirXml.value(oManifestation, "extension/valueCode"), "unknown", "manifestation: data-absent-reason");
			assert.strictEqual(oManifestation.getElementsByTagNameNS(NS, "coding").length, 0, "no empty coding");
			const oDosage = resources(oDoc, "MedicationStatement")[0].getElementsByTagNameNS(NS, "dosage")[0];
			assert.strictEqual(FhirXml.value(oDosage, "extension/valueCode"), "unknown", "dosage: data-absent-reason (fehlendeAngabe)");
			assert.strictEqual(resources(oDoc, "Observation").length, 0, "no notes");
			assert.deepEqual(sectionCodes(oDoc), ["722446000", "29548-5", "736378000", "57016-8"]);
		});
	});

	QUnit.test("street without house number stops the upload", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			const oNumber = this.oView.findAggregatedObjects(true, (c) => c.isA("sap.m.Input") && c.getDomRef() &&
				c.getBindingContext("mio") && c.getBindingContext("mio").getProperty("@url") === HOUSE_NUMBER)[0];
			enter(oNumber, "");
			this.oController.onMioSave();
			return wait(50);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce && this.oMessageBox.args[0][0].indexOf("Hausnummer") >= 0, "message");
		});
	});

	QUnit.test("invalid PZN (check digit) stops the upload", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			enter(medicationInput(this.oView, "pzn"), "01097988");
			this.oController.onMioSave();
			return wait(50);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce && this.oMessageBox.args[0][0].indexOf("01097988") >= 0, "message names the PZN");
		});
	});

	QUnit.test("stored additional data prefill empty fields, card data wins", function (assert) {
		window.localStorage.setItem("medunited.mio.Practitioner." + PRACTITIONER_ID, JSON.stringify({
			"telecom/value/@value": "06151 1111111"
		}));
		window.localStorage.setItem("medunited.mio.Organization." + ORGANIZATION_ID, JSON.stringify({
			"address/city/@value": "Gespeichert",
			"address/postalCode/@value": "64283"
		}));
		return this.oController.startCreate(context({})).then(() => {
			const oModel = this.oView.getModel("mio");
			const sPractitioner = FhirXml.resourcePath(this.oController.getDocument(), "Practitioner");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/telecom/value/@value"), "06151 1111111");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/address/postalCode/@value"), "64283", "SMC-B data in the Practitioner address");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/address/city/@value"), "Darmstadt", "value from the card is kept");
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
