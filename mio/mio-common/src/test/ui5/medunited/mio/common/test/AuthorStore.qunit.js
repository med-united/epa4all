sap.ui.define([
	"medunited/mio/common/AuthorStore"
], function (AuthorStore) {
	"use strict";

	const KEY = "medunited.mio.Practitioner.QUNIT-1";

	QUnit.module("AuthorStore", {
		afterEach: function () {
			window.localStorage.removeItem(KEY);
			window.localStorage.removeItem("medunited.mio.Practitioner.QUNIT-2");
		}
	});

	QUnit.test("saves and loads per type and Telematik-ID", function (assert) {
		AuthorStore.save("Practitioner", "QUNIT-1", { "telecom/value/@value": "06151 1" });
		assert.deepEqual(JSON.parse(window.localStorage.getItem(KEY)), { "telecom/value/@value": "06151 1" }, "key medunited.mio.<Type>.<Telematik-ID>");
		assert.deepEqual(AuthorStore.load("Practitioner", "QUNIT-1"), { "telecom/value/@value": "06151 1" });
		assert.deepEqual(AuthorStore.load("Practitioner", "QUNIT-2"), {}, "other card: nothing stored");
	});

	QUnit.test("save merges with values other libraries stored for the same card", function (assert) {
		AuthorStore.save("Practitioner", "QUNIT-1", { "telecom/value/@value": "06151 1", "qualification/code": "010" });
		AuthorStore.save("Practitioner", "QUNIT-1", { "identifier/lanr": "123456628", "qualification/code": "020" });
		assert.deepEqual(AuthorStore.load("Practitioner", "QUNIT-1"), {
			"telecom/value/@value": "06151 1", "qualification/code": "020", "identifier/lanr": "123456628"
		}, "old keys kept, same keys overwritten");
	});

	QUnit.test("broken entries load as empty", function (assert) {
		window.localStorage.setItem(KEY, "{no json");
		assert.deepEqual(AuthorStore.load("Practitioner", "QUNIT-1"), {});
	});
});
