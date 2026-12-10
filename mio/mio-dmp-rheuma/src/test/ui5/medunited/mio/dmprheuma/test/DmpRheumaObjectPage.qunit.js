sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/common/cda/CdaXml",
	"medunited/mio/dmprheuma/MioDescriptor",
	"medunited/mio/dmprheuma/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, CdaXml, MioDescriptor) {
	"use strict";

	const VIEW = "medunited.mio.dmprheuma.view.DmpRheumaObjectPage";
	const HEADER = "/clinical_document_header";
	const INSURANCE = HEADER + "/patient/local_header/sciphox:sciphox-ssu/sciphox:GesetzlicheKrankenversicherung";
	const FINDINGS = "Anamnese- und Befunddaten";
	const MEASURES = "Medikamentöse und sonstige Maßnahmen";
	const DAS28 = "Aktuelle Krankheitsaktivität - DAS-28-Wert";
	const BEFORE = "Bereits vor Einschreibung in das DMP an einer Rheuma-Schulung teilgenommen";
	const ATTENDED = "Rheuma-Schulung wahrgenommen";
	const INFO = "Vom Patienten gewünschte Informationsangebote der Krankenkasse";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dmprheuma/examples/" + sName)).then((r) => r.text());
	}

	function wait(iMs) {
		return new Promise((resolve) => setTimeout(resolve, iMs || 50));
	}

	/** create context as the host builds it (mio/SPECIFICATION.md 5.6/5.7) */
	function context(oSubmitted) {
		return {
			patient: {
				identifier: { kvid10: "X110485291" },
				name: { given: "Erika", family: "Musterfrau-Test" },
				birthDate: "1987-11-23",
				gender: "female",
				address: { line: "Teststraße 1", postalCode: "10117", city: "Berlin", country: "D" }
			},
			coverage: { type: "GKV", payor: { identifier: { iknr: "109500969" }, display: "Test GKV-SV" } },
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

	/** rendered edit row of a parameter: { row, field } */
	function row(oView, sParameter) {
		const oRow = oView.findAggregatedObjects(true, function (c) {
			const oContext = c.isA("sap.m.ColumnListItem") && c.getBindingContext("mio");
			return oContext && c.getDomRef() && c.getParent().getVisible() && oContext.getProperty("sciphox:Parameter/@DN") === sParameter &&
				!!c.getCells()[0].isA("sap.m.Label");
		})[0];
		return oRow && { row: oRow, field: oRow.getCells()[1] };
	}

	/** the first control of a type inside the field of a row */
	function inside(oRow, sType) {
		return oRow.field.isA(sType) ? oRow.field : oRow.field.findAggregatedObjects(true, (c) => c.isA(sType))[0];
	}

	function choose(oView, sParameter, vValue) {
		const oRow = row(oView, sParameter);
		const oMulti = inside(oRow, "sap.m.MultiComboBox");
		if (oMulti) {
			oMulti.setSelectedKeys([].concat(vValue));
			oMulti.fireSelectionFinish({ selectedItems: oMulti.getSelectedItems() });
		} else {
			inside(oRow, "sap.m.Select").setSelectedKey(vValue);
		}
	}

	function enter(oView, sParameter, sValue) {
		inside(row(oView, sParameter), "sap.m.Input").setValue(sValue);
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
				return Promise.all([this.oController.terminologyLoaded(), nextUIUpdate()]);
			});
		},
		afterEach: function () {
			this.oMessageBox.restore();
			this.oToast.restore();
			this.oView.destroy();
			clearStorage();
		}
	};

	/** create mode with every required field of an Erstdokumentation filled in, as a user would do it */
	function fillCreate(oTest, oSubmitted) {
		const oView = oTest.oView;
		return oTest.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(function () {
			controls(oView, "value", HEADER + "/patient/person/id/@EX")[0].setValue("4711");
			controls(oView, "selectedKey", INSURANCE + "/sciphox:Versichertenart/@V")[0].setSelectedKey("1");
			oView.findAggregatedObjects(true, (c) => c.isA("sap.m.Input") && c.getDomRef() && c.getBindingPath("value") === "@EX")
				.forEach((oInput) => oInput.setValue(oInput.getBindingContext("mio").getProperty("@RT") === "BSNR" ? "123456700" : "123456701"));
			controls(oView, "value", "@V").filter((c) => c.getBindingContext("mio").getPath().indexOf("telecom") > 0)[0].setValue("06151 1234567");
			controls(oView, "value", HEADER + "/provider/person/addr/ZIP/@V")[0].setValue("64283");
			choose(oView, "Einschreibung wegen", ["rheumatoide Arthritis"]);
			enter(oView, "Körpergröße", "1,7");
			enter(oView, "Körpergewicht", "72");
			enter(oView, "Blutdruck systolisch", "128");
			enter(oView, "Blutdruck diastolisch", "82");
			choose(oView, "Raucher", "Nein");
			choose(oView, "Begleiterkrankungen", ["Keine der genannten Erkrankungen"]);
			enter(oView, DAS28, "3");
			choose(oView, "Erkrankungsdauer der rheumatoiden Arthritis (zum Zeitpunkt der aktuellen Dokumentation)", "Weniger als zwei Jahre");
			choose(oView, "Klinische Einschätzung des Osteoporoserisikos durchgeführt", "Ja");
			choose(oView, "Aktuelle Glukokortikoidtherapie wegen rheumatoider Arthritis", "Ja, bis zu 6 Monate lang");
			choose(oView, "Aktuelle DMARD-Therapie", "Ja");
			choose(oView, "Regelmäßige körperliche Aktivität", ["Nicht möglich", "Nein"]);
			choose(oView, BEFORE, "Nein");
			choose(oView, "Rheuma-Schulung empfohlen (bei aktueller Dokumentation)", "Ja");
			choose(oView, "Dokumentationsintervall", "Quartalsweise");
			return wait(100).then(nextUIUpdate);
		});
	}

	function texts(oView) {
		return oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && o.getDomRef()).map((o) => o.getText()).join("|");
	}

	QUnit.module("Display", hooks);

	QUnit.test("every example: five paragraphs as sub sections, one table row per observation", function (assert) {
		const aExamples = MioDescriptor.examples.map((s) => s.replace("examples/", ""));
		return aExamples.reduce((p, sName) => p.then(() => example(sName)).then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate().then(() => {
				const oDoc = this.oController.getDocument();
				assert.strictEqual(this.oView.getModel("view").getProperty("/error"), "", sName + ": readable");
				const oSection = this.oView.findAggregatedObjects(true, (c) => c.isA("sap.uxap.ObjectPageSection") &&
					c.getBindingInfo("subSections"))[0];
				assert.deepEqual(oSection.getSubSections().map((s) => s.getTitle()), CdaXml.paragraphs(oDoc).map(CdaXml.caption),
					sName + ": sub section per paragraph");
				assert.strictEqual(oSection.getSubSections().length, 5, sName + ": five paragraphs");
				const iObservations = CdaXml.paragraphs(oDoc).reduce((i, oParagraph) => i + CdaXml.observations(oParagraph).length, 0);
				const aRows = oSection.findAggregatedObjects(true, (c) => c.isA("sap.m.ColumnListItem") && !!c.getDomRef());
				assert.strictEqual(aRows.length, iObservations, sName + ": " + iObservations + " rows");
			});
		}), Promise.resolve());
	});

	QUnit.test("Erstdokumentation: header, key facts, participants", function (assert) {
		return example("dmp-rheuma-ee-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false);
			assert.strictEqual(c.fmtCdaKind(this.oView.getModel("mio").getProperty(HEADER + "/document_type_cd/@V")), "Erstdokumentation");
			assert.strictEqual(c.fmtDas28(), "4,1", "DAS-28 without {Punktzahl}");
			assert.strictEqual(c.fmtBloodPressure(), "130/80 mmHg");
			assert.strictEqual(c.fmtDmard(), "Ja");
			assert.strictEqual(c.fmtGlucocorticoid(), "Ja, länger als 6 Monate");
			assert.strictEqual(c.fmtInterval(), "Quartalsweise");
			assert.strictEqual(c.observationText(FINDINGS, "Körpergewicht"), "080 kg");
			assert.strictEqual(c.observationText("Schulung", BEFORE), "Ja", "EE field");
			const sText = texts(this.oView);
			assert.ok(sText.indexOf("Erika Musterfrau-Test") >= 0, "patient name");
			assert.ok(sText.indexOf("X110485291") >= 0, "insurance number");
			assert.ok(sText.indexOf("274343489") >= 0, "LANR of the provider (filtered id list)");
			assert.ok(sText.indexOf("(0221)4449-0") >= 0, "phone without tel:");
			assert.ok(sText.indexOf("Mitglied") >= 0, "Versichertenart as text");
			assert.ok(sText.indexOf("Osteoporose") >= 0 && sText.indexOf("rheumatoide Arthritis") >= 0, "multiple result texts");
			assert.ok(sText.indexOf("Tabakverzicht") >= 0 && sText.indexOf("Körperliches Training") >= 0, "optional multiple choice");
		});
	});

	QUnit.test("Verlaufsdokumentation shows the training attended", function (assert) {
		return example("dmp-rheuma-ev-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(this.oController.fmtCdaKind("EDMP_RHEUMATOIDE_ARTHRITIS_EV"), "Verlaufsdokumentation");
			assert.strictEqual(this.oController.fmtDas28(), "3,8");
			assert.strictEqual(this.oController.observationText("Schulung", ATTENDED), "War aktuell nicht möglich");
			assert.ok(texts(this.oView).indexOf("War aktuell nicht möglich") >= 0, "row of the EV field");
		});
	});

	QUnit.test("minimal example: alternative answers, optional field missing", function (assert) {
		return example("dmp-rheuma-ev-minimal.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			assert.strictEqual(this.oController.fmtDas28(), "2,4");
			assert.strictEqual(this.oController.fmtDmard(), "Therapiepause vereinbart");
			assert.strictEqual(this.oController.fmtGlucocorticoid(), "Nein");
			assert.strictEqual(this.oController.fmtInterval(), "Jedes zweite Quartal");
			assert.strictEqual(this.oController.observationText(MEASURES, "Regelmäßige körperliche Aktivität"), "Nein; Nicht möglich");
			assert.strictEqual(this.oController.observationText("Behandlungsplanung", INFO), "", "optional field not documented");
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		this.oController.setDocument("<levelone");
		const oViewModel = this.oView.getModel("view");
		assert.ok(oViewModel.getProperty("/error"), "error message");
		assert.strictEqual(oViewModel.getProperty("/source"), "<levelone");
		assert.notOk(this.oController.fmtCdaHasParagraphs(oViewModel.getProperty("/error")), "no paragraphs");
	});

	QUnit.module("Create", hooks);

	QUnit.test("template filled from the context", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oModel = this.oView.getModel("mio");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), true);
			assert.strictEqual(oModel.getProperty(HEADER + "/document_type_cd/@V"), "EDMP_RHEUMATOIDE_ARTHRITIS_EE", "Erstdokumentation by default");
			assert.strictEqual(oModel.getProperty(HEADER + "/origination_dttm/@V"), FhirXml.dateTime().substring(0, 10), "today");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/person_name/nm/FAM/@V"), "Musterfrau-Test");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/birth_dttm/@V"), "1987-11-23");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/administrative_gender_cd/@V"), "F", "FHIR female → F");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/addr/STR/@V"), "Teststraße");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/addr/HNR/@V"), "1");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Versichertennummer/@V"), "X110485291");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Kostentraegerkennung/@V"), "109500969");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:BesonderePersonengruppe/@V"), "00", "default without coverage data");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:DMP_Kennzeichnung/@V"), "10", "Rheuma");
			assert.strictEqual(oModel.getProperty(HEADER + "/local_header/sciphox:sciphox-ssu/sciphox:Software/sciphox:id/@EX"), "X/110/0001/00/000",
				"Prüfnummer placeholder of the RA schema");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/person_name/nm/PFX/@V"), "Dr. med.");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/addr/STR/@V"), "Musterstr.", "practice address from the SMC-B");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/addr/CTY/@V"), "Darmstadt");
			assert.ok(row(this.oView, "Körpergröße"), "edit row for every parameter");
			const oDas = row(this.oView, DAS28);
			assert.ok(inside(oDas, "sap.m.Input"), "DAS-28 input");
			assert.strictEqual(inside(oDas, "sap.m.Input").getPlaceholder(), "0,0–9,9", "DAS-28 range");
			assert.ok(inside(row(this.oView, "Regelmäßige körperliche Aktivität"), "sap.m.MultiComboBox"), "multiple choice (Anlage 22 Nr. 6)");
			assert.ok(inside(row(this.oView, "Aktuelle DMARD-Therapie"), "sap.m.Select"), "single choice");
			assert.ok(row(this.oView, BEFORE), "EE field shown");
			assert.notOk(row(this.oView, ATTENDED), "EV field hidden");
		});
	});

	QUnit.test("Verlaufsdokumentation shows its own fields", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oSelect = controls(this.oView, "selectedKey", HEADER + "/document_type_cd/@V")[0];
			oSelect.setSelectedKey("EDMP_RHEUMATOIDE_ARTHRITIS_EV");
			oSelect.fireChange({ selectedItem: oSelect.getSelectedItem() });
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(this.oView.getModel("mio").getProperty(HEADER + "/document_type_cd/@DN"), "Verlaufsdokumentation Rheumatoide Arthritis");
			const oAttended = row(this.oView, ATTENDED);
			assert.ok(oAttended, "EV field shown");
			assert.deepEqual(inside(oAttended, "sap.m.Select").getItems().map((i) => i.getKey()),
				["", "Ja", "Nein", "War aktuell nicht möglich", "Bei letzter Dokumentation keine Schulung empfohlen"]);
			assert.notOk(row(this.oView, BEFORE), "EE field hidden");
		});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			assert.strictEqual(inside(row(this.oView, DAS28), "sap.m.Input").getValueState(), "Error", "empty DAS-28 marked");
			assert.strictEqual(inside(row(this.oView, "Aktuelle DMARD-Therapie"), "sap.m.Select").getValueState(), "Error", "empty choice marked");
			assert.strictEqual(inside(row(this.oView, INFO), "sap.m.MultiComboBox").getValueState(), "None", "optional field not marked");
			assert.strictEqual(controls(this.oView, "value", HEADER + "/patient/person/id/@EX")[0].getValueState(), "Error", "DMP case number");
			assert.strictEqual(controls(this.oView, "value", HEADER + "/patient/person/person_name/nm/GIV/@V")[0].getValueState(), "None",
				"prefilled patient name ok");
		});
	});

	QUnit.test("values outside the KBV range stop the upload", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			enter(this.oView, DAS28, "10,2");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce);
			assert.ok(this.oMessageBox.args[0][0].indexOf("DAS-28") >= 0 && this.oMessageBox.args[0][0].indexOf("9,9") >= 0,
				this.oMessageBox.args[0][0]);
		});
	});

	QUnit.test("upload: pruned eDMP with normalised values, BSNR as id root, Zusatzdaten stored per card", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			controls(this.oView, "value", HEADER + "/patient/person/person_name/nm/FAM/@V")[0].setValue("Musterfrau-Geändert");
			controls(this.oView, "value", HEADER + "/provider/person/person_name/nm/PFX/@V")[0].setValue("");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			assert.ok(oSubmitted.xml, "submitted");
			assert.ok(oSubmitted.xml.indexOf("V=\"\"") < 0 && oSubmitted.xml.indexOf("EX=\"\"") < 0 && oSubmitted.xml.indexOf("RT=\"\"") < 0, "no empty values");
			assert.ok(oSubmitted.xml.indexOf("{{") < 0, "no placeholders");
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.ok(MioDescriptor.matches(oDoc), "recognised as eDMP Rheumatoide Arthritis");
			const oHeader = CdaXml.element(oDoc.documentElement, "clinical_document_header");
			assert.strictEqual(CdaXml.attribute(oHeader, "id", "RT"), "123456700", "document id with BSNR");
			assert.strictEqual(CdaXml.attribute(oHeader, "set_id", "RT"), "123456700");
			assert.strictEqual(CdaXml.attribute(oHeader, "patient/person/id", "EX"), "4711");
			assert.strictEqual(CdaXml.attribute(oHeader, "patient/person/id", "RT"), "123456700", "DMP case number with BSNR");
			assert.strictEqual(CdaXml.attribute(oHeader, "service_tmr", "V"), CdaXml.attribute(oHeader, "origination_dttm", "V"));
			assert.strictEqual(CdaXml.attribute(oHeader, "patient/person/person_name/nm/FAM", "V"), "Musterfrau-Geändert");
			assert.notOk(CdaXml.element(oHeader, "provider/person/person_name/nm/PFX"), "removed title");
			assert.strictEqual(CdaXml.attribute(oHeader, "provider/person/telecom", "V"), "tel:06151 1234567");
			assert.deepEqual(CdaXml.children(CdaXml.element(oHeader, "provider/person"), "id").map((e) => e.getAttribute("RT") + "=" + e.getAttribute("EX")),
				["BSNR=123456700", "LANR=123456701"]);
			assert.strictEqual(CdaXml.attribute(oHeader, "patient/administrative_gender_cd", "V"), "F");
			assert.strictEqual(CdaXml.paragraphs(oDoc).length, 5, "five paragraphs");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, "Körpergröße"), "Ergebniswert", "V"), "1.70", "two decimals");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, "Körpergewicht"), "Ergebniswert", "V"), "072", "three digits");
			const oDas = CdaXml.child(CdaXml.observation(oDoc, FINDINGS, DAS28), "Ergebniswert");
			assert.strictEqual(oDas.getAttribute("V") + " " + oDas.getAttribute("U"), "3.0 {Punktzahl}", "DAS-28 with one decimal");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, MEASURES, "Regelmäßige körperliche Aktivität")), ["Nein", "Nicht möglich"],
				"schema order");
			assert.notOk(CdaXml.observation(oDoc, "Behandlungsplanung", INFO), "empty optional field omitted (KBV: keine Angabe = weglassen)");
			assert.notOk(CdaXml.observation(oDoc, "Schulung", ATTENDED), "EV field not in EE");
			assert.ok(CdaXml.observation(oDoc, "Schulung", BEFORE), "EE field");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false, "shows the uploaded document");
			const mPractitioner = JSON.parse(window.localStorage.getItem("medunited.mio.Practitioner." + PRACTITIONER_ID));
			assert.deepEqual(mPractitioner, { "id/1/@EX": "123456701" }, "LANR stored for the eHBA");
			const mOrganization = JSON.parse(window.localStorage.getItem("medunited.mio.Organization." + ORGANIZATION_ID));
			assert.strictEqual(mOrganization["id/0/@EX"], "123456700", "BSNR stored for the SMC-B");
			assert.strictEqual(mOrganization["telecom/@V"], "06151 1234567", "phone stored for the SMC-B");
			assert.strictEqual(mOrganization["addr/ZIP/@V"], "64283");
			assert.notOk(Object.keys(window.localStorage).some((k) => k.indexOf("medunited.mio.Patient") === 0), "no patient data stored");
		});
	});

	QUnit.test("Verlaufsdokumentation upload keeps the EV field and drops the EE field", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			const oSelect = controls(this.oView, "selectedKey", HEADER + "/document_type_cd/@V")[0];
			oSelect.setSelectedKey("EDMP_RHEUMATOIDE_ARTHRITIS_EV");
			oSelect.fireChange({ selectedItem: oSelect.getSelectedItem() });
			return nextUIUpdate();
		}).then(() => {
			this.oController.onMioSave();
			assert.ok(this.oMessageBox.calledOnce, "EV field required");
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.strictEqual(inside(row(this.oView, ATTENDED), "sap.m.Select").getValueState(), "Error", "EV field marked");
			this.oMessageBox.reset();
			choose(this.oView, ATTENDED, "Ja");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.strictEqual(CdaXml.documentType(oDoc), "EDMP_RHEUMATOIDE_ARTHRITIS_EV");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, "Schulung", ATTENDED)), ["Ja"]);
			assert.notOk(CdaXml.observation(oDoc, "Schulung", BEFORE), "EE field removed although it was filled");
		});
	});

	QUnit.test("stored additional data prefill empty fields, card data wins", function (assert) {
		window.localStorage.setItem("medunited.mio.Practitioner." + PRACTITIONER_ID, JSON.stringify({ "id/1/@EX": "999999901" }));
		window.localStorage.setItem("medunited.mio.Organization." + ORGANIZATION_ID, JSON.stringify({
			"id/0/@EX": "999999900", "addr/CTY/@V": "Gespeichert", "addr/ZIP/@V": "64283", "telecom/@V": "06151 1111111"
		}));
		return this.oController.startCreate(context({})).then(() => {
			const oModel = this.oView.getModel("mio");
			const sPerson = HEADER + "/provider/person";
			assert.strictEqual(oModel.getProperty(sPerson + "/id/1/@EX"), "999999901", "LANR");
			assert.strictEqual(oModel.getProperty(sPerson + "/id/0/@EX"), "999999900", "BSNR");
			assert.strictEqual(oModel.getProperty(sPerson + "/telecom/@V"), "06151 1111111");
			assert.strictEqual(oModel.getProperty(sPerson + "/addr/ZIP/@V"), "64283");
			assert.strictEqual(oModel.getProperty(sPerson + "/addr/CTY/@V"), "Darmstadt", "value from the card is kept");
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
