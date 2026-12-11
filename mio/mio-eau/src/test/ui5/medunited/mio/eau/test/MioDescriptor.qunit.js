sap.ui.define([
	"medunited/mio/eau/MioDescriptor",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/eau/" + sName)).then(function (oResponse) {
			if (!oResponse.ok) {
				throw new Error(sName + ": " + oResponse.status);
			}
			return oResponse.text();
		});
	}

	function bundle(sProfile) {
		return FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"><meta><profile value=\"" + sProfile + "\"/></meta></Bundle>");
	}

	QUnit.module("MioDescriptor");

	QUnit.test("contract for MioRegistry", function (assert) {
		assert.strictEqual(MioDescriptor.id, "eau");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.eau");
		assert.deepEqual(MioDescriptor.igs, ["eau_V_1_2", "eau_V_1_1-1", "eau_V_1_1", "eau"], "newest IG first");
		assert.strictEqual(MioDescriptor.mimeType, "application/fhir+xml");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.eau.view.EauObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, true);
		assert.ok(MioDescriptor.createTitle);
		assert.deepEqual(MioDescriptor.signature, { required: true, mimeType: "application/pkcs7-mime", igs: ["eau_V_1_2", "eau_V_1_1-1"] });
		assert.ok(MioDescriptor.examples.indexOf("examples/eau-created-by-ui.xml") >= 0, "created example listed");
	});

	QUnit.test("matches every example", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				assert.ok(MioDescriptor.matches(FhirXml.parse(sXml)), MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("matches all eAU versions, not the Storno and not other documents", function (assert) {
		["|1.0.2", "|1.1.0", "|1.2", ""].forEach(function (sVersion) {
			assert.ok(MioDescriptor.matches(bundle("https://fhir.kbv.de/StructureDefinition/KBV_PR_EAU_Bundle" + sVersion)), "version " + sVersion);
		});
		assert.notOk(MioDescriptor.matches(bundle("https://fhir.kbv.de/StructureDefinition/KBV_PR_EAU_Storno_Bundle|1.2")), "Storno");
		assert.notOk(MioDescriptor.matches(bundle("https://fhir.kbv.de/StructureDefinition/KBV_PR_EAU_BundleX|1.2")), "other profile with the same prefix");
		assert.notOk(MioDescriptor.matches(bundle("https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_Vaccination_Bundle_Entry|1.1.0")), "other MIO");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle><meta><profile value=\"" +
			"https://fhir.kbv.de/StructureDefinition/KBV_PR_EAU_Bundle|1.2\"/></meta></Bundle>")), "no FHIR namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});
});
