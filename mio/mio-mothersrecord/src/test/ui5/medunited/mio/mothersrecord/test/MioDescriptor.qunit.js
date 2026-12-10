sap.ui.define([
	"medunited/mio/mothersrecord/MioDescriptor",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/mothersrecord/" + sName)).then(function (oResponse) {
			if (!oResponse.ok) {
				throw new Error(sName + ": " + oResponse.status);
			}
			return oResponse.text();
		});
	}

	function bundle(sProfile, sNamespace) {
		return FhirXml.parse("<Bundle" + (sNamespace === undefined ? " xmlns=\"http://hl7.org/fhir\"" : sNamespace) +
			"><meta><profile value=\"" + sProfile + "\"/></meta></Bundle>");
	}

	QUnit.module("MioDescriptor");

	QUnit.test("contract for MioRegistry", function (assert) {
		assert.strictEqual(MioDescriptor.id, "mothersrecord");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.mothersrecord");
		assert.deepEqual(MioDescriptor.igs, ["mothersrecord_V_1_1_0", "mothersrecord"], "1.1.0 first: used for new documents");
		assert.strictEqual(MioDescriptor.mimeType, "application/fhir+xml");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.mothersrecord.view.MothersRecordObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, true);
		assert.ok(MioDescriptor.examples.indexOf("examples/mothersrecord-created-by-ui.xml") >= 0, "created-by-ui example listed");
	});

	QUnit.test("matches every example (1.0.0 and 1.1.0)", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				const oXml = FhirXml.parse(sXml);
				assert.ok(MioDescriptor.matches(oXml), MioDescriptor.examples[i]);
				assert.strictEqual(MioDescriptor.igFor(oXml), MioDescriptor.examples[i].indexOf("-v100-") > 0
					? "mothersrecord" : "mothersrecord_V_1_1_0", "IG of " + MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("does not match other documents", function (assert) {
		assert.ok(MioDescriptor.matches(bundle("https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_MR_Bundle")), "without version");
		assert.notOk(MioDescriptor.matches(bundle("https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_Vaccination_Bundle_Entry|1.1.0")), "other MIO");
		assert.notOk(MioDescriptor.matches(bundle("https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_MR_Bundle_X|1.1.0")), "other profile with the same prefix");
		assert.notOk(MioDescriptor.matches(bundle("https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_MR_Bundle|1.1.0", "")), "no FHIR namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});
});
