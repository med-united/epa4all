sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/common/cda/CdaXml",
	"medunited/mio/dmpost/MioDescriptor",
	"medunited/mio/dmpost/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, CdaXml, MioDescriptor) {
	"use strict";

	const VIEW = "medunited.mio.dmpost.view.DmpOstObjectPage";
	const HEADER = "/clinical_document_header";
	const INSURANCE = HEADER + "/patient/local_header/sciphox:sciphox-ssu/sciphox:GesetzlicheKrankenversicherung";
	const FINDINGS = "Anamnese- und Befunddaten";
	const OTHER = "Sonstige Befunde und nichtmedikamentöse Behandlung";
	const TRAININGS = "Schulungen";
	const AGE70 = "Teilnehmerinnen und Teilnehmer ab 70 Jahre: erhöhtes Sturzrisiko";
	const PROPHYLAXIS = "Bei Teilnehmerinnen und Teilnehmern mit erhöhtem Sturzrisiko oder Stürzen: Sturzprophylaxemaßnahme empfohlen";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dmpost/examples/" + sName)).then((r) => r.text());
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
			choose(oView, "Einschreibung wegen", ["Osteoporose"]);
			enter(oView, "Körpergröße", "1,75");
			enter(oView, "Körpergewicht", "72");
			enter(oView, "Blutdruck systolisch", "128");
			enter(oView, "Blutdruck diastolisch", "82");
			choose(oView, "Raucher", "Nein");
			choose(oView, "Begleiterkrankungen", ["Arterielle Hypertonie", "Fettstoffwechselstörung"]);
			choose(oView, "Osteoporosebedingte Fraktur in den letzten 12 Monaten", "Ja");
			choose(oView, "Lokalisation der osteoporosebedingten Fraktur", ["Radiusfraktur", "Proximale Femurfraktur"]);
			enter(oView, "Stürze in den letzten 6 Monaten", "1");
			choose(oView, PROPHYLAXIS, "Ja");
			choose(oView, "Regelmäßiges körperliches Training", ["Ja"]);
			choose(oView, "Aktuelle osteoporosespezifische Medikation", "Bisphosphonate");
			choose(oView, "Dauer der osteoporosespezifischen Medikation", "Aktuell andauernd, seit weniger als drei Jahren");
			choose(oView, "Schulung bereits vor Einschreibung in das DMP wahrgenommen", "Nein");
			choose(oView, "Schulung empfohlen (bei aktueller Dokumentation)", "Ja");
			choose(oView, "Dokumentationsintervall", "Quartalsweise");
			return wait(100).then(nextUIUpdate);
		});
	}

	QUnit.module("Display", hooks);

	QUnit.test("every example: six paragraphs as sub sections, one table row per observation", function (assert) {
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
				const iObservations = CdaXml.paragraphs(oDoc).reduce((i, oParagraph) => i + CdaXml.observations(oParagraph).length, 0);
				const aRows = oSection.findAggregatedObjects(true, (c) => c.isA("sap.m.ColumnListItem") && !!c.getDomRef());
				assert.strictEqual(aRows.length, iObservations, sName + ": " + iObservations + " rows");
			});
		}), Promise.resolve());
	});

	QUnit.test("Erstdokumentation: header, key facts, participants", function (assert) {
		return example("dmp-ost-ee-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false);
			assert.strictEqual(c.fmtCdaKind(this.oView.getModel("mio").getProperty(HEADER + "/document_type_cd/@V")), "Erstdokumentation");
			assert.strictEqual(c.fmtFracture(), "Ja (Beckenfraktur; Radiusfraktur)");
			assert.strictEqual(c.fmtFalls(), "12", "falls in the last 6 months, without the unit {Anzahl}");
			assert.strictEqual(c.fmtMedication(), "Denosumab");
			assert.strictEqual(c.fmtMedicationDuration(), "Aktuell andauernd, Fortführung über drei Jahre hinaus");
			assert.strictEqual(c.fmtInterval(), "Quartalsweise");
			assert.strictEqual(c.observationText(FINDINGS, "Körpergewicht"), "080 kg");
			const sText = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && o.getDomRef()).map((o) => o.getText()).join("|");
			assert.ok(sText.indexOf("Erika Musterfrau-Test") >= 0, "patient name");
			assert.ok(sText.indexOf("X110485291") >= 0, "insurance number");
			assert.ok(sText.indexOf("274343489") >= 0, "LANR of the provider (filtered id list)");
			assert.ok(sText.indexOf("(0221)4449-0") >= 0, "phone without tel:");
			assert.ok(sText.indexOf("Mitglied") >= 0, "Versichertenart as text");
			assert.ok(sText.indexOf("Osteoporose") >= 0 && sText.indexOf("rheumatoide Arthritis") >= 0, "multiple result texts");
			assert.ok(sText.indexOf("Nicht möglich") >= 0, "second answer of the training");
			const aNumbers = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectNumber") && o.getDomRef()).map((o) => o.getNumber());
			assert.ok(aNumbers.indexOf("1,80 m") >= 0, "value with unit: " + aNumbers.join("|"));
			assert.ok(aNumbers.indexOf("12") >= 0, "count without unit");
			assert.notOk(aNumbers.some((n) => n.indexOf("{Anzahl}") >= 0), "unit {Anzahl} not shown");
		});
	});

	QUnit.test("Verlaufsdokumentation shows its own fields", function (assert) {
		return example("dmp-ost-ev-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(c.fmtCdaKind("EDMP_OST_EV"), "Verlaufsdokumentation");
			assert.strictEqual(c.fmtFracture(), "Ja (Multiple Wirbelkörperfrakturen; Humerusfraktur)", "new fracture since the last documentation");
			assert.strictEqual(c.fmtFalls(), "2", "falls since the last documentation");
			assert.strictEqual(c.observationText(TRAININGS, "Empfohlene Schulung wahrgenommen"), "Ja");
			const sText = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && o.getDomRef()).map((o) => o.getText()).join("|");
			assert.ok(sText.indexOf("Neu aufgetretene osteoporosebedingte Fraktur seit der letzten Dokumentation") >= 0);
			assert.ok(sText.indexOf("Stürze seit der letzten Dokumentation") >= 0);
		});
	});

	QUnit.test("minimal example: no fracture, no falls, no medication", function (assert) {
		return example("dmp-ost-ee-minimal.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			assert.strictEqual(this.oController.fmtFracture(), "Nein");
			assert.strictEqual(this.oController.fmtFalls(), "0");
			assert.strictEqual(this.oController.fmtMedication(), "Keine osteoporosespezifische Medikation");
			assert.strictEqual(this.oController.observationText(FINDINGS, "Lokalisation der osteoporosebedingten Fraktur"), "",
				"conditional field not documented");
			assert.strictEqual(this.oController.observationText(OTHER, PROPHYLAXIS), "", "no prophylaxis without falls");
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
			assert.strictEqual(oModel.getProperty(HEADER + "/document_type_cd/@V"), "EDMP_OST_EE", "Erstdokumentation by default");
			assert.strictEqual(oModel.getProperty(HEADER + "/origination_dttm/@V"), FhirXml.dateTime().substring(0, 10), "today");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/person_name/nm/FAM/@V"), "Musterfrau-Test");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/birth_dttm/@V"), "1987-11-23");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/administrative_gender_cd/@V"), "F", "FHIR female → F");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/addr/STR/@V"), "Teststraße");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/addr/HNR/@V"), "1");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Versichertennummer/@V"), "X110485291");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Kostentraegerkennung/@V"), "109500969");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:BesonderePersonengruppe/@V"), "00", "default without coverage data");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:DMP_Kennzeichnung/@V"), "11", "Osteoporose (IG eventCodeList)");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/person_name/nm/PFX/@V"), "Dr. med.");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/addr/STR/@V"), "Musterstr.", "practice address from the SMC-B");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/addr/CTY/@V"), "Darmstadt");
			assert.ok(row(this.oView, "Körpergröße"), "edit row for every parameter");
			assert.ok(inside(row(this.oView, "Lokalisation der osteoporosebedingten Fraktur"), "sap.m.MultiComboBox"), "multiple choice");
			assert.ok(inside(row(this.oView, "Regelmäßiges körperliches Training"), "sap.m.MultiComboBox"), "training: multiple choice");
			const oFalls = row(this.oView, "Stürze in den letzten 6 Monaten");
			assert.ok(inside(oFalls, "sap.m.Input"), "count input");
			assert.strictEqual(inside(oFalls, "sap.m.Input").getPlaceholder(), "0–99");
			assert.notOk(inside(oFalls, "sap.m.Text") || inside(oFalls, "sap.m.Select"), "no unit shown for {Anzahl}");
			assert.strictEqual(this.oView.getModel("mio").getProperty(inside(oFalls, "sap.m.Input").getBindingContext("mio").getPath() +
				"/sciphox:Ergebniswert/@U"), "{Anzahl}", "unit of the template kept");
			["Osteoporosebedingte Fraktur in den letzten 12 Monaten", "Schulung bereits vor Einschreibung in das DMP wahrgenommen"]
				.forEach((s) => assert.ok(row(this.oView, s), "EE field shown: " + s));
			["Neu aufgetretene osteoporosebedingte Fraktur seit der letzten Dokumentation", "Stürze seit der letzten Dokumentation",
				"Empfohlene Schulung wahrgenommen"].forEach((s) => assert.notOk(row(this.oView, s), "EV field hidden: " + s));
		});
	});

	QUnit.test("create Verlaufsdokumentation: own fields, upload without the EE fields", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			const oSelect = controls(this.oView, "selectedKey", HEADER + "/document_type_cd/@V")[0];
			oSelect.setSelectedKey("EDMP_OST_EV");
			oSelect.fireChange({ selectedItem: oSelect.getSelectedItem() });
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(this.oView.getModel("mio").getProperty(HEADER + "/document_type_cd/@DN"), "Verlaufsdokumentation Osteoporose");
			["Osteoporosebedingte Fraktur in den letzten 12 Monaten", "Stürze in den letzten 6 Monaten",
				"Schulung bereits vor Einschreibung in das DMP wahrgenommen"].forEach((s) => assert.notOk(row(this.oView, s), "EE field hidden: " + s));
			choose(this.oView, "Neu aufgetretene osteoporosebedingte Fraktur seit der letzten Dokumentation", "Nein");
			enter(this.oView, "Stürze seit der letzten Dokumentation", "0");
			choose(this.oView, "Empfohlene Schulung wahrgenommen", "War aktuell nicht möglich");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.strictEqual(CdaXml.documentType(oDoc), "EDMP_OST_EV");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, FINDINGS, "Neu aufgetretene osteoporosebedingte Fraktur seit der letzten Dokumentation")), ["Nein"]);
			const oFalls = CdaXml.element(CdaXml.observation(oDoc, FINDINGS, "Stürze seit der letzten Dokumentation"), "Ergebniswert");
			assert.strictEqual(oFalls.getAttribute("V") + " " + oFalls.getAttribute("U"), "0 {Anzahl}", "zero is a value");
			assert.notOk(CdaXml.observation(oDoc, FINDINGS, "Osteoporosebedingte Fraktur in den letzten 12 Monaten"), "EE field removed");
			assert.notOk(CdaXml.observation(oDoc, FINDINGS, "Stürze in den letzten 6 Monaten"), "EE field removed");
			assert.notOk(CdaXml.observation(oDoc, TRAININGS, "Schulung bereits vor Einschreibung in das DMP wahrgenommen"), "EE field removed");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, TRAININGS, "Empfohlene Schulung wahrgenommen")), ["War aktuell nicht möglich"]);
		});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			assert.strictEqual(inside(row(this.oView, "Körpergröße"), "sap.m.Input").getValueState(), "Error", "empty height marked");
			assert.strictEqual(inside(row(this.oView, "Raucher"), "sap.m.Select").getValueState(), "Error", "empty choice marked");
			assert.strictEqual(inside(row(this.oView, AGE70), "sap.m.Select").getValueState(), "None", "conditional field not marked");
			assert.strictEqual(inside(row(this.oView, "Lokalisation der osteoporosebedingten Fraktur"), "sap.m.MultiComboBox").getValueState(), "None",
				"conditional multiple choice not marked");
			assert.strictEqual(inside(row(this.oView, "Stürze in den letzten 6 Monaten"), "sap.m.Input").getValueState(), "Error", "falls (EE) marked");
			assert.strictEqual(inside(row(this.oView, "Regelmäßiges körperliches Training"), "sap.m.MultiComboBox").getValueState(), "Error",
				"required multiple choice marked");
			assert.strictEqual(controls(this.oView, "value", HEADER + "/patient/person/id/@EX")[0].getValueState(), "Error", "DMP case number");
			assert.strictEqual(controls(this.oView, "value", HEADER + "/patient/person/person_name/nm/GIV/@V")[0].getValueState(), "None",
				"prefilled patient name ok");
		});
	});

	QUnit.test("values outside the KBV range stop the upload", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			enter(this.oView, "Stürze in den letzten 6 Monaten", "100");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce);
			const sMessage = this.oMessageBox.args[0][0];
			assert.ok(sMessage.indexOf("Stürze in den letzten 6 Monaten") >= 0 && sMessage.indexOf("99") >= 0, sMessage);
			assert.ok(sMessage.indexOf("{Anzahl}") < 0, "no unit for counts in the message: " + sMessage);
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
			assert.ok(MioDescriptor.matches(oDoc), "recognised as eDMP Osteoporose");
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
			assert.strictEqual(CdaXml.paragraphs(oDoc).length, 6, "six paragraphs");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, "Körpergröße"), "Ergebniswert", "V"), "1.75", "decimal point");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, "Körpergewicht"), "Ergebniswert", "V"), "072", "three digits");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, FINDINGS, "Begleiterkrankungen")), ["Arterielle Hypertonie", "Fettstoffwechselstörung"]);
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, FINDINGS, "Lokalisation der osteoporosebedingten Fraktur")),
				["Proximale Femurfraktur", "Radiusfraktur"], "multiple choice in the order of the value set");
			const oFalls = CdaXml.element(CdaXml.observation(oDoc, FINDINGS, "Stürze in den letzten 6 Monaten"), "Ergebniswert");
			assert.strictEqual(oFalls.getAttribute("V") + " " + oFalls.getAttribute("U"), "1 {Anzahl}");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, OTHER, PROPHYLAXIS)), ["Ja"]);
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, OTHER, "Regelmäßiges körperliches Training")), ["Ja"]);
			assert.notOk(CdaXml.observation(oDoc, OTHER, AGE70), "empty optional field omitted (KBV: keine Angabe = weglassen)");
			assert.notOk(CdaXml.observation(oDoc, FINDINGS, "Stürze seit der letzten Dokumentation"), "EV field not in EE");
			assert.notOk(CdaXml.observation(oDoc, TRAININGS, "Empfohlene Schulung wahrgenommen"), "EV field not in EE");
			assert.ok(CdaXml.observation(oDoc, TRAININGS, "Schulung bereits vor Einschreibung in das DMP wahrgenommen"), "EE field");
			assert.strictEqual(CdaXml.observationText(CdaXml.observation(oDoc, "Medikamentöse Behandlung", "Aktuelle osteoporosespezifische Medikation")),
				"Bisphosphonate");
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
