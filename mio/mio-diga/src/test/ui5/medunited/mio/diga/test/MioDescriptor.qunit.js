sap.ui.define([
	"medunited/mio/diga/MioDescriptor",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/diga/" + sName)).then(function (oResponse) {
			if (!oResponse.ok) {
				throw new Error(sName + ": " + oResponse.status);
			}
			return oResponse.text();
		});
	}

	QUnit.module("MioDescriptor");

	QUnit.test("contract for MioRegistry", function (assert) {
		assert.strictEqual(MioDescriptor.id, "diga");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.diga");
		assert.deepEqual(MioDescriptor.igs, ["diga_V_1_1"]);
		assert.strictEqual(MioDescriptor.mimeType, "application/fhir+xml");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.diga.view.DigaObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, false);
		assert.ok(MioDescriptor.examples.indexOf("examples/diga-created-by-ui.xml") >= 0, "example of the create mode listed");
	});

	QUnit.test("matches every example", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				assert.ok(MioDescriptor.matches(FhirXml.parse(sXml)), MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("does not match other documents", function (assert) {
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"><meta>" +
			"<profile value=\"https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_Vaccination_Bundle_Entry|1.1.0\"/></meta></Bundle>")), "other MIO");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"><meta>" +
			"<profile value=\"https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_DIGA_Bundle_Other\"/></meta></Bundle>")), "other profile with the same prefix");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle><meta><profile value=\"" +
			"https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_DIGA_Bundle|1.1.0\"/></meta></Bundle>")), "no FHIR namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});
});
