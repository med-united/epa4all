sap.ui.define([
	"medunited/mio/laborbefund/MioDescriptor",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/laborbefund/" + sName)).then(function (oResponse) {
			if (!oResponse.ok) {
				throw new Error(sName + ": " + oResponse.status);
			}
			return oResponse.text();
		});
	}

	QUnit.module("MioDescriptor");

	QUnit.test("contract for MioRegistry", function (assert) {
		assert.strictEqual(MioDescriptor.id, "laborbefund");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.laborbefund");
		assert.deepEqual(MioDescriptor.igs, ["laboratory_V_1_0"]);
		assert.strictEqual(MioDescriptor.mimeType, "application/fhir+xml");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.laborbefund.view.LaborbefundObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, true);
		assert.strictEqual(MioDescriptor.examples.length, 4);
	});

	QUnit.test("matches every example", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				assert.ok(MioDescriptor.matches(FhirXml.parse(sXml)), MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("matches a versioned profile, not other documents", function (assert) {
		assert.ok(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"><meta><profile value=\"" +
			"https://gematik.de/fhir/mio-lab/StructureDefinition/mio-lab-bundle|1.0.0\"/></meta></Bundle>")), "versioned");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"><meta><profile value=\"" +
			"https://gematik.de/fhir/mio-lab/StructureDefinition/mio-lab-bundle-other\"/></meta></Bundle>")), "other profile");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"><meta>" +
			"<profile value=\"https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_NFDxDPE_Bundle|1.0.0\"/></meta></Bundle>")), "other MIO");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle><meta><profile value=\"" +
			"https://gematik.de/fhir/mio-lab/StructureDefinition/mio-lab-bundle\"/></meta></Bundle>")), "no FHIR namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});
});
