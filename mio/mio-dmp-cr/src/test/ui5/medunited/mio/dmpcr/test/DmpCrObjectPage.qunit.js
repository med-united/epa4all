sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/common/cda/CdaXml",
	"medunited/mio/dmpcr/MioDescriptor",
	"medunited/mio/dmpcr/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, CdaXml, MioDescriptor) {
	"use strict";

	const VIEW = "medunited.mio.dmpcr.view.DmpCrObjectPage";
	const HEADER = "/clinical_document_header";
	const INSURANCE = HEADER + "/patient/local_header/sciphox:sciphox-ssu/sciphox:GesetzlicheKrankenversicherung";
	const FINDINGS = "Anamnese- und Befunddaten";
	const EVENTS = "Relevante Ereignisse";
	const EVENT = "Ungeplante ambulante oder stationäre kreuzschmerzbedingte Akutbehandlung seit der letzten Dokumentation";
	const OTHER = "Sonstige Behandlung";
	const ACTIVE = "Regelmäßig körperlich aktiv";
	const CPG3 = "CPG Item 3: Durchschnittliche Stärke der Kreuzschmerzen in den letzten drei Monaten (0 = \"Keine\" bis 10 = \"Stärkster Schmerz\")";
	const CPG5 = "CPG Item 5: Kreuzschmerzbedingte Beeinträchtigung der alltäglichen Aktivitäten (Ankleiden, Waschen, Essen, " +
		"Einkaufen etc.) in den letzten drei Monaten (0 = \"Keine\" bis 10 = \"Maximale Beeinträchtigung\")";
	const OPIOIDS = "Aktuelle kreuzschmerzbedingte Schmerzmedikation: Opioidanalgetika";
	const NON_OPIOIDS = "Aktuelle kreuzschmerzbedingte Schmerzmedikation: Nicht-Opioidanalgetika";
	const TRAINING_BEFORE = "Bereits vor Einschreibung in das DMP an einer multimodalen Schulung teilgenommen";
	const TRAINING_RECOMMENDED = "Kreuzschmerz-spezifische Schulung empfohlen (bei aktueller Dokumentation)";
	const TRAINING_ATTENDED = "Kreuzschmerz-spezifische Schulung wahrgenommen";
	const GOALS = "Erreichung mindestens eines der individuell vereinbarten Ziele seit der letzten Dokumentation";
	const END = "Beendigung der DMP-Teilnahme vereinbart";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dmpcr/examples/" + sName)).then((r) => r.text());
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

	/** titles of the visible sub sections of the section "Dokumentation" */
	function visibleParagraphs(oView) {
		const oSection = oView.findAggregatedObjects(true, (c) => c.isA("sap.uxap.ObjectPageSection") && c.getBindingInfo("subSections"))[0];
		return oSection.getSubSections().filter((s) => s.getVisible()).map((s) => s.getTitle());
	}

	function chooseDocumentType(oView, sCode) {
		const oSelect = controls(oView, "selectedKey", HEADER + "/document_type_cd/@V")[0];
		oSelect.setSelectedKey(sCode);
		oSelect.fireChange({ selectedItem: oSelect.getSelectedItem() });
		return nextUIUpdate();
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
			choose(oView, "Einschreibung wegen", ["chronischer Rückenschmerz"]);
			enter(oView, "Körpergröße", "1,68");
			enter(oView, "Körpergewicht", "64");
			enter(oView, "Blutdruck systolisch", "122");
			enter(oView, "Blutdruck diastolisch", "78");
			choose(oView, "Raucher", "Nein");
			choose(oView, "Begleiterkrankungen", ["Keine der genannten Erkrankungen"]);
			choose(oView, OPIOIDS, "Nein");
			choose(oView, NON_OPIOIDS, "Bei Bedarf");
			choose(oView, TRAINING_BEFORE, "Nein");
			choose(oView, TRAINING_RECOMMENDED, "Ja");
			choose(oView, ACTIVE, ["Nein", "Nicht möglich"]);
			enter(oView, CPG3, "6");
			enter(oView, CPG5, "4");
			choose(oView, "Dokumentationsintervall", "Quartalsweise");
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
				const oSection = this.oView.findAggregatedObjects(true, (c) => c.isA("sap.uxap.ObjectPageSection") &&
					c.getBindingInfo("subSections"))[0];
				assert.deepEqual(oSection.getSubSections().map((s) => s.getTitle()), CdaXml.paragraphs(oDoc).map(CdaXml.caption),
					sName + ": sub section per paragraph");
				assert.deepEqual(visibleParagraphs(this.oView), CdaXml.paragraphs(oDoc).map(CdaXml.caption), sName + ": all visible");
				const iObservations = CdaXml.paragraphs(oDoc).reduce((i, oParagraph) => i + CdaXml.observations(oParagraph).length, 0);
				const aRows = oSection.findAggregatedObjects(true, (c) => c.isA("sap.m.ColumnListItem") && !!c.getDomRef());
				assert.strictEqual(aRows.length, iObservations, sName + ": " + iObservations + " rows");
			});
		}), Promise.resolve());
	});

	QUnit.test("Erstdokumentation: header, key facts, participants", function (assert) {
		return example("dmp-cr-ee-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false);
			assert.strictEqual(c.fmtCdaKind(this.oView.getModel("mio").getProperty(HEADER + "/document_type_cd/@V")), "Erstdokumentation");
			assert.strictEqual(c.fmtPainIntensity(), "5 / 10");
			assert.strictEqual(c.fmtDisability(), "10 / 10");
			assert.strictEqual(c.fmtOpioids(), "Nein");
			assert.strictEqual(c.fmtNonOpioids(), "Dauerhaft");
			assert.strictEqual(c.fmtInterval(), "Quartalsweise");
			assert.strictEqual(c.observationText(FINDINGS, "Körpergewicht"), "080 kg");
			assert.strictEqual(c.observationText(EVENTS, EVENT), "", "no events in an Erstdokumentation");
			const sText = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && o.getDomRef()).map((o) => o.getText()).join("|");
			assert.ok(sText.indexOf("Erika Musterfrau-Test") >= 0, "patient name");
			assert.ok(sText.indexOf("X110485291") >= 0, "insurance number");
			assert.ok(sText.indexOf("274343489") >= 0, "LANR of the provider (filtered id list)");
			assert.ok(sText.indexOf("(0221)4449-0") >= 0, "phone without tel:");
			assert.ok(sText.indexOf("Mitglied") >= 0, "Versichertenart as text");
			assert.ok(sText.indexOf("chronischer Rückenschmerz") >= 0 && sText.indexOf("rheumatoide Arthritis") >= 0, "multiple result texts");
			const aNumbers = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectNumber") && o.getDomRef()).map((o) => o.getNumber());
			assert.ok(aNumbers.indexOf("5 / 10") >= 0, "CPG score in the table without the unit {Punktzahl}");
			assert.ok(aNumbers.every((s) => s.indexOf("{Punktzahl}") < 0), "no annotation unit shown");
		});
	});

	QUnit.test("Verlaufsdokumentation shows events, training attended, goals", function (assert) {
		return example("dmp-cr-ev-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(c.fmtCdaKind("EDMP_CR_EV"), "Verlaufsdokumentation");
			assert.strictEqual(c.observationText(EVENTS, EVENT), "9", "count without unit");
			assert.strictEqual(c.observationText("Schulung", TRAINING_ATTENDED), "Nein");
			assert.strictEqual(c.observationText(OTHER, GOALS), "Kein Ziel vereinbart");
			assert.strictEqual(c.observationText(OTHER, END), "Nein");
			assert.ok(visibleParagraphs(this.oView).indexOf(EVENTS) === 2, "seven paragraphs, events third");
		});
	});

	QUnit.test("minimal example: alternatives", function (assert) {
		return example("dmp-cr-ee-minimal.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			assert.strictEqual(this.oController.fmtPainIntensity(), "0 / 10", "score 0 is a value");
			assert.strictEqual(this.oController.fmtOpioids(), "Ja, länger als 12 Wochen");
			assert.strictEqual(this.oController.observationText(OTHER, ACTIVE), "Ja");
			assert.strictEqual(this.oController.observationText("Behandlungsplanung", "Vom Patienten gewünschte Informationsangebote der Krankenkasse"), "",
				"optional field not documented");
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
			assert.strictEqual(oModel.getProperty(HEADER + "/document_type_cd/@V"), "EDMP_CR_EE", "Erstdokumentation by default");
			assert.strictEqual(oModel.getProperty(HEADER + "/origination_dttm/@V"), FhirXml.dateTime().substring(0, 10), "today");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/person_name/nm/FAM/@V"), "Musterfrau-Test");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/birth_dttm/@V"), "1987-11-23");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/administrative_gender_cd/@V"), "F", "FHIR female → F");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/addr/STR/@V"), "Teststraße");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/addr/HNR/@V"), "1");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Versichertennummer/@V"), "X110485291");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Kostentraegerkennung/@V"), "109500969");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:BesonderePersonengruppe/@V"), "00", "default without coverage data");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:DMP_Kennzeichnung/@V"), "09", "Rückenschmerz (IG eventCodeList)");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/person_name/nm/PFX/@V"), "Dr. med.");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/addr/STR/@V"), "Musterstr.", "practice address from the SMC-B");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/addr/CTY/@V"), "Darmstadt");
			assert.ok(row(this.oView, "Körpergröße"), "edit row for every parameter");
			assert.ok(inside(row(this.oView, CPG3), "sap.m.Input"), "score input");
			assert.strictEqual(inside(row(this.oView, CPG3), "sap.m.Input").getPlaceholder(), "0–10", "range as placeholder");
			assert.ok(inside(row(this.oView, ACTIVE), "sap.m.MultiComboBox"), "multiple choice (Ja / Nein / Nicht möglich)");
			assert.ok(inside(row(this.oView, OPIOIDS), "sap.m.Select"), "single choice");
			assert.ok(row(this.oView, TRAINING_BEFORE), "EE field shown");
			assert.notOk(row(this.oView, TRAINING_ATTENDED), "EV field hidden");
			assert.notOk(row(this.oView, GOALS), "EV field hidden");
			assert.notOk(row(this.oView, EVENT), "EV field hidden");
			assert.strictEqual(visibleParagraphs(this.oView).indexOf(EVENTS), -1, "paragraph Relevante Ereignisse hidden in an Erstdokumentation");
			assert.strictEqual(visibleParagraphs(this.oView).length, 6);
		});
	});

	QUnit.test("Verlaufsdokumentation shows its own fields and the paragraph Relevante Ereignisse", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => chooseDocumentType(this.oView, "EDMP_CR_EV")).then(() => {
			assert.strictEqual(this.oView.getModel("mio").getProperty(HEADER + "/document_type_cd/@DN"), "Verlaufsdokumentation Chronischer Rückenschmerz");
			assert.deepEqual(visibleParagraphs(this.oView), ["Administrative Daten", FINDINGS, EVENTS, "Medikamente", "Schulung", OTHER,
				"Behandlungsplanung"]);
			assert.ok(row(this.oView, EVENT), "EV field shown");
			assert.ok(inside(row(this.oView, TRAINING_ATTENDED), "sap.m.Select"), "EV field shown");
			assert.ok(row(this.oView, GOALS) && row(this.oView, END), "EV fields shown");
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
			assert.strictEqual(inside(row(this.oView, "Raucher"), "sap.m.Select").getValueState(), "Error", "empty choice marked");
			assert.strictEqual(inside(row(this.oView, CPG3), "sap.m.Input").getValueState(), "Error", "empty score marked");
			assert.strictEqual(inside(row(this.oView, "Vom Patienten gewünschte Informationsangebote der Krankenkasse"), "sap.m.MultiComboBox")
				.getValueState(), "None", "optional field not marked");
			assert.strictEqual(controls(this.oView, "value", HEADER + "/patient/person/id/@EX")[0].getValueState(), "Error", "DMP case number");
			assert.strictEqual(controls(this.oView, "value", HEADER + "/patient/person/person_name/nm/GIV/@V")[0].getValueState(), "None",
				"prefilled patient name ok");
		});
	});

	QUnit.test("values outside the KBV range stop the upload", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			enter(this.oView, CPG3, "11");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce);
			assert.ok(this.oMessageBox.args[0][0].indexOf("CPG Item 3") >= 0 && this.oMessageBox.args[0][0].indexOf("10") >= 0,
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
			assert.ok(MioDescriptor.matches(oDoc), "recognised as eDMP CR");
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
			assert.deepEqual(CdaXml.paragraphs(oDoc).map(CdaXml.caption), ["Administrative Daten", FINDINGS, "Medikamente", "Schulung", OTHER,
				"Behandlungsplanung"], "six paragraphs, no Relevante Ereignisse in an Erstdokumentation");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, "Körpergröße"), "Ergebniswert", "V"), "1.68", "decimal point");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, "Körpergewicht"), "Ergebniswert", "V"), "064", "three digits");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, OTHER, ACTIVE)), ["Nein", "Nicht möglich"], "multiple texts");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, OTHER, CPG3), "Ergebniswert", "U"), "{Punktzahl}");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, OTHER, CPG5), "Ergebniswert", "V"), "4");
			assert.notOk(CdaXml.observation(oDoc, "Behandlungsplanung", "Vom Patienten gewünschte Informationsangebote der Krankenkasse"),
				"empty optional field omitted (KBV: keine Angabe = weglassen)");
			assert.notOk(CdaXml.observation(oDoc, OTHER, GOALS), "EV field not in EE");
			assert.ok(CdaXml.observation(oDoc, "Schulung", TRAINING_BEFORE), "EE field");
			assert.strictEqual(CdaXml.attribute(oDoc.documentElement, "clinical_document_header/local_header/sciphox-ssu/Software/id", "EX"),
				"X/107/0001/00/000", "placeholder Prüfnummer of the CR schema");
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

	QUnit.test("upload of a Verlaufsdokumentation: EV fields required, paragraph Relevante Ereignisse kept", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => chooseDocumentType(this.oView, "EDMP_CR_EV")).then(() => {
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "EV fields missing: nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			[TRAINING_ATTENDED, GOALS, END].forEach((sParameter) => {
				assert.strictEqual(inside(row(this.oView, sParameter), "sap.m.Select").getValueState(), "Error", sParameter + " marked");
			});
			assert.strictEqual(inside(row(this.oView, EVENT), "sap.m.Input").getValueState(), "Error", "count marked");
			this.oMessageBox.reset();
			enter(this.oView, EVENT, "0");
			choose(this.oView, TRAINING_ATTENDED, "Ja");
			choose(this.oView, GOALS, "Mindestens ein Ziel erreicht");
			choose(this.oView, END, "Nein");
			return wait(100).then(nextUIUpdate);
		}).then(() => {
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.strictEqual(CdaXml.documentType(oDoc), "EDMP_CR_EV");
			assert.strictEqual(CdaXml.paragraphs(oDoc).map(CdaXml.caption)[2], EVENTS, "seven paragraphs");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, EVENTS, EVENT), "Ergebniswert", "V"), "0", "count 0 kept");
			assert.notOk(CdaXml.observation(oDoc, "Schulung", TRAINING_BEFORE), "EE field removed");
			assert.strictEqual(CdaXml.observationText(CdaXml.observation(oDoc, OTHER, GOALS)), "Mindestens ein Ziel erreicht");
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
