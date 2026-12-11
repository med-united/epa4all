sap.ui.define([
	"medunited/mio/childsrecord/MioDescriptor",
	"medunited/mio/common/fhir/FhirXml"
], function (MioDescriptor, FhirXml) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/childsrecord/" + sName)).then(function (oResponse) {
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
		assert.strictEqual(MioDescriptor.id, "childsrecord");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.childsrecord");
		assert.deepEqual(MioDescriptor.igs, ["childsrecord_V1_0_1", "childsrecord"], "created documents are 1.0.1");
		assert.strictEqual(MioDescriptor.mimeType, "application/fhir+xml");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.childsrecord.view.ChildsRecordObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, true);
		assert.ok(MioDescriptor.examples.indexOf("examples/childsrecord-created-by-ui.xml") > -1);
	});

	QUnit.test("matches every example", function (assert) {
		return Promise.all(MioDescriptor.examples.map(example)).then(function (aXml) {
			aXml.forEach(function (sXml, i) {
				assert.ok(MioDescriptor.matches(FhirXml.parse(sXml)), MioDescriptor.examples[i]);
			});
		});
	});

	QUnit.test("matches the three bundle types of both versions", function (assert) {
		["CMR", "PC", "PN"].forEach(function (sType) {
			["", "|1.0.0", "|1.0.1"].forEach(function (sVersion) {
				const sProfile = "https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_" + sType + "_Bundle" + sVersion;
				assert.ok(MioDescriptor.matches(bundle(sProfile)), sProfile);
			});
		});
	});

	QUnit.test("does not match other documents", function (assert) {
		assert.notOk(MioDescriptor.matches(bundle("https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_MR_Bundle|1.1.0")), "other MIO");
		assert.notOk(MioDescriptor.matches(bundle("https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_CMR_BundleX|1.0.1")), "other profile");
		assert.notOk(MioDescriptor.matches(bundle("https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_CMR_Bundle|1.0.1", "")), "no FHIR namespace");
		assert.notOk(MioDescriptor.matches(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA");
		assert.notOk(MioDescriptor.matches(null), "nothing");
	});
});
