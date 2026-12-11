sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/dpe/MioDescriptor",
	"medunited/mio/dpe/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FhirXml, MioDescriptor) {
	"use strict";

	const DPE = "http://ws.gematik.de/fa/nfds/DPE_Document/v1.1";
	const NFDM = "http://ws.gematik.de/fa/nfds/common/NFDM_Common/v1.1";
	const VIEW = "medunited.mio.dpe.view.DpeObjectPage";
	const ORGANIZATION_ID = "1-QUNIT-ORGANIZATION";
	const PRACTITIONER_ID = "1-QUNIT-PRACTITIONER";
	const CONSENT_ADDRESS = "/DPE:Persoenliche_Erklaerungen/DPE:DPE_Versicherter_Einwilligung/DPE:DPE_VE_Ablageort/NFDM:Adresse";
	const ATTORNEY = "/DPE:Persoenliche_Erklaerungen/DPE:DPE_Vorsorgevollmacht/DPE:DPE_VV_Bevollmaechtigter";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dpe/" + sName)).then((r) => r.text());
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

	/** rendered controls of the view bound with the property to the path (optionally below a context path) */
	function controls(oView, sProperty, sPath, sContextPath) {
		return oView.findAggregatedObjects(true, function (c) {
			return c.getBindingPath && c.getBindingPath(sProperty) === sPath && !!c.getDomRef() &&
				(!sContextPath || (c.getBindingContext("mio") && c.getBindingContext("mio").getPath() === sContextPath));
		});
	}

	function control(oView, sProperty, sPath, sContextPath) {
		return controls(oView, sProperty, sPath, sContextPath)[0];
	}

	function sections(oView) {
		const mSections = {};
		oView.findAggregatedObjects(true, (o) => o.isA("sap.uxap.ObjectPageSection")).forEach(function (oSection) {
			mSections[oSection.getTitle()] = oSection.getVisible();
		});
		return mSections;
	}

	/** rendered texts of the view, for checks of what the user sees */
	function selectedSectionTitle(oView) {
		const oLayout = oView.findAggregatedObjects(true, (o) => o.isA("sap.uxap.ObjectPageLayout"))[0];
		const oSection = sap.ui.getCore().byId(oLayout.getSelectedSection());
		return oSection && oSection.getTitle();
	}

	function texts(oView) {
		return oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Text") && o.getDomRef()).map((o) => o.getText());
	}

	function toggle(oView, sDeclaration, bState) {
		const oSwitch = oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Switch") && o.data("declaration") === sDeclaration)[0];
		oSwitch.setState(bState);
		oSwitch.fireChange({ state: bState });
		return wait(100).then(nextUIUpdate);
	}

	function first(oDoc, sNamespace, sName) {
		return oDoc.getElementsByTagNameNS(sNamespace, sName)[0];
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
				this.text = (sKey) => oView.getModel("mioI18n").getResourceBundle().getText(sKey);
				oView.placeAt("content");
				return nextUIUpdate();
			});
		},
		afterEach: function () {
			this.oMessageBox.restore();
			this.oToast.restore();
			this.oView.destroy();
			clearStorage();
		}
	};

	/** create mode with an advance directive and a power of attorney filled in, as a user would do it */
	function fillCreate(oTest, oSubmitted) {
		const oView = oTest.oView;
		return oTest.oController.startCreate(context(oSubmitted)).then(nextUIUpdate)
			.then(() => toggle(oView, "DPE_Patientenverfuegung", true))
			.then(() => toggle(oView, "DPE_Vorsorgevollmacht", true))
			.then(function () {
				control(oView, "value", "DPE:DPE_PV_Beschreibung").setValue("Original beim Hausarzt");
				control(oView, "value", "DPE:DPE_VV_Beschreibung").setValue("Im Schreibtisch");
				control(oView, "value", "DPE:DPE_VV_Vorname_Bevollmaechtigter").setValue("Max");
				control(oView, "value", "DPE:DPE_VV_Name_Bevollmaechtigter").setValue("Mustermann-Test");
				control(oView, "value", "DPE:DPE_VV_Telefon_Bevollmaechtigter").setValue("06151 9876543");
				const sAttorneyAddress = ATTORNEY + "/DPE:DPE_VV_Adresse_Bevollmaechtigter/NFDM:Adresse";
				control(oView, "value", "NFDM:Strasse", sAttorneyAddress).setValue("Beispielweg");
				control(oView, "value", "NFDM:Hausnummer", sAttorneyAddress).setValue("12a");
				control(oView, "value", "NFDM:Postleitzahl", sAttorneyAddress).setValue("64289");
				control(oView, "value", "NFDM:Ort", sAttorneyAddress).setValue("Darmstadt");
				// the SMC-B certificate of the test context has no postal code (Zusatzdatum)
				control(oView, "value", "NFDM:Postleitzahl", CONSENT_ADDRESS).setValue("64283");
				return nextUIUpdate();
			});
	}

	QUnit.module("Display", hooks);

	QUnit.test("every example is shown without error", function (assert) {
		return MioDescriptor.examples.reduce((p, sExample) => p.then(() => example(sExample)).then((sXml) => {
			this.oController.setDocument(sXml);
			assert.strictEqual(this.oView.getModel("view").getProperty("/error"), "", sExample);
			assert.ok(Number(this.oController.fmtDeclarationCount()) > 0, sExample + ": declarations");
			assert.strictEqual(this.oView.getModel("mio").getProperty("/DPE:Persoenliche_Erklaerungen/DPE:DPE_Versicherter/NFDM:Versicherter/NFDM:Versicherten_ID"),
				"X110485291", sExample + ": KVNR bound");
		}), Promise.resolve());
	});

	QUnit.test("full example: header facts and all sections", function (assert) {
		return example("examples/dpe-full.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			const c = this.oController;
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false);
			assert.strictEqual(c.fmtDeclarationCount(), "3");
			assert.strictEqual(c.fmtDeclarationList(), "Organ- und Gewebespende, Vorsorgevollmacht, Patientenverfügung");
			const mSections = sections(this.oView);
			["sectionOrganDonation", "sectionPowerOfAttorney", "sectionAdvanceDirective", "sectionConsent", "sectionPatient"].forEach((sKey) => {
				assert.strictEqual(mSections[this.text(sKey)], true, sKey + " visible");
			});
			const aTexts = texts(this.oView);
			assert.ok(aTexts.indexOf("Max Mustermann-Test") >= 0, "attorney");
			assert.ok(aTexts.indexOf("Beispielweg 12a, 64289 Darmstadt, D") >= 0, "storage location of the organ donation declaration");
			assert.ok(aTexts.indexOf("Musterstr. 1, Praxis im 2. OG, 64283 Darmstadt, D") >= 0, "where the consent is kept");
			assert.ok(aTexts.indexOf("max.mustermann-test@example.org") >= 0, "e-mail of the attorney");
			assert.ok(aTexts.indexOf("23.11.1987") >= 0, "birth date YYYYMMDD → German date");
			assert.ok(aTexts.indexOf("weiblich") >= 0, "gender W");
			const oStatus = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectStatus") && o.getState() === "Success")[0];
			assert.strictEqual(oStatus && oStatus.getText(), this.text("withConsent"));
			const oLastUpdate = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectAttribute") && o.getTitle() === this.text("keyLastUpdate"))[0];
			assert.strictEqual(oLastUpdate.getText(), "30.11.2026, 10:42");
			assert.strictEqual(selectedSectionTitle(this.oView), this.text("sectionOrganDonation"), "page starts at the first section");
		});
	});

	QUnit.test("minimal example (other prefixes) hides missing declarations and the empty storage location", function (assert) {
		return example("examples/dpe-minimal.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(this.oController.fmtDeclarationCount(), "1");
			const mSections = sections(this.oView);
			assert.strictEqual(mSections[this.text("sectionOrganDonation")], false, "no organ donation declaration");
			assert.strictEqual(mSections[this.text("sectionPowerOfAttorney")], false, "no power of attorney");
			assert.strictEqual(mSections[this.text("sectionAdvanceDirective")], true);
			assert.strictEqual(mSections[this.text("sectionConsent")], true);
			assert.ok(texts(this.oView).indexOf("Patientenverfügung liegt bei der Tochter (Lisa Musterfrau-Test).") >= 0, "bound via namespaces");
			const aLocationLabels = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.Label") && o.getText() === this.text("storageLocation") && o.getVisible());
			assert.strictEqual(aLocationLabels.length, 0, "no storage location shown");
			assert.strictEqual(selectedSectionTitle(this.oView), this.text("sectionAdvanceDirective"), "first visible section selected");
		});
	});

	QUnit.test("example without consent", function (assert) {
		return example("examples/dpe-without-consent.xml").then((sXml) => {
			this.oController.setDocument(sXml);
			return nextUIUpdate();
		}).then(() => {
			assert.strictEqual(sections(this.oView)[this.text("sectionConsent")], false, "consent section hidden");
			const oStatus = this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectStatus") && o.getState() === "Warning")[0];
			assert.strictEqual(oStatus && oStatus.getText(), this.text("withoutConsent"));
			assert.strictEqual(this.oController.fmtDeclarationList(), "Organ- und Gewebespende, Vorsorgevollmacht");
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		this.oController.setDocument("<DPE_Document");
		const oViewModel = this.oView.getModel("view");
		assert.ok(oViewModel.getProperty("/error"), "error message");
		assert.strictEqual(oViewModel.getProperty("/source"), "<DPE_Document");
		return nextUIUpdate().then(() => {
			assert.strictEqual(sections(this.oView)[this.text("sectionPatient")], false);
		});
	});

	QUnit.test("formatters", function (assert) {
		const c = this.oController;
		assert.strictEqual(c.fmtNfdmDate("19871123"), "23.11.1987");
		assert.strictEqual(c.fmtNfdmDate("19871100"), "11.1987", "unknown day");
		assert.strictEqual(c.fmtNfdmDate("19870000"), "1987", "unknown day and month");
		assert.strictEqual(c.fmtNfdmDate("00000000"), this.text("birthDateUnknown"));
		assert.strictEqual(c.fmtNfdmAge("19870000"), "", "no age for incomplete dates");
		assert.strictEqual(c.fmtNfdmGender("D"), "divers");
		assert.strictEqual(c.fmtAddress("Weg", "", "", "12345", "Ort", ""), "Weg, 12345 Ort");
		assert.strictEqual(c.fmtDateTime("2026-01-02", ""), "02.01.2026");
	});

	QUnit.module("Create", hooks);

	QUnit.test("template filled from the context in NFDM formats", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			const oModel = this.oView.getModel("mio");
			const sPatient = "/DPE:Persoenliche_Erklaerungen/DPE:DPE_Versicherter/NFDM:Versicherter/";
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), true);
			assert.strictEqual(oModel.getProperty(sPatient + "NFDM:Versicherten_ID"), "X110485291");
			assert.strictEqual(oModel.getProperty(sPatient + "NFDM:Geburtsdatum"), "19871123", "birthDate → YYYYMMDD");
			assert.strictEqual(oModel.getProperty(sPatient + "NFDM:Geschlecht"), "W", "female → W");
			assert.strictEqual(oModel.getProperty(sPatient + "NFDM:Nachname"), "Musterfrau-Test");
			const sConsent = "/DPE:Persoenliche_Erklaerungen/DPE:DPE_Versicherter_Einwilligung/";
			assert.strictEqual(oModel.getProperty(sConsent + "DPE:DPE_VE_Arzt_Vorname"), "Hans", "physician of the eHBA");
			assert.strictEqual(oModel.getProperty(sConsent + "DPE:DPE_VE_Arzt_Nachname"), "Topp-Glücklich");
			assert.strictEqual(oModel.getProperty(CONSENT_ADDRESS + "/NFDM:Strasse"), "Musterstr.", "address line split");
			assert.strictEqual(oModel.getProperty(CONSENT_ADDRESS + "/NFDM:Hausnummer"), "1");
			assert.strictEqual(oModel.getProperty(CONSENT_ADDRESS + "/NFDM:Ort"), "Darmstadt");
			assert.strictEqual(oModel.getProperty(CONSENT_ADDRESS + "/NFDM:Anschriftenzusatz"), "Praxis QUnit", "practice of the SMC-B");
			assert.strictEqual(this.oController.fmtDeclarationCount(), "0", "declarations are chosen by the user");
			const mSections = sections(this.oView);
			assert.strictEqual(mSections[this.text("sectionOrganDonation")], true, "all sections in the create mode");
			assert.ok(control(this.oView, "value", "NFDM:Vorname"), "patient editable");
			assert.ok(control(this.oView, "value", "DPE:DPE_VE_Arzt_Nachname"), "physician editable");
			assert.notOk(control(this.oView, "value", "DPE:DPE_GO_Beschreibung"), "fields of a declaration only when switched on");
		});
	});

	QUnit.test("switching declarations on and off keeps the schema order", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate)
			.then(() => toggle(this.oView, "DPE_Patientenverfuegung", true))
			.then(() => toggle(this.oView, "DPE_Gewebe_Organspendeerklaerung", true))
			.then(() => {
				const oParent = first(this.oController.getDocument(), DPE, "Persoenliche_Erklaerungen");
				assert.deepEqual(Array.prototype.map.call(oParent.children, (e) => e.localName),
					["DPE_Versicherter", "DPE_Versicherter_Einwilligung", "DPE_Gewebe_Organspendeerklaerung", "DPE_Patientenverfuegung"]);
				assert.strictEqual(first(oParent, DPE, "DPE_Patientenverfuegung").getAttribute("DPE_PV_letzte_Aktualisierung"),
					FhirXml.dateTime().substring(0, 10), "today");
				assert.ok(control(this.oView, "value", "DPE:DPE_GO_Beschreibung"), "description field shown");
				return toggle(this.oView, "DPE_Gewebe_Organspendeerklaerung", false);
			}).then(() => {
				assert.strictEqual(this.oController.getDocument().getElementsByTagNameNS(DPE, "DPE_Gewebe_Organspendeerklaerung").length, 0, "removed");
				assert.strictEqual(this.oController.fmtDeclarationCount(), "1");
			});
	});

	QUnit.test("without a declaration nothing is uploaded", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate).then(() => {
			control(this.oView, "value", "NFDM:Postleitzahl", CONSENT_ADDRESS).setValue("64283");
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce);
			assert.strictEqual(this.oMessageBox.firstCall.args[0], this.text("errNoDeclaration"));
		});
	});

	QUnit.test("required fields and the consent address stop the upload", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(nextUIUpdate)
			.then(() => toggle(this.oView, "DPE_Patientenverfuegung", true))
			.then(() => {
				this.oController.onMioSave();
				assert.notOk(oSubmitted.xml, "nothing uploaded");
				assert.strictEqual(this.oMessageBox.firstCall.args[0], this.text("errAddress"), "consent address without postal code");
				assert.strictEqual(control(this.oView, "value", "NFDM:Postleitzahl", CONSENT_ADDRESS).getValueState(), "Error");
				assert.strictEqual(control(this.oView, "value", "NFDM:Ort", CONSENT_ADDRESS).getValueState(), "None");
				control(this.oView, "value", "NFDM:Postleitzahl", CONSENT_ADDRESS).setValue("64283");
				this.oController.onMioSave();
				assert.notOk(oSubmitted.xml, "still nothing uploaded");
				assert.strictEqual(control(this.oView, "value", "DPE:DPE_PV_Beschreibung").getValueState(), "Error", "empty description marked");
				assert.strictEqual(control(this.oView, "value", "NFDM:Vorname").getValueState(), "None", "prefilled patient name ok");
			});
	});

	QUnit.test("an optional storage location is all or nothing", function (assert) {
		const oSubmitted = {};
		const sLocation = "/DPE:Persoenliche_Erklaerungen/DPE:DPE_Patientenverfuegung/DPE:DPE_PV_Ablageort/NFDM:Adresse";
		return fillCreate(this, oSubmitted).then(() => {
			control(this.oView, "value", "NFDM:Ort", sLocation).setValue("Darmstadt");
			this.oController.onMioSave();
			assert.notOk(oSubmitted.xml, "nothing uploaded");
			assert.strictEqual(this.oMessageBox.firstCall.args[0], this.text("errAddress"));
			assert.strictEqual(control(this.oView, "value", "NFDM:Strasse", sLocation).getValueState(), "Error");
		});
	});

	QUnit.test("upload: schema-conform DPE with edited data, Zusatzdaten stored per SMC-B", function (assert) {
		const oSubmitted = {};
		window.localStorage.setItem("medunited.mio.Organization." + ORGANIZATION_ID, JSON.stringify({ "telecom/value/@value": "06151 1111111" }));
		return fillCreate(this, oSubmitted).then(() => {
			control(this.oView, "value", "NFDM:Nachname").setValue("Musterfrau-Geändert");
			this.oController.onMioSave();
			return wait(100);
		}).then(() => {
			assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
			assert.ok(oSubmitted.xml, "submitted");
			const oDoc = FhirXml.parse(oSubmitted.xml);
			assert.strictEqual(oDoc.documentElement.namespaceURI, DPE);
			assert.strictEqual(first(oDoc, NFDM, "Nachname").textContent, "Musterfrau-Geändert");
			const oDeclarations = first(oDoc, DPE, "Persoenliche_Erklaerungen");
			assert.deepEqual(Array.prototype.map.call(oDeclarations.children, (e) => e.localName),
				["DPE_Versicherter", "DPE_Versicherter_Einwilligung", "DPE_Vorsorgevollmacht", "DPE_Patientenverfuegung"], "schema order");
			assert.ok(/^\d{2}:\d{2}:\d{2}$/.test(oDeclarations.getAttribute("DPE_letzte_Aktualisierung_time")), "time of the write access");
			assert.strictEqual(oDoc.getElementsByTagNameNS(DPE, "DPE_PV_Ablageort").length, 0, "empty storage location removed");
			assert.strictEqual(oDoc.getElementsByTagNameNS(DPE, "DPE_VV_E-Mail").length, 0, "empty optional element removed");
			assert.strictEqual(oDoc.getElementsByTagNameNS(NFDM, "Titel").length, 0, "empty title removed");
			assert.strictEqual(first(oDoc, DPE, "DPE_VV_Name_Bevollmaechtigter").textContent, "Mustermann-Test");
			assert.notOk(/<([\w:-]+)[^>]*>\s*<\/\1>/.test(oSubmitted.xml), "no empty elements");
			assert.strictEqual(this.oView.getModel("view").getProperty("/editMode"), false, "shows the uploaded document");
			assert.strictEqual(this.oController.fmtDeclarationCount(), "2");
			const mOrganization = JSON.parse(window.localStorage.getItem("medunited.mio.Organization." + ORGANIZATION_ID));
			assert.strictEqual(mOrganization["address/postalCode/@value"], "64283", "postal code stored for the SMC-B");
			assert.strictEqual(mOrganization["address/line/@value"], "Musterstr. 1");
			assert.strictEqual(mOrganization["telecom/value/@value"], "06151 1111111", "values of other libraries are kept");
			assert.notOk(Object.keys(window.localStorage).some((k) => k.indexOf("medunited.mio.Patient") === 0), "no patient data stored");
		});
	});

	QUnit.test("stored Zusatzdaten fill empty fields, card data wins", function (assert) {
		window.localStorage.setItem("medunited.mio.Organization." + ORGANIZATION_ID, JSON.stringify({
			"address/postalCode/@value": "64283",
			"address/city/@value": "Gespeichert",
			"address/line/@value": "Gespeicherter Weg 5"
		}));
		return this.oController.startCreate(context({})).then(() => {
			const oModel = this.oView.getModel("mio");
			assert.strictEqual(oModel.getProperty(CONSENT_ADDRESS + "/NFDM:Postleitzahl"), "64283");
			assert.strictEqual(oModel.getProperty(CONSENT_ADDRESS + "/NFDM:Ort"), "Darmstadt", "value from the card is kept");
			assert.strictEqual(oModel.getProperty(CONSENT_ADDRESS + "/NFDM:Strasse"), "Musterstr.", "street from the card is kept");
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
