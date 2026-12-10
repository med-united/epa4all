sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController"
], function (MioObjectPageController) {
	"use strict";

	const oController = MioObjectPageController.prototype;

	QUnit.module("MioObjectPageController formatters");

	QUnit.test("fmtDate keeps the precision of the FHIR date", function (assert) {
		assert.strictEqual(oController.fmtDate("2001"), "2001");
		assert.strictEqual(oController.fmtDate("2001-09"), "09.2001");
		assert.strictEqual(oController.fmtDate("2001-09-12"), "12.09.2001");
		assert.strictEqual(oController.fmtDate("2018-07-01T12:30:02Z"), "01.07.2018");
		assert.strictEqual(oController.fmtDate(""), "");
		assert.strictEqual(oController.fmtDate(undefined), "");
	});

	QUnit.test("fmtAge counts completed years", function (assert) {
		const oNow = new Date();
		const pad = (i) => ("0" + i).slice(-2);
		const sToday = (oNow.getFullYear() - 30) + "-" + pad(oNow.getMonth() + 1) + "-" + pad(oNow.getDate());
		const oTomorrow = new Date(oNow.getFullYear() - 30, oNow.getMonth(), oNow.getDate() + 1);
		const sTomorrow = oTomorrow.getFullYear() + "-" + pad(oTomorrow.getMonth() + 1) + "-" + pad(oTomorrow.getDate());
		assert.strictEqual(oController.fmtAge(sToday), "30", "birthday today");
		assert.strictEqual(oController.fmtAge(sTomorrow), "29", "birthday tomorrow");
		assert.strictEqual(oController.fmtAge("1987"), "", "no full date");
	});

	QUnit.test("fmtCodingKey", function (assert) {
		assert.strictEqual(oController.fmtCodingKey("https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_BAR2_WBO", "010"), "https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_BAR2_WBO|010");
		assert.strictEqual(oController.fmtCodingKey("http://x", ""), "");
	});
});
