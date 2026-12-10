sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/mothersrecord/MioDescriptor",
	"medunited/mio/mothersrecord/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, MioDescriptor) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const VIEW = "medunited.mio.mothersrecord.view.MothersRecordObjectPage";
	const WEEK_AND_DAY = "https://fhir.kbv.de/StructureDefinition/KBV_EX_MIO_MR_Pregnancy_Week_And_Day";
	const QUALIFICATION = "urn:oid:1.3.6.1.4.1.19376.3.276.1.5.11|41";
	const PRACTITIONER_ID = "1-QUNIT-MR-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-MR-ORGANIZATION";

	/** Object Page sections (title) visible for each example */
	const SECTIONS = {
		"mothersrecord-v110-full.xml": ["Termine", "Terminbestimmung", "Anamnese und allgemeine Befunde", "Besondere Befunde",
			"Beratung", "Laboruntersuchungen und Rötelnschutz", "Gravidogramm", "Ultraschall", "Cardiotokografie",
			"Abschluss-Untersuchung/Epikrise", "Stationäre Behandlung", "Patientin", "Beteiligte Personen"],
		"mothersrecord-v110-birth.xml": ["Anamnese und allgemeine Befunde", "Abschluss-Untersuchung/Epikrise", "Patientin",
			"Beteiligte Personen"],
		"mothersrecord-v100-laboratory.xml": ["Anamnese und allgemeine Befunde", "Laboruntersuchungen und Rötelnschutz",
			"Patientin", "Beteiligte Personen"],
		"mothersrecord-v100-chart.xml": ["Gravidogramm", "Patientin", "Beteiligte Personen"],
		"mothersrecord-created-by-ui.xml": ["Gravidogramm", "Patientin", "Beteiligte Personen"]
	};

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/mothersrecord/examples/" + sName)).then((r) => r.text());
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
				name: { prefix: "Dr. med.", given: "Hanna", family: "Hebamm-Test" }
			},
			organization: {
				identifier: { telematikId: ORGANIZATION_ID },
				name: "Frauenarztpraxis QUnit",
				address: { line: "Musterstr. 12a", city: "Darmstadt" }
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

	/** rendered controls of the view bound with the property to the (relative) path */
	function controls(oView, sProperty, sPath) {
		return oView.findAggregatedObjects(true, function (c) {
			return c.getBindingPath && c.getBindingPath(sProperty) === sPath && !!c.getDomRef();
		});
	}

	/** input of the Gravidogramm finding with the German name (create mode) */
	function findingInputs(oTest, sTitle) {
		return oTest.oView.findAggregatedObjects(true, function (c) {
			const oContext = c.isA("sap.m.Input") && c.getDomRef() && c.getBindingContext("mio");
			return !!oContext && /valueQuantity\/value\/@value$|valueString\/@value$/.test(c.getBindingPath("value")) &&
				oTest.oController.fmtEntryTitle(FhirXml.value(entryOf(oContext.getObject()), "fullUrl")) === sTitle;
		});
	}

	function entryOf(oElement) {
		let e = oElement;
		while (e && !(e.localName === "entry" && e.parentNode === e.ownerDocument.documentElement)) {
			e = e.parentNode;
		}
		return e;
	}

	function weekInput(oView, sUrl) {
		return controls(oView, "value", "valueQuantity/value/@value").filter((c) =>
			c.getBindingContext("mio").getProperty("@url") === sUrl)[0];
	}

	function sectionTitles(oView) {
		return oView.byId("mothersRecordObjectPage").getSections().filter((s) => s.getVisible()).map((s) => s.getTitle());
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

	/** create mode filled in as a user would do it: date, week, three findings, Katalog B, Zusatzdaten */
	function fillCreate(oTest, oSubmitted) {
		const oView = oTest.oView;
		return oTest.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(function () {
			controls(oView, "value", "resource/ClinicalImpression/effectiveDateTime/@value")[0].setValue("2026-11-30");
			weekInput(oView, "schwangerschaftswoche").setValue("24");
			weekInput(oView, "ergaenzendeTage").setValue("3");
			findingInputs(oTest, "Fundusstand/Symphyse-Fundusabstand").forEach((c) => c.getVisible() && c.setValue("Nabel"));
			findingInputs(oTest, "Körpergewicht").forEach((c) => c.getVisible() && c.setValue("68.5"));
			const aPressure = findingInputs(oTest, "Blutdruck");
			aPressure[0].setValue("120");
			aPressure[1].setValue("80");
			controls(oView, "value", "resource/Patient/address/city/@value")[0].setValue("Berlin");
			controls(oView, "value", "resource/Organization/address/postalCode/@value")[0].setValue("64283");
			oView.findAggregatedObjects(true, (c) => c.isA("sap.m.Input") && c.getDomRef() &&
				c.getBindingPath("value") === "value/@value" &&
				c.getBindingContext("mio").getProperty("system/@value") === "http://fhir.de/NamingSystem/arge-ik/iknr")[0].setValue("123456789");
			const oQualification = oView.findAggregatedObjects(true, function (c) {
				return c.isA("sap.m.ComboBox") && c.getDomRef() && c.getItems().some((i) => i.getKey() === QUALIFICATION);
			})[0];
			oQualification.setSelectedKey(QUALIFICATION);
			oQualification.fireSelectionChange({ selectedItem: oQualification.getSelectedItem() });
			const oRisks = oView.findAggregatedObjects(true, (c) => c.isA("sap.m.MultiComboBox") && c.getDomRef())[0];
			oRisks.setSelectedKeys(["27624003", "66214007"]);
			return oTest.oController.onSpecialFindingsChange({ getSource: () => oRisks });
		}).then(() => wait(100)).then(nextUIUpdate);
	}

	QUnit.module("Display", hooks);

	Object.keys(SECTIONS).forEach(function (sName) {
		QUnit.test(sName + ": sections of the document", function (assert) {
			return example(sName).then((sXml) => {
				this.oController.setDocument(sXml);
				return nextUIUpdate();
			}).then(() => {
				assert.strictEqual(this.oView.getModel("view").getProperty("/error"), "", "readable");
				assert.deepEqual(sectionTitles(this.oView), SECTIONS[sName].concat(["Quelldokument"]), "visible sections");
				const aRows = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ColumnListItem") && o.getDomRef());
				assert.ok(aRows.length > 0, aRows.length + " rows");
				const aEmpty = aRows.filter((o) => {
					const sReference = o.getBindingContext("mio").getProperty("reference/@value");
					return sReference && !this.oController.fmtEntryTitle(sReference);
				});
				assert.strictEqual(aEmpty.length, 0, "every section entry has a title");
			});
		});
	});

	QUnit.test("full example: header facts and formatted values", function (assert) {
		return example("mothersrecord-v110-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			const oDoc = c.getDocument();
			assert.strictEqual(c.fmtVersion(), "MIO 1.1.0");
			assert.strictEqual(c.fmtDeliveryDate(), "02.01.2020");
			assert.strictEqual(c.fmtGravidaPara(), "2 / 2");
			assert.ok(/^02\.01\.2020/.test(c.fmtLastChartEntry()), c.fmtLastChartEntry());
			const sPressure = FhirXml.value(oDoc.getElementsByTagNameNS(NS, "Observation")[0].ownerDocument
				.evaluate("//*[local-name()='profile'][contains(@value,'Observation_Blood_Pressure|')]/ancestor::*[local-name()='entry'][1]",
					oDoc, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue, "fullUrl");
			assert.ok(/^\d+\/\d+ mm ?Hg$/.test(c.fmtEntryValue(sPressure)), "blood pressure: " + c.fmtEntryValue(sPressure));
			assert.strictEqual(c.fmtEntryTitle(sPressure), "Blutdruck");
		});
	});

	QUnit.test("1.0.0 example: version and Gravidogramm entry", function (assert) {
		return example("mothersrecord-v100-chart.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(this.oController.fmtVersion(), "MIO 1.0.0");
			assert.ok(this.oController.fmtHasChartEntries(false, ""));
			assert.notOk(this.oController.fmtHasChildren(false, ""));
			const aRows = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ColumnListItem") && o.getDomRef() &&
				!!o.getBindingContext("mio").getProperty("resource/ClinicalImpression/id/@value"));
			assert.strictEqual(aRows.length, 1, "one Gravidogramm row");
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		this.oController.setDocument("<Bundle");
		const oViewModel = this.oView.getModel("view");
		assert.ok(oViewModel.getProperty("/error"), "error message");
		assert.strictEqual(oViewModel.getProperty("/source"), "<Bundle");
		assert.notOk(this.oController.fmtHasSection(false, oViewModel.getProperty("/error"), "", "Termine"));
		assert.notOk(this.oController.fmtHasChartEntries(false, oViewModel.getProperty("/error")));
	});

	QUnit.module("Create", hooks);

	QUnit.test("template filled from the context", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oModel = this.oView.getModel("mio");
			const oDoc = this.oController.getDocument();
			const sPatient = FhirXml.resourcePath(oDoc, "Patient");
			const sPractitioner = FhirXml.resourcePath(oDoc, "Practitioner");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), true);
			assert.ok(MioDescriptor.matches(oDoc), "the template is a Mutterpass");
			assert.strictEqual(oModel.getProperty(sPatient + "/identifier/value/@value"), "X110485291");
			assert.strictEqual(oModel.getProperty(sPatient + "/name/family/@value"), "Musterfrau-Test");
			assert.strictEqual(oModel.getProperty(sPractitioner + "/name/given/@value"), "Hanna");
			assert.notOk(oDoc.documentElement.outerHTML.indexOf(PRACTITIONER_ID) >= 0, "no Telematik-ID in the document");
			assert.strictEqual(oModel.getProperty(FhirXml.resourcePath(oDoc, "Organization") + "/name/@value"), "Frauenarztpraxis QUnit");
			assert.strictEqual(oDoc.getElementsByTagNameNS(NS, "Observation").length, 12, "all Gravidogramm findings offered");
			assert.deepEqual(sectionTitles(this.oView), ["Gravidogramm", "Patientin", "Beteiligte Personen"]);
			const oImpression = oDoc.getElementsByTagNameNS(NS, "ClinicalImpression")[0];
			assert.strictEqual(FhirXml.value(oImpression, "effectiveDateTime"), FhirXml.dateTime().substring(0, 10), "today");
			assert.ok(weekInput(this.oView, "schwangerschaftswoche"), "week input rendered");
			assert.strictEqual(findingInputs(this, "Blutdruck").length, 2, "systolic and diastolic input");
		});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			assert.strictEqual(weekInput(this.oView, "schwangerschaftswoche").getValueState(), "Error", "empty week marked");
			assert.strictEqual(controls(this.oView, "value", "resource/Patient/address/city/@value")[0].getValueState(), "Error",
				"city of the patient (Patient_Mother.address.city min 1)");
			assert.strictEqual(controls(this.oView, "value", "resource/Patient/name/given/@value")[0].getValueState(), "None",
				"prefilled patient name ok");
		});
	});

	QUnit.test("no finding or no practitioner identifier stops the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			weekInput(this.oView, "schwangerschaftswoche").setValue("12");
			weekInput(this.oView, "ergaenzendeTage").setValue("0");
			controls(this.oView, "value", "resource/Patient/address/city/@value")[0].setValue("Berlin");
			controls(this.oView, "value", "resource/Organization/address/postalCode/@value")[0].setValue("64283");
			this.oController.onMioSave();
			assert.strictEqual(this.oMessageBox.args[0][0], "Mindestens einen Befund der Untersuchung erfassen");
			findingInputs(this, "Blutdruck")[0].setValue("120");
			this.oController.onMioSave();
			assert.strictEqual(this.oMessageBox.args[1][0], "Blutdruck: systolischen und diastolischen Wert angeben");
			findingInputs(this, "Blutdruck")[1].setValue("80");
			this.oController.onMioSave();
			assert.strictEqual(this.oMessageBox.args[2][0], "EFN oder IK-Nummer der Ärztin, des Arztes bzw. der Hebamme angeben");
			assert.notOk(oSubmitted.xml, "nothing uploaded");
		});
	});

	QUnit.test("upload: pruned Mutterpass 1.1.0, unused findings removed, additional data stored per card", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			assert.ok(oSubmitted.xml, "submitted");
			assert.ok(oSubmitted.xml.indexOf("value=\"\"") < 0, "no empty values");
			assert.ok(oSubmitted.xml.indexOf("{{") < 0, "no placeholders");
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.ok(MioDescriptor.matches(oDoc));
			assert.strictEqual(MioDescriptor.igFor(oDoc), "mothersrecord_V_1_1_0");
			const aObservations = Array.prototype.slice.call(oDoc.getElementsByTagNameNS(NS, "Observation"));
			assert.strictEqual(aObservations.length, 3, "fundus height, weight, blood pressure");
			aObservations.forEach((o) => assert.strictEqual(FhirXml.value(o, "effectiveDateTime"), "2026-11-30", "date of the check-up"));
			const oImpression = oDoc.getElementsByTagNameNS(NS, "ClinicalImpression")[0];
			assert.strictEqual(oImpression.getElementsByTagNameNS(NS, "item").length, 3, "investigation items follow");
			const oWeek = Array.prototype.find.call(FhirXml.child(oImpression, "effectiveDateTime").children,
				(e) => e.getAttribute("url") === WEEK_AND_DAY);
			assert.ok(oWeek, "week and day");
			assert.strictEqual(this.oController.fmtGestationalAge.call(this.oController, FhirXml.value(entryOf(oImpression), "fullUrl")), "24+3");
			assert.strictEqual(oImpression.getElementsByTagNameNS(NS, "finding").length, 2, "two Katalog B risks");
			assert.strictEqual(FhirXml.value(FhirXml.child(oImpression, "finding"), "itemCodeableConcept/coding/code"), "27624003");
			const oEncounter = oDoc.getElementsByTagNameNS(NS, "Encounter")[0];
			assert.strictEqual(FhirXml.value(oEncounter, "period/start"), "2026-11-30");
			const oPractitioner = oDoc.getElementsByTagNameNS(NS, "Practitioner")[0];
			assert.strictEqual(oPractitioner.getElementsByTagNameNS(NS, "identifier").length, 1, "only the IK, EFN pruned");
			assert.strictEqual(FhirXml.value(oPractitioner, "identifier/value"), "123456789");
			assert.strictEqual(FhirXml.value(oPractitioner, "qualification/code/coding/code"), "41");
			const oOrganization = oDoc.getElementsByTagNameNS(NS, "Organization")[0];
			const aLine = Array.prototype.slice.call(FhirXml.child(FhirXml.child(oOrganization, "address"), "line").children);
			assert.deepEqual(aLine.map((e) => FhirXml.value(e, "valueString")), ["Musterstr.", "12a"], "street name and house number");
			assert.strictEqual(FhirXml.child(FhirXml.child(oDoc.getElementsByTagNameNS(NS, "Patient")[0], "address"), "line"), undefined,
				"patient without street: no line");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false, "shows the uploaded document");
			const mPractitioner = JSON.parse(window.localStorage.getItem("medunited.mio.Practitioner." + PRACTITIONER_ID));
			assert.strictEqual(mPractitioner["identifier/1/value/@value"], "123456789", "IK stored for the eHBA");
			assert.strictEqual(mPractitioner["qualification/code/coding/code/@value"], "41");
			const mOrganization = JSON.parse(window.localStorage.getItem("medunited.mio.Organization." + ORGANIZATION_ID));
			assert.strictEqual(mOrganization["address/postalCode/@value"], "64283", "postal code stored for the SMC-B");
			assert.notOk(Object.keys(window.localStorage).some((k) => k.indexOf("medunited.mio.Patient") === 0), "no patient data stored");
			window.mioCreatedDocument = oSubmitted.xml;
		});
	});

	QUnit.test("stored additional data prefill empty fields, card data wins", function (assert) {
		window.localStorage.setItem("medunited.mio.Practitioner." + PRACTITIONER_ID, JSON.stringify({
			"identifier/0/value/@value": "123456789012345",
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
			assert.strictEqual(oModel.getProperty(sPractitioner + "/identifier/0/value/@value"), "123456789012345", "EFN");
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
