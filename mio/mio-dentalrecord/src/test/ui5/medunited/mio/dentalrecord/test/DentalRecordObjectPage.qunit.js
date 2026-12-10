sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/dentalrecord/MioDescriptor",
	"medunited/mio/dentalrecord/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, MioDescriptor) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const VIEW = "medunited.mio.dentalrecord.view.DentalRecordObjectPage";
	const CHILD = "2115003";
	const ADULT = "63963009";
	const CHECK_UP = "KBV_PR_MIO_ZAEB_Observation_Dental_Check_Up";
	const GAPLESS = "KBV_PR_MIO_ZAEB_Observation_Gapless_Documentation";
	const TELEMATIK_ID = "https://gematik.de/fhir/sid/telematik-id";
	const KZVA = "http://fhir.de/NamingSystem/kzbv/kzvabrechnungsnummer";
	const ORGANIZATION_ID = "1-QUNIT-ZAHNARZTPRAXIS";
	const STORAGE_KEY = "medunited.mio.Organization." + ORGANIZATION_ID;

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dentalrecord/examples/" + sName)).then((r) => r.text());
	}

	function wait(iMs) {
		return new Promise((resolve) => setTimeout(resolve, iMs || 50));
	}

	function context(oSubmitted, mPatient) {
		return {
			patient: Object.assign({
				identifier: { kvid10: "X110485291" },
				name: { given: "Erika", family: "Musterfrau-Test" },
				birthDate: "1987-11-23",
				gender: "female"
			}, mPatient),
			practitioner: {
				identifier: { telematikId: "1-QUNIT-ZAHNARZT" },
				name: { prefix: "Dr. med. dent.", given: "Hans", family: "Topp-Glücklich" }
			},
			organization: {
				identifier: { telematikId: ORGANIZATION_ID },
				name: "Zahnarztpraxis QUnit",
				address: { line: "Musterstr. 1", city: "Darmstadt", country: "D" }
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

	/** rendered controls of the type whose binding context is the resource of the type */
	function rendered(oView, sControl, fnFilter) {
		return oView.findAggregatedObjects(true, (c) => c.isA(sControl) && !!c.getDomRef() && (!fnFilter || fnFilter(c)));
	}

	function observations(oDoc, sProfile) {
		return Array.prototype.filter.call(oDoc.getElementsByTagNameNS(NS, "Observation"),
			(e) => FhirXml.value(e, "meta/profile").indexOf(sProfile) >= 0);
	}

	function sectionReferences(oDoc) {
		return oDoc.getElementsByTagNameNS(NS, "section")[0].getElementsByTagNameNS(NS, "reference").length;
	}

	function identifiers(oOrganization) {
		return Array.prototype.filter.call(oOrganization.children, (e) => e.localName === "identifier");
	}

	/** binding context of an entry of the document, as a delete button in the row would have it */
	function entryEvent(oView, oDoc, sFullUrl) {
		const sEntry = "/entry/" + Array.prototype.filter.call(oDoc.documentElement.children, (e) => e.localName === "entry")
			.findIndex((e) => FhirXml.value(e, "fullUrl") === sFullUrl);
		const oContext = oView.getModel("mio").createBindingContext(sEntry);
		return { getSource: () => ({ getBindingContext: () => oContext }) };
	}

	function fullUrlOf(oResource) {
		return FhirXml.value(oResource.parentNode.parentNode, "fullUrl");
	}

	const hooks = {
		beforeEach: function () {
			window.localStorage.removeItem(STORAGE_KEY);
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
			window.localStorage.removeItem(STORAGE_KEY);
		}
	};

	/** create mode with the fields filled in that the context does not provide, as a user would do it */
	function fillCreate(oTest, oSubmitted, mPatient) {
		const oView = oTest.oView;
		return oTest.oController.startCreate(context(oSubmitted, mPatient)).then(nextUIUpdate).then(function () {
			controls(oView, "value", "resource/Organization/address/postalCode/@value")[0].setValue("64283");
			controls(oView, "value", "resource/Patient/address/city/@value")[0].setValue("Berlin");
			return wait(50).then(nextUIUpdate);
		});
	}

	QUnit.module("Display", hooks);

	QUnit.test("full example: header facts and sections", function (assert) {
		return example("dentalrecord-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false);
			assert.strictEqual(c.fmtCheckUpDate(), "02.01.2020");
			assert.strictEqual(c.fmtCheckUpType(), "Zahnärztliche Untersuchung (Erwachsen)", "German display");
			assert.strictEqual(c.fmtGaplessSince(), "02.01.2015");
			assert.strictEqual(c.fmtKind(), "Erwachsene");
			assert.ok(c.fmtShowCheckUp(false, ""), "check-up section visible");
			assert.ok(c.fmtShowGapless(false, ""), "gapless section visible");
			assert.notOk(c.fmtCanAddCheckUp(false), "no add button in the display mode");
			assert.strictEqual(c.fmtReference("urn:uuid:2952e04f-50ec-4f27-a06d-f47a500b6998"), "Dr. med. Hans Topp-Glücklich", "author: practice");
			assert.strictEqual(rendered(this.oView, "sap.m.Label", (o) => o.getText() === "KZV-Abrechnungsnummer").length, 1, "identifier label");
			assert.strictEqual(rendered(this.oView, "sap.m.Text", (o) => o.getText() === "123456789").length, 1, "identifier value");
			const aDisclaimer = rendered(this.oView, "sap.m.MessageStrip", (o) => o.getText().indexOf("Die Vertragsparteien") >= 0);
			assert.strictEqual(aDisclaimer.length, 1, "disclaimer shown");
			const aAddress = rendered(this.oView, "sap.m.Text", (o) => o.getText() === "Musterweg 42 Hinterhof\nMitte\n10787 Berlin");
			assert.strictEqual(aAddress.length, 1, "patient address: both lines, postal code and city");
			assert.strictEqual(rendered(this.oView, "sap.m.DatePicker").length, 0, "no input fields");
		});
	});

	QUnit.test("minimal example hides the gapless documentation", function (assert) {
		return example("dentalrecord-checkup-minimal.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			assert.ok(this.oController.fmtShowCheckUp(false, ""));
			assert.notOk(this.oController.fmtShowGapless(false, ""));
			assert.strictEqual(this.oController.fmtCheckUpDate(), "20.11.2025");
			assert.strictEqual(this.oController.fmtGaplessSince(), "keine Angabe");
		});
	});

	QUnit.test("gapless-only example hides the check-up, year precision", function (assert) {
		return example("dentalrecord-gapless-only.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			assert.notOk(this.oController.fmtShowCheckUp(false, ""));
			assert.ok(this.oController.fmtShowGapless(false, ""));
			assert.strictEqual(this.oController.fmtGaplessSince(), "2012");
			assert.strictEqual(this.oController.fmtKind(), "Übertrag Papierheft");
			assert.strictEqual(this.oController.fmtKindState(), "Warning");
		});
	});

	QUnit.test("every example of the descriptor is displayed", function (assert) {
		return MioDescriptor.examples.reduce((p, sExample) => p.then(() =>
			example(sExample.split("/").pop()).then((sXml) => {
				this.oController.setDocument(sXml);
				return nextUIUpdate();
			}).then(() => {
				assert.strictEqual(this.oView.getModel("view").getProperty("/error"), "", sExample + ": readable");
				const aKvnr = rendered(this.oView, "sap.m.Text", (o) => o.getText() === "X110485291");
				assert.ok(aKvnr.length >= 1, sExample + ": patient section shows the KVNR");
				assert.ok(this.oController.fmtKind(), sExample + ": kind " + this.oController.fmtKind());
				assert.ok(this.oController.fmtShowCheckUp(false, "") || this.oController.fmtShowGapless(false, ""), sExample + ": one section");
			})), Promise.resolve());
	});

	QUnit.test("created example: author with the Telematik-ID of the SMC-B", function (assert) {
		return example("dentalrecord-created-by-ui.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(rendered(this.oView, "sap.m.Label", (o) => o.getText() === "Telematik-ID").length, 1);
			assert.strictEqual(rendered(this.oView, "sap.m.Text", (o) => o.getText() === "1-2-ARZTPRAXIS-TEST01").length, 1);
			assert.strictEqual(this.oController.fmtKind(), "Erwachsene");
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		this.oController.setDocument("<Bundle");
		const oViewModel = this.oView.getModel("view");
		assert.ok(oViewModel.getProperty("/error"), "error message");
		assert.strictEqual(oViewModel.getProperty("/source"), "<Bundle");
		assert.notOk(this.oController.fmtShowCheckUp(false, oViewModel.getProperty("/error")));
		assert.notOk(this.oController.fmtShowGapless(true, oViewModel.getProperty("/error")));
	});

	QUnit.module("Create", hooks);

	QUnit.test("template filled from the context, one adult check-up", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oModel = this.oView.getModel("mio");
			const oDoc = this.oController.getDocument();
			const sPatient = FhirXml.resourcePath(oDoc, "Patient");
			const sOrganization = FhirXml.resourcePath(oDoc, "Organization");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), true);
			assert.strictEqual(oModel.getProperty(sPatient + "/identifier/value/@value"), "X110485291");
			assert.strictEqual(oModel.getProperty(sPatient + "/name/family/@value"), "Musterfrau-Test");
			assert.strictEqual(oDoc.getElementsByTagNameNS(NS, "gender").length, 0, "Patient.gender is not allowed");
			assert.strictEqual(oDoc.getElementsByTagNameNS(NS, "Practitioner").length, 0, "no Practitioner in the profile");
			assert.strictEqual(oModel.getProperty(sOrganization + "/name/@value"), "Zahnarztpraxis QUnit");
			assert.strictEqual(oModel.getProperty(sOrganization + "/identifier/1/value/@value"), ORGANIZATION_ID);
			assert.strictEqual(oModel.getProperty(sOrganization + "/address/line/@value"), "Musterstr. 1");
			assert.strictEqual(FhirXml.value(oDoc.documentElement, "entry/resource/Composition/author/reference"), FhirXml.fullUrl(oDoc, "Organization"));
			const aCheckUps = observations(oDoc, CHECK_UP);
			assert.strictEqual(aCheckUps.length, 1, "onCreated adds the check-up");
			assert.strictEqual(FhirXml.value(aCheckUps[0], "code/coding/code"), ADULT, "adult (born 1987)");
			assert.strictEqual(FhirXml.value(aCheckUps[0], "code/coding/display/extension/extension/valueString"), "Zahnärztliche Untersuchung (Erwachsen)");
			assert.strictEqual(FhirXml.value(aCheckUps[0], "effectiveDateTime"), FhirXml.dateTime().substring(0, 10), "today");
			assert.strictEqual(FhirXml.value(aCheckUps[0], "subject/reference"), FhirXml.fullUrl(oDoc, "Patient"));
			assert.strictEqual(sectionReferences(oDoc), 1, "Composition section references the check-up");
			assert.notOk(this.oController.fmtCanAddCheckUp(true), "only one check-up");
			assert.ok(this.oController.fmtCanAddGapless(true), "gapless documentation can be added");
			const oComboBox = controls(this.oView, "selectedKey", "resource/Observation/code/coding/code/@value")[0];
			assert.strictEqual(oComboBox.getSelectedKey(), ADULT, "kind shown in the ComboBox");
			const aIdentifierInputs = controls(this.oView, "value", "value/@value").filter((c) => c.isA("sap.m.Input"));
			assert.deepEqual(aIdentifierInputs.map((c) => c.getBindingContext("mio").getProperty("system/@value")), [KZVA, TELEMATIK_ID],
				"KZV-Abrechnungsnummer and Telematik-ID editable");
			assert.strictEqual(aIdentifierInputs[1].getValue(), ORGANIZATION_ID);
		});
	});

	QUnit.test("a child gets the Individualprophylaxe", function (assert) {
		const oBirth = new Date();
		oBirth.setFullYear(oBirth.getFullYear() - 10);
		return this.oController.startCreate(context({}, { birthDate: FhirXml.dateTime(oBirth).substring(0, 10) })).then(() => {
			const oCheckUp = observations(this.oController.getDocument(), CHECK_UP)[0];
			assert.strictEqual(FhirXml.value(oCheckUp, "code/coding/code"), CHILD);
			assert.strictEqual(FhirXml.value(oCheckUp, "code/coding/display"), "Dental prophylaxis, children (procedure)");
			assert.strictEqual(this.oController.fmtKind(), "Kind");
		});
	});

	QUnit.test("choosing the kind in the ComboBox sets the coding", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oComboBox = controls(this.oView, "selectedKey", "resource/Observation/code/coding/code/@value")[0];
			oComboBox.setSelectedKey(CHILD);
			oComboBox.fireChange({ value: oComboBox.getValue() });
			return wait(50);
		}).then(() => {
			const oCheckUp = observations(this.oController.getDocument(), CHECK_UP)[0];
			assert.strictEqual(FhirXml.value(oCheckUp, "code/coding/system"), "http://snomed.info/sct");
			assert.strictEqual(FhirXml.value(oCheckUp, "code/coding/version"), "http://snomed.info/sct/900000000000207008/version/20210131");
			assert.strictEqual(FhirXml.value(oCheckUp, "code/coding/code"), CHILD);
			assert.strictEqual(FhirXml.value(oCheckUp, "code/coding/display/extension/extension/valueString"), "Individualprophylaxe (Kind)");
		});
	});

	QUnit.test("add and delete the check-up and the gapless documentation", function (assert) {
		return this.oController.startCreate(context({})).then(() => this.oController.onAddGapless()).then(nextUIUpdate).then(() => {
			const oDoc = this.oController.getDocument();
			assert.strictEqual(observations(oDoc, GAPLESS).length, 1);
			assert.strictEqual(sectionReferences(oDoc), 2);
			assert.notOk(this.oController.fmtCanAddGapless(true), "only one gapless documentation");
			const aGaplessDate = controls(this.oView, "value", "resource/Observation/valueDateTime/@value");
			assert.strictEqual(aGaplessDate.length, 1, "date field rendered");
			const sCheckUp = fullUrlOf(observations(oDoc, CHECK_UP)[0]);
			this.oController.onDeleteEntry(entryEvent(this.oView, oDoc, sCheckUp));
			assert.strictEqual(observations(oDoc, CHECK_UP).length, 0);
			assert.strictEqual(FhirXml.resolve(oDoc, sCheckUp), undefined);
			assert.strictEqual(sectionReferences(oDoc), 1);
			assert.ok(this.oController.fmtCanAddCheckUp(true), "check-up can be added again");
			return this.oController.onAddCheckUp();
		}).then(() => {
			const oDoc = this.oController.getDocument();
			assert.strictEqual(observations(oDoc, CHECK_UP).length, 1);
			assert.strictEqual(sectionReferences(oDoc), 2);
		});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(() => this.oController.onAddGapless()).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			assert.strictEqual(controls(this.oView, "value", "resource/Organization/address/postalCode/@value")[0].getValueState(), "Error",
				"postal code of the practice missing");
			assert.strictEqual(controls(this.oView, "value", "resource/Patient/address/city/@value")[0].getValueState(), "Error",
				"city of the patient missing");
			assert.strictEqual(controls(this.oView, "value", "resource/Observation/valueDateTime/@value")[0].getValueState(), "Error",
				"gapless date missing");
			assert.strictEqual(controls(this.oView, "value", "resource/Patient/name/given/@value")[0].getValueState(), "None", "prefilled patient name ok");
			assert.strictEqual(controls(this.oView, "value", "resource/Observation/effectiveDateTime/@value")[0].getValueState(), "None", "check-up date: today");
		});
	});

	QUnit.test("without check-up and gapless documentation nothing is uploaded", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			const oDoc = this.oController.getDocument();
			this.oController.onDeleteEntry(entryEvent(this.oView, oDoc, fullUrlOf(observations(oDoc, CHECK_UP)[0])));
			return nextUIUpdate();
		}).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce);
			assert.ok(String(this.oMessageBox.args[0][0]).indexOf("Mindestens") === 0, this.oMessageBox.args[0][0]);
		});
	});

	QUnit.test("upload: pruned FHIR XML, Telematik-ID as identifier, address split, additional data stored per SMC-B", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			controls(this.oView, "value", "resource/Patient/name/family/@value")[0].setValue("Musterfrau-Geändert");
			controls(this.oView, "value", "resource/Organization/telecom/value/@value")[0].setValue("06151 1111111");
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
			assert.strictEqual(FhirXml.child(FhirXml.child(oPatient, "name"), "prefix"), undefined, "no empty title");
			assert.strictEqual(FhirXml.child(FhirXml.child(oPatient, "address"), "line"), undefined, "no empty address line");
			assert.strictEqual(FhirXml.value(oPatient, "address/city"), "Berlin");
			assert.strictEqual(FhirXml.value(oPatient, "address/country"), "D");
			const oOrganization = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Organization"));
			const aIdentifiers = identifiers(oOrganization);
			assert.strictEqual(aIdentifiers.length, 1, "exactly one identifier");
			assert.strictEqual(FhirXml.value(aIdentifiers[0], "system"), TELEMATIK_ID);
			assert.strictEqual(FhirXml.value(aIdentifiers[0], "value"), ORGANIZATION_ID);
			assert.strictEqual(FhirXml.value(oOrganization, "address/line"), "Musterstr. 1");
			const aLineExtensions = FhirXml.child(FhirXml.child(oOrganization, "address"), "line").children;
			assert.strictEqual(FhirXml.value(aLineExtensions[0], "valueString"), "Musterstr.", "streetName");
			assert.strictEqual(FhirXml.value(aLineExtensions[1], "valueString"), "1", "houseNumber");
			assert.strictEqual(FhirXml.value(oOrganization, "address/postalCode"), "64283");
			const oCheckUp = observations(oDoc, CHECK_UP)[0];
			assert.strictEqual(FhirXml.value(oCheckUp, "valueBoolean"), "true");
			assert.strictEqual(observations(oDoc, GAPLESS).length, 0);
			assert.strictEqual(oDoc.getElementsByTagNameNS(NS, "lastUpdated").length, 0, "no Bundle.meta.lastUpdated");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false, "shows the uploaded document");
			const mOrganization = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
			assert.strictEqual(mOrganization["address/postalCode/@value"], "64283", "postal code stored for the SMC-B");
			assert.strictEqual(mOrganization["telecom/value/@value"], "06151 1111111", "phone stored for the SMC-B");
			assert.notOk(Object.keys(window.localStorage).some((k) => k.indexOf("medunited.mio.Patient") === 0), "no patient data stored");
		});
	});

	QUnit.test("a KZV-Abrechnungsnummer replaces the Telematik-ID and is kept for the SMC-B", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => this.oController.onAddGapless()).then(nextUIUpdate).then(() => {
			controls(this.oView, "value", "value/@value").find((c) => c.getBindingContext("mio").getProperty("system/@value") === KZVA)
				.setValue("987654321");
			controls(this.oView, "value", "resource/Observation/valueDateTime/@value")[0].setValue("2016-01-01");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			const oDoc = FhirXml.parse(oSubmitted.xml);
			const aIdentifiers = identifiers(FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Organization")));
			assert.strictEqual(aIdentifiers.length, 1);
			assert.strictEqual(FhirXml.value(aIdentifiers[0], "system"), KZVA);
			assert.strictEqual(FhirXml.value(aIdentifiers[0], "type/coding/code"), "KZVA");
			assert.strictEqual(FhirXml.value(aIdentifiers[0], "value"), "987654321");
			const oGapless = observations(oDoc, GAPLESS)[0];
			assert.strictEqual(FhirXml.value(oGapless, "valueDateTime"), "2016-01-01");
			assert.ok(FhirXml.value(oGapless, "extension/valueString").indexOf("Die Vertragsparteien") === 0, "disclaimer");
			assert.strictEqual(oDoc.getElementsByTagNameNS(NS, "section")[0].getElementsByTagNameNS(NS, "reference").length, 2);
			const mOrganization = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
			assert.strictEqual(mOrganization["identifier/0/value/@value"], "987654321", "KZV-Abrechnungsnummer stored");
		});
	});

	QUnit.test("stored additional data prefill empty fields, card data wins", function (assert) {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
			"identifier/0/value/@value": "987654321",
			"address/city/@value": "Gespeichert",
			"address/postalCode/@value": "64283",
			"telecom/value/@value": "06151 1111111"
		}));
		return this.oController.startCreate(context({})).then(() => {
			const oModel = this.oView.getModel("mio");
			const sOrganization = FhirXml.resourcePath(this.oController.getDocument(), "Organization");
			assert.strictEqual(oModel.getProperty(sOrganization + "/identifier/0/system/@value"), KZVA);
			assert.strictEqual(oModel.getProperty(sOrganization + "/identifier/0/value/@value"), "987654321");
			assert.strictEqual(oModel.getProperty(sOrganization + "/address/postalCode/@value"), "64283");
			assert.strictEqual(oModel.getProperty(sOrganization + "/telecom/value/@value"), "06151 1111111");
			assert.strictEqual(oModel.getProperty(sOrganization + "/address/city/@value"), "Darmstadt", "value from the card is kept");
		});
	});

	QUnit.test("patient address from the context is prefilled", function (assert) {
		return this.oController.startCreate(context({}, { address: { line: "Musterweg 42", postalCode: "10787", city: "Berlin" } })).then(() => {
			const oModel = this.oView.getModel("mio");
			const sPatient = FhirXml.resourcePath(this.oController.getDocument(), "Patient");
			assert.strictEqual(oModel.getProperty(sPatient + "/address/line/@value"), "Musterweg 42");
			assert.strictEqual(oModel.getProperty(sPatient + "/address/city/@value"), "Berlin");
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
