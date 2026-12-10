sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/common/cda/CdaXml",
	"medunited/mio/dmpasthma/MioDescriptor",
	"medunited/mio/dmpasthma/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, CdaXml, MioDescriptor) {
	"use strict";

	const VIEW = "medunited.mio.dmpasthma.view.DmpAsthmaObjectPage";
	const HEADER = "/clinical_document_header";
	const INSURANCE = HEADER + "/patient/local_header/sciphox:sciphox-ssu/sciphox:GesetzlicheKrankenversicherung";
	const FINDINGS = "Anamnese- und Befunddaten";
	const EVENTS = "Relevante Ereignisse";
	const FEV1 = "Aktueller FEV1-Wert (mindestens alle 12 Monate)";
	const UNPLANNED = "Ungeplante, auch notfallmäßige (ambulant und stationär) ärztliche Behandlung wegen Asthma bronchiale seit der letzten Dokumentation";
	const SYMPTOMS = "In den letzten 4 Wochen: Häufigkeit von Asthma-Symptomen tagsüber";
	const RELIEVER = "In den letzten 4 Wochen: Häufigkeit des Einsatzes der Bedarfsmedikation";
	const TRAINING_BEFORE = "Asthma-Schulung schon vor Einschreibung in DMP bereits wahrgenommen";
	const TRAINING_ATTENDED = "Empfohlene Asthma-Schulung wahrgenommen";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dmpasthma/examples/" + sName)).then((r) => r.text());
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

	/** sub sections of the paragraphs (section "Dokumentation") */
	function paragraphSubSections(oView) {
		const oSection = oView.findAggregatedObjects(true, (c) => c.isA("sap.uxap.ObjectPageSection") && c.getBindingInfo("subSections"))[0];
		return oSection.getSubSections();
	}

	function visibleCaptions(oView) {
		return paragraphSubSections(oView).filter((s) => s.getVisible()).map((s) => s.getTitle());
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
			choose(oView, "Einschreibung wegen", ["Asthma bronchiale"]);
			enter(oView, "Körpergröße", "1,68");
			enter(oView, "Körpergewicht", "61");
			enter(oView, "Blutdruck systolisch", "118");
			enter(oView, "Blutdruck diastolisch", "76");
			choose(oView, "Raucher", "Nein");
			choose(oView, "Begleiterkrankungen", ["Keine der genannten Erkrankungen"]);
			choose(oView, SYMPTOMS, "1 mal wöchentlich");
			choose(oView, RELIEVER, "< 1 mal wöchentlich");
			choose(oView, "In den letzten 4 Wochen: Einschränkung von Aktivitäten im Alltag wegen Asthma bronchiale", "Nein");
			choose(oView, "In den letzten 4 Wochen: Asthmabedingte Störung des Nachtschlafes", "Nein");
			enter(oView, FEV1, "85,4");
			choose(oView, "Inhalative Glukokortikosteroide", ["Dauermedikation"]);
			choose(oView, "Inhalative lang wirksame Beta-2-Sympathomimetika", ["Keine"]);
			choose(oView, "Kurz wirksame inhalative Beta-2-Sympathomimetika", ["Bei Bedarf"]);
			choose(oView, "Systemische Glukokortikosteroide", ["Keine"]);
			choose(oView, "Sonstige asthmaspezifische Medikation", ["Nein"]);
			choose(oView, "Inhalationstechnik überprüft", "Ja");
			choose(oView, "Asthma-Schulung empfohlen (bei aktueller Dokumentation)", "Ja");
			choose(oView, TRAINING_BEFORE, "Nein");
			choose(oView, "Dokumentationsintervall", "Quartalsweise");
			choose(oView, "Schriftlicher Selbstmanagementplan", "Ja");
			choose(oView, "Therapieanpassung", ["Verbesserung der Anwendung der Medikation"]);
			return wait(100).then(nextUIUpdate);
		});
	}

	QUnit.module("Display", hooks);

	QUnit.test("every example: one sub section per paragraph, one table row per observation", function (assert) {
		const aExamples = MioDescriptor.examples.map((s) => s.replace("examples/", ""));
		return aExamples.reduce((p, sName) => p.then(() => example(sName)).then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate().then(() => {
				const oDoc = this.oController.getDocument();
				assert.strictEqual(this.oView.getModel("view").getProperty("/error"), "", sName + ": readable");
				const aCaptions = CdaXml.paragraphs(oDoc).map(CdaXml.caption);
				assert.deepEqual(visibleCaptions(this.oView), aCaptions, sName + ": sub section per paragraph");
				assert.strictEqual(aCaptions.indexOf(EVENTS) >= 0, CdaXml.documentKind(CdaXml.documentType(oDoc)) === "EV",
					sName + ": Relevante Ereignisse only in the Verlaufsdokumentation");
				const iObservations = CdaXml.paragraphs(oDoc).reduce((i, oParagraph) => i + CdaXml.observations(oParagraph).length, 0);
				const aRows = this.oView.findAggregatedObjects(true, (c) => c.isA("sap.m.ColumnListItem") && !!c.getDomRef() &&
					!!c.getBindingContext("mio") && c.getBindingContext("mio").getPath().indexOf("/body/") === 0);
				assert.strictEqual(aRows.length, iObservations, sName + ": " + iObservations + " rows");
			});
		}), Promise.resolve());
	});

	QUnit.test("Erstdokumentation: header, key facts, participants", function (assert) {
		return example("dmp-asthma-ee-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false);
			assert.strictEqual(c.fmtCdaKind(this.oView.getModel("mio").getProperty(HEADER + "/document_type_cd/@V")), "Erstdokumentation");
			assert.strictEqual(c.fmtFev1(), "80,3 % des Sollwertes");
			assert.strictEqual(c.fmtSymptoms(), "Häufiger als 2 mal wöchentlich");
			assert.strictEqual(c.fmtReliever(), "< 1 mal wöchentlich");
			assert.strictEqual(c.fmtSelfManagement(), "Ja");
			assert.strictEqual(c.fmtInterval(), "Quartalsweise");
			assert.strictEqual(c.observationText(FINDINGS, "Körpergewicht"), "080 kg");
			assert.strictEqual(c.observationText("Medikamente", "Inhalative Glukokortikosteroide"), "Bei Bedarf; Dauermedikation");
			const sText = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && o.getDomRef()).map((o) => o.getText()).join("|");
			assert.ok(sText.indexOf("Erika Musterfrau-Test") >= 0, "patient name");
			assert.ok(sText.indexOf("X110485291") >= 0, "insurance number");
			assert.ok(sText.indexOf("274343489") >= 0, "LANR of the provider (filtered id list)");
			assert.ok(sText.indexOf("(0221)4449-0") >= 0, "phone without tel:");
			assert.ok(sText.indexOf("Mitglied") >= 0, "Versichertenart as text");
			assert.ok(sText.indexOf("Asthma bronchiale") >= 0 && sText.indexOf("rheumatoide Arthritis") >= 0, "multiple result texts");
		});
	});

	QUnit.test("Verlaufsdokumentation shows relevant events and the attended training", function (assert) {
		return example("dmp-asthma-ev-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(this.oController.fmtCdaKind("EDMP_ASTHMA_EV"), "Verlaufsdokumentation");
			assert.strictEqual(this.oController.observationText(EVENTS, UNPLANNED), "2", "count without unit");
			assert.strictEqual(this.oController.fmtFev1(), "72,5 % des Sollwertes");
			assert.strictEqual(this.oController.fmtInterval(), "Jedes zweite Quartal");
			const sText = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && o.getDomRef()).map((o) => o.getText()).join("|");
			assert.ok(sText.indexOf(UNPLANNED) >= 0, "EV-only parameter shown");
			assert.ok(sText.indexOf("Steigerung der Medikation") >= 0 && sText.indexOf("Verbesserung der Anwendung der Medikation") >= 0);
		});
	});

	QUnit.test("minimal example: FEV1 not measured, no optional fields", function (assert) {
		return example("dmp-asthma-ee-minimal.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			assert.strictEqual(this.oController.fmtFev1(), "Nicht durchgeführt");
			assert.strictEqual(this.oController.observationText("Behandlungsplanung", "Vom Patienten gewünschte Informationsangebote der Krankenkasse"), "",
				"optional field not documented");
			assert.strictEqual(this.oController.observationText("Medikamente", "Systemische Glukokortikosteroide"), "Keine; Kontraindikation");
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
			assert.strictEqual(oModel.getProperty(HEADER + "/document_type_cd/@V"), "EDMP_ASTHMA_EE", "Erstdokumentation by default");
			assert.strictEqual(oModel.getProperty(HEADER + "/origination_dttm/@V"), FhirXml.dateTime().substring(0, 10), "today");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/person_name/nm/FAM/@V"), "Musterfrau-Test");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/birth_dttm/@V"), "1987-11-23");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/administrative_gender_cd/@V"), "F", "FHIR female → F");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/addr/STR/@V"), "Teststraße");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/addr/HNR/@V"), "1");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Versichertennummer/@V"), "X110485291");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Kostentraegerkennung/@V"), "109500969");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:BesonderePersonengruppe/@V"), "00", "default without coverage data");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:DMP_Kennzeichnung/@V"), "05", "Asthma");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/person_name/nm/PFX/@V"), "Dr. med.");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/addr/STR/@V"), "Musterstr.", "practice address from the SMC-B");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/addr/CTY/@V"), "Darmstadt");
			assert.ok(row(this.oView, "Körpergröße"), "edit row for every parameter");
			assert.ok(inside(row(this.oView, FEV1), "sap.m.Input"), "FEV1 value");
			assert.ok(inside(row(this.oView, FEV1), "sap.m.Select"), "FEV1 alternative 'Nicht durchgeführt'");
			assert.ok(inside(row(this.oView, "Inhalative Glukokortikosteroide"), "sap.m.MultiComboBox"), "multiple choice");
			assert.ok(inside(row(this.oView, SYMPTOMS), "sap.m.Select"), "single choice");
			assert.ok(row(this.oView, TRAINING_BEFORE), "EE field shown");
			assert.notOk(row(this.oView, TRAINING_ATTENDED), "EV field hidden");
			assert.notOk(row(this.oView, UNPLANNED), "EV field hidden");
			assert.ok(visibleCaptions(this.oView).indexOf(EVENTS) < 0, "EV-only paragraph hidden");
			assert.strictEqual(visibleCaptions(this.oView).length, 5);
		});
	});

	QUnit.test("Verlaufsdokumentation shows its own paragraph and fields", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oSelect = controls(this.oView, "selectedKey", HEADER + "/document_type_cd/@V")[0];
			oSelect.setSelectedKey("EDMP_ASTHMA_EV");
			oSelect.fireChange({ selectedItem: oSelect.getSelectedItem() });
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(this.oView.getModel("mio").getProperty(HEADER + "/document_type_cd/@DN"), "Verlaufsdokumentation Asthma bronchiale");
			assert.ok(visibleCaptions(this.oView).indexOf(EVENTS) >= 0, "EV-only paragraph shown");
			assert.ok(row(this.oView, UNPLANNED), "EV field shown");
			assert.ok(row(this.oView, TRAINING_ATTENDED), "EV field shown");
			assert.notOk(row(this.oView, TRAINING_BEFORE), "EE field hidden");
		});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			assert.strictEqual(inside(row(this.oView, "Körpergröße"), "sap.m.Input").getValueState(), "Error", "empty height marked");
			assert.strictEqual(inside(row(this.oView, SYMPTOMS), "sap.m.Select").getValueState(), "Error", "empty choice marked");
			assert.strictEqual(inside(row(this.oView, "Inhalative Glukokortikosteroide"), "sap.m.MultiComboBox").getValueState(), "Error",
				"empty multiple choice marked");
			assert.strictEqual(inside(row(this.oView, "Vom Patienten gewünschte Informationsangebote der Krankenkasse"), "sap.m.MultiComboBox")
				.getValueState(), "None", "optional field not marked");
			assert.strictEqual(controls(this.oView, "value", HEADER + "/patient/person/id/@EX")[0].getValueState(), "Error", "DMP case number");
			assert.strictEqual(controls(this.oView, "value", HEADER + "/patient/person/person_name/nm/GIV/@V")[0].getValueState(), "None",
				"prefilled patient name ok");
		});
	});

	QUnit.test("FEV1 outside the KBV range stops the upload", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			enter(this.oView, FEV1, "5");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce);
			assert.ok(this.oMessageBox.args[0][0].indexOf("FEV1") >= 0 && this.oMessageBox.args[0][0].indexOf("299,9") >= 0,
				this.oMessageBox.args[0][0]);
		});
	});

	QUnit.test("FEV1 is required: value or 'Nicht durchgeführt'", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			enter(this.oView, FEV1, "");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded without FEV1");
			assert.ok(this.oMessageBox.args[0][0].indexOf("FEV1") >= 0, this.oMessageBox.args[0][0]);
			inside(row(this.oView, FEV1), "sap.m.Select").setSelectedKey("Nicht durchgeführt");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.ok(oSubmitted.xml, "uploaded with 'Nicht durchgeführt'");
			const oObservation = CdaXml.observation(FhirXml.parse(oSubmitted.xml), FINDINGS, FEV1);
			assert.deepEqual(CdaXml.texts(oObservation), ["Nicht durchgeführt"]);
			assert.notOk(CdaXml.child(oObservation, "Ergebniswert"), "no empty value");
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
			assert.ok(MioDescriptor.matches(oDoc), "recognised as eDMP Asthma");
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
			assert.deepEqual(CdaXml.paragraphs(oDoc).map(CdaXml.caption), ["Administrative Daten", FINDINGS, "Medikamente", "Schulung",
				"Behandlungsplanung"], "five paragraphs: Relevante Ereignisse removed in the Erstdokumentation");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, "Körpergröße"), "Ergebniswert", "V"), "1.68", "decimal point");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, "Körpergewicht"), "Ergebniswert", "V"), "061", "three digits");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, FEV1), "Ergebniswert", "V"), "085.4", "FEV1 000.0");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, FEV1), "Ergebniswert", "U"), "Prozent des Sollwertes");
			assert.notOk(CdaXml.child(CdaXml.observation(oDoc, FINDINGS, FEV1), "Ergebnistext"), "no empty alternative");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, FINDINGS, RELIEVER)), ["< 1 mal wöchentlich"]);
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, "Medikamente", "Inhalative Glukokortikosteroide")), ["Dauermedikation"]);
			assert.notOk(CdaXml.observation(oDoc, "Behandlungsplanung", "Vom Patienten gewünschte Informationsangebote der Krankenkasse"),
				"empty optional field omitted (KBV: keine Angabe = weglassen)");
			assert.ok(CdaXml.observation(oDoc, "Schulung", TRAINING_BEFORE), "EE field");
			assert.notOk(CdaXml.observation(oDoc, "Schulung", TRAINING_ATTENDED), "EV field not in EE");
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

	QUnit.test("upload of a Verlaufsdokumentation keeps Relevante Ereignisse", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			const oSelect = controls(this.oView, "selectedKey", HEADER + "/document_type_cd/@V")[0];
			oSelect.setSelectedKey("EDMP_ASTHMA_EV");
			oSelect.fireChange({ selectedItem: oSelect.getSelectedItem() });
			return nextUIUpdate();
		}).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "EV-only required fields missing");
			assert.strictEqual(inside(row(this.oView, UNPLANNED), "sap.m.Input").getValueState(), "Error", "EV-only required count marked");
			assert.strictEqual(inside(row(this.oView, TRAINING_ATTENDED), "sap.m.Select").getValueState(), "Error", "EV-only required choice marked");
			enter(this.oView, UNPLANNED, "1");
			choose(this.oView, TRAINING_ATTENDED, "War aktuell nicht möglich");
			return wait(100);
		}).then(() => {
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.ok(oSubmitted.xml, "submitted");
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.strictEqual(CdaXml.documentType(oDoc), "EDMP_ASTHMA_EV");
			assert.strictEqual(CdaXml.paragraphs(oDoc).length, 6, "six paragraphs");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, EVENTS, UNPLANNED), "Ergebniswert", "V"), "1");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, "Schulung", TRAINING_ATTENDED)), ["War aktuell nicht möglich"]);
			assert.notOk(CdaXml.observation(oDoc, "Schulung", TRAINING_BEFORE), "EE field not in EV");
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
