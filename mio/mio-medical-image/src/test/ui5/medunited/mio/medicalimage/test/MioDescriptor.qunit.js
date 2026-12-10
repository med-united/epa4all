sap.ui.define([
	"medunited/mio/medicalimage/MioDescriptor"
], function (MioDescriptor) {
	"use strict";

	function bytes(sPath) {
		return fetch(sap.ui.require.toUrl("medunited/mio/medicalimage/" + sPath)).then(function (oResponse) {
			if (!oResponse.ok) {
				throw new Error(sPath + ": " + oResponse.status);
			}
			return oResponse.arrayBuffer();
		});
	}

	QUnit.module("MioDescriptor");

	QUnit.test("contract for MioRegistry", function (assert) {
		assert.strictEqual(MioDescriptor.id, "medical-image");
		assert.strictEqual(MioDescriptor.library, "medunited.mio.medicalimage");
		assert.deepEqual(MioDescriptor.igs, ["medical-image"]);
		assert.strictEqual(MioDescriptor.mimeType, "application/pdf", "default Content-Type allowed by every IG version");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.medicalimage.view.MedicalImageObjectPage");
		assert.strictEqual(MioDescriptor.canCreate, true);
		assert.strictEqual(MioDescriptor.binary, true);
		assert.strictEqual(MioDescriptor.maxSize, 25 * 1024 * 1024);
		assert.ok(MioDescriptor.examples.indexOf("examples/medical-image-created-by-ui.jpg") >= 0, "created-by-ui listed");
	});

	QUnit.test("MIME types are those of the IG (terminology.json generated from ig-medical-image.json)", function (assert) {
		return bytes("model/terminology.json").then(function (oBuffer) {
			const oTerminology = JSON.parse(new TextDecoder().decode(oBuffer));
			assert.deepEqual(MioDescriptor.mimeTypes, oTerminology.mimeTypes);
			assert.ok(MioDescriptor.mimeTypes.indexOf(MioDescriptor.mimeType) >= 0);
		});
	});

	QUnit.test("matchesContent: every example (PDF only as Bilddaten)", function (assert) {
		return Promise.all(MioDescriptor.examples.map(bytes)).then(function (aBuffers) {
			aBuffers.forEach(function (oBuffer, i) {
				const sExample = MioDescriptor.examples[i];
				if (/\.pdf$/.test(sExample)) {
					assert.notOk(MioDescriptor.matchesContent(oBuffer, sExample), sExample + " without metadata: host's PDF viewer");
					assert.ok(MioDescriptor.matchesContent(oBuffer, sExample, { classCode: "BIL" }), sExample + " with classCode BIL");
					assert.ok(MioDescriptor.matchesContent(oBuffer, sExample, { classCode: { code: "BIL" } }), sExample + " with classCode object");
					assert.notOk(MioDescriptor.matchesContent(oBuffer, sExample, { classCode: "BRI" }), sExample + " as letter");
				} else {
					assert.ok(MioDescriptor.matchesContent(oBuffer, sExample), sExample);
					assert.ok(MioDescriptor.matchesContent(new Uint8Array(oBuffer), sExample), sExample + " as Uint8Array");
				}
			});
		});
	});

	QUnit.test("does not match other documents", function (assert) {
		const oEncoder = new TextEncoder();
		assert.notOk(MioDescriptor.matches(new DOMParser().parseFromString("<Bundle xmlns=\"http://hl7.org/fhir\"/>", "application/xml")), "XML never");
		assert.notOk(MioDescriptor.matchesContent(oEncoder.encode("GIF89a\u0001\u0000\u0001\u0000")), "GIF");
		assert.notOk(MioDescriptor.matchesContent(oEncoder.encode("<?xml version=\"1.0\"?><ClinicalDocument/>")), "CDA");
		assert.notOk(MioDescriptor.matchesContent(new Uint8Array(0)), "empty");
		assert.notOk(MioDescriptor.matchesContent(null), "nothing");
		assert.notOk(MioDescriptor.matchesContent("a string"), "text is no binary content");
	});
});
