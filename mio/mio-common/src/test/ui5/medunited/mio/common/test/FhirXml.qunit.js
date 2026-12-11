sap.ui.define([
	"medunited/mio/common/fhir/FhirXml"
], function (FhirXml) {
	"use strict";

	const NS = "http://hl7.org/fhir";

	function bundle(sEntries) {
		return FhirXml.parse("<Bundle xmlns=\"" + NS + "\"><type value=\"document\"/>" + sEntries + "</Bundle>");
	}

	function entry(sFullUrl, sResource) {
		return "<entry><fullUrl value=\"" + sFullUrl + "\"/><resource>" + sResource + "</resource></entry>";
	}

	const DOC = bundle(
		entry("urn:uuid:c", "<Composition><id value=\"c\"/><section><entry><reference value=\"urn:uuid:i\"/></entry></section></Composition>") +
		entry("urn:uuid:p", "<Patient><id value=\"p\"/><name><family value=\"Musterfrau\"/><given value=\"Erika\"/></name></Patient>") +
		entry("urn:uuid:i", "<Immunization><id value=\"i\"/><lotNumber value=\"AB1\"/></Immunization>"));

	QUnit.module("FhirXml.fill");

	QUnit.test("replaces values and escapes XML", function (assert) {
		assert.strictEqual(FhirXml.fill("<family value=\"{{patient.name.family}}\"/>", { patient: { name: { family: "Müller & \"Söhne\" <GmbH>" } } }),
			"<family value=\"Müller &amp; &quot;Söhne&quot; &lt;GmbH&gt;\"/>");
	});

	QUnit.test("missing values become empty", function (assert) {
		assert.strictEqual(FhirXml.fill("[{{a.b.c}}]", {}), "[]");
		assert.strictEqual(FhirXml.fill("[{{a}}]", { a: 0 }), "[0]");
	});

	QUnit.test("sections # and ^ (also nested)", function (assert) {
		const sTemplate = "{{#a}}A{{#b}}B{{/b}}{{/a}}{{^a}}no a{{/a}}";
		assert.strictEqual(FhirXml.fill(sTemplate, { a: "x", b: "y" }), "AB");
		assert.strictEqual(FhirXml.fill(sTemplate, { a: "x" }), "A");
		assert.strictEqual(FhirXml.fill(sTemplate, { a: "" }), "no a");
		assert.strictEqual(FhirXml.fill("{{#list}}L{{/list}}", { list: [] }), "", "empty array counts as not set");
	});

	QUnit.test("uuid:name is one UUID per name within one call", function (assert) {
		const aParts = FhirXml.fill("{{uuid:a}}|{{uuid:a}}|{{uuid:b}}", {}).split("|");
		assert.ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(aParts[0]), "UUID v4");
		assert.strictEqual(aParts[0], aParts[1]);
		assert.notStrictEqual(aParts[0], aParts[2]);
		assert.notStrictEqual(FhirXml.fill("{{uuid:a}}", {}), aParts[0], "new UUIDs on the next call");
	});

	QUnit.test("now and today", function (assert) {
		const sToday = FhirXml.dateTime().substring(0, 10);
		assert.strictEqual(FhirXml.fill("{{today}}", {}), sToday);
		assert.ok(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/.test(FhirXml.fill("{{now}}", {})), "dateTime with offset");
	});

	QUnit.module("FhirXml.dateTime");

	QUnit.test("formats with the local offset", function (assert) {
		const oDate = new Date(2026, 0, 5, 7, 8, 9);
		const sValue = FhirXml.dateTime(oDate);
		assert.strictEqual(sValue.substring(0, 19), "2026-01-05T07:08:09");
		const iOffset = -oDate.getTimezoneOffset();
		const sOffset = (iOffset >= 0 ? "+" : "-") + ("0" + Math.floor(Math.abs(iOffset) / 60)).slice(-2) + ":" + ("0" + Math.abs(iOffset) % 60).slice(-2);
		assert.strictEqual(sValue.substring(19), sOffset);
	});

	QUnit.module("FhirXml.parse / serialize");

	QUnit.test("parse throws for invalid XML", function (assert) {
		assert.throws(function () {
			FhirXml.parse("<Bundle>");
		});
	});

	QUnit.test("serialize writes the XML declaration and keeps the namespace", function (assert) {
		const sXml = FhirXml.serialize(bundle(""));
		assert.ok(sXml.indexOf("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<Bundle xmlns=\"http://hl7.org/fhir\">") === 0, sXml);
	});

	QUnit.test("parseElement imports into the document without a duplicate xmlns", function (assert) {
		const oDoc = bundle("");
		const oEntry = FhirXml.parseElement(oDoc, "<entry xmlns=\"" + NS + "\"><fullUrl value=\"urn:uuid:x\"/></entry>");
		oDoc.documentElement.appendChild(oEntry);
		assert.strictEqual(oEntry.namespaceURI, NS);
		assert.strictEqual(FhirXml.serialize(oDoc).split("xmlns=").length - 1, 1, "only the root declares the namespace");
	});

	QUnit.module("FhirXml navigation");

	QUnit.test("resourcePath, fullUrl, value", function (assert) {
		assert.strictEqual(FhirXml.resourcePath(DOC, "Patient"), "/entry/1/resource/Patient");
		assert.strictEqual(FhirXml.resourcePath(DOC, "Organization"), undefined);
		assert.strictEqual(FhirXml.fullUrl(DOC, "Immunization"), "urn:uuid:i");
		assert.strictEqual(FhirXml.fullUrl(DOC, "Organization"), "");
		const oPatient = FhirXml.resolve(DOC, "urn:uuid:p");
		assert.strictEqual(FhirXml.value(oPatient, "name/family"), "Musterfrau");
		assert.strictEqual(FhirXml.value(oPatient, "name/prefix"), "", "missing element");
	});

	QUnit.test("resolve by fullUrl and by Type/id", function (assert) {
		assert.strictEqual(FhirXml.resolve(DOC, "urn:uuid:p").localName, "Patient");
		assert.strictEqual(FhirXml.resolve(DOC, "Immunization/i").localName, "Immunization");
		assert.strictEqual(FhirXml.resolve(DOC, "Patient/i"), undefined, "type must match");
		assert.strictEqual(FhirXml.resolve(DOC, ""), undefined);
		assert.strictEqual(FhirXml.resolve(null, "urn:uuid:p"), undefined);
	});

	QUnit.module("FhirXml.addEntry / removeEntry");

	QUnit.test("addEntry appends the entry and a section reference", function (assert) {
		const oDoc = DOC.cloneNode(true);
		const oSection = oDoc.getElementsByTagNameNS(NS, "section")[0];
		FhirXml.addEntry(oDoc, FhirXml.parseElement(oDoc, "<entry xmlns=\"" + NS + "\">" +
			"<fullUrl value=\"urn:uuid:n\"/><resource><Immunization><id value=\"n\"/></Immunization></resource></entry>"), oSection);
		assert.strictEqual(FhirXml.resolve(oDoc, "urn:uuid:n").localName, "Immunization");
		const aReferences = Array.prototype.map.call(oSection.getElementsByTagNameNS(NS, "reference"), (e) => e.getAttribute("value"));
		assert.deepEqual(aReferences, ["urn:uuid:i", "urn:uuid:n"]);
	});

	QUnit.test("removeEntry removes the entry and its section references", function (assert) {
		const oDoc = DOC.cloneNode(true);
		FhirXml.removeEntry(oDoc, "urn:uuid:i");
		assert.strictEqual(FhirXml.resolve(oDoc, "urn:uuid:i"), undefined);
		assert.strictEqual(oDoc.getElementsByTagNameNS(NS, "section")[0].children.length, 0);
		assert.ok(FhirXml.resolve(oDoc, "urn:uuid:p"), "other entries stay");
	});

	QUnit.module("FhirXml.prune");

	function pruned(sResource) {
		const oDoc = bundle(entry("urn:uuid:x", sResource));
		return FhirXml.serialize(FhirXml.prune(oDoc)).replace(/^[^\n]*\n/, "");
	}

	QUnit.test("works on a copy", function (assert) {
		const oDoc = bundle(entry("urn:uuid:x", "<Patient><gender value=\"\"/></Patient>"));
		FhirXml.prune(oDoc);
		assert.strictEqual(oDoc.getElementsByTagNameNS(NS, "gender").length, 1);
	});

	QUnit.test("removes empty values and elements left empty", function (assert) {
		assert.strictEqual(pruned("<Patient><gender value=\"\"/><birthDate value=\"1987-11-23\"/><address><city value=\"\"/></address></Patient>"),
			"<Bundle xmlns=\"" + NS + "\"><type value=\"document\"/><entry><fullUrl value=\"urn:uuid:x\"/><resource><Patient><birthDate value=\"1987-11-23\"/></Patient></resource></entry></Bundle>");
	});

	QUnit.test("removes identifier/coding/telecom without value or code", function (assert) {
		const sXml = pruned("<Patient>" +
			"<identifier><system value=\"http://fhir.de/sid/gkv/kvid-10\"/><value value=\"\"/></identifier>" +
			"<identifier><system value=\"http://fhir.de/sid/gkv/kvid-10\"/><value value=\"X110485291\"/></identifier>" +
			"<telecom><system value=\"phone\"/><value value=\"\"/></telecom>" +
			"<maritalStatus><coding><system value=\"http://x\"/><code value=\"\"/></coding><text value=\"ledig\"/></maritalStatus>" +
			"</Patient>");
		assert.strictEqual((sXml.match(/<identifier>/g) || []).length, 1, sXml);
		assert.ok(sXml.indexOf("X110485291") > 0);
		assert.ok(sXml.indexOf("<telecom>") < 0, "telecom without value");
		assert.ok(sXml.indexOf("<coding>") < 0 && sXml.indexOf("<text value=\"ledig\"/>") > 0, "coding without code");
	});

	QUnit.test("removes extensions without value, keeps nested extensions", function (assert) {
		const sXml = pruned("<Immunization>" +
			"<extension url=\"http://a\"><valueString value=\"\"/></extension>" +
			"<extension url=\"http://b\"><extension url=\"party\"><valueReference><reference value=\"urn:uuid:r\"/></valueReference></extension></extension>" +
			"</Immunization>");
		assert.ok(sXml.indexOf("http://a") < 0, sXml);
		assert.ok(sXml.indexOf("http://b") > 0 && sXml.indexOf("urn:uuid:r") > 0, sXml);
	});

	QUnit.test("own-name follows the edited family, empty family and prefix go with their extensions", function (assert) {
		const sOwnName = "<extension url=\"http://hl7.org/fhir/StructureDefinition/humanname-own-name\"><valueString value=\"Alt\"/></extension>";
		const sQualifier = "<extension url=\"http://hl7.org/fhir/StructureDefinition/iso21090-EN-qualifier\"><valueCode value=\"AC\"/></extension>";
		const sEdited = pruned("<Practitioner><name><family value=\"Neu\">" + sOwnName + "</family><given value=\"Hans\"/>" +
			"<prefix value=\"\">" + sQualifier + "</prefix></name></Practitioner>");
		assert.ok(sEdited.indexOf("<family value=\"Neu\"><extension url=\"http://hl7.org/fhir/StructureDefinition/humanname-own-name\"><valueString value=\"Neu\"/>") > 0, sEdited);
		assert.ok(sEdited.indexOf("<prefix") < 0 && sEdited.indexOf("EN-qualifier") < 0, "empty prefix removed with its qualifier");
		const sEmpty = pruned("<Practitioner><name><family value=\"\">" + sOwnName + "</family><given value=\"Hans\"/></name></Practitioner>");
		assert.ok(sEmpty.indexOf("<family") < 0 && sEmpty.indexOf("own-name") < 0, sEmpty);
	});

	QUnit.test("narrative XHTML stays untouched", function (assert) {
		const sXml = pruned("<Patient><text><status value=\"generated\"/><div xmlns=\"http://www.w3.org/1999/xhtml\"><p></p><br/></div></text></Patient>");
		assert.ok(/<div xmlns="http:\/\/www.w3.org\/1999\/xhtml"><p><\/p><br ?\/><\/div>/.test(sXml), sXml);
	});
});
