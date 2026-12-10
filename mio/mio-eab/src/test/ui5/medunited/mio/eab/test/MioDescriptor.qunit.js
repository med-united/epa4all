sap.ui.define([
	"medunited/mio/eab/MioDescriptor",
	"medunited/mio/eab/cda/Cda",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, Cda, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/eab/" + sName)).then(function (oResponse) {
			if (!oResponse.ok) {
				throw new Error(sName + ": " + oResponse.status);
			}
			return oResponse.text();
		});
	}

	QUnit.module("MioDescriptor");

	QUnit.test("contract for MioRegistry", function (assert) {
		assert.strictEqual(MioDescriptor.id, "eab");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.eab");
		assert.deepEqual(MioDescriptor.igs, ["eab"]);
		assert.strictEqual(MioDescriptor.mimeType, "application/xml");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.eab.view.EabObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, false, "display only (SPEC.md, chapter 5)");
		assert.ok(MioDescriptor.examples.length >= 2);
	});

	QUnit.test("matches every example and the CDA inside", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				const oContainer = FhirXml.parse(sXml);
				assert.ok(MioDescriptor.matches(oContainer), MioDescriptor.examples[i]);
				assert.ok(MioDescriptor.matches(FhirXml.parse(Cda.unwrap(oContainer).cda)), "bare CDA of " + MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("does not match other documents", function (assert) {
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"/>")), "FHIR");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\">" +
			"<typeId root=\"2.16.840.1.113883.1.3\" extension=\"POCD_HD000040\"/>" +
			"<code code=\"34133-9\" codeSystem=\"9.9.9\"/></ClinicalDocument>")), "CDA without letter code");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<levelone xmlns=\"urn:hl7-org:v3\"/>")), "eDMP (CDA R1)");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument>" +
			"<typeId extension=\"POCD_HD000040\"/><code code=\"11488-4\" codeSystem=\"2.16.840.1.113883.6.1\"/></ClinicalDocument>")), "no HL7 namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<DischargeLetterContainer xmlns=\"urn:other\"/>")), "other container namespace");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});

	QUnit.test("matches a bare CDA with the Arztbrief templateId", function (assert) {
		assert.ok(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\">" +
			"<typeId root=\"2.16.840.1.113883.1.3\" extension=\"POCD_HD000040\"/>" +
			"<templateId extension=\"CDA-R2-AB100\" root=\"1.2.276.0.76.3.1.13.10\"/></ClinicalDocument>")));
	});
});
