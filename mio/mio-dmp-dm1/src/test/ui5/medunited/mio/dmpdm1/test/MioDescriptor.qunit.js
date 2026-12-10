sap.ui.define([
	"medunited/mio/dmpdm1/MioDescriptor",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dmpdm1/" + sName)).then(function (oResponse) {
			if (!oResponse.ok) {
				throw new Error(sName + ": " + oResponse.status);
			}
			return oResponse.text();
		});
	}

	function levelone(sType, sNamespace) {
		return FhirXml.parse("<levelone xmlns=\"" + (sNamespace || "urn::hl7-org/cda") + "\"><clinical_document_header>" +
			"<document_type_cd V=\"" + sType + "\"/></clinical_document_header></levelone>");
	}

	QUnit.module("MioDescriptor");

	QUnit.test("contract for MioRegistry", function (assert) {
		assert.strictEqual(MioDescriptor.id, "dmp-dm1");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.dmpdm1");
		assert.deepEqual(MioDescriptor.igs, ["dmp_dm1_V_5"]);
		assert.strictEqual(MioDescriptor.mimeType, "application/hl7-v3");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.dmpdm1.view.DmpDm1ObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, true);
		assert.ok(MioDescriptor.examples.indexOf("examples/dmp-dm1-created-by-ui.xml") >= 0, "output of the create mode is an example");
	});

	QUnit.test("matches every example", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				assert.ok(MioDescriptor.matches(FhirXml.parse(sXml)), MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("matches EE, EV and the pseudonymised record, not other documents", function (assert) {
		assert.ok(MioDescriptor.matches(levelone("EDMP_DIABETES1_EE")));
		assert.ok(MioDescriptor.matches(levelone("EDMP_DIABETES1_EV")));
		assert.ok(MioDescriptor.matches(levelone("EDMP_DIABETES1_EE_A")), "a-Datensatz");
		assert.notOk(MioDescriptor.matches(levelone("EDMP_DIABETES2_EE")), "eDMP DM2");
		assert.notOk(MioDescriptor.matches(levelone("EDMP_KHK_EV")), "eDMP KHK");
		assert.notOk(MioDescriptor.matches(levelone("EDMP_DIABETES1_EE", "urn:hl7-org:v3")), "other namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA R2 (eArztbrief)");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"/>")), "FHIR");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});
});
