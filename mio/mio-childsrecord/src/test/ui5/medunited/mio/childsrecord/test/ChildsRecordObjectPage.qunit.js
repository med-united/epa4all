sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/childsrecord/MioDescriptor",
	"medunited/mio/childsrecord/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, MioDescriptor) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const VIEW = "medunited.mio.childsrecord.view.ChildsRecordObjectPage";
	const KBV = "https://fhir.kbv.de/StructureDefinition/";
	const QUALIFICATION = "https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_BAR2_WBO|341";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";
	const VALUE = "resource/Observation/valueQuantity/value/@value";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/childsrecord/examples/" + sName)).then((r) => r.text());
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

	/** rendered quantity input of the Observation with the SNOMED code */
	function quantity(oView, sCode) {
		return controls(oView, "value", VALUE).find((c) =>
			c.getBindingContext("mio").getProperty("resource/Observation/code/coding/code/@value") === sCode);
	}

	function resources(oDoc, sType) {
		return Array.prototype.slice.call(oDoc.getElementsByTagNameNS(NS, sType))
			.filter((e) => e.parentNode.localName === "resource");
	}

	function byCode(oDoc, sCode) {
		return Array.prototype.slice.call(oDoc.getElementsByTagNameNS(NS, "resource")).map((r) => r.firstElementChild)
			.find((r) => Array.prototype.some.call(r.getElementsByTagNameNS(NS, "code"), (c) =>
				c.parentNode.localName === "coding" && c.parentNode.parentNode.parentNode === r && c.getAttribute("value") === sCode));
	}

	function profile(oResource) {
		return FhirXml.value(oResource, "meta/profile");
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

	/** rendered Select of the examination (U4 ... U9) */
	function examinationSelect(oView) {
		return oView.findAggregatedObjects(true, (c) => c.isA("sap.m.Select") && !!c.getDomRef() &&
			c.getBindingInfo("items") && c.getBindingInfo("items").path === "/examinations")[0];
	}

	function chooseExamination(oTest, sTitle) {
		const oSelect = examinationSelect(oTest.oView);
		oSelect.setSelectedKey(sTitle);
		oSelect.fireChange({ selectedItem: oSelect.getSelectedItem() });
		return wait(200).then(nextUIUpdate);
	}

	/** create mode with an examination filled in, as a user would do it */
	function fillCreate(oTest, oSubmitted, sTitle) {
		const oView = oTest.oView;
		return oTest.oController.startCreate(context(oSubmitted)).then(nextUIUpdate)
			.then(() => chooseExamination(oTest, sTitle))
			.then(() => {
				[["248334005", "88"], ["27113001", "12.4"]].forEach(([sCode, sValue]) => {
					const oInput = quantity(oView, sCode);
					oInput.setValue(sValue);
					oInput.fireChange({ value: sValue });
				});
				const oCheckBox = oView.findAggregatedObjects(true, (c) => c.isA("sap.m.CheckBox") && !!c.getDomRef())[0];
				oCheckBox.setSelected(true);
				oCheckBox.fireSelect({ selected: true });
				controls(oView, "value", "resource/Observation/valueString/@value")[0].setValue("Altersgerechte Entwicklung");
				const oStatus = controls(oView, "selectedKey", "resource/Observation/valueBoolean/@value")[0];
				oStatus.setSelectedKey("false");
				oStatus.fireChange({ selectedItem: oStatus.getSelectedItem() });
				return wait(100).then(nextUIUpdate);
			}).then(() => {
				controls(oView, "value", "resource/Observation/component/valueString/@value")[0].setValue("Masern");
				controls(oView, "value", "resource/Appointment/requestedPeriod/start/@value")[0].setValue("2027-06-01");
				controls(oView, "value", "resource/Organization/address/postalCode/@value")[0].setValue("64283");
				const oQualification = oView.findAggregatedObjects(true, function (c) {
					return c.isA("sap.m.ComboBox") && c.getDomRef() && c.getItems().some((i) => i.getKey() === QUALIFICATION);
				})[0];
				oQualification.setSelectedKey(QUALIFICATION);
				oQualification.fireSelectionChange({ selectedItem: oQualification.getSelectedItem() });
				return wait(100).then(nextUIUpdate);
			});
	}

	/** expected header values per example */
	const EXPECTED = {
		"childsrecord-u2-full.xml": { kind: "U2", version: "1.0.1", sections: true, persons: true },
		"childsrecord-u3.xml": { kind: "U3", version: "1.0.1", sections: true, persons: true },
		"childsrecord-u9-v1.0.0.xml": { kind: "U9", version: "1.0.0", sections: true, persons: true },
		"childsrecord-participation-card.xml": { kind: "Teilnahmekarte", version: "1.0.1", sections: false, persons: true },
		"childsrecord-parental-notes.xml": { kind: "Elternnotiz", version: "1.0.1", sections: true, persons: false },
		"childsrecord-created-by-ui.xml": { kind: "U7", version: "1.0.1", sections: true, persons: true }
	};

	QUnit.module("Display", hooks);

	MioDescriptor.examples.forEach(function (sPath) {
		const sName = sPath.split("/").pop();
		QUnit.test("example " + sName, function (assert) {
			const mExpected = EXPECTED[sName];
			assert.ok(mExpected, "expectations for every example");
			return example(sName).then((sXml) => {
				this.oController.setDocument(sXml);
				return nextUIUpdate();
			}).then(() => {
				const c = this.oController;
				const oViewModel = this.oView.getModel("view");
				assert.strictEqual(oViewModel.getProperty("/error"), "", "readable");
				assert.strictEqual(oViewModel.getProperty("/editMode"), false);
				assert.strictEqual(c.fmtKind(), mExpected.kind, "kind");
				assert.strictEqual(c.fmtProfileVersion(), mExpected.version, "profile version");
				assert.ok(c.fmtExaminationName(), "examination: " + c.fmtExaminationName());
				assert.ok(/^\d\d\.\d\d\.\d{4}$/.test(c.fmtExaminationDate()), "date: " + c.fmtExaminationDate());
				assert.strictEqual(c.fmtHasSections(false, ""), mExpected.sections, "findings section");
				assert.strictEqual(c.fmtHasPersons(false, ""), mExpected.persons, "persons section");
				assert.ok(c.fmtHasNotes(false, ""), "information for parents");
				const aRows = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ColumnListItem") && !!o.getDomRef());
				assert.strictEqual(aRows.length, Number(c.fmtEntryCount()), "one row per referenced entry");
				aRows.forEach((oRow) => {
					const sTitle = oRow.getCells()[0].getText();
					assert.ok(sTitle, "row title " + sTitle + ": " + oRow.getCells()[1].getText());
				});
				const aPatient = controls(this.oView, "text", "resource/Patient/identifier/value/@value");
				assert.ok(aPatient.length > 0 && aPatient.every((t) => t.getText() === "X110485291"), "test patient shown");
			});
		});
	});

	QUnit.test("U2: values of results and empty sections", function (assert) {
		return example("childsrecord-u2-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(c.fmtEntryCount(), "13");
			assert.strictEqual(c.fmtExaminationDate(), "03.09.2021");
			const aRows = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ColumnListItem") && !!o.getDomRef());
			const oMeasures = aRows.find((r) => r.getCells()[0].getText() === "Körpermaße:");
			assert.ok(oMeasures, "body measures row");
			assert.ok(oMeasures.getCells()[1].getText().indexOf("Körpergewicht in g: 3800,0 g") > -1, oMeasures.getCells()[1].getText());
			const aEmpty = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && !!o.getDomRef() && o.getText() === "Keine Angaben");
			assert.ok(aEmpty.length >= 2, "sections with emptyReason: " + aEmpty.length);
		});
	});

	QUnit.test("Elternnotiz: author display and note", function (assert) {
		return example("childsrecord-parental-notes.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const aAuthor = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectAttribute") && !!o.getDomRef() && o.getText() === "Eltern");
			assert.strictEqual(aAuthor.length, 1, "author display");
			const aRows = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ColumnListItem") && !!o.getDomRef());
			assert.strictEqual(aRows.length, 1);
			assert.strictEqual(aRows[0].getCells()[1].getText(), "Das Kind fällt ständig hin.");
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		this.oController.setDocument("<Bundle");
		const oViewModel = this.oView.getModel("view");
		assert.ok(oViewModel.getProperty("/error"), "error message");
		assert.strictEqual(oViewModel.getProperty("/source"), "<Bundle");
		assert.notOk(this.oController.fmtHasSections(false, oViewModel.getProperty("/error")));
		assert.notOk(this.oController.fmtHasPersons(false, oViewModel.getProperty("/error")));
	});

	QUnit.module("Create", hooks);

	QUnit.test("template filled from the context", function (assert) {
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
			assert.strictEqual(FhirXml.value(resources(oDoc, "Encounter")[0], "period/start"), FhirXml.dateTime().substring(0, 10), "today");
			assert.strictEqual(resources(oDoc, "Composition").length, 0, "no Composition before the examination is chosen");
		});
	});

	QUnit.test("choosing the examination inserts its Composition and sets the body measures", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => chooseExamination(this, "U5")).then(() => {
			const oDoc = this.oController.getDocument();
			let aCompositions = resources(oDoc, "Composition");
			assert.strictEqual(aCompositions.length, 1);
			assert.strictEqual(profile(aCompositions[0]), KBV + "KBV_PR_MIO_CMR_Composition_U5|1.0.1");
			assert.strictEqual(oDoc.documentElement.getElementsByTagNameNS(NS, "entry")[0].getElementsByTagNameNS(NS, "Composition").length, 1,
				"Composition is the first entry");
			assert.strictEqual(FhirXml.value(aCompositions[0], "subject/reference"), FhirXml.fullUrl(oDoc, "Patient"));
			assert.strictEqual(FhirXml.value(resources(oDoc, "Encounter")[0], "type/coding/code"), "170263002");
			assert.strictEqual(profile(byCode(oDoc, "27113001")), KBV + "KBV_PR_MIO_CMR_Observation_U2_U6_Body_Weight|1.0.1");
			assert.ok(quantity(this.oView, "363812007"), "head circumference input for U5");
			const oWeight = quantity(this.oView, "27113001");
			oWeight.setValue("7500");
			oWeight.fireChange({ value: "7500" });
			return chooseExamination(this, "U8");
		}).then(() => {
			const oDoc = this.oController.getDocument();
			const aCompositions = resources(oDoc, "Composition");
			assert.strictEqual(aCompositions.length, 1, "Composition replaced");
			assert.strictEqual(profile(aCompositions[0]), KBV + "KBV_PR_MIO_CMR_Composition_U8|1.0.1");
			const oWeight = byCode(oDoc, "27113001");
			assert.strictEqual(profile(oWeight), KBV + "KBV_PR_MIO_CMR_Observation_U7_U9_Body_Weight|1.0.1");
			assert.strictEqual(FhirXml.value(oWeight, "valueQuantity/unit"), "kg");
			assert.strictEqual(FhirXml.value(oWeight, "valueQuantity/value"), "7.5", "converted g → kg");
			assert.strictEqual(profile(byCode(oDoc, "248326004")), KBV + "KBV_PR_MIO_CMR_Diagnostic_Report_U7_U9_Body_Measures|1.0.1");
			assert.notOk(quantity(this.oView, "363812007"), "no head circumference for U8");
		});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			assert.strictEqual(examinationSelect(this.oView).getValueState(), "Error", "examination marked");
			const oGiven = controls(this.oView, "value", "resource/Patient/name/given/@value")[0];
			assert.strictEqual(oGiven.getValueState(), "None", "prefilled patient name ok");
		});
	});

	QUnit.test("beforeSave requires the examination", function (assert) {
		return this.oController.startCreate(context({})).then(() => {
			assert.throws(() => this.oController.beforeSave(this.oController.getDocument().cloneNode(true)), /U4 bis U9/);
		});
	});

	QUnit.test("upload: U7 with results, unused entries removed, additional data stored per card", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted, "U7").then(() => {
			controls(this.oView, "value", "resource/Patient/name/family/@value")[0].setValue("Musterfrau-Geändert");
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
			assert.strictEqual(FhirXml.value(oPractitioner, "qualification/code/coding/code"), "341");
			assert.strictEqual(FhirXml.value(oPractitioner, "qualification/code/coding/version"), "1.15");

			assert.notOk(byCode(oDoc, "363812007"), "no head circumference for U7");
			assert.strictEqual(FhirXml.value(byCode(oDoc, "60621009"), "valueQuantity/value"), "16", "BMI 12.4 kg / (0.88 m)²");
			assert.strictEqual(FhirXml.value(byCode(oDoc, "281900007"), "valueBoolean"), "true");
			const oStatus = byCode(oDoc, "171258008");
			assert.strictEqual(FhirXml.value(oStatus, "valueBoolean"), "false");
			assert.strictEqual(FhirXml.value(oStatus, "component/valueString"), "Masern");
			const oReport = byCode(oDoc, "248326004");
			const aResults = Array.prototype.filter.call(oReport.children, (e) => e.localName === "result");
			assert.strictEqual(aResults.length, 3, "height, weight, BMI");
			aResults.forEach((r) => assert.ok(FhirXml.resolve(oDoc, FhirXml.value(r, "reference")), "result resolvable"));

			const oComposition = resources(oDoc, "Composition")[0];
			Array.prototype.forEach.call(oComposition.getElementsByTagNameNS(NS, "section"), (oSection) => {
				const aEntries = Array.prototype.filter.call(oSection.children, (e) => e.localName === "entry");
				const bEmpty = Array.prototype.some.call(oSection.children, (e) => e.localName === "emptyReason");
				assert.ok(aEntries.length > 0 !== bEmpty, FhirXml.value(oSection, "title") + ": entries or emptyReason");
				aEntries.forEach((e) => assert.ok(FhirXml.resolve(oDoc, FhirXml.value(e, "reference")), "entry resolvable"));
			});
			resources(oDoc, "Observation").forEach((o) => assert.strictEqual(FhirXml.value(o, "effectiveDateTime"),
				FhirXml.value(resources(oDoc, "Encounter")[0], "period/start"), "effective = date of the examination"));

			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false, "shows the uploaded document");
			assert.strictEqual(this.oController.fmtKind(), "U7");
			const mPractitioner = JSON.parse(window.localStorage.getItem("medunited.mio.Practitioner." + PRACTITIONER_ID));
			assert.strictEqual(mPractitioner["qualification/code/coding/code/@value"], "341", "qualification stored for the eHBA");
			const mOrganization = JSON.parse(window.localStorage.getItem("medunited.mio.Organization." + ORGANIZATION_ID));
			assert.strictEqual(mOrganization["address/postalCode/@value"], "64283", "postal code stored for the SMC-B");
			assert.notOk(Object.keys(window.localStorage).some((k) => k.indexOf("medunited.mio.Patient") === 0), "no patient data stored");
		});
	});

	QUnit.test("upload: only required values, empty results removed", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => chooseExamination(this, "U4")).then(() => {
			[["248334005", "61"], ["27113001", "6200"]].forEach(([sCode, sValue]) => {
				const oInput = quantity(this.oView, sCode);
				oInput.setValue(sValue);
				oInput.fireChange({ value: sValue });
			});
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			const oDoc = FhirXml.parse(oSubmitted.xml);
			["281900007", "363812007", "60621009", "703852005", "171258008"].forEach((sCode) => assert.notOk(byCode(oDoc, sCode), "removed " + sCode));
			assert.strictEqual(resources(oDoc, "Appointment").length, 0, "no appointment");
			assert.strictEqual(FhirXml.value(byCode(oDoc, "27113001"), "valueQuantity/unit"), "g");
			const oComposition = resources(oDoc, "Composition")[0];
			assert.strictEqual(profile(oComposition), KBV + "KBV_PR_MIO_CMR_Composition_U4|1.0.1");
			const aSub = Array.prototype.filter.call(oComposition.getElementsByTagNameNS(NS, "section"), (s) => s.parentNode.localName === "section");
			assert.strictEqual(aSub.length, 1, "sub-section kept");
			assert.ok(Array.prototype.some.call(aSub[0].children, (e) => e.localName === "emptyReason"), "sub-section without status: emptyReason");
		});
	});

	QUnit.test("stored additional data prefill empty fields, card data wins", function (assert) {
		window.localStorage.setItem("medunited.mio.Practitioner." + PRACTITIONER_ID, JSON.stringify({
			"qualification/code/coding/system/@value": "https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_BAR2_WBO",
			"qualification/code/coding/code/@value": "341",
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
			assert.strictEqual(oModel.getProperty(sPractitioner + "/qualification/code/coding/code/@value"), "341");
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
