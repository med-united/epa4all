/*
 * Collects the QUnit results of a test page and, if the page was opened with ?report=<url> (Ui5QUnitRunner in
 * mio-common's test-jar), POSTs them as JSON to that URL. Load it right after qunit-2.js.
 * Opened without the parameter the page behaves like any QUnit page in the browser.
 */
(function () {
	"use strict";

	const sReport = new URLSearchParams(window.location.search).get("report");
	const aTests = [];
	let oCurrent;
	let bSent = false;

	function send(oPayload) {
		if (sReport && !bSent) {
			bSent = true;
			fetch(sReport, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(oPayload) });
		}
	}

	function stringify(v) {
		try {
			return typeof v === "string" ? v : JSON.stringify(v);
		} catch (e) {
			return String(v);
		}
	}

	QUnit.config.autostart = false;
	QUnit.config.reorder = false;

	QUnit.testStart(function (oDetails) {
		oCurrent = { module: oDetails.module, name: oDetails.name, assertions: [] };
	});
	QUnit.log(function (oDetails) {
		if (!oDetails.result && oCurrent) {
			oCurrent.assertions.push({
				message: oDetails.message || "",
				expected: stringify(oDetails.expected),
				actual: stringify(oDetails.actual),
				source: oDetails.source || ""
			});
		}
	});
	QUnit.testDone(function (oDetails) {
		oCurrent.failed = oDetails.failed;
		oCurrent.passed = oDetails.passed;
		aTests.push(oCurrent);
		oCurrent = undefined;
	});
	QUnit.done(function (oDetails) {
		send({ total: oDetails.total, failed: oDetails.failed, tests: aTests });
	});

	// a module that does not load keeps QUnit from starting: report it instead of running into the timeout
	window.addEventListener("error", function (oEvent) {
		if (!QUnit.config.started) {
			send({ error: oEvent.message + " (" + (oEvent.filename || "") + ":" + (oEvent.lineno || "") + ")" });
		}
	});
	window.addEventListener("unhandledrejection", function (oEvent) {
		if (!QUnit.config.started) {
			send({ error: String(oEvent.reason && (oEvent.reason.stack || oEvent.reason.message) || oEvent.reason) });
		}
	});
	window.mioQUnitStart = function (aModules) {
		sap.ui.require(aModules, function () {
			QUnit.start();
		}, function (oError) {
			send({ error: "Cannot load tests: " + (oError && (oError.stack || oError.message)) });
		});
	};
}());
