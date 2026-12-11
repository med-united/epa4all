sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"sap/m/Input",
	"sap/m/ComboBox",
	"sap/ui/core/Item"
], function (MioObjectPageController, Input, ComboBox, Item) {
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

	QUnit.module("MioObjectPageController required fields");

	QUnit.test("_markRequired ignores controls without a value, e.g. the ValueStateHeader of an opened ComboBox", function (assert) {
		const aStates = [];
		function control(sType, vValue) {
			return {
				getDomRef: () => ({}),
				isA: (vTypes) => [].concat(vTypes).indexOf(sType) >= 0 || (sType === "sap.m.Input" && [].concat(vTypes).indexOf("sap.m.InputBase") >= 0),
				getValue: () => vValue,
				data: () => true, // clearErrorOnInput already attached
				setValueState: (sState) => aStates.push(sType + ":" + sState)
			};
		}
		const oHeader = { getDomRef: () => ({}), isA: () => false, setValueState: () => assert.ok(false, "header must be skipped") };
		const oThis = {
			getView: () => ({ getControlsByFieldGroupId: () => [control("sap.m.Input", ""), oHeader, control("sap.m.Input", "x")] })
		};
		assert.strictEqual(oController._markRequired.call(oThis), true, "the empty input is reported");
		assert.deepEqual(aStates, ["sap.m.Input:Error", "sap.m.Input:None"]);
	});

	QUnit.test("clearErrorOnInput removes the Error state as soon as the field is filled", function (assert) {
		const oInput = new Input({ valueState: "Error" });
		MioObjectPageController.clearErrorOnInput(oInput);
		MioObjectPageController.clearErrorOnInput(oInput); // attached only once
		oInput.fireLiveChange({ value: "" });
		assert.strictEqual(oInput.getValueState(), "Error", "still empty");
		oInput.setValue("Musterstadt");
		oInput.fireLiveChange({ value: "Musterstadt" });
		assert.strictEqual(oInput.getValueState(), "None");

		const oCombo = new ComboBox({ valueState: "Error", items: [new Item({ key: "a", text: "A" })] });
		MioObjectPageController.clearErrorOnInput(oCombo);
		oCombo.setSelectedKey("a");
		oCombo.fireSelectionChange({ selectedItem: oCombo.getSelectedItem() });
		assert.strictEqual(oCombo.getValueState(), "None");
		oInput.destroy();
		oCombo.destroy();
	});
});
