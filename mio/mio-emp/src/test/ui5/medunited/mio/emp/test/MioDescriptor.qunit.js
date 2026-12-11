sap.ui.define([
	"medunited/mio/emp/MioDescriptor",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/emp/" + sName)).then(function (oResponse) {
			if (!oResponse.ok) {
				throw new Error(sName + ": " + oResponse.status);
			}
			return oResponse.text();
		});
	}

	QUnit.module("MioDescriptor");

	QUnit.test("contract for MioRegistry", function (assert) {
		assert.strictEqual(MioDescriptor.id, "emp");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.emp");
		assert.deepEqual(MioDescriptor.igs, ["emp"]);
		assert.strictEqual(MioDescriptor.mimeType, "application/xml");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.emp.view.EmpObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, false, "display only (IG emp is client read-only)");
		assert.ok(MioDescriptor.examples.length >= 2);
	});

	QUnit.test("matches every example", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				assert.ok(MioDescriptor.matches(FhirXml.parse(sXml)), MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("matches prefixed documents and other versions of the information model", function (assert) {
		assert.ok(MioDescriptor.matches(FhirXml.parse("<AMTS:MP xmlns:AMTS=\"http://ws.gematik.de/fa/amtss/AMTS_Document/v1.6\"/>")), "prefix");
		assert.ok(MioDescriptor.matches(FhirXml.parse("<MP xmlns=\"http://ws.gematik.de/fa/amtss/AMTS_Document/v1.5\"/>")), "v1.5");
	});

	QUnit.test("does not match other documents", function (assert) {
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<MP v=\"027\" U=\"F5FDC0E5E10E44EFBAC1D4A2B540A957\" l=\"de-DE\"/>")), "BMP barcode without namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<AMTS:Einwilligung xmlns:AMTS=\"http://ws.gematik.de/fa/amtss/AMTS_Einwilligung_Document/v1.0\"/>")), "eMP consent");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<NFD_Document xmlns=\"http://ws.gematik.de/fa/nfds/NFD_Document/v1.4\"/>")), "NFD");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"/>")), "FHIR");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});
});
