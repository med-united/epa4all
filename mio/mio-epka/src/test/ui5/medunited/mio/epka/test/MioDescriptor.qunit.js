sap.ui.define([
	"medunited/mio/epka/MioDescriptor",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/epka/" + sName)).then(function (oResponse) {
			if (!oResponse.ok) {
				throw new Error(sName + ": " + oResponse.status);
			}
			return oResponse.text();
		});
	}

	QUnit.module("MioDescriptor");

	QUnit.test("contract for MioRegistry", function (assert) {
		assert.strictEqual(MioDescriptor.id, "epka");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.epka");
		assert.deepEqual(MioDescriptor.igs, ["epka_V_1_0"]);
		assert.strictEqual(MioDescriptor.mimeType, "application/fhir+xml");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.epka.view.EpkaObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, true);
		assert.ok(MioDescriptor.createTitle);
		assert.ok(MioDescriptor.examples.indexOf("examples/epka-nfd-created-by-ui.xml") >= 0, "lists the output of the create mode");
	});

	QUnit.test("matches every example (NFD and DPE)", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				assert.ok(MioDescriptor.matches(FhirXml.parse(sXml)), MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("does not match other documents", function (assert) {
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle xmlns=\"http://hl7.org/fhir\"><meta>" +
			"<profile value=\"https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_Vaccination_Bundle_Entry|1.1.0\"/></meta></Bundle>")), "other MIO");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<Bundle><meta><profile value=\"" +
			"https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_NFDxDPE_Bundle|1.0.0\"/></meta></Bundle>")), "no FHIR namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<NFD_Document xmlns=\"http://ws.gematik.de/fa/nfds/NFD_Document/v1.4\"/>")), "gematik NFD XML");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});
});
