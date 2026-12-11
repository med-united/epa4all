/**
 * Pure functions on the FHIR resources of the ePA Medication Service (gematik IG epa-medication 1.3.0):
 * display rules (IG "Verarbeitungsregeln"), dosage (DosageDgMP, algorithm 1.0.1 of de.fhir.medication) and the
 * Parameters documents of the operations. No UI5 controls, no requests: used by the controller and the QUnit tests.
 * Specification: mio/mio-dgmp/SPEC.md
 */
sap.ui.define([], function () {
	"use strict";

	var EPA_MED = "https://gematik.de/fhir/epa-medication/StructureDefinition/";
	var URL = {
		context: EPA_MED + "context-extension",
		reasonPatientInstruction: EPA_MED + "reason-patient-instruction-extension",
		patientNote: EPA_MED + "patient-note-extension",
		isEmp: EPA_MED + "is-emp-extension",
		isEmpChronology: EPA_MED + "is-emp-chronology-extension",
		effectiveDosePeriod: "http://hl7.org/fhir/5.0/StructureDefinition/extension-MedicationRequest.effectiveDosePeriod",
		renderedDosageInstruction: "http://hl7.org/fhir/5.0/StructureDefinition/extension-MedicationRequest.renderedDosageInstruction",
		renderedDosageInstructionStatement: "http://hl7.org/fhir/5.0/StructureDefinition/extension-MedicationStatement.renderedDosageInstruction",
		generatedDosageInstructionsMeta: "http://ig.fhir.de/igs/medication/StructureDefinition/GeneratedDosageInstructionsMeta"
	};
	var SYSTEM = {
		kvid10: "http://fhir.de/sid/gkv/kvid-10",
		pzn: "http://fhir.de/CodeSystem/ifa/pzn",
		doseForm: "https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_KBV_DARREICHUNGSFORM",
		doseUnit: "https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_BMP_DOSIEREINHEIT",
		icd10gm: "http://fhir.de/CodeSystem/bfarm/icd-10-gm",
		empIdentifier: "https://gematik.de/fhir/sid/emp-identifier",
		telematikId: "https://gematik.de/fhir/sid/telematik-id"
	};
	var PROFILE = {
		empMedicationRequest: EPA_MED + "emp-medication-request",
		empMedication: EPA_MED + "emp-medication",
		epaMedication: EPA_MED + "epa-medication",
		epaMedicationStatement: EPA_MED + "epa-medication-statement",
		tiOrganization: "https://gematik.de/fhir/ti/StructureDefinition/ti-organization"
	};
	/** Order of the extensions of an eMP entry in the edit model: the form binds to /extension/<index>/value… */
	var EMP_EXTENSION_SLOTS = [
		{ url: URL.context, value: "valueCode" },
		{ url: URL.reasonPatientInstruction, value: "valueString" },
		{ url: URL.patientNote, value: "valueAnnotation" },
		{ url: URL.effectiveDosePeriod, value: "valuePeriod" },
		{ url: URL.renderedDosageInstruction, value: "valueMarkdown" },
		{ url: URL.generatedDosageInstructionsMeta, value: null }
	];
	/** Times of day of the four-part schema (morgens-mittags-abends-nachts) */
	var WHEN = ["MORN", "NOON", "EVE", "NIGHT"];
	var DOSAGE_KEYS = ["morning", "noon", "evening", "night"];

	function clone(o) {
		return o === undefined ? undefined : JSON.parse(JSON.stringify(o));
	}

	function extension(oElement, sUrl) {
		return ((oElement && oElement.extension) || []).find(function (oExtension) {
			return oExtension.url === sUrl;
		});
	}

	/** @returns the value[x] of the extension, whatever its type */
	function extensionValue(oElement, sUrl) {
		var oExtension = extension(oElement, sUrl);
		if (!oExtension) {
			return undefined;
		}
		var sKey = Object.keys(oExtension).find(function (s) {
			return s.indexOf("value") === 0;
		});
		return sKey ? oExtension[sKey] : undefined;
	}

	function coding(oCodeableConcept, sSystem) {
		return ((oCodeableConcept && oCodeableConcept.coding) || []).find(function (oCoding) {
			return oCoding.system === sSystem;
		});
	}

	function concept(oTerminologySection, sCode) {
		return ((oTerminologySection && oTerminologySection.concept) || oTerminologySection || []).find(function (c) {
			return c.code === sCode;
		});
	}

	/** German decimal: 0.5 -> "0,5" */
	function decimal(v) {
		return v === undefined || v === null || v === "" ? "" : String(v).replace(".", ",");
	}

	function quantity(oQuantity) {
		if (!oQuantity || oQuantity.value === undefined) {
			return "";
		}
		return (decimal(oQuantity.value) + " " + (oQuantity.unit || oQuantity.code || "")).trim();
	}

	function parseNumber(v) {
		if (v === undefined || v === null || v === "") {
			return 0;
		}
		var n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
		return isNaN(n) ? NaN : n;
	}

	/** Removes empty strings, nulls, empty objects and arrays and extensions without a value (deep, in place copy) */
	function prune(v) {
		if (Array.isArray(v)) {
			var a = v.map(prune).filter(function (x) {
				return x !== undefined;
			});
			return a.length ? a : undefined;
		}
		if (v && typeof v === "object") {
			var o = {};
			Object.keys(v).forEach(function (k) {
				var x = prune(v[k]);
				if (x !== undefined) {
					o[k] = x;
				}
			});
			if (o.url && Object.keys(o).length === 1) {
				return undefined; // extension without value and without sub-extensions
			}
			if (o.system && Object.keys(o).length === 1) {
				return undefined; // coding or identifier without code/value
			}
			return Object.keys(o).length ? o : undefined;
		}
		return v === "" || v === null ? undefined : v;
	}

	var DgmpFhir = {
		URL: URL,
		SYSTEM: SYSTEM,
		PROFILE: PROFILE,
		EMP_EXTENSION_SLOTS: EMP_EXTENSION_SLOTS,
		clone: clone,
		prune: prune,
		extension: extension,
		extensionValue: extensionValue,
		coding: coding,

		/* ---------------- display rules ---------------- */

		/** Medication.code.text, else the display of the PZN coding, else any coding display */
		medicationName: function (oMedication) {
			if (!oMedication || !oMedication.code) {
				return "";
			}
			var oPzn = coding(oMedication.code, SYSTEM.pzn);
			var oAny = (oMedication.code.coding || []).find(function (c) {
				return c.display;
			});
			return oMedication.code.text || (oPzn && oPzn.display) || (oAny && oAny.display) || "";
		},

		pzn: function (oMedication) {
			var oPzn = oMedication && coding(oMedication.code, SYSTEM.pzn);
			return oPzn ? oPzn.code : "";
		},

		/** Dose form: display of the KBV coding (terminology), else its code, else form.text */
		formText: function (oMedication, oTerminology) {
			var oForm = oMedication && oMedication.form;
			if (!oForm) {
				return "";
			}
			var oKbv = coding(oForm, SYSTEM.doseForm);
			if (oKbv) {
				var oConcept = oTerminology && concept(oTerminology.doseForm, oKbv.code);
				return oKbv.display || (oConcept && oConcept.display) || oKbv.code;
			}
			var oAny = (oForm.coding || [])[0];
			return oForm.text || (oAny && (oAny.display || oAny.code)) || "";
		},

		/** Active ingredients: itemCodeableConcept.text or coding display, joined by " / " */
		ingredientText: function (oMedication) {
			return ((oMedication && oMedication.ingredient) || []).map(function (oIngredient) {
				var oItem = oIngredient.itemCodeableConcept;
				var oCoding = oItem && (oItem.coding || []).find(function (c) {
					return c.display;
				});
				return (oItem && (oItem.text || (oCoding && oCoding.display))) || "";
			}).filter(Boolean).join(" / ");
		},

		/** Strength "5 mg" or "5 mg / 2 ml"; a denominator of 1 without unit is left out */
		strengthText: function (oMedication) {
			return ((oMedication && oMedication.ingredient) || []).map(function (oIngredient) {
				var oStrength = oIngredient.strength;
				if (!oStrength) {
					return "";
				}
				var sNumerator = quantity(oStrength.numerator);
				var oDenominator = oStrength.denominator;
				if (!sNumerator) {
					return "";
				}
				if (!oDenominator || (oDenominator.value === 1 && !oDenominator.unit)) {
					return sNumerator;
				}
				return sNumerator + " / " + quantity(oDenominator);
			}).filter(Boolean).join(" / ");
		},

		/** Dosage text: renderedDosageInstruction, else the free text of the dosages */
		dosageText: function (oResource) {
			if (!oResource) {
				return "";
			}
			var sRendered = extensionValue(oResource, URL.renderedDosageInstruction) ||
				extensionValue(oResource, URL.renderedDosageInstructionStatement);
			if (sRendered) {
				return sRendered;
			}
			var aDosage = oResource.dosageInstruction || oResource.dosage || [];
			return aDosage.map(function (d) {
				return d.text || "";
			}).filter(Boolean).join("; ");
		},

		reasonText: function (oMedicationRequest) {
			return extensionValue(oMedicationRequest, URL.reasonPatientInstruction) || "";
		},

		/** "I10.00 Benigne essentielle Hypertonie" from reasonCode (ICD-10-GM) */
		reasonCodeText: function (oMedicationRequest) {
			return ((oMedicationRequest && oMedicationRequest.reasonCode) || []).map(function (oReason) {
				var oIcd = coding(oReason, SYSTEM.icd10gm) || (oReason.coding || [])[0];
				return oIcd ? (oIcd.code + " " + (oIcd.display || "")).trim() : (oReason.text || "");
			}).filter(Boolean).join(", ");
		},

		patientNoteText: function (oMedicationRequest) {
			var oNote = extensionValue(oMedicationRequest, URL.patientNote);
			return (oNote && oNote.text) || "";
		},

		noteText: function (oResource) {
			return ((oResource && oResource.note) || []).map(function (n) {
				return n.text;
			}).filter(Boolean).join("\n");
		},

		effectiveDosePeriod: function (oMedicationRequest) {
			return extensionValue(oMedicationRequest, URL.effectiveDosePeriod) || {};
		},

		/** "planned" = status active with a start date after today (IG: geplant) */
		isPlanned: function (oMedicationRequest, sToday) {
			var oPeriod = DgmpFhir.effectiveDosePeriod(oMedicationRequest);
			return !!oMedicationRequest && oMedicationRequest.status === "active" && !!oPeriod.start &&
				oPeriod.start.substring(0, 10) > (sToday || DgmpFhir.today());
		},

		/** Context of a medication statement: PRESCRIPTION (Verordnung) or MANUAL (Nachtrag) */
		context: function (oResource) {
			return extensionValue(oResource, URL.context) || "";
		},

		/** Reference to the eMP entry of a medication statement (basedOn with is-emp = true) */
		empReference: function (oMedicationStatement) {
			var oBasedOn = ((oMedicationStatement && oMedicationStatement.basedOn) || []).find(function (b) {
				return extensionValue(b, URL.isEmp) === true;
			});
			return oBasedOn ? (oBasedOn.reference || (oBasedOn.identifier && oBasedOn.identifier.value) || "x") : "";
		},

		empIdentifier: function (oMedicationRequest) {
			return ((oMedicationRequest && oMedicationRequest.identifier) || []).find(function (i) {
				return i.system === SYSTEM.empIdentifier;
			});
		},

		/** id of a "Type/id" or "Type/id/_history/n" reference */
		referenceId: function (sReference) {
			return sReference ? sReference.split("/")[1] : undefined;
		},

		/** ICD-10-GM version of new codes: the current year (BfArM publishes one version per year) */
		icd10gmVersion: function () {
			return String(new Date().getFullYear());
		},

		today: function () {
			var d = new Date();
			return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
		},

		/** "2026-12-10" or a dateTime -> "10.12.2026" */
		date: function (s) {
			if (!s) {
				return "";
			}
			var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
			if (!m) {
				return s.substring(0, 4);
			}
			if (s.length > 10) {
				var d = new Date(s);
				return String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + "." +
					d.getFullYear() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
			}
			return m[3] + "." + m[2] + "." + m[1];
		},

		/* ---------------- dosage ---------------- */

		/**
		 * Reads the dosage of an eMP entry or a statement into the editor state.
		 * @returns {{mode: "schema"|"text"|"other", morning, noon, evening, night, unitCode, text}}
		 */
		readDosage: function (aDosage) {
			var oState = { mode: "schema", morning: "", noon: "", evening: "", night: "", unitCode: "1", text: "" };
			aDosage = aDosage || [];
			if (aDosage.length === 0) {
				return oState;
			}
			if (aDosage.length === 1 && aDosage[0].text && !aDosage[0].timing && !aDosage[0].doseAndRate) {
				oState.mode = "text";
				oState.text = aDosage[0].text;
				return oState;
			}
			var bSchema = aDosage.every(function (d) {
				var r = d.timing && d.timing.repeat;
				return r && r.when && r.when.length > 0 && r.when.every(function (w) {
					return WHEN.indexOf(w) >= 0;
				}) && (r.frequency || r.when.length) === r.when.length && (r.period || 1) === 1 && (r.periodUnit || "d") === "d" &&
					!r.boundsDuration && !d.text && d.doseAndRate && d.doseAndRate[0].doseQuantity;
			});
			if (!bSchema) {
				oState.mode = "other";
				return oState;
			}
			aDosage.forEach(function (d) {
				var oQuantity = d.doseAndRate[0].doseQuantity;
				d.timing.repeat.when.forEach(function (w) {
					oState[DOSAGE_KEYS[WHEN.indexOf(w)]] = decimal(oQuantity.value);
				});
				oState.unitCode = oQuantity.code || oState.unitCode;
			});
			return oState;
		},

		/** Rendering algorithm 1.0.1 for the four-part schema: "1-0-0,5-0 Stück" */
		renderSchema: function (oState, oTerminology) {
			var oUnit = concept(oTerminology && oTerminology.doseUnit, oState.unitCode);
			return DOSAGE_KEYS.map(function (k) {
				return decimal(parseNumber(oState[k]));
			}).join("-") + (oUnit ? " " + oUnit.display : "");
		},

		/** @returns error key of the editor state or undefined */
		validateDosage: function (oState) {
			if (oState.mode === "other") {
				return undefined;
			}
			if (oState.mode === "text") {
				return oState.text && oState.text.trim() ? undefined : "dosageMissing";
			}
			var aValues = DOSAGE_KEYS.map(function (k) {
				return parseNumber(oState[k]);
			});
			if (aValues.some(isNaN) || aValues.some(function (n) {
				return n < 0;
			})) {
				return "dosageInvalid";
			}
			return aValues.some(function (n) {
				return n > 0;
			}) ? undefined : "dosageMissing";
		},

		/**
		 * DosageDgMP from the editor state.
		 * @returns {{dosage: object[], rendered: string}} or undefined for mode "other" (keep the existing dosage)
		 */
		buildDosage: function (oState, oTerminology) {
			if (oState.mode === "other") {
				return undefined;
			}
			if (oState.mode === "text") {
				var sText = oState.text.trim();
				return { dosage: [{ text: sText }], rendered: sText };
			}
			var oUnit = concept(oTerminology && oTerminology.doseUnit, oState.unitCode) || { code: oState.unitCode, display: oState.unitCode };
			// TimingSingleDosageForWhen: one Dosage per distinct dose, listing all times of day with that dose
			var aDosage = [];
			DOSAGE_KEYS.forEach(function (k, i) {
				var n = parseNumber(oState[k]);
				if (!(n > 0)) {
					return;
				}
				var oSame = aDosage.find(function (d) {
					return d.doseAndRate[0].doseQuantity.value === n;
				});
				if (oSame) {
					oSame.timing.repeat.when.push(WHEN[i]);
					oSame.timing.repeat.frequency = oSame.timing.repeat.when.length;
					return;
				}
				aDosage.push({
					timing: { repeat: { frequency: 1, period: 1, periodUnit: "d", when: [WHEN[i]] } },
					doseAndRate: [{ doseQuantity: { value: n, unit: oUnit.display, system: SYSTEM.doseUnit, code: oUnit.code } }]
				});
			});
			return { dosage: aDosage, rendered: DgmpFhir.renderSchema(oState, oTerminology) };
		},

		/* ---------------- edit model ---------------- */

		/** Copy of an eMP entry with the extensions in the order of EMP_EXTENSION_SLOTS and empty form fields */
		normalizeEmpEntry: function (oMedicationRequest) {
			var oCopy = clone(oMedicationRequest) || {};
			var aOther = (oCopy.extension || []).filter(function (e) {
				return !EMP_EXTENSION_SLOTS.some(function (s) {
					return s.url === e.url;
				});
			});
			oCopy.extension = EMP_EXTENSION_SLOTS.map(function (oSlot) {
				var oExisting = extension(oMedicationRequest, oSlot.url);
				if (oExisting) {
					return clone(oExisting);
				}
				var oNew = { url: oSlot.url };
				if (oSlot.value === "valueAnnotation") {
					oNew.valueAnnotation = { text: "" };
				} else if (oSlot.value === "valuePeriod") {
					oNew.valuePeriod = { start: "", end: "" };
				} else if (oSlot.value) {
					oNew[oSlot.value] = "";
				}
				return oNew;
			}).concat(aOther);
			oCopy.extension[0].valueCode = "EMP";
			oCopy.extension[3].valuePeriod = oCopy.extension[3].valuePeriod || {};
			oCopy.reasonCode = oCopy.reasonCode && oCopy.reasonCode.length ? oCopy.reasonCode :
				[{ coding: [{ system: SYSTEM.icd10gm, code: "", display: "" }] }];
			oCopy.note = oCopy.note && oCopy.note.length ? oCopy.note : [{ text: "" }];
			return oCopy;
		},

		/** Empty EMPMedication for the create form */
		newMedication: function (sContext) {
			return {
				resourceType: "Medication",
				meta: { profile: [sContext === "EMP" ? PROFILE.empMedication : PROFILE.epaMedication] },
				extension: sContext === "EMP" ? [{ url: URL.context, valueCode: "EMP" }] : [],
				code: { coding: [{ system: SYSTEM.pzn, code: "" }], text: "" },
				status: "active",
				form: { coding: [{ system: SYSTEM.doseForm, code: "" }] },
				ingredient: [{
					itemCodeableConcept: { text: "" },
					strength: { numerator: { value: "", unit: "" }, denominator: { value: 1 } }
				}]
			};
		},

		/** New eMP entry (EMPMedicationRequest) for the patient */
		newEmpEntry: function (sKvid10, sToday) {
			return DgmpFhir.normalizeEmpEntry({
				resourceType: "MedicationRequest",
				meta: { profile: [PROFILE.empMedicationRequest] },
				status: "active",
				intent: "plan",
				subject: { identifier: { system: SYSTEM.kvid10, value: sKvid10 } },
				authoredOn: sToday || DgmpFhir.today(),
				dosageInstruction: []
			});
		},

		/** Medication of the form ready to send: numbers, no empty codings, ingredient only with a name */
		finishMedication: function (oMedication) {
			var oCopy = clone(oMedication);
			(oCopy.ingredient || []).forEach(function (oIngredient) {
				var oStrength = oIngredient.strength;
				if (oStrength && oStrength.numerator && oStrength.numerator.value !== "" && oStrength.numerator.value !== undefined) {
					oStrength.numerator.value = parseNumber(oStrength.numerator.value);
				} else {
					delete oIngredient.strength;
				}
			});
			oCopy.ingredient = (oCopy.ingredient || []).filter(function (oIngredient) {
				return oIngredient.itemCodeableConcept && oIngredient.itemCodeableConcept.text;
			});
			return prune(oCopy);
		},

		/**
		 * eMP entry of the form ready to send: dosage generated from the editor state, rendered text and
		 * GeneratedDosageInstructionsMeta set, empty slots removed.
		 */
		finishEmpEntry: function (oMedicationRequest, oDosageState, oTerminology) {
			var oCopy = clone(oMedicationRequest);
			var oBuilt = DgmpFhir.buildDosage(oDosageState, oTerminology);
			var oRendered = extension(oCopy, URL.renderedDosageInstruction);
			var iMeta = oCopy.extension.findIndex(function (e) {
				return e.url === URL.generatedDosageInstructionsMeta;
			});
			if (oBuilt) {
				oCopy.dosageInstruction = oBuilt.dosage;
				oRendered.valueMarkdown = oBuilt.rendered;
				oCopy.extension[iMeta] = {
					url: URL.generatedDosageInstructionsMeta,
					extension: [{ url: "algorithmVersion", valueString: "1.0.1" }, { url: "language", valueCode: "de-DE" }]
				};
			}
			(oCopy.reasonCode || []).forEach(function (oReason) {
				(oReason.coding || []).forEach(function (c) {
					if (!c.code) {
						delete c.system;
						delete c.display;
						delete c.version;
					} else if (c.system === SYSTEM.icd10gm && !c.version) {
						// CodingICD10GM: version (year of the ICD-10-GM) is mandatory
						c.version = DgmpFhir.icd10gmVersion();
					}
				});
			});
			return prune(oCopy);
		},

		/* ---------------- operation documents ---------------- */

		parameters: function (aParameter) {
			return { resourceType: "Parameters", parameter: aParameter.filter(Boolean) };
		},

		acknowledgedChronologyId: function (sChronologyId) {
			return sChronologyId ? { name: "acknowledgedChronologyId", valueId: sChronologyId } : null;
		},

		/** $add-emp-entry with a new EMPMedication (temporary id, referenced by the eMP entry) */
		addEmpEntryParameters: function (oMedication, oEmpEntry, sChronologyId, sTemporaryId) {
			var oMed = clone(oMedication);
			var oEntry = clone(oEmpEntry);
			oMed.id = sTemporaryId;
			oEntry.medicationReference = { reference: "Medication/" + sTemporaryId };
			return DgmpFhir.parameters([
				DgmpFhir.acknowledgedChronologyId(sChronologyId),
				{ name: "medication", part: [{ name: "resource", resource: oMed }] },
				{ name: "empEntry", resource: oEntry }
			]);
		},

		/** $add-emp-entry with a reference to a Medication already in the service (e.g. of an eML entry) */
		addEmpEntryWithReferenceParameters: function (sMedicationReference, oEmpEntry, sChronologyId) {
			var oEntry = clone(oEmpEntry);
			oEntry.medicationReference = { reference: sMedicationReference };
			return DgmpFhir.parameters([
				DgmpFhir.acknowledgedChronologyId(sChronologyId),
				{ name: "medication", part: [{ name: "reference", valueReference: { reference: sMedicationReference } }] },
				{ name: "empEntry", resource: oEntry }
			]);
		},

		/** $update-emp-entry: complete changed eMP entry plus its eMP identifier */
		updateEmpEntryParameters: function (oEmpEntry, sChronologyId) {
			return DgmpFhir.parameters([
				DgmpFhir.acknowledgedChronologyId(sChronologyId),
				{ name: "medicationPlanIdentifier", valueIdentifier: clone(DgmpFhir.empIdentifier(oEmpEntry)) },
				{ name: "empEntry", resource: clone(oEmpEntry) }
			]);
		},

		/**
		 * $link-emp / $unlink-emp on a medication statement. The link changes the eMP entry (new version), so the
		 * medication service (v-4.32, profiles 1.3.2) requires the chronology id here as well (else HTTP 409).
		 */
		linkEmpParameters: function (oEmpIdentifier, sChronologyId) {
			return DgmpFhir.parameters([
				DgmpFhir.acknowledgedChronologyId(sChronologyId),
				{ name: "medicationPlanIdentifier", valueIdentifier: clone(oEmpIdentifier) }
			]);
		},

		/** New medication statement (Nachtrag, context MANUAL) for $add-eml-entry */
		newManualStatement: function (sKvid10) {
			return {
				resourceType: "MedicationStatement",
				meta: { profile: [PROFILE.epaMedicationStatement] },
				extension: [
					{ url: URL.context, valueCode: "MANUAL" },
					{ url: URL.renderedDosageInstructionStatement, valueMarkdown: "" }
				],
				status: "unknown",
				subject: { identifier: { system: SYSTEM.kvid10, value: sKvid10 } },
				effectivePeriod: { start: DgmpFhir.today(), end: "" },
				dosage: []
			};
		},

		/** $add-eml-entry: statement with dosage of the editor state and its medication (temporary id) */
		addEmlEntryParameters: function (oStatement, oMedication, oDosageState, oTerminology, sTemporaryId) {
			var oSt = clone(oStatement);
			var oMed = clone(oMedication);
			var oBuilt = DgmpFhir.buildDosage(oDosageState, oTerminology);
			oMed.id = sTemporaryId;
			oSt.medicationReference = { reference: "Medication/" + sTemporaryId };
			if (oBuilt) {
				oSt.dosage = oBuilt.dosage;
				extension(oSt, URL.renderedDosageInstructionStatement).valueMarkdown = oBuilt.rendered;
				oSt.extension.push({
					url: URL.generatedDosageInstructionsMeta,
					extension: [{ url: "algorithmVersion", valueString: "1.0.1" }, { url: "language", valueCode: "de-DE" }]
				});
			}
			return DgmpFhir.parameters([
				{ name: "medicationStatement", resource: prune(oSt) },
				{ name: "medication", resource: oMed }
			]);
		},

		/** @returns the resource of an output parameter */
		outputResource: function (oParameters, sName) {
			var oParameter = ((oParameters && oParameters.parameter) || []).find(function (p) {
				return p.name === sName;
			});
			return oParameter && oParameter.resource;
		},

		/* ---------------- headers, errors ---------------- */

		/**
		 * X-Requesting-Organization: Base64 of a TIOrganization with Telematik-ID and name of the SMC-B
		 * (organization of medunited.mio.common.MioContext: { identifier: { telematikId }, name })
		 */
		requestingOrganization: function (oOrganization) {
			var oResource = {
				resourceType: "Organization",
				meta: { profile: [PROFILE.tiOrganization] },
				identifier: [{ system: SYSTEM.telematikId, value: oOrganization.identifier.telematikId }],
				name: oOrganization.name
			};
			var aBytes = new TextEncoder().encode(JSON.stringify(oResource));
			var sBinary = "";
			aBytes.forEach(function (b) {
				sBinary += String.fromCharCode(b);
			});
			return btoa(sBinary);
		},

		/** "MEDSVC_…: diagnostics" of an OperationOutcome (response text), else the text itself */
		operationOutcomeText: function (sResponseText) {
			try {
				var oOutcome = JSON.parse(sResponseText);
				return (oOutcome.issue || []).map(function (oIssue) {
					var oCoding = oIssue.details && (oIssue.details.coding || [])[0];
					return [oCoding && oCoding.code, oIssue.diagnostics || (oCoding && oCoding.display) ||
						(oIssue.details && oIssue.details.text)].filter(Boolean).join(": ");
				}).join("\n") || sResponseText;
			} catch (e) {
				return sResponseText || "";
			}
		},

		operationOutcomeCode: function (sResponseText) {
			try {
				var oIssue = (JSON.parse(sResponseText).issue || [])[0];
				return oIssue && oIssue.details && oIssue.details.coding && oIssue.details.coding[0].code;
			} catch (e) {
				return undefined;
			}
		}
	};

	return DgmpFhir;
});
