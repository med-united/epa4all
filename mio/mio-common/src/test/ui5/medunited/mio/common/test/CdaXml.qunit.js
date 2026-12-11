sap.ui.define([
	"medunited/mio/common/cda/CdaXml",
	"medunited/mio/common/fhir/FhirXml"
], function (CdaXml, FhirXml) {
	"use strict";

	/** a small eDMP document (structure of the KBV Schnittstellenbeschreibung, own prefix "s" for sciphox) */
	function edmp(sType, sBody) {
		return FhirXml.parse("<levelone xmlns=\"urn::hl7-org/cda\" xmlns:s=\"urn::sciphox-org/sciphox\"><clinical_document_header>" +
			"<id EX=\"1\" RT=\"\"/><document_type_cd V=\"" + sType + "\" DN=\"Test\"/><origination_dttm V=\"2026-10-12\"/>" +
			"<provider><person><id EX=\"278012389\" RT=\"BSNR\"/><id EX=\"\" RT=\"LANR\"/><person_name><nm><FAM V=\"Arzt\"/>" +
			"<PFX V=\"\" QUAL=\"AC\"/></nm></person_name><addr><STR V=\"\"/><CTY V=\"Köln\"/></addr><telecom V=\"\" USE=\"WP\"/></person></provider>" +
			"<patient><person><id EX=\"42\" RT=\"\"/></person></patient></clinical_document_header>" +
			"<body><section>" + sBody + "</section></body></levelone>");
	}

	function paragraph(sCaption, sObservations) {
		return "<paragraph><caption><caption_cd DN=\"" + sCaption + "\"/></caption><content><local_markup ignore=\"all\" descriptor=\"sciphox\">" +
			"<s:sciphox-ssu type=\"observation\" country=\"de\" version=\"v1\"><s:Beobachtungen>" + sObservations +
			"</s:Beobachtungen></s:sciphox-ssu></local_markup></content></paragraph>";
	}

	function observation(sParameter, sResults) {
		return "<s:Beobachtung><s:Parameter DN=\"" + sParameter + "\"/>" + (sResults || "") + "</s:Beobachtung>";
	}

	const BODY = paragraph("Anamnese- und Befunddaten",
		observation("Körpergröße", "<s:Ergebniswert V=\"1.80\" U=\"m\"/>") +
		observation("Begleiterkrankungen", "<s:Ergebnistext V=\"KHK\"/><s:Ergebnistext V=\"AVK\"/>") +
		observation("Datum", "<s:Zeitpunkt_dttm V=\"2023-02-02\"/>")) +
		paragraph("Schulung", observation("Empfohlene Schulung(en) wahrgenommen", "<s:Beobachtungen>" +
			observation("Diabetes-Schulung", "<s:Ergebnistext V=\"Ja\"/>") +
			observation("Hypertonie-Schulung", "<s:Ergebnistext V=\"Nein\"/>") + "</s:Beobachtungen>"));

	const TERMINOLOGY = {
		paragraphs: [{
			caption: "Anamnese- und Befunddaten",
			parameters: [
				{ parameter: "Körpergröße", kind: "value", required: true, units: [{ unit: "m", decimals: 2, min: 0, max: 2.5 }] },
				{ parameter: "Körpergewicht", kind: "value", required: true, units: [{ unit: "kg", decimals: 0, min: 0, max: 500, pad: 3 }] },
				{ parameter: "Raucher", kind: "text", values: ["Ja", "Nein"] },
				{ parameter: "Nur Verlauf", kind: "text", values: ["Ja"], documentKinds: ["EV"] }
			]
		}, {
			caption: "Schulung",
			parameters: [
				{ parameter: "Empfohlene Schulung(en) wahrgenommen", kind: "group", children: ["Diabetes-Schulung", "Hypertonie-Schulung"], values: ["Ja", "Nein"] }
			]
		}]
	};

	QUnit.module("CdaXml");

	QUnit.test("recognises eDMP documents and their kind", function (assert) {
		const oDoc = edmp("EDMP_DIABETES2_EV", BODY);
		assert.ok(CdaXml.isEdmp(oDoc));
		assert.strictEqual(CdaXml.documentType(oDoc), "EDMP_DIABETES2_EV");
		assert.notOk(CdaXml.isEdmp(FhirXml.parse("<levelone/>")), "no CDA namespace");
		assert.notOk(CdaXml.isEdmp(FhirXml.parse("<ClinicalDocument xmlns=\"urn:hl7-org:v3\"/>")), "CDA R2 (eArztbrief)");
		assert.strictEqual(CdaXml.documentType(null), "");
		assert.strictEqual(CdaXml.documentKind("EDMP_DIABETES2_EE"), "EE");
		assert.strictEqual(CdaXml.documentKind("EDMP_KHK_EV_A"), "EV");
		assert.strictEqual(CdaXml.documentKind("DMP_BRK_EE_4A"), "EE");
		assert.strictEqual(CdaXml.documentKind("DMP_BRK_PBE"), "");
	});

	QUnit.test("paragraphs, observations and their display text", function (assert) {
		const oDoc = edmp("EDMP_DIABETES2_EV", BODY);
		assert.deepEqual(CdaXml.paragraphs(oDoc).map(CdaXml.caption), ["Anamnese- und Befunddaten", "Schulung"]);
		assert.strictEqual(CdaXml.paragraphPath(oDoc, "Schulung"), "/body/section/paragraph/1");
		assert.strictEqual(CdaXml.paragraphPath(oDoc, "Medikamente"), undefined);
		const oHeight = CdaXml.observation(oDoc, "Anamnese- und Befunddaten", "Körpergröße");
		assert.strictEqual(CdaXml.parameter(oHeight), "Körpergröße");
		assert.strictEqual(CdaXml.paragraphOf(oHeight), "Anamnese- und Befunddaten");
		assert.strictEqual(CdaXml.observationText(oHeight), "1,80 m");
		assert.strictEqual(CdaXml.observationText(CdaXml.observation(oDoc, "Anamnese- und Befunddaten", "Begleiterkrankungen")), "KHK; AVK");
		assert.strictEqual(CdaXml.observationText(CdaXml.observation(oDoc, "Anamnese- und Befunddaten", "Datum")), "02.02.2023");
		assert.strictEqual(CdaXml.observationText(CdaXml.observation(oDoc, "Schulung", "Empfohlene Schulung(en) wahrgenommen")),
			"Diabetes-Schulung: Ja; Hypertonie-Schulung: Nein", "nested observations");
		assert.strictEqual(CdaXml.observationText(undefined), "");
		assert.strictEqual(CdaXml.formatValue("1", "Anzahl"), "1", "no unit for counts");
		assert.strictEqual(CdaXml.formatValue("", "m"), "");
		assert.ok(CdaXml.formatValue("082", "kg").startsWith("82"), "no leading zeros of the KBV fixed width: " + CdaXml.formatValue("082", "kg"));
		assert.ok(CdaXml.formatValue("065.4", "%").startsWith("65,4"), "decimal comma: " + CdaXml.formatValue("065.4", "%"));
	});

	QUnit.test("gender, address parts and create context", function (assert) {
		assert.strictEqual(CdaXml.fromFhirGender("female"), "F");
		assert.strictEqual(CdaXml.fromFhirGender("other"), "UN");
		assert.strictEqual(CdaXml.fromFhirGender("unknown"), "X");
		assert.strictEqual(CdaXml.fromFhirGender(""), "");
		assert.strictEqual(CdaXml.toFhirGender("M"), "male");
		assert.deepEqual(CdaXml.splitLine("Musterstr. 1"), { streetName: "Musterstr.", houseNumber: "1" });
		assert.deepEqual(CdaXml.splitLine("Am Alten Markt 12 a"), { streetName: "Am Alten Markt", houseNumber: "12a" });
		assert.deepEqual(CdaXml.splitLine("Postfach"), { streetName: "Postfach", houseNumber: "" });
		const fnSubmit = function () {};
		const mContext = { patient: { address: { line: "Teststraße 1", city: "Berlin" } }, organization: { name: "Praxis" }, submit: fnSubmit };
		const mCopy = CdaXml.createContext(mContext);
		assert.deepEqual(mCopy.patient.address, { streetName: "Teststraße", houseNumber: "1", line: "Teststraße 1", city: "Berlin" });
		assert.strictEqual(mContext.patient.address.streetName, undefined, "the context itself is not changed");
		assert.strictEqual(mCopy.submit, fnSubmit, "callbacks kept");
		assert.strictEqual(mCopy.organization.name, "Praxis");
	});

	QUnit.test("setTexts replaces the result texts after the parameter, in value set order", function (assert) {
		const oDoc = edmp("EDMP_DIABETES2_EE", BODY);
		const oObservation = CdaXml.observation(oDoc, "Anamnese- und Befunddaten", "Begleiterkrankungen");
		CdaXml.setTexts(oObservation, ["COPD", "KHK"], ["KHK", "AVK", "COPD"]);
		assert.deepEqual(CdaXml.texts(oObservation), ["KHK", "COPD"]);
		assert.strictEqual(oObservation.children[1].namespaceURI, CdaXml.NS.sciphox);
		assert.strictEqual(oObservation.children[1].prefix, "s", "prefix of the document");
		CdaXml.setTexts(oObservation, []);
		assert.strictEqual(oObservation.children.length, 1, "only the parameter is left");
	});

	QUnit.test("prune removes empty values, empty observations and containers", function (assert) {
		const oDoc = CdaXml.prune(edmp("EDMP_DIABETES2_EE", paragraph("Anamnese- und Befunddaten",
			observation("Körpergröße", "<s:Ergebniswert V=\"\" U=\"m\"/>") +
			observation("Raucher", "<s:Ergebnistext V=\"Ja\"/><s:Ergebnistext V=\" \"/>")) +
			paragraph("Schulung", observation("Empfohlene Schulung(en) wahrgenommen", "<s:Beobachtungen>" +
				observation("Diabetes-Schulung", "<s:Ergebnistext V=\"\"/>") + "</s:Beobachtungen>"))));
		assert.deepEqual(CdaXml.paragraphs(oDoc).map((p) => CdaXml.observations(p).map(CdaXml.parameter)), [["Raucher"], []]);
		assert.deepEqual(CdaXml.texts(CdaXml.observation(oDoc, "Anamnese- und Befunddaten", "Raucher")), ["Ja"]);
		const sXml = FhirXml.serialize(oDoc);
		assert.ok(sXml.indexOf("V=\"\"") < 0 && sXml.indexOf("EX=\"\"") < 0, "no empty V/EX");
		assert.ok(sXml.indexOf("PFX") < 0, "empty title removed with its QUAL");
		assert.ok(sXml.indexOf("<STR") < 0 && sXml.indexOf("<CTY V=\"Köln\"/>") > 0, "address keeps the city");
		assert.ok(sXml.indexOf("RT=\"LANR\"") < 0 && sXml.indexOf("RT=\"BSNR\"") > 0, "id without EX removed");
		assert.ok(sXml.indexOf("<telecom") < 0, "telecom without value removed");
		assert.ok(sXml.indexOf("<caption_cd DN=\"Schulung\"/>") > 0, "paragraphs stay (the schema requires them)");
	});

	QUnit.test("finalize: values, document kind, required fields, ranges", function (assert) {
		const oDoc = edmp("EDMP_DIABETES2_EE", paragraph("Anamnese- und Befunddaten",
			observation("Körpergröße", "<s:Ergebniswert V=\"1,8\" U=\"m\"/>") +
			observation("Körpergewicht", "<s:Ergebniswert V=\"80\" U=\"kg\"/>") +
			observation("Raucher", "<s:Ergebnistext V=\"\"/>") +
			observation("Nur Verlauf", "<s:Ergebnistext V=\"Ja\"/>")) +
			paragraph("Schulung", observation("Empfohlene Schulung(en) wahrgenommen", "<s:Beobachtungen>" +
				observation("Diabetes-Schulung", "<s:Ergebnistext V=\"Ja\"/>") + observation("Hypertonie-Schulung", "<s:Ergebnistext V=\"Nein\"/>") +
				"</s:Beobachtungen>")));
		assert.deepEqual(CdaXml.finalize(oDoc, TERMINOLOGY), [], "complete");
		assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, "Anamnese- und Befunddaten", "Körpergröße"), "Ergebniswert", "V"), "1.80", "decimals");
		assert.strictEqual(CdaXml.attribute(CdaXml.observation(oDoc, "Anamnese- und Befunddaten", "Körpergewicht"), "Ergebniswert", "V"), "080", "zero padding");
		assert.notOk(CdaXml.observation(oDoc, "Anamnese- und Befunddaten", "Nur Verlauf"), "EV parameter removed from an EE document");
		assert.notOk(CdaXml.observation(oDoc, "Anamnese- und Befunddaten", "Raucher"), "empty optional field pruned");
		assert.strictEqual(CdaXml.observationText(CdaXml.observation(oDoc, "Schulung", "Empfohlene Schulung(en) wahrgenommen")),
			"Diabetes-Schulung: Ja; Hypertonie-Schulung: Nein", "complete group kept");

		const oWrong = edmp("EDMP_DIABETES2_EV", paragraph("Anamnese- und Befunddaten",
			observation("Körpergröße", "<s:Ergebniswert V=\"3\" U=\"m\"/>") +
			observation("Körpergewicht", "<s:Ergebniswert V=\"achtzig\" U=\"kg\"/>")) +
			paragraph("Schulung", observation("Empfohlene Schulung(en) wahrgenommen", "<s:Beobachtungen>" +
				observation("Diabetes-Schulung", "<s:Ergebnistext V=\"Ja\"/>") + observation("Hypertonie-Schulung", "<s:Ergebnistext V=\"\"/>") +
				"</s:Beobachtungen>")));
		assert.deepEqual(CdaXml.finalize(oWrong, TERMINOLOGY).map((p) => p.type + ":" + (p.parameter || p.paragraph)), [
			"range:Körpergröße", "number:Körpergewicht", "required:Empfohlene Schulung(en) wahrgenommen"
		], "range, number, incomplete group");

		const oEmpty = edmp("EDMP_DIABETES2_EE", paragraph("Anamnese- und Befunddaten", observation("Körpergröße", "<s:Ergebniswert V=\"\" U=\"m\"/>")) +
			paragraph("Schulung", observation("Empfohlene Schulung(en) wahrgenommen")));
		assert.deepEqual(CdaXml.finalize(oEmpty, TERMINOLOGY).map((p) => p.type + ":" + (p.parameter || p.paragraph)), [
			"required:Körpergröße", "required:Körpergewicht", "paragraph:Schulung"
		], "missing required fields, empty paragraph");
	});

	QUnit.test("KBV file name", function (assert) {
		assert.strictEqual(CdaXml.fileName(edmp("EDMP_DIABETES2_EE", BODY), "D2"), "278012389_42_20261012.EED2");
	});
});
