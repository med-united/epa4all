sap.ui.define([
	"medunited/mio/dgmp/DgmpFhir",
	"medunited/mio/dgmp/MioDescriptor"
], function (DgmpFhir, MioDescriptor) {
	"use strict";

	var TERMINOLOGY = {
		doseUnit: { concept: [{ code: "1", display: "Stück" }, { code: "6", display: "Tropfen" }] },
		doseForm: { concept: [{ code: "TAB", display: "Tabletten" }, { code: "FTA", display: "Filmtabletten" }] }
	};

	function json(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dgmp/examples/" + sName)).then(function (r) {
			return r.json();
		});
	}

	QUnit.module("DgmpFhir – display rules");

	QUnit.test("medication name, PZN, form, ingredient and strength (IG Verarbeitungsregeln)", function (assert) {
		var oMedication = {
			code: { coding: [{ system: DgmpFhir.SYSTEM.pzn, code: "00027950", display: "Ibuprofen PZN" }], text: "Ibuprofen Atid 600mg" },
			form: { coding: [{ system: DgmpFhir.SYSTEM.doseForm, code: "FTA" }] },
			ingredient: [{ itemCodeableConcept: { text: "Ibuprofen" }, strength: { numerator: { value: 600, unit: "mg" }, denominator: { value: 1 } } }]
		};
		assert.strictEqual(DgmpFhir.medicationName(oMedication), "Ibuprofen Atid 600mg");
		delete oMedication.code.text;
		assert.strictEqual(DgmpFhir.medicationName(oMedication), "Ibuprofen PZN", "PZN display when there is no code.text");
		assert.strictEqual(DgmpFhir.pzn(oMedication), "00027950");
		assert.strictEqual(DgmpFhir.formText(oMedication, TERMINOLOGY), "Filmtabletten", "display from the KBV code system");
		assert.strictEqual(DgmpFhir.formText({ form: { text: "Tabletten" } }, TERMINOLOGY), "Tabletten", "form.text");
		assert.strictEqual(DgmpFhir.ingredientText(oMedication), "Ibuprofen");
		assert.strictEqual(DgmpFhir.strengthText(oMedication), "600 mg");
		oMedication.ingredient[0].strength.denominator = { value: 5, unit: "ml" };
		assert.strictEqual(DgmpFhir.strengthText(oMedication), "600 mg / 5 ml");
		assert.strictEqual(DgmpFhir.medicationName(undefined), "");
	});

	QUnit.test("eMP entry: dosage text, reason, notes, period, planned", function (assert) {
		var oEntry = {
			status: "active",
			extension: [
				{ url: DgmpFhir.URL.reasonPatientInstruction, valueString: "Bluthochdruck" },
				{ url: DgmpFhir.URL.patientNote, valueAnnotation: { text: "Morgens nüchtern" } },
				{ url: DgmpFhir.URL.renderedDosageInstruction, valueMarkdown: "1-0-0-0 Stück" },
				{ url: DgmpFhir.URL.effectiveDosePeriod, valuePeriod: { start: "2099-01-01" } }
			],
			reasonCode: [{ coding: [{ system: DgmpFhir.SYSTEM.icd10gm, code: "I10.00", display: "Benigne essentielle Hypertonie" }] }],
			note: [{ text: "Kalium kontrollieren" }],
			dosageInstruction: [{ text: "ignored, rendered text wins" }]
		};
		assert.strictEqual(DgmpFhir.dosageText(oEntry), "1-0-0-0 Stück");
		assert.strictEqual(DgmpFhir.reasonText(oEntry), "Bluthochdruck");
		assert.strictEqual(DgmpFhir.reasonCodeText(oEntry), "I10.00 Benigne essentielle Hypertonie");
		assert.strictEqual(DgmpFhir.patientNoteText(oEntry), "Morgens nüchtern");
		assert.strictEqual(DgmpFhir.noteText(oEntry), "Kalium kontrollieren");
		assert.ok(DgmpFhir.isPlanned(oEntry, "2026-12-10"), "active with a future start is planned");
		assert.notOk(DgmpFhir.isPlanned(oEntry, "2099-01-02"));
		assert.strictEqual(DgmpFhir.dosageText({ dosage: [{ text: "1-1-1" }] }), "1-1-1", "statement free text");
		assert.strictEqual(DgmpFhir.date("2026-12-10"), "10.12.2026");
	});

	QUnit.test("eML entries of the reference environment: context, eMP link", function (assert) {
		return json("medication-statement-searchset.json").then(function (oBundle) {
			var oStatement = oBundle.entry[0].resource;
			assert.strictEqual(DgmpFhir.context(oStatement), "PRESCRIPTION");
			assert.strictEqual(DgmpFhir.dosageText(oStatement), "1-1-1");
			assert.strictEqual(DgmpFhir.empReference(oStatement), "", "not on the eMP");
			oStatement.basedOn = [{ reference: "MedicationRequest/abc", extension: [{ url: DgmpFhir.URL.isEmp, valueBoolean: true }] }];
			assert.strictEqual(DgmpFhir.empReference(oStatement), "MedicationRequest/abc");
		});
	});

	QUnit.module("DgmpFhir – dosage (DosageDgMP)");

	QUnit.test("four-part schema: render, build, read back", function (assert) {
		var oState = { mode: "schema", morning: "1", noon: "", evening: "0,5", night: "0", unitCode: "1" };
		assert.strictEqual(DgmpFhir.validateDosage(oState), undefined);
		assert.strictEqual(DgmpFhir.renderSchema(oState, TERMINOLOGY), "1-0-0,5-0 Stück");
		var oBuilt = DgmpFhir.buildDosage(oState, TERMINOLOGY);
		assert.strictEqual(oBuilt.rendered, "1-0-0,5-0 Stück");
		assert.strictEqual(oBuilt.dosage.length, 2, "one Dosage per time of day with a dose");
		assert.deepEqual(oBuilt.dosage[1], {
			timing: { repeat: { frequency: 1, period: 1, periodUnit: "d", when: ["EVE"] } },
			doseAndRate: [{ doseQuantity: { value: 0.5, unit: "Stück", system: DgmpFhir.SYSTEM.doseUnit, code: "1" } }]
		});
		var oRead = DgmpFhir.readDosage(oBuilt.dosage);
		assert.deepEqual([oRead.mode, oRead.morning, oRead.noon, oRead.evening, oRead.night, oRead.unitCode], ["schema", "1", "", "0,5", "", "1"]);
	});

	QUnit.test("same dose at several times: one Dosage (TimingSingleDosageForWhen)", function (assert) {
		var oBuilt = DgmpFhir.buildDosage({ mode: "schema", morning: "1", noon: "0", evening: "1", night: "2", unitCode: "1" }, TERMINOLOGY);
		assert.strictEqual(oBuilt.rendered, "1-0-1-2 Stück");
		assert.strictEqual(oBuilt.dosage.length, 2, "dose 1 and dose 2");
		assert.deepEqual(oBuilt.dosage[0].timing.repeat, { frequency: 2, period: 1, periodUnit: "d", when: ["MORN", "EVE"] });
		assert.deepEqual(oBuilt.dosage[1].timing.repeat.when, ["NIGHT"]);
		var oRead = DgmpFhir.readDosage(oBuilt.dosage);
		assert.deepEqual([oRead.mode, oRead.morning, oRead.noon, oRead.evening, oRead.night], ["schema", "1", "", "1", "2"]);
	});

	QUnit.test("free text, validation and other schemas", function (assert) {
		var oBuilt = DgmpFhir.buildDosage({ mode: "text", text: " bei Bedarf 1 Tablette " });
		assert.deepEqual(oBuilt, { dosage: [{ text: "bei Bedarf 1 Tablette" }], rendered: "bei Bedarf 1 Tablette" }, "rendered text = free text");
		assert.strictEqual(DgmpFhir.readDosage([{ text: "1-1-1" }]).mode, "text");
		assert.strictEqual(DgmpFhir.validateDosage({ mode: "text", text: " " }), "dosageMissing");
		assert.strictEqual(DgmpFhir.validateDosage({ mode: "schema", morning: "", noon: "0" }), "dosageMissing");
		assert.strictEqual(DgmpFhir.validateDosage({ mode: "schema", morning: "x" }), "dosageInvalid");
		var aWeekly = [{ timing: { repeat: { frequency: 1, period: 1, periodUnit: "wk", dayOfWeek: ["mon"] } }, doseAndRate: [{ doseQuantity: { value: 1 } }] }];
		assert.strictEqual(DgmpFhir.readDosage(aWeekly).mode, "other", "weekly schema is kept, not edited");
		assert.strictEqual(DgmpFhir.buildDosage({ mode: "other" }), undefined);
	});

	QUnit.module("DgmpFhir – operation documents");

	QUnit.test("$add-emp-entry with a new medication: profile slots, pruning, temporary reference", function (assert) {
		var oMedication = DgmpFhir.newMedication("EMP");
		oMedication.code.text = "Ramipril 5 mg";
		oMedication.form.coding[0].code = "TAB";
		oMedication.ingredient[0].itemCodeableConcept.text = "Ramipril";
		oMedication.ingredient[0].strength.numerator = { value: "5", unit: "mg" };
		var oEntry = DgmpFhir.newEmpEntry("X110624006", "2026-12-10");
		oEntry.extension[1].valueString = "Bluthochdruck";
		var oFinished = DgmpFhir.finishEmpEntry(oEntry, { mode: "schema", morning: "1", unitCode: "1" }, TERMINOLOGY);
		var oParameters = DgmpFhir.addEmpEntryParameters(DgmpFhir.finishMedication(oMedication), oFinished, "chrono-1", "tmp-1");

		assert.deepEqual(oParameters.parameter.map(function (p) { return p.name; }), ["acknowledgedChronologyId", "medication", "empEntry"]);
		assert.strictEqual(oParameters.parameter[0].valueId, "chrono-1");
		var oMed = oParameters.parameter[1].part[0].resource;
		assert.strictEqual(oMed.id, "tmp-1");
		assert.strictEqual(oMed.ingredient[0].strength.numerator.value, 5, "strength as number");
		assert.notOk(oMed.code.coding, "PZN coding without code removed");
		var oMr = oParameters.parameter[2].resource;
		assert.strictEqual(oMr.medicationReference.reference, "Medication/tmp-1");
		assert.deepEqual(oMr.extension.map(function (e) { return e.url; }), [
			DgmpFhir.URL.context, DgmpFhir.URL.reasonPatientInstruction, DgmpFhir.URL.renderedDosageInstruction, DgmpFhir.URL.generatedDosageInstructionsMeta
		], "empty slots (patient note, period) removed");
		assert.strictEqual(oMr.extension[2].valueMarkdown, "1-0-0-0 Stück");
		assert.notOk(oMr.reasonCode, "empty ICD-10 code removed");
		assert.notOk(oMr.note, "empty note removed");
		assert.deepEqual([oMr.status, oMr.intent, oMr.authoredOn, oMr.subject.identifier.value], ["active", "plan", "2026-12-10", "X110624006"]);
	});

	QUnit.test("$add-emp-entry without eMP: no chronology id", function (assert) {
		var oParameters = DgmpFhir.addEmpEntryWithReferenceParameters("Medication/m1", { resourceType: "MedicationRequest" }, undefined);
		assert.deepEqual(oParameters.parameter.map(function (p) { return p.name; }), ["medication", "empEntry"]);
		assert.deepEqual(oParameters.parameter[0].part[0], { name: "reference", valueReference: { reference: "Medication/m1" } });
		assert.strictEqual(oParameters.parameter[1].resource.medicationReference.reference, "Medication/m1");
	});

	QUnit.test("$update-emp-entry of an entry of the reference environment keeps the server data", function (assert) {
		return json("add-emp-entry-output.json").then(function (oOutput) {
			var oEntry = DgmpFhir.outputResource(oOutput, "empEntry");
			var oEdit = DgmpFhir.normalizeEmpEntry(oEntry);
			assert.strictEqual(oEdit.extension[1].valueString, "Bluthochdruck", "reason in its slot");
			oEdit.extension[2].valueAnnotation.text = "Mit Wasser einnehmen";
			var oFinished = DgmpFhir.finishEmpEntry(oEdit, DgmpFhir.readDosage(oEntry.dosageInstruction), TERMINOLOGY);
			var oParameters = DgmpFhir.updateEmpEntryParameters(oFinished, "chrono-2");
			assert.deepEqual(oParameters.parameter[1], { name: "medicationPlanIdentifier", valueIdentifier: oEntry.identifier[0] });
			var oSent = oParameters.parameter[2].resource;
			assert.strictEqual(oSent.id, oEntry.id);
			assert.strictEqual(oSent.medicationReference.reference, oEntry.medicationReference.reference);
			assert.ok(DgmpFhir.extension(oSent, "https://gematik.de/fhir/epa-medication/StructureDefinition/emp-origin-medication-extension"), "server extension kept");
			assert.strictEqual(DgmpFhir.patientNoteText(oSent), "Mit Wasser einnehmen");
			assert.strictEqual(DgmpFhir.dosageText(oSent), "1-0-0-0 Stück");
		});
	});

	QUnit.test("$add-eml-entry and $link-emp", function (assert) {
		var oStatement = DgmpFhir.newManualStatement("X110624006");
		var oMedication = DgmpFhir.finishMedication(Object.assign(DgmpFhir.newMedication("EML"), { code: { text: "Penicillin V" } }));
		var oParameters = DgmpFhir.addEmlEntryParameters(oStatement, oMedication, { mode: "text", text: "1-1-1" }, TERMINOLOGY, "tmp-2");
		var oSt = oParameters.parameter[0].resource;
		assert.strictEqual(DgmpFhir.context(oSt), "MANUAL");
		assert.strictEqual(oSt.status, "unknown");
		assert.deepEqual(oSt.dosage, [{ text: "1-1-1" }]);
		assert.strictEqual(DgmpFhir.dosageText(oSt), "1-1-1");
		assert.strictEqual(oSt.medicationReference.reference, "Medication/tmp-2");
		assert.notOk(oSt.effectivePeriod.end, "empty end removed");
		assert.strictEqual(oParameters.parameter[1].resource.id, "tmp-2");
		assert.deepEqual(DgmpFhir.linkEmpParameters({ system: DgmpFhir.SYSTEM.empIdentifier, value: "e1" }).parameter[0].name, "medicationPlanIdentifier");
	});

	QUnit.module("DgmpFhir – header and errors");

	QUnit.test("X-Requesting-Organization is Base64 (UTF-8) of a TIOrganization", function (assert) {
		var sHeader = DgmpFhir.requestingOrganization({ identifier: { telematikId: "1-SMC-B-Testkarte-883110000141773" }, name: "Praxis Hünsch" });
		var aBytes = Uint8Array.from(atob(sHeader), function (c) { return c.charCodeAt(0); });
		var oOrganization = JSON.parse(new TextDecoder().decode(aBytes));
		assert.strictEqual(oOrganization.resourceType, "Organization");
		assert.deepEqual(oOrganization.identifier, [{ system: "https://gematik.de/fhir/sid/telematik-id", value: "1-SMC-B-Testkarte-883110000141773" }]);
		assert.strictEqual(oOrganization.name, "Praxis Hünsch", "umlaut survives");
	});

	QUnit.test("OperationOutcome of the reference environment", function (assert) {
		return json("chronology-conflict-operation-outcome.json").then(function (oOutcome) {
			var sText = JSON.stringify(oOutcome);
			assert.strictEqual(DgmpFhir.operationOutcomeCode(sText), "MEDSVC_EMP_CHRONOLOGY_ID_MISMATCH");
			assert.ok(DgmpFhir.operationOutcomeText(sText).indexOf("MEDSVC_EMP_CHRONOLOGY_ID_MISMATCH: The provided chronology") === 0);
			assert.strictEqual(DgmpFhir.operationOutcomeText("plain"), "plain");
		});
	});

	QUnit.module("MioDescriptor");

	QUnit.test("service, not a document", function (assert) {
		assert.strictEqual(MioDescriptor.id, "dgmp");
		assert.ok(MioDescriptor.service);
		assert.notOk(MioDescriptor.matches({}), "never matches a document");
		assert.strictEqual(MioDescriptor.viewName, "medunited.mio.dgmp.view.Dgmp");
	});
});
