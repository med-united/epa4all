sap.ui.define([
	"medunited/mio/dpe/MioDescriptor",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dpe/" + sName)).then(function (oResponse) {
			if (!oResponse.ok) {
				throw new Error(sName + ": " + oResponse.status);
			}
			return oResponse.text();
		});
	}

	QUnit.module("MioDescriptor");

	QUnit.test("contract for MioRegistry", function (assert) {
		assert.strictEqual(MioDescriptor.id, "dpe");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.dpe");
		assert.deepEqual(MioDescriptor.igs, ["dpe"]);
		assert.strictEqual(MioDescriptor.mimeType, "application/xml");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.dpe.view.DpeObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, true);
		assert.ok(MioDescriptor.examples.indexOf("examples/dpe-created-by-ui.xml") >= 0, "output of the create mode is an example");
	});

	QUnit.test("matches every example", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				assert.ok(MioDescriptor.matches(FhirXml.parse(sXml)), MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("does not match other documents", function (assert) {
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<NFD_Document xmlns=\"http://ws.gematik.de/fa/nfds/NFD_Document/v1.4\"/>")), "NFD");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<DPE_Document DPE_Version=\"1.1.0\"/>")), "no namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<DPE_Document xmlns=\"urn:other\"/>")), "other namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"/>")), "FHIR");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});

	QUnit.test("matches DPE_Document 1.0", function (assert) {
		assert.ok(MioDescriptor.matches(FhirXml.parse("<DPE_Document xmlns=\"http://ws.gematik.de/fa/nfds/DPE_Document/v1.0\"/>")));
	});
});
