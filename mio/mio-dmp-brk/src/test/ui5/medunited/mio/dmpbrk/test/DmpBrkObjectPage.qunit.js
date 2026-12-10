sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/common/cda/CdaXml",
	"medunited/mio/dmpbrk/MioDescriptor",
	"medunited/mio/dmpbrk/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, CdaXml, MioDescriptor) {
	"use strict";

	const VIEW = "medunited.mio.dmpbrk.view.DmpBrkObjectPage";
	const HEADER = "/clinical_document_header";
	const INSURANCE = HEADER + "/patient/local_header/sciphox:sciphox-ssu/sciphox:GesetzlicheKrankenversicherung";
	const DOCUMENT_TYPE = HEADER + "/document_type_cd/@V";
	const ENROLMENT = "Einschreibung";
	const FINDINGS = "Aktueller Befundstatus des Primärtumors/kontralateralen Brustkrebses";
	const OTHER = "Sonstige Befunde";
	const EVENTS = "Seit der letzten Dokumentation neu aufgetretene Ereignisse";
	const LOCAL = "Lokoregionäres Rezidiv (Datum der histologischen Sicherung)";
	const CONTRALATERAL = "Kontralateraler Brustkrebs (Datum der histologischen Sicherung)";
	const METASTASES = "Lokalisation von Fernmetastasen (Datum der diagnostischen Sicherung)";
	const EE_PARAGRAPHS = ["Einschreibung", "Anamnese und Behandlungsstatus des Primärtumors/kontralateralen Brustkrebses", FINDINGS,
		"Behandlung des Primärtumors/kontralateralen Brustkrebses", "Befunde und Therapie von Fernmetastasen", OTHER, "Behandlungsplanung"];
	const EF_PARAGRAPHS = ["Einschreibung erfolgte wegen",
		"Behandlungsstatus nach operativer Therapie des Primärtumors/kontralateralen Brustkrebses (adjuvante Therapie)", EVENTS,
		"Behandlung bei fortgeschrittener Erkrankung (lokoregionäres Rezidiv/Fernmetastasen)", OTHER, "Behandlungsplanung"];
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dmpbrk/examples/" + sName)).then((r) => r.text());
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

	function date(oView, sParameter, sValue) {
		inside(row(oView, sParameter), "sap.m.DatePicker").setValue(sValue);
	}

	/** titles of the rendered paragraph sub sections */
	function shownParagraphs(oView) {
		const oSection = oView.findAggregatedObjects(true, (c) => c.isA("sap.uxap.ObjectPageSection") && c.getBindingInfo("subSections"))[0];
		return oSection.getSubSections().filter((s) => s.getVisible() && s.getDomRef()).map((s) => s.getTitle());
	}

	function switchKind(oView, sCode) {
		const oSelect = controls(oView, "selectedKey", DOCUMENT_TYPE)[0];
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

	/** header fields every eDMP needs (not prefilled from the context) */
	function fillHeader(oView) {
		controls(oView, "value", HEADER + "/patient/person/id/@EX")[0].setValue("4711");
		controls(oView, "selectedKey", INSURANCE + "/sciphox:Versichertenart/@V")[0].setSelectedKey("1");
		oView.findAggregatedObjects(true, (c) => c.isA("sap.m.Input") && c.getDomRef() && c.getBindingPath("value") === "@EX")
			.forEach((oInput) => oInput.setValue(oInput.getBindingContext("mio").getProperty("@RT") === "BSNR" ? "123456700" : "123456701"));
		controls(oView, "value", "@V").filter((c) => c.getBindingContext("mio").getPath().indexOf("telecom") > 0)[0].setValue("06151 1234567");
		controls(oView, "value", HEADER + "/provider/person/addr/ZIP/@V")[0].setValue("64283");
	}

	/** fields of "Sonstige Befunde" and "Behandlungsplanung" required in both kinds */
	function fillCommon(oView) {
		choose(oView, "Empfehlung zu regelmäßigem körperlichen Training abgegeben", "Ja");
		choose(oView, "Z. n. besonders kardiotoxischer Tumortherapie", ["Nein"]);
		enter(oView, "Körpergröße", "1,68");
		enter(oView, "Körpergewicht", "64");
		choose(oView, "Dokumentationsintervall", "Halbjährlich oder häufiger");
	}

	/** create mode with an Erstdokumentation (enrolment because of a primary tumour) filled in, as a user would do it */
	function fillCreate(oTest, oSubmitted) {
		const oView = oTest.oView;
		return oTest.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(function () {
			fillHeader(oView);
			date(oView, "Primärtumor Datum der histologischen Sicherung", "2026-11-02");
			choose(oView, "Operative Therapie", ["Sentinel-Lymphknoten-Biopsie", "BET"]);
			choose(oView, "TNM-Klassifizierung", "(p) Pathologisch (postoperativ)");
			choose(oView, "T", "1");
			choose(oView, "N", "0");
			choose(oView, "M", "0");
			choose(oView, "Hormonrezeptorstatus Östrogen und/oder Progesteron (gemäß Immunreaktiver Score [IRS])", "Positiv");
			choose(oView, "Aktuelle adjuvante endokrine Therapie", ["Tamoxifen"]);
			choose(oView, "Fortführung der adjuvanten endokrinen Therapie", "Aktuell andauernd, seit weniger als 5 Jahren");
			choose(oView, "Symptomatisches Lymphödem", "Nein");
			fillCommon(oView);
			return wait(100).then(nextUIUpdate);
		});
	}

	/** create mode with a Folgedokumentation filled in */
	function fillCreateEf(oTest, oSubmitted) {
		const oView = oTest.oView;
		return oTest.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => switchKind(oView, "DMP_BRK_EF")).then(function () {
			fillHeader(oView);
			choose(oView, "Einschreibung erfolgte wegen", "Primärtumors");
			choose(oView, "Aktuelle adjuvante endokrine Therapie", ["Aromataseinhibitoren"]);
			choose(oView, "Nebenwirkungen der aktuellen adjuvanten endokrinen Therapie", "nicht belastend");
			choose(oView, LOCAL, "Nein");
			choose(oView, CONTRALATERAL, "Nein");
			date(oView, METASTASES, "2026-11-20");
			choose(oView, METASTASES, ["Knochen", "viszeral"]);
			choose(oView, "Symptomatisches Lymphödem", "Ja, keine Kompressionsarmstrumpftherapie erforderlich");
			fillCommon(oView);
			return wait(100).then(nextUIUpdate);
		});
	}

	QUnit.module("Display", hooks);

	QUnit.test("every example: paragraphs as sub sections, one table row per observation", function (assert) {
		const aExamples = MioDescriptor.examples.map((s) => s.replace("examples/", ""));
		return aExamples.reduce((p, sName) => p.then(() => example(sName)).then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate().then(() => {
				const oDoc = this.oController.getDocument();
				assert.strictEqual(this.oView.getModel("view").getProperty("/error"), "", sName + ": readable");
				const oSection = this.oView.findAggregatedObjects(true, (c) => c.isA("sap.uxap.ObjectPageSection") &&
					c.getBindingInfo("subSections"))[0];
				assert.deepEqual(shownParagraphs(this.oView), CdaXml.paragraphs(oDoc).map(CdaXml.caption), sName + ": sub section per paragraph");
				const iObservations = CdaXml.paragraphs(oDoc).reduce((i, oParagraph) => i + CdaXml.observations(oParagraph).length, 0);
				const aRows = oSection.findAggregatedObjects(true, (c) => c.isA("sap.m.ColumnListItem") && !!c.getDomRef());
				assert.strictEqual(aRows.length, iObservations, sName + ": " + iObservations + " rows");
			});
		}), Promise.resolve());
	});

	QUnit.test("Erstdokumentation: header, key facts, participants", function (assert) {
		return example("dmp-brk-ee-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false);
			assert.strictEqual(c.fmtCdaKind(this.oView.getModel("mio").getProperty(DOCUMENT_TYPE)), "Erstdokumentation");
			assert.strictEqual(c.fmtEnrolment(), "Kontralateraler Brustkrebs: 02.02.2023");
			assert.strictEqual(c.fmtTnm(), "pTX N3 M0");
			assert.strictEqual(c.fmtEndocrine(), "Aromataseinhibitoren");
			assert.strictEqual(c.fmtInterval(), "Halbjährlich oder häufiger");
			assert.strictEqual(c.observationText(OTHER, "Körpergewicht"), "085 kg");
			const sText = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && o.getDomRef()).map((o) => o.getText()).join("|");
			assert.ok(sText.indexOf("Erika Musterfrau-Test") >= 0, "patient name");
			assert.ok(sText.indexOf("X110485291") >= 0, "insurance number");
			assert.ok(sText.indexOf("400002005") >= 0, "LANR of the provider (filtered id list)");
			assert.ok(sText.indexOf("(0221)4449-0") >= 0, "phone without tel:");
			assert.ok(sText.indexOf("Mitglied") >= 0, "Versichertenart as text");
			assert.ok(sText.indexOf("02.02.2023") >= 0, "date of the enrolment");
			assert.ok(sText.indexOf("Anthrazykline (Doxorubicin, Epirubicin)") >= 0 && sText.indexOf("Anti-HER2-Substanzen") >= 0, "multiple result texts");
		});
	});

	QUnit.test("Folgedokumentation: kind, enrolment reason, date and texts in one observation", function (assert) {
		return example("dmp-brk-ef-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(c.fmtCdaKind("DMP_BRK_EF"), "Folgedokumentation");
			assert.strictEqual(c.fmtCdaKind("DMP_BRK_EF_4A"), "Folgedokumentation", "4a-Datensatz");
			assert.strictEqual(c.fmtEnrolment(), "Primärtumors");
			assert.strictEqual(c.fmtTnm(), "", "no TNM in the Folgedokumentation");
			assert.strictEqual(c.fmtEndocrine(), "Aromataseinhibitoren");
			assert.strictEqual(c.observationText(EVENTS, METASTASES), "viszeral; Knochen; 02.10.2023");
			assert.deepEqual(shownParagraphs(this.oView), EF_PARAGRAPHS);
		});
	});

	QUnit.test("Erstdokumentation because of metastases: year only, conditional paragraphs left out", function (assert) {
		return example("dmp-brk-ee-metastases.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(this.oController.fmtEnrolment(), "Primärtumor: 2019, Fernmetastasen: 17.09.2024");
			assert.strictEqual(this.oController.fmtTnm(), "");
			assert.strictEqual(this.oController.observationText("Befunde und Therapie von Fernmetastasen",
				"Therapie bei Knochenmetastasen (Bisphosphonate)"), "Nein; Kontraindikation");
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

	QUnit.test("template filled from the context, Erstdokumentation by default", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oModel = this.oView.getModel("mio");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), true);
			assert.strictEqual(oModel.getProperty(DOCUMENT_TYPE), "DMP_BRK_EE", "Erstdokumentation by default");
			assert.strictEqual(oModel.getProperty(HEADER + "/document_type_cd/@DN"), "Erst-Dokumentation Brustkrebs");
			assert.strictEqual(oModel.getProperty(HEADER + "/origination_dttm/@V"), FhirXml.dateTime().substring(0, 10), "today");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/person_name/nm/FAM/@V"), "Musterfrau-Test");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/birth_dttm/@V"), "1987-11-23");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/administrative_gender_cd/@V"), "F", "FHIR female → F");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/addr/STR/@V"), "Teststraße");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Versichertennummer/@V"), "X110485291");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Kostentraegerkennung/@V"), "109500969");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:BesonderePersonengruppe/@V"), "00", "default without coverage data");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:DMP_Kennzeichnung/@V"), "02", "Brustkrebs");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/person_name/nm/PFX/@V"), "Dr. med.");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/addr/STR/@V"), "Musterstr.", "practice address from the SMC-B");
			assert.deepEqual(shownParagraphs(this.oView), EE_PARAGRAPHS, "paragraphs of the Erstdokumentation only");
			assert.ok(inside(row(this.oView, "Primärtumor Datum der histologischen Sicherung"), "sap.m.DatePicker"), "date field");
			assert.ok(inside(row(this.oView, "Operative Therapie"), "sap.m.MultiComboBox"), "multiple choice");
			assert.ok(inside(row(this.oView, "Körpergröße"), "sap.m.Input"), "value field");
			assert.ok(row(this.oView, "Symptomatisches Lymphödem"), "EE field of Sonstige Befunde shown");
			assert.notOk(row(this.oView, "Einschreibung erfolgte wegen"), "EF paragraph hidden");
		});
	});

	QUnit.test("Folgedokumentation shows its own paragraphs and the date-or-text fields", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => switchKind(this.oView, "DMP_BRK_EF")).then(() => {
			assert.strictEqual(this.oView.getModel("mio").getProperty(HEADER + "/document_type_cd/@DN"), "Folge-Dokumentation Brustkrebs");
			assert.deepEqual(shownParagraphs(this.oView), EF_PARAGRAPHS, "paragraphs of the Folgedokumentation only");
			const oLocal = row(this.oView, LOCAL);
			assert.ok(inside(oLocal, "sap.m.DatePicker") && inside(oLocal, "sap.m.Select"), "date or \"Nein\"");
			assert.ok(inside(row(this.oView, METASTASES), "sap.m.MultiComboBox"), "date and localisations");
			assert.notOk(row(this.oView, "Primärtumor Datum der histologischen Sicherung"), "EE paragraph hidden");
			const aLymph = this.oView.findAggregatedObjects(true, (c) => c.isA("sap.m.ColumnListItem") && !!c.getDomRef() &&
				c.getBindingContext("mio").getProperty("sciphox:Parameter/@DN") === "Symptomatisches Lymphödem");
			assert.strictEqual(aLymph.length, 1, "Lymphödem once (in the events, not in Sonstige Befunde)");
			assert.strictEqual(CdaXml.paragraphOf(aLymph[0].getBindingContext("mio").getObject()), EVENTS);
		});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			assert.strictEqual(inside(row(this.oView, "Körpergröße"), "sap.m.Input").getValueState(), "Error", "empty height marked");
			assert.strictEqual(inside(row(this.oView, "Symptomatisches Lymphödem"), "sap.m.Select").getValueState(), "Error", "empty choice marked");
			assert.strictEqual(inside(row(this.oView, "TNM-Klassifizierung"), "sap.m.Select").getValueState(), "None", "conditional field not marked");
			assert.strictEqual(controls(this.oView, "value", HEADER + "/patient/person/id/@EX")[0].getValueState(), "Error", "DMP case number");
		});
	});

	QUnit.test("Erstdokumentation without a date of the enrolment is not uploaded", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			date(this.oView, "Primärtumor Datum der histologischen Sicherung", "");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.strictEqual(this.oMessageBox.args[0][0], ENROLMENT + ": mindestens eine Angabe ist erforderlich.");
		});
	});

	QUnit.test("Folgedokumentation without the events is not uploaded", function (assert) {
		const oSubmitted = {};
		return fillCreateEf(this, oSubmitted).then(() => {
			choose(this.oView, LOCAL, "");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.strictEqual(this.oMessageBox.args[0][0], EVENTS + ": „" + LOCAL + "“ fehlt.");
		});
	});

	QUnit.test("values outside the KBV range stop the upload", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			enter(this.oView, "Körpergewicht", "350");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce);
			assert.ok(this.oMessageBox.args[0][0].indexOf("Körpergewicht") >= 0 && this.oMessageBox.args[0][0].indexOf("300") >= 0,
				this.oMessageBox.args[0][0]);
		});
	});

	QUnit.test("upload Erstdokumentation: own paragraphs only, normalised values, BSNR as id root, Zusatzdaten stored per card", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			controls(this.oView, "value", HEADER + "/provider/person/person_name/nm/PFX/@V")[0].setValue("");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			assert.ok(oSubmitted.xml, "submitted");
			assert.ok(oSubmitted.xml.indexOf("V=\"\"") < 0 && oSubmitted.xml.indexOf("EX=\"\"") < 0 && oSubmitted.xml.indexOf("RT=\"\"") < 0, "no empty values");
			assert.ok(oSubmitted.xml.indexOf("{{") < 0, "no placeholders");
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.ok(MioDescriptor.matches(oDoc), "recognised as eDMP Brustkrebs");
			const oHeader = CdaXml.element(oDoc.documentElement, "clinical_document_header");
			assert.strictEqual(CdaXml.attribute(oHeader, "id", "RT"), "123456700", "document id with BSNR");
			assert.strictEqual(CdaXml.attribute(oHeader, "patient/person/id", "RT"), "123456700", "DMP case number with BSNR");
			assert.strictEqual(CdaXml.attribute(oHeader, "service_tmr", "V"), CdaXml.attribute(oHeader, "origination_dttm", "V"));
			assert.notOk(CdaXml.element(oHeader, "provider/person/person_name/nm/PFX"), "removed title");
			assert.strictEqual(CdaXml.attribute(oHeader, "provider/person/telecom", "V"), "tel:06151 1234567");
			assert.strictEqual(CdaXml.attribute(oHeader, "local_header/sciphox-ssu/Software/id", "EX"), "X/101/0001/00/000",
				"placeholder Prüfnummer of the Brustkrebs schema");
			assert.deepEqual(CdaXml.paragraphs(oDoc).map(CdaXml.caption), EE_PARAGRAPHS.filter((c) => c !== "Befunde und Therapie von Fernmetastasen"),
				"EE paragraphs, the empty optional paragraph left out");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, ENROLMENT, "Primärtumor Datum der histologischen Sicherung"),
				"Zeitpunkt_dttm", "V"), "2026-11-02");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, "Anamnese und Behandlungsstatus des Primärtumors/kontralateralen Brustkrebses",
				"Operative Therapie")), ["BET", "Sentinel-Lymphknoten-Biopsie"], "schema order of the values");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, OTHER, "Körpergröße"), "Ergebniswert", "V"), "1.68", "decimal point");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, OTHER, "Körpergewicht"), "Ergebniswert", "V"), "064", "three digits");
			assert.ok(CdaXml.observation(oDoc, OTHER, "Symptomatisches Lymphödem"), "EE field of Sonstige Befunde");
			assert.notOk(CdaXml.observation(oDoc, "Behandlung des Primärtumors/kontralateralen Brustkrebses",
				"Nebenwirkungen der aktuellen adjuvanten endokrinen Therapie"), "empty optional field omitted (KBV: keine Angabe = weglassen)");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false, "shows the uploaded document");
			const mPractitioner = JSON.parse(window.localStorage.getItem("medunited.mio.Practitioner." + PRACTITIONER_ID));
			assert.deepEqual(mPractitioner, { "id/1/@EX": "123456701" }, "LANR stored for the eHBA");
			const mOrganization = JSON.parse(window.localStorage.getItem("medunited.mio.Organization." + ORGANIZATION_ID));
			assert.strictEqual(mOrganization["id/0/@EX"], "123456700", "BSNR stored for the SMC-B");
			assert.notOk(Object.keys(window.localStorage).some((k) => k.indexOf("medunited.mio.Patient") === 0), "no patient data stored");
		});
	});

	QUnit.test("upload Folgedokumentation: EF paragraphs, date and texts in schema order", function (assert) {
		const oSubmitted = {};
		return fillCreateEf(this, oSubmitted).then(() => {
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.strictEqual(CdaXml.documentType(oDoc), "DMP_BRK_EF");
			assert.deepEqual(CdaXml.paragraphs(oDoc).map(CdaXml.caption), EF_PARAGRAPHS.filter((c) => c.indexOf("Behandlung bei") !== 0),
				"EF paragraphs, the empty optional paragraph left out");
			const oMetastases = CdaXml.observation(oDoc, EVENTS, METASTASES);
			assert.deepEqual(Array.prototype.map.call(oMetastases.children, (e) => e.localName + (e.getAttribute("V") ? "=" + e.getAttribute("V") : "")),
				["Parameter", "Ergebnistext=viszeral", "Ergebnistext=Knochen", "Zeitpunkt_dttm=2026-11-20"], "Ergebnistext before Zeitpunkt_dttm");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, EVENTS, LOCAL)), ["Nein"]);
			assert.ok(CdaXml.observation(oDoc, EVENTS, "Symptomatisches Lymphödem"), "Lymphödem in the events");
			assert.notOk(CdaXml.observation(oDoc, OTHER, "Symptomatisches Lymphödem"), "not in Sonstige Befunde (EE only)");
			assert.ok(oSubmitted.xml.indexOf("V=\"\"") < 0, "no empty values");
		});
	});

	QUnit.test("switching back and forth keeps the document readable", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate)
			.then(() => switchKind(this.oView, "DMP_BRK_EF"))
			.then(() => switchKind(this.oView, "DMP_BRK_EE"))
			.then(() => {
				assert.deepEqual(shownParagraphs(this.oView), EE_PARAGRAPHS);
				return example("dmp-brk-ef-minimal.xml");
			}).then((sXml) => {
				this.oController.setDocument(sXml);
				return nextUIUpdate();
			}).then(() => {
				assert.strictEqual(this.oView.getModel("view").getProperty("/error"), "", "shorter document after the template");
				assert.strictEqual(shownParagraphs(this.oView).length, 4);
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
