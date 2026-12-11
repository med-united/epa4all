sap.ui.define([
	"medunited/mio/common/cda/CdaObjectPageController"
], function (CdaObjectPageController) {
	"use strict";

	const oController = CdaObjectPageController.prototype;
	/** controller methods with texts as "key(args)" instead of a view */
	const oFake = Object.assign(Object.create(oController), {
		_cdaText: (sKey) => sKey,
		_commonText: (sKey) => sKey
	});

	QUnit.module("CdaObjectPageController");

	QUnit.test("formatters", function (assert) {
		assert.strictEqual(oController.fmtCdaValue("12.3", "%"), "12,3 %");
		assert.strictEqual(oController.fmtCdaValue("2", "Anzahl"), "2");
		assert.strictEqual(oController.fmtCdaTelecom("tel:(0221)4449-0"), "(0221)4449-0");
		assert.strictEqual(oController.fmtCdaTelecom(undefined), "");
		assert.strictEqual(oFake.fmtCdaKind("EDMP_DIABETES2_EE"), "kindEE");
		assert.strictEqual(oFake.fmtCdaKind("EDMP_DIABETES2_EV_A"), "kindEV");
		assert.strictEqual(oFake.fmtCdaKind(""), "");
		assert.strictEqual(oFake.fmtCdaGender("F"), "gender_female");
		assert.strictEqual(oFake.fmtCdaGender("UN"), "gender_other");
		assert.strictEqual(oFake.fmtCdaInsuredType("3"), "insuredType_3");
		assert.strictEqual(oFake.fmtCdaInsuredType(""), "");
	});

	QUnit.test("document kind of a field", function (assert) {
		assert.ok(oController.isApplicable({ documentKinds: ["EV"] }, "EDMP_DIABETES2_EV"));
		assert.notOk(oController.isApplicable({ documentKinds: ["EV"] }, "EDMP_DIABETES2_EE"));
		assert.ok(oController.isApplicable({}, "EDMP_DIABETES2_EE"), "fields without kinds belong to both");
		assert.ok(oController.isApplicable({ documentKinds: ["EE"] }, ""), "no document type yet");
		assert.ok(oController.isApplicable(undefined, "EDMP_DIABETES2_EE"));
	});

	QUnit.test("range placeholder and Zusatzdaten of the eDMP provider", function (assert) {
		assert.strictEqual(oController._cdaRange({ unit: "m", decimals: 2, min: 0, max: 2.5 }), "0,00–2,50");
		assert.strictEqual(oController._cdaRange({ unit: "kg", decimals: 0, min: 0, max: 500 }), "0–500");
		assert.strictEqual(oController._cdaRange(undefined), "");
		const mAdditional = oController.getAdditionalData();
		assert.deepEqual(mAdditional.Practitioner, ["id/1/@EX"], "LANR per eHBA");
		assert.ok(mAdditional.Organization.indexOf("id/0/@EX") >= 0 && mAdditional.Organization.indexOf("telecom/@V") >= 0, "BSNR, phone per SMC-B");
		assert.strictEqual(oController.getAdditionalDataBase("Organization"), "/clinical_document_header/provider/person");
		assert.throws(() => oController.getTerminologyUrl(), /not implemented/);
	});
});
