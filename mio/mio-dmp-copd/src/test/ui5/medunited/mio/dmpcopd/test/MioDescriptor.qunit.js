sap.ui.define([
	"medunited/mio/dmpcopd/MioDescriptor",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dmpcopd/" + sName)).then(function (oResponse) {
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
		assert.strictEqual(MioDescriptor.id, "dmp-copd");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.dmpcopd");
		assert.deepEqual(MioDescriptor.igs, ["dmp_copd_V_4"]);
		assert.strictEqual(MioDescriptor.mimeType, "application/hl7-v3");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.dmpcopd.view.DmpCopdObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, true);
		assert.ok(MioDescriptor.examples.indexOf("examples/dmp-copd-created-by-ui.xml") >= 0, "output of the create mode is an example");
	});

	QUnit.test("matches every example", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				assert.ok(MioDescriptor.matches(FhirXml.parse(sXml)), MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("matches EE, EV and the pseudonymised record, not other documents", function (assert) {
		assert.ok(MioDescriptor.matches(levelone("EDMP_COPD_EE")));
		assert.ok(MioDescriptor.matches(levelone("EDMP_COPD_EV")));
		assert.ok(MioDescriptor.matches(levelone("EDMP_COPD_EV_A")), "a-Datensatz");
		assert.notOk(MioDescriptor.matches(levelone("EDMP_DIABETES2_EE")), "eDMP DM2");
		assert.notOk(MioDescriptor.matches(levelone("EDMP_ASTHMA_EE")), "eDMP Asthma");
		assert.notOk(MioDescriptor.matches(levelone("EDMP_KHK_EV")), "eDMP KHK");
		assert.notOk(MioDescriptor.matches(levelone("EDMP_COPD_EE", "urn:hl7-org:v3")), "other namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA R2 (eArztbrief)");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"/>")), "FHIR");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});
});
