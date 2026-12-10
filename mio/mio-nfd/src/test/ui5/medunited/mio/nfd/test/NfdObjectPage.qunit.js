sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"medunited/mio/nfd/library"
], function (XMLView, nextUIUpdate) {
	"use strict";

	const VIEW = "medunited.mio.nfd.view.NfdObjectPage";
	const SIGNATURE = "<ds:Signature xmlns:ds=\"http://www.w3.org/2000/09/xmldsig#\"><ds:SignedInfo/><ds:SignatureValue>AA==</ds:SignatureValue>" +
		"<ds:Object><xades:QualifyingProperties xmlns:xades=\"http://uri.etsi.org/01903/v1.3.2#\"><xades:SignedProperties>" +
		"<xades:SignedSignatureProperties><xades:SigningTime>2026-12-01T09:05:00Z</xades:SigningTime></xades:SignedSignatureProperties>" +
		"</xades:SignedProperties></xades:QualifyingProperties></ds:Object></ds:Signature>";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/nfd/examples/" + sName)).then((r) => r.text());
	}

	/** rendered controls with a text property equal to the value */
	function rendered(oView, sText) {
		return oView.findAggregatedObjects(true, function (c) {
			return !!c.getDomRef() && ((c.getText && c.getText() === sText) || (c.getTitle && c.getTitle() === sText));
		});
	}

	/** rendered rows of the table with the id */
	function rows(oView, sId) {
		return oView.byId(sId).getItems().filter((i) => !!i.getDomRef());
	}

	function sectionVisible(oView, sTitleKey) {
		const sTitle = oView.getModel("mioI18n").getResourceBundle().getText(sTitleKey);
		const oSection = oView.byId("nfdObjectPage").getSections().find((s) => s.getTitle() === sTitle);
		return !!oSection && oSection.getVisible();
	}

	function subSectionVisible(oView, sTitleKey) {
		const sTitle = oView.getModel("mioI18n").getResourceBundle().getText(sTitleKey);
		const oSub = oView.findAggregatedObjects(true, (c) => c.isA("sap.uxap.ObjectPageSubSection") && c.getTitle() === sTitle)[0];
		return !!oSub && oSub.getVisible();
	}

	const hooks = {
		beforeEach: function () {
			return XMLView.create({ viewName: VIEW }).then((oView) => {
				this.oView = oView;
				this.oController = oView.getController();
				oView.placeAt("content");
				return nextUIUpdate();
			});
		},
		afterEach: function () {
			this.oView.destroy();
		}
	};

	function show(oTest, sXml) {
		oTest.oController.setDocument(sXml);
		return nextUIUpdate();
	}

	QUnit.module("Display", hooks);

	QUnit.test("full example: header facts", function (assert) {
		return example("nfd-full.xml").then((sXml) => show(this, sXml)).then(() => {
			const c = this.oController;
			assert.strictEqual(c.fmtDiagnosisCount(), "3");
			assert.strictEqual(c.fmtMedicationCount(), "3");
			assert.strictEqual(c.fmtAllergyCount(), "2");
			assert.strictEqual(c.fmtSignatureText(), "nicht signiert");
			assert.strictEqual(c.fmtSignatureState(), "Warning");
			assert.ok(rendered(this.oView, "20.11.2026 10:15").length > 0, "last update");
			assert.ok(rendered(this.oView, "Dr. Erika Musterfrau-Test · 23.11.1987 · X110485291").length > 0, "header title");
			assert.ok(rendered(this.oView, c.fmtAge("1987-11-23")).length > 0, "age");
		});
	});

	QUnit.test("full example: every section filled", function (assert) {
		return example("nfd-full.xml").then((sXml) => show(this, sXml)).then(() => {
			const v = this.oView;
			["sectionDiagnoses", "sectionMedication", "sectionAllergies", "sectionNotes", "sectionAdditional",
				"sectionPatient", "sectionContacts", "sectionConsent"].forEach((s) => assert.ok(sectionVisible(v, s), s));
			["subPregnancy", "subImplants", "subCommunicationDisorders", "subRunawayRisk", "subOtherNotes", "subTreating", "subContact"]
				.forEach((s) => assert.ok(subSectionVisible(v, s), s));
			assert.strictEqual(rows(v, "diagnosesTable").length, 3, "three diagnoses");
			assert.strictEqual(rows(v, "medicationTable").length, 3, "three medication entries");
			assert.strictEqual(rows(v, "allergiesTable").length, 2, "two allergies");
			assert.strictEqual(rows(v, "implantsTable").length, 1, "one implant");
			assert.strictEqual(v.byId("treatingList").getItems().length, 2, "two treating physicians/institutions");
		});
	});

	QUnit.test("full example: values of the tables and forms", function (assert) {
		return example("nfd-full.xml").then((sXml) => show(this, sXml)).then(() => {
			const v = this.oView;
			[
				"Ventrikuläre Tachykardie", "I47.2 (ICD-10-GM 2026)", "gesichert", "Verdacht", "beidseitig", "01.11.2010", "10.2019",
				"Herzzentrum Musterstadt, Kardiologie, Musterstadt", "Dr. Nora Neuron, Neurologie, Musterstadt",
				"L-THYROX HEXAL 112 Tabletten", "PZN 4677685", "TAB", "Film", "Levothyroxin 0,112 mg", "Valsartan 160 mg",
				"Insulin glargin 100IE/1ml", "1-1-0-0 Stück", "1-0-1-0", "nach BZ-Schema IE",
				"Latex", "Nüsse", "Implantierbarer Defibrillator (ICD)", "02.11.2019", "14.04.2027", "ja",
				"Blutgruppe AB Rh negativ; Organspendeausweis vorhanden", "weiblich",
				"Tel. 0170 7654321 · E-Mail erika.musterfrau@example.org", "Hans Topp-Glücklich (Hausarzt)", "Ärztin / Arzt",
				"Einrichtung", "Musterstr. 1, 2. OG, 64283 Darmstadt", "Max Musterfrau-Test", "Ehemann", "Hans Topp-Glücklich"
			].forEach((s) => assert.ok(rendered(v, s).length > 0, s));
		});
	});

	QUnit.test("minimal example hides empty sections, other prefixes, Rezeptur", function (assert) {
		return example("nfd-minimal.xml").then((sXml) => show(this, sXml)).then(() => {
			const v = this.oView;
			const c = this.oController;
			assert.strictEqual(c.fmtDiagnosisCount(), "1");
			assert.strictEqual(c.fmtMedicationCount(), "1");
			assert.strictEqual(c.fmtAllergyCount(), "0");
			["sectionAllergies", "sectionNotes", "sectionAdditional"].forEach((s) => assert.notOk(sectionVisible(v, s), s + " hidden"));
			["sectionDiagnoses", "sectionMedication", "sectionPatient", "sectionContacts", "sectionConsent"]
				.forEach((s) => assert.ok(sectionVisible(v, s), s));
			assert.ok(subSectionVisible(v, "subTreating"), "treating institution");
			assert.notOk(subSectionVisible(v, "subContact"), "no notification contact");
			assert.ok(rendered(v, "Erika Musterfrau-Test · 23.11.1987 · X110485291").length > 0, "NFDM prefix instead of default namespace");
			assert.ok(rendered(v, "Salbutamol-Dosieraerosol bei Atemnot 1-2 Hübe, max. 8 Hübe täglich").length > 0, "Rezeptur");
			assert.ok(rendered(v, "Vorwiegend allergisches Asthma bronchiale").length > 0);
			const oLayout = v.byId("nfdObjectPage");
			assert.strictEqual(oLayout.getSections().find((s) => s.getId() === oLayout.getSelectedSection()).getTitle(), "Diagnosen", "starts at the first visible section");
		});
	});

	QUnit.test("signed NFD shows the QES and its signing time", function (assert) {
		return example("nfd-minimal.xml").then((sXml) => show(this, sXml.replace("<SignatureArzt/>", "<SignatureArzt>" + SIGNATURE + "</SignatureArzt>")))
			.then(() => {
				assert.strictEqual(this.oController.fmtSignatureText(), "QES-signiert");
				assert.strictEqual(this.oController.fmtSignatureState(), "Success");
				assert.strictEqual(this.oController.fmtSigningTime(), "01.12.2026 09:05");
				assert.ok(rendered(this.oView, "QES-signiert").length > 0);
			});
	});

	QUnit.test("other NFD version: namespaces of the model follow the document", function (assert) {
		return example("nfd-minimal.xml").then((sXml) => show(this, sXml
			.replace("NFD_Document/v1.4", "NFD_Document/v1.3").replace("NFDM_Common/v1.1", "NFDM_Common/v1.0"))).then(() => {
			assert.notOk(this.oView.getModel("view").getProperty("/error"));
			assert.ok(rendered(this.oView, "Erika Musterfrau-Test · 23.11.1987 · X110485291").length > 0, "patient of an NFD 1.3");
			assert.strictEqual(rows(this.oView, "diagnosesTable").length, 1);
		});
	});

	QUnit.test("unreadable document shows the error and keeps the source", function (assert) {
		return show(this, "<NFD_Document").then(() => {
			const oViewModel = this.oView.getModel("view");
			assert.ok(oViewModel.getProperty("/error"), "error message");
			assert.strictEqual(oViewModel.getProperty("/source"), "<NFD_Document");
			assert.notOk(sectionVisible(this.oView, "sectionPatient"));
			assert.notOk(sectionVisible(this.oView, "sectionDiagnoses"));
		});
	});

	QUnit.module("Formatters", hooks);

	QUnit.test("dates, codes, dosage", function (assert) {
		const c = this.oController;
		assert.strictEqual(c.fmtNfdDate("19871123"), "23.11.1987");
		assert.strictEqual(c.fmtNfdDate("201910"), "10.2019");
		assert.strictEqual(c.fmtNfdDate("2021"), "2021");
		assert.strictEqual(c.fmtNfdDate("2027-04-14"), "14.04.2027");
		assert.strictEqual(c.fmtNfdDate("seit Kindheit"), "seit Kindheit", "free text as is");
		assert.strictEqual(c.fmtNfdDate(""), "");
		assert.strictEqual(c.fmtNfdGender("D"), "divers");
		assert.strictEqual(c.fmtNfdGender("X"), "unbestimmt");
		assert.strictEqual(c.fmtCertainty("Z"), "Zustand nach");
		assert.strictEqual(c.fmtCertainty("A"), "Ausschluss");
		assert.strictEqual(c.fmtSide("L"), "links");
		assert.strictEqual(c.fmtSide(""), "");
		assert.strictEqual(c.fmtDosage("1", "", "1/2", "", "", "", ""), "1-0-1/2-0");
		assert.strictEqual(c.fmtDosage("", "", "", "", "bei Bedarf", "1", ""), "bei Bedarf Einheit 1");
		assert.strictEqual(c.fmtDosage("", "", "", "", "", "", "Stück"), "", "no unit without dosage");
		assert.strictEqual(c.fmtMedicationName("", "", "Ibuprofen"), "Ibuprofen", "active ingredient without name");
		assert.strictEqual(c.fmtCodeSystem("", "ICD-10-GM", "2026"), "");
		assert.strictEqual(c.fmtCommunication("1", "", "a@b.example"), "Tel. 1 · E-Mail a@b.example");
		assert.strictEqual(c.fmtYesNo("0"), "nein");
	});
});
