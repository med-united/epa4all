sap.ui.define([
	"medunited/mio/nfd/MioDescriptor",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/nfd/" + sName)).then(function (oResponse) {
			if (!oResponse.ok) {
				throw new Error(sName + ": " + oResponse.status);
			}
			return oResponse.text();
		});
	}

	QUnit.module("MioDescriptor");

	QUnit.test("contract for MioRegistry", function (assert) {
		assert.strictEqual(MioDescriptor.id, "nfd");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.nfd");
		assert.deepEqual(MioDescriptor.igs, ["nfd"]);
		assert.strictEqual(MioDescriptor.mimeType, "application/xml");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.nfd.view.NfdObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, false, "display only: an NFD needs the QES of the physician");
		assert.ok(MioDescriptor.examples.length >= 2);
	});

	QUnit.test("matches every example", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				assert.ok(MioDescriptor.matches(FhirXml.parse(sXml)), MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("matches other NFD versions and any prefix", function (assert) {
		assert.ok(MioDescriptor.matches(FhirXml.parse("<x:NFD_Document xmlns:x=\"http://ws.gematik.de/fa/nfds/NFD_Document/v1.3\"/>")), "v1.3");
	});

	QUnit.test("does not match other documents", function (assert) {
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<DPE_Document xmlns=\"http://ws.gematik.de/fa/nfds/DPE_Document/v1.0\"/>")), "DPE");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<NFD_Document/>")), "no namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"/>")), "FHIR");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});
});
