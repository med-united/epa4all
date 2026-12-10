sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/common/cda/CdaXml",
	"medunited/mio/dmpdepression/MioDescriptor",
	"medunited/mio/dmpdepression/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, CdaXml, MioDescriptor) {
	"use strict";

	const VIEW = "medunited.mio.dmpdepression.view.DmpDepressionObjectPage";
	const HEADER = "/clinical_document_header";
	const INSURANCE = HEADER + "/patient/local_header/sciphox:sciphox-ssu/sciphox:GesetzlicheKrankenversicherung";
	const FINDINGS = "Anamnese- und Befunddaten";
	const TREATMENT = "Nicht-medikamentöse und medikamentöse Behandlung";
	const PHQ9 = "Aktuelle Symptomatik - PHQ-9 Summenwert";
	const SEVERITY = "Schweregrad zu Beginn der aktuellen depressiven Episode";
	const DURATION = "Dauer der aktuellen depressiven Episode";
	const BEFORE = "Bereits vor Einschreibung in das DMP an einer depressionsspezifischen Schulung teilgenommen";
	const RECOMMENDED = "Depressionsspezifische Schulung empfohlen (bei aktueller Dokumentation)";
	const ATTENDED = "Depressionsspezifische Schulung wahrgenommen";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dmpdepression/examples/" + sName)).then((r) => r.text());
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
			choose(oView, "Einschreibung wegen", ["Depression"]);
			enter(oView, "Körpergröße", "1,68");
			enter(oView, "Körpergewicht", "61");
			enter(oView, "Blutdruck systolisch", "118");
			enter(oView, "Blutdruck diastolisch", "76");
			choose(oView, "Raucher", "Nein");
			choose(oView, "Begleiterkrankungen", ["Keine der genannten Erkrankungen"]);
			enter(oView, PHQ9, "14");
			choose(oView, SEVERITY, "Mittelgradig");
			choose(oView, DURATION, "Weniger als zwei Jahre persistierend");
			choose(oView, "Suizidalität eingeschätzt", "Ja");
			choose(oView, "Aktuelle Psychotherapie", "Geplant");
			choose(oView, "Aktuelle medikamentöse Therapie mit Antidepressiva", "Aktuell andauernd, seit weniger als 9 Monaten");
			choose(oView, BEFORE, "Nein");
			choose(oView, RECOMMENDED, "Ja");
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
				assert.ok(this.oController.fmtPhq9() !== "", sName + ": PHQ-9 key fact");
			});
		}), Promise.resolve());
	});

	QUnit.test("Erstdokumentation: header, key facts, participants", function (assert) {
		return example("dmp-depression-ee-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false);
			assert.strictEqual(c.fmtCdaKind(this.oView.getModel("mio").getProperty(HEADER + "/document_type_cd/@V")), "Erstdokumentation");
			assert.strictEqual(c.fmtPhq9(), "8");
			assert.strictEqual(c.fmtSeverity(), "Mittelgradig");
			assert.strictEqual(c.fmtPsychotherapy(), "Ja");
			assert.strictEqual(c.fmtAntidepressants(), "Aktuell andauernd, seit weniger als 9 Monaten");
			assert.strictEqual(c.fmtInterval(), "Quartalsweise");
			assert.strictEqual(c.observationText(FINDINGS, "Körpergewicht"), "080 kg");
			assert.strictEqual(c.fmtCdaValue("8", "{Punktzahl}"), "8 Punkte", "PHQ-9 unit as text");
			const oNumber = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectNumber") && o.getDomRef() && o.getNumber() === "8 Punkte")[0];
			assert.ok(oNumber, "PHQ-9 row of the table shows the score with \"Punkte\"");
			const sText = texts(this.oView);
			assert.ok(sText.indexOf("Erika Musterfrau-Test") >= 0, "patient name");
			assert.ok(sText.indexOf("X110485291") >= 0, "insurance number");
			assert.ok(sText.indexOf("274343489") >= 0, "LANR of the provider (filtered id list)");
			assert.ok(sText.indexOf("(0221)4449-0") >= 0, "phone without tel:");
			assert.ok(sText.indexOf("Mitglied") >= 0, "Versichertenart as text");
			assert.ok(sText.indexOf("Arterielle Hypertonie") >= 0 && sText.indexOf("Fettstoffwechselstörung") >= 0, "multiple result texts");
			assert.ok(sText.indexOf("rheumatoide Arthritis") >= 0, "Einschreibung wegen: second indication");
		});
	});

	QUnit.test("Verlaufsdokumentation shows the training attended", function (assert) {
		return example("dmp-depression-ev-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(this.oController.fmtCdaKind("EDMP_DEPRESSION_EV"), "Verlaufsdokumentation");
			assert.strictEqual(this.oController.observationText("Schulung", ATTENDED), "Präsenzgruppenschulung");
			assert.strictEqual(this.oController.observationText("Schulung", BEFORE), "", "EE field not in the EV");
			assert.strictEqual(this.oController.fmtPhq9(), "7");
			assert.ok(texts(this.oView).indexOf("Präsenzgruppenschulung") >= 0);
		});
	});

	QUnit.test("minimal example: no current depressive episode, no duration", function (assert) {
		return example("dmp-depression-ev-minimal.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			assert.strictEqual(this.oController.fmtSeverity(), "Aktuell keine depressive Episode");
			assert.strictEqual(this.oController.observationText(FINDINGS, DURATION), "", "Dauer omitted");
			assert.strictEqual(this.oController.fmtPsychotherapy(), "Nicht gewünscht");
			assert.strictEqual(this.oController.observationText("Behandlungsplanung", "Vom Patienten gewünschte Informationsangebote der Krankenkasse"), "");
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
			assert.strictEqual(oModel.getProperty(HEADER + "/document_type_cd/@V"), "EDMP_DEPRESSION_EE", "Erstdokumentation by default");
			assert.strictEqual(oModel.getProperty(HEADER + "/origination_dttm/@V"), FhirXml.dateTime().substring(0, 10), "today");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/person_name/nm/FAM/@V"), "Musterfrau-Test");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/birth_dttm/@V"), "1987-11-23");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/administrative_gender_cd/@V"), "F", "FHIR female → F");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/addr/STR/@V"), "Teststraße");
			assert.strictEqual(oModel.getProperty(HEADER + "/patient/person/addr/HNR/@V"), "1");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Versichertennummer/@V"), "X110485291");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:Kostentraegerkennung/@V"), "109500969");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:BesonderePersonengruppe/@V"), "00", "default without coverage data");
			assert.strictEqual(oModel.getProperty(INSURANCE + "/sciphox:DMP_Kennzeichnung/@V"), "08", "Depression");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/person_name/nm/PFX/@V"), "Dr. med.");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/addr/STR/@V"), "Musterstr.", "practice address from the SMC-B");
			assert.strictEqual(oModel.getProperty(HEADER + "/provider/person/addr/CTY/@V"), "Darmstadt");
			assert.ok(row(this.oView, "Körpergröße"), "edit row for every parameter");
			const oScore = row(this.oView, PHQ9);
			assert.strictEqual(oScore.field.findAggregatedObjects(true, (c) => c.isA("sap.m.Text"))[0].getText(), "Punkte", "PHQ-9 unit as text");
			assert.strictEqual(inside(oScore, "sap.m.Input").getPlaceholder(), "0–27", "PHQ-9 range");
			assert.ok(inside(row(this.oView, "Begleiterkrankungen"), "sap.m.MultiComboBox"), "multiple choice");
			assert.deepEqual(inside(row(this.oView, SEVERITY), "sap.m.Select").getItems().map((i) => i.getKey()).filter(Boolean),
				["Aktuell keine depressive Episode", "Leicht", "Mittelgradig", "Schwer"]);
			assert.ok(row(this.oView, BEFORE), "EE field shown");
			assert.notOk(row(this.oView, ATTENDED), "EV field hidden");
		});
	});

	QUnit.test("Verlaufsdokumentation shows its own fields", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oSelect = controls(this.oView, "selectedKey", HEADER + "/document_type_cd/@V")[0];
			oSelect.setSelectedKey("EDMP_DEPRESSION_EV");
			oSelect.fireChange({ selectedItem: oSelect.getSelectedItem() });
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(this.oView.getModel("mio").getProperty(HEADER + "/document_type_cd/@DN"), "Verlaufsdokumentation Depression");
			assert.ok(row(this.oView, ATTENDED), "EV field shown");
			assert.deepEqual(inside(row(this.oView, ATTENDED), "sap.m.Select").getItems().map((i) => i.getKey()).filter(Boolean),
				["Digitales Selbstmanagement-Programm", "Präsenzgruppenschulung", "Nein", "War aktuell nicht möglich",
					"Bei letzter Dokumentation keine Schulung empfohlen"]);
			assert.notOk(row(this.oView, BEFORE), "EE field hidden");
		});
	});

	QUnit.test("required fields stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce, "message shown");
			assert.strictEqual(inside(row(this.oView, PHQ9), "sap.m.Input").getValueState(), "Error", "empty PHQ-9 marked");
			assert.strictEqual(inside(row(this.oView, "Suizidalität eingeschätzt"), "sap.m.Select").getValueState(), "Error", "empty choice marked");
			assert.strictEqual(inside(row(this.oView, BEFORE), "sap.m.Select").getValueState(), "Error", "EE-only required field marked");
			assert.strictEqual(inside(row(this.oView, DURATION), "sap.m.Select").getValueState(), "None", "conditional field not marked");
			assert.strictEqual(controls(this.oView, "value", HEADER + "/patient/person/id/@EX")[0].getValueState(), "Error", "DMP case number");
			assert.strictEqual(controls(this.oView, "value", HEADER + "/patient/person/person_name/nm/GIV/@V")[0].getValueState(), "None",
				"prefilled patient name ok");
		});
	});

	QUnit.test("values outside the KBV range stop the upload", function (assert) {
		const oSubmitted = {};
		return fillCreate(this, oSubmitted).then(() => {
			enter(this.oView, PHQ9, "28");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce);
			const sMessage = this.oMessageBox.args[0][0];
			assert.ok(sMessage.indexOf(PHQ9) >= 0 && sMessage.indexOf("27") >= 0, sMessage);
		});
	});

	QUnit.test("plausibility: PHQ-9 integer, Schweregrad and Dauer depend on each other", function (assert) {
		const oSubmitted = {};
		const message = () => this.oMessageBox.lastCall.args[0];
		return fillCreate(this, oSubmitted).then(() => {
			enter(this.oView, PHQ9, "7,5");
			choose(this.oView, DURATION, "");
			this.oController.onMioSave();
			assert.ok(message().indexOf("ganze Zahl") >= 0, message());
			assert.ok(message().indexOf("„" + DURATION + "“ fehlt") >= 0, "Dauer required in the EE: " + message());
			enter(this.oView, PHQ9, "7");
			choose(this.oView, SEVERITY, "Aktuell keine depressive Episode");
			choose(this.oView, DURATION, "Mehr als zwei Jahre persistierend");
			this.oController.onMioSave();
			assert.ok(message().indexOf("nur in der Verlaufsdokumentation") >= 0, message());
			const oSelect = controls(this.oView, "selectedKey", HEADER + "/document_type_cd/@V")[0];
			oSelect.setSelectedKey("EDMP_DEPRESSION_EV");
			oSelect.fireChange({ selectedItem: oSelect.getSelectedItem() });
			return nextUIUpdate();
		}).then(() => {
			choose(this.oView, ATTENDED, "Nein");
			this.oController.onMioSave();
			assert.ok(message().indexOf("„" + DURATION + "“ ist bei") >= 0, "Dauer not allowed without episode: " + message());
			assert.notOk(oSubmitted.xml, "nothing uploaded so far");
			choose(this.oView, DURATION, "");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.ok(oSubmitted.xml, "EV without episode and without Dauer is uploaded: " + (this.oMessageBox.callCount > 3 ? message() : ""));
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.strictEqual(CdaXml.documentType(oDoc), "EDMP_DEPRESSION_EV");
			assert.notOk(CdaXml.observation(oDoc, FINDINGS, DURATION), "no Dauer");
			assert.notOk(CdaXml.observation(oDoc, "Schulung", BEFORE), "EE field removed");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, "Schulung", ATTENDED)), ["Nein"]);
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
			assert.ok(MioDescriptor.matches(oDoc), "recognised as eDMP Depression");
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
			assert.strictEqual(CdaXml.attribute(oHeader, "local_header/sciphox-ssu/Software/id", "EX"), "X/108/0001/00/000", "Prüfnummer pattern of the Depression schema");
			assert.strictEqual(CdaXml.paragraphs(oDoc).length, 5, "five paragraphs");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, "Körpergröße"), "Ergebniswert", "V"), "1.68", "decimal point");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, "Körpergewicht"), "Ergebniswert", "V"), "061", "three digits");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, PHQ9), "Ergebniswert", "V"), "14");
			assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, PHQ9), "Ergebniswert", "U"), "{Punktzahl}");
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, FINDINGS, DURATION)), ["Weniger als zwei Jahre persistierend"]);
			assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, TREATMENT, "Aktuelle Psychotherapie")), ["Geplant"]);
			assert.notOk(CdaXml.observation(oDoc, "Behandlungsplanung", "Vom Patienten gewünschte Informationsangebote der Krankenkasse"),
				"empty optional field omitted (KBV: keine Angabe = weglassen)");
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
