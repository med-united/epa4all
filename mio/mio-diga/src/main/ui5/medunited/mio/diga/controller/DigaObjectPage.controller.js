/**
 * Object Page of the KBV MIO DiGA Toolkit. The view binds to the FHIR XML document (model "mio", XMLModel);
 * composed values (readings, members, references) come from the formatters below, which read the document.
 * New documents are filled from templates/ (mio/mio-diga/SPEC.md, chapter 5).
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"medunited/mio/common/fhir/FhirXml",
	"sap/ui/model/json/JSONModel"
], function (MioObjectPageController, FhirXml, JSONModel) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const TEMPLATES = "medunited/mio/diga/templates/";
	const KBV = "KBV_PR_MIO_DIGA_";
	const VITAL_SIGNS = ["Observation_Blood_Pressure", "Observation_Body_Height", "Observation_Body_Temperature",
		"Observation_Body_Weight", "Observation_Glucose_Concentration", "Observation_Head_Circumference",
		"Observation_Heart_Rate", "Observation_Peripheral_Oxygen_Saturation", "Observation_Respiratory_Rate"];
	const VITAL_SIGN_SECTION = "1184593002";
	const COMPONENTS = {
		"8480-6": "systolic", "271649006": "systolic",
		"8462-4": "diastolic", "271650006": "diastolic",
		"8478-0": "mean", "6797001": "mean"
	};

	function profile(oResource) {
		return FhirXml.value(oResource, "meta/profile");
	}

	function hasProfile(oResource, sName) {
		return profile(oResource).indexOf(KBV + sName) >= 0;
	}

	function children(oElement, sName) {
		return oElement ? Array.prototype.filter.call(oElement.children, (e) => e.localName === sName) : [];
	}

	function isType() {
		const aTypes = Array.prototype.slice.call(arguments);
		return (r) => aTypes.indexOf(r.localName) >= 0;
	}

	function isProfile() {
		const aNames = Array.prototype.slice.call(arguments);
		return (r) => aNames.some((s) => hasProfile(r, s));
	}

	function isNutritionIntake(r) {
		return hasProfile(r, "Observation_Nutrition_Intake") && !hasProfile(r, "Observation_Nutrition_Intake_Food_Composition_Types");
	}

	function isPracticeOrganization(r) {
		return r.localName === "Organization" && !hasProfile(r, "Organization_Manufacturer");
	}

	function isOtherDevice(r) {
		return r.localName === "Device" && !hasProfile(r, "Device_DIGA");
	}

	/**
	 * XMLModel resolves "/entry/7/resource/..." as [undefined] when entry 7 no longer exists and then fails on
	 * undefined.childNodes. This happens for nested list bindings (components, notes, answers) whose row context is
	 * still checked once after the document was replaced or an entry was deleted. A missing node has no children.
	 */
	function tolerateStaleContexts(oModel) {
		const fnChildren = oModel._getChildElementsByTagName;
		oModel._getChildElementsByTagName = function (oNode) {
			return oNode ? fnChildren.apply(this, arguments) : [];
		};
	}

	/**
	 * Sections of the Object Page that are only shown when the document has matching resources (SPECIFICATION.md 5.3);
	 * "edit": shown in the create mode. Each key becomes a formatter fmtHas<key>(editMode, error).
	 */
	const SECTIONS = {
		VitalSigns: { edit: true, match: isProfile.apply(null, VITAL_SIGNS) },
		Findings: { match: isProfile("Observation_Free") },
		Questionnaires: { match: isType("QuestionnaireResponse") },
		Assessments: { match: isProfile("Observation_Score_or_Assessment_by_Scale", "Observation_Functional_Assessment") },
		Activities: { match: isType("Procedure") },
		Nutrition: { match: isNutritionIntake },
		Factors: { match: isProfile("Observation_Life_Style_Factor", "Observation_Environmental_Factor") },
		Problems: { match: isType("Condition", "AllergyIntolerance") },
		Conditions: { match: isType("Condition") },
		Allergies: { match: isType("AllergyIntolerance") },
		Medication: { match: isType("MedicationStatement", "MedicationAdministration") },
		MedicationStatements: { match: isType("MedicationStatement") },
		MedicationAdministrations: { match: isType("MedicationAdministration") },
		Goals: { match: isType("Goal", "CarePlan") },
		GoalEntries: { match: isType("Goal") },
		CarePlans: { match: isType("CarePlan") },
		Appointments: { match: isType("Appointment", "Encounter") },
		AppointmentEntries: { match: isType("Appointment") },
		Encounters: { match: isType("Encounter") },
		Reports: { match: isProfile("Observation_Diary_Entry") },
		Attachments: { match: isType("DocumentReference") },
		Contacts: { edit: true, match: (r) => isType("Practitioner", "RelatedPerson")(r) || isPracticeOrganization(r) },
		Practitioners: { edit: true, match: isType("Practitioner") },
		Organizations: { edit: true, match: isPracticeOrganization },
		RelatedPersons: { match: isType("RelatedPerson") },
		Devices: { match: isOtherDevice }
	};

	const oPrototype = {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			tolerateStaleContexts(this.getView().getModel("mio"));
			// German displays and section codes of kbv.mio.diga (tools/generate_terminology.py)
			this.getView().setModel(new JSONModel(sap.ui.require.toUrl("medunited/mio/diga/model/terminology.json")), "terminology");
		},

		getI18nBundleName: function () {
			return "medunited.mio.diga.i18n.i18n";
		},

		getCreateTemplate: function () {
			return TEMPLATES + "diga-export.xml";
		},

		getAdditionalData: function () {
			return {
				Practitioner: ["telecom/value/@value"],
				Organization: [
					"address/line/@value",
					"address/postalCode/@value",
					"address/city/@value",
					"telecom/value/@value"
				]
			};
		},

		onCreated: function () {
			return this.onAddReading("body-weight");
		},

		/** Adds a reading of the kind (template observation-<kind>.xml) to the section "Vitalzeichen und Körpermaße". */
		onAddReading: function (sKind) {
			return this.loadTemplate(TEMPLATES + "observation-" + sKind + ".xml").then((sTemplate) => {
				const oDoc = this.getDocument();
				const oEntry = FhirXml.parseElement(oDoc, FhirXml.fill(sTemplate, { patient: FhirXml.fullUrl(oDoc, "Patient") }));
				FhirXml.addEntry(oDoc, oEntry, this._vitalSignSection(oDoc));
				this.getView().getModel("mio").refresh(true);
			});
		},

		onAddReadingSelected: function (oEvent) {
			return this.onAddReading(oEvent.getParameter("item").data("kind"));
		},

		onDeleteReading: function (oEvent) {
			const oContext = oEvent.getSource().getBindingContext("mio");
			FhirXml.removeEntry(this.getDocument(), oContext.getProperty("fullUrl/@value"));
			oContext.getModel().refresh(true);
		},

		beforeSave: function (oDoc) {
			const oBundle = this.getView().getModel("mioI18n").getResourceBundle();
			const aReadings = this._resources(oDoc).filter(SECTIONS.VitalSigns.match);
			if (!aReadings.length) {
				throw new Error(oBundle.getText("errNoReading"));
			}
			// values as FHIR decimals: decimal comma of German input becomes a point
			aReadings.forEach((oReading) => {
				Array.prototype.forEach.call(oReading.getElementsByTagNameNS(NS, "valueQuantity"), (oQuantity) => {
					const oValue = FhirXml.child(oQuantity, "value");
					const sValue = (oValue.getAttribute("value") || "").trim().replace(",", ".");
					if (!/^-?\d+(\.\d+)?$/.test(sValue)) {
						throw new Error(oBundle.getText("errInvalidValue", [this.fmtVitalSign(profile(oReading)), oValue.getAttribute("value")]));
					}
					oValue.setAttribute("value", sValue);
				});
			});
			const oComposition = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Composition"));
			const sStart = FhirXml.value(oComposition, "extension/valuePeriod/start");
			const sEnd = FhirXml.value(oComposition, "extension/valuePeriod/end");
			if (sStart && sEnd && sStart > sEnd) {
				throw new Error(oBundle.getText("errPeriod"));
			}
			// no software version: no Device.version (its type alone says nothing)
			const oDevice = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Device"));
			const oVersion = oDevice && FhirXml.child(oDevice, "version");
			if (oVersion && !FhirXml.value(oVersion, "value")) {
				oDevice.removeChild(oVersion);
			}
			// the Provenance documents who entered the readings (the practice, author agent)
			const oProvenance = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Provenance"));
			if (oProvenance) {
				children(oProvenance, "target").forEach((e) => oProvenance.removeChild(e));
				aReadings.forEach((oReading) => {
					const oTarget = oDoc.createElementNS(NS, "target");
					const oReference = oDoc.createElementNS(NS, "reference");
					oReference.setAttribute("value", FhirXml.value(oReading.parentNode.parentNode, "fullUrl"));
					oTarget.appendChild(oReference);
					oProvenance.insertBefore(oTarget, FhirXml.child(oProvenance, "recorded"));
				});
			}
		},

		// ---- formatters (this = controller) ----

		fmtDateTime: function (sValue) {
			const m = /T(\d{2}):(\d{2})/.exec(sValue || "");
			return this.fmtDate(sValue) + (m ? " " + m[1] + ":" + m[2] : "");
		},

		fmtPeriod: function (sStart, sEnd) {
			const sFrom = this.fmtDateTime(sStart);
			const sTo = this.fmtDateTime(sEnd);
			return sFrom && sTo && sFrom !== sTo ? sFrom + " – " + sTo : sFrom || sTo;
		},

		/** effective[x] / performed[x]: dateTime or Period */
		fmtEffective: function (sDateTime, sStart, sEnd) {
			return sDateTime ? this.fmtDateTime(sDateTime) : this.fmtPeriod(sStart, sEnd);
		},

		/** KVNR (kvid-10), otherwise the number of the old health card, of the Patient with the fullUrl */
		fmtKvnr: function (sFullUrl) {
			const oPatient = FhirXml.resolve(this.getDocument(), sFullUrl);
			const aIdentifiers = children(oPatient, "identifier").filter((e) => FhirXml.value(e, "system") !== "urn:ietf:rfc:3986");
			const oKvnr = aIdentifiers.find((e) => FhirXml.value(e, "system").indexOf("kvid-10") >= 0) || aIdentifiers[0];
			return oKvnr ? FhirXml.value(oKvnr, "value") : "";
		},

		/** name of a referenced person or organization, or the name of a Device (e.g. the DiGA as author) */
		fmtParty: function (sReference) {
			const oResource = FhirXml.resolve(this.getDocument(), sReference);
			if (oResource && oResource.localName === "Device") {
				return FhirXml.value(oResource, "deviceName/name");
			}
			return this.fmtReference(sReference);
		},

		/** manufacturer of a Device: DeviceDefinition.manufacturer[x] */
		fmtManufacturer: function (sDefinition) {
			const oDoc = this.getDocument();
			const oDefinition = FhirXml.resolve(oDoc, sDefinition);
			if (!oDefinition) {
				return "";
			}
			const oManufacturer = FhirXml.resolve(oDoc, FhirXml.value(oDefinition, "manufacturerReference/reference"));
			return FhirXml.value(oDefinition, "manufacturerString") || (oManufacturer ? FhirXml.value(oManufacturer, "name") : "");
		},

		/** German name of a vital sign profile, e.g. "Körpergewicht" */
		fmtVitalSign: function (sProfile) {
			const m = /KBV_PR_MIO_DIGA_(Observation_\w+?)(\||$)/.exec(sProfile || "");
			return m && VITAL_SIGNS.indexOf(m[1]) >= 0 ? this._text("vital_" + m[1].substring("Observation_".length)) : "";
		},

		fmtComponent: function (sCode) {
			return COMPONENTS[sCode] ? this._text("component_" + COMPONENTS[sCode]) : "";
		},

		/** value of an Observation (quantity, components such as systolic/diastolic, string, code, ...) */
		fmtObservationValue: function (sFullUrl) {
			return this._value(FhirXml.resolve(this.getDocument(), sFullUrl));
		},

		/** members of an Observation (hasMember), e.g. the nutrients of a meal: "Energy intake: 800 kcal; ..." */
		fmtMembers: function (sFullUrl) {
			const oDoc = this.getDocument();
			const oResource = FhirXml.resolve(oDoc, sFullUrl);
			return children(oResource, "hasMember").map((e) => this._describe(FhirXml.resolve(oDoc, FhirXml.value(e, "reference"))))
				.filter(Boolean).join("; ");
		},

		/** Observations that are part of the resource with the fullUrl (Observation.partOf), e.g. the distance of a run */
		fmtPartOf: function (sFullUrl) {
			const oDoc = this.getDocument();
			return this._resources(oDoc).filter((r) => r.localName === "Observation" &&
				children(r, "partOf").some((e) => FhirXml.value(e, "reference") === sFullUrl))
				.map((r) => this._describe(r)).join("; ");
		},

		/** title of a referenced entry: its code (display/text) */
		fmtEntryTitle: function (sReference) {
			const oResource = FhirXml.resolve(this.getDocument(), sReference);
			return oResource ? this._codeText(FhirXml.child(oResource, "code")) || oResource.localName : "";
		},

		/** title of the Questionnaire with the canonical URL (QuestionnaireResponse.questionnaire) */
		fmtQuestionnaire: function (sCanonical) {
			const sUrl = (sCanonical || "").split("|")[0];
			const oQuestionnaire = this._resources(this.getDocument())
				.find((r) => r.localName === "Questionnaire" && FhirXml.value(r, "url") === sUrl);
			return oQuestionnaire ? FhirXml.value(oQuestionnaire, "title") || FhirXml.value(oQuestionnaire, "name") : sCanonical || "";
		},

		/** question text of an answer: item.text of the Questionnaire(s) in the document with the linkId */
		fmtQuestionText: function (sLinkId) {
			const oItem = Array.prototype.find.call(this.getDocument().getElementsByTagNameNS(NS, "item"), (e) =>
				e.parentNode.localName === "Questionnaire" && FhirXml.value(e, "linkId") === sLinkId);
			return oItem ? FhirXml.value(oItem, "text") : "";
		},

		fmtNotConsumed: function (sValue) {
			return sValue === "true" ? " (" + this._text("notConsumed") + ")" : "";
		},

		/** German display of a code (ConceptMap KBV_CM_MIO_DIGA_Overview), otherwise its display */
		fmtGerman: function (sSystem, sCode, sDisplay) {
			const mGerman = this.getView().getModel("terminology").getProperty("/german") || {};
			return mGerman[sSystem + "|" + sCode] || sDisplay || sCode || "";
		},

		fmtAppointmentStatus: function (sCode) {
			return this.fmtGerman("http://hl7.org/fhir/appointmentstatus", sCode, sCode);
		},

		fmtActivityStatus: function (sCode) {
			return this.fmtGerman("http://hl7.org/fhir/care-plan-activity-status", sCode, sCode);
		},

		fmtGoalStatus: function (sCode) {
			return this._optionalText("goalStatus_", sCode);
		},

		fmtMedicationStatus: function (sCode) {
			return this._optionalText("medicationStatus_", sCode);
		},

		fmtAllergyType: function (sCode) {
			return this._optionalText("allergyType_", sCode);
		},

		fmtAllergyCategory: function (sCode) {
			return this._optionalText("allergyCategory_", sCode);
		},

		fmtCriticality: function (sCode) {
			return this._optionalText("criticality_", sCode);
		},

		/** label of an identifier system: Telematik-ID, LANR, ... */
		fmtIdentifierSystem: function (sSystem) {
			if (!sSystem) {
				return "";
			}
			if (sSystem.indexOf("telematik-id") >= 0) {
				return "Telematik-ID";
			}
			if (sSystem.indexOf("KBV_NS_Base_ANR") >= 0) {
				return "LANR";
			}
			return sSystem.indexOf("efn") >= 0 ? "EFN" : "";
		},

		/** business identifiers of the resource with the fullUrl (no RI uuid): "Telematik-ID 1-..., LANR 123456789" */
		fmtIdentifiers: function (sFullUrl) {
			return children(FhirXml.resolve(this.getDocument(), sFullUrl), "identifier")
				.filter((e) => FhirXml.value(e, "system") !== "urn:ietf:rfc:3986")
				.map((e) => (this.fmtIdentifierSystem(FhirXml.value(e, "system")) + " " + FhirXml.value(e, "value")).trim())
				.join(", ");
		},

		/** all telecom values of the resource with the fullUrl */
		fmtTelecom: function (sFullUrl) {
			return children(FhirXml.resolve(this.getDocument(), sFullUrl), "telecom").map((e) => FhirXml.value(e, "value"))
				.filter(Boolean).join(", ");
		},

		/** medicinal product of a Medication reference: code display (PZN first) or text */
		fmtMedication: function (sReference) {
			const oMedication = FhirXml.resolve(this.getDocument(), sReference);
			return oMedication ? this._codeText(FhirXml.child(oMedication, "code")) : "";
		},

		/** number of entries of the Composition (all sections) */
		fmtEntryCount: function () {
			const oDoc = this.getDocument();
			const oComposition = oDoc && oDoc.documentElement && FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Composition"));
			return oComposition ? String(Array.prototype.filter.call(oComposition.getElementsByTagNameNS(NS, "entry"),
				(e) => e.parentNode.localName === "section").length) : "0";
		},

		// ---- helpers ----

		_resources: function (oDoc) {
			const oDocument = oDoc || this.getDocument();
			if (!oDocument || !oDocument.documentElement) {
				return [];
			}
			return children(oDocument.documentElement, "entry").map((e) => {
				const oResource = FhirXml.child(e, "resource");
				return oResource && oResource.firstElementChild;
			}).filter(Boolean);
		},

		_vitalSignSection: function (oDoc) {
			return Array.prototype.find.call(oDoc.getElementsByTagNameNS(NS, "section"),
				(e) => FhirXml.value(e, "code/coding/code") === VITAL_SIGN_SECTION);
		},

		_codeText: function (oCodeableConcept) {
			if (!oCodeableConcept) {
				return "";
			}
			const oCoding = children(oCodeableConcept, "coding").find((e) => FhirXml.value(e, "display"));
			return (oCoding && FhirXml.value(oCoding, "display")) || FhirXml.value(oCodeableConcept, "text");
		},

		_quantity: function (oQuantity) {
			const sValue = FhirXml.value(oQuantity, "value");
			return sValue ? (sValue + " " + (FhirXml.value(oQuantity, "unit") || FhirXml.value(oQuantity, "code"))).trim() : "";
		},

		/** value[x] of an Observation or a component */
		_value: function (oElement) {
			if (!oElement) {
				return "";
			}
			const oValue = Array.prototype.find.call(oElement.children, (e) => e.localName.indexOf("value") === 0);
			if (!oValue) {
				const aComponents = children(oElement, "component").filter((c) => FhirXml.child(c, "valueQuantity"));
				const aCodes = aComponents.map((c) => COMPONENTS[FhirXml.value(c, "code/coding/code")]);
				if (aCodes.length === 2 && aCodes[0] === "systolic" && aCodes[1] === "diastolic") {
					return FhirXml.value(aComponents[0], "valueQuantity/value") + "/" + this._quantity(FhirXml.child(aComponents[1], "valueQuantity"));
				}
				return aComponents.map((c) => (this.fmtComponent(FhirXml.value(c, "code/coding/code")) || this._codeText(FhirXml.child(c, "code"))) +
					" " + this._value(c)).join(", ");
			}
			switch (oValue.localName) {
				case "valueQuantity":
					return this._quantity(oValue);
				case "valueCodeableConcept":
					return this._codeText(oValue);
				case "valueBoolean":
					return this._text(oValue.getAttribute("value") === "true" ? "yes" : "no");
				case "valueDateTime":
					return this.fmtDateTime(oValue.getAttribute("value"));
				case "valuePeriod":
					return this.fmtPeriod(FhirXml.value(oValue, "start"), FhirXml.value(oValue, "end"));
				case "valueRange":
					return [this._quantity(FhirXml.child(oValue, "low")), this._quantity(FhirXml.child(oValue, "high"))].join(" – ");
				default:
					return oValue.getAttribute("value") || "";
			}
		},

		/** "code: value" of a resource */
		_describe: function (oResource) {
			if (!oResource) {
				return "";
			}
			const sCode = this._codeText(FhirXml.child(oResource, "code"));
			const sValue = this._value(oResource);
			return sCode && sValue ? sCode + ": " + sValue : sCode || sValue;
		},

		_text: function (sKey, aArgs) {
			return this.getView().getModel("mioI18n").getResourceBundle().getText(sKey, aArgs);
		},

		/** i18n text of a code if the bundle has one, otherwise the code */
		_optionalText: function (sPrefix, sCode) {
			if (!sCode) {
				return "";
			}
			const oBundle = this.getView().getModel("mioI18n").getResourceBundle();
			const sKey = sPrefix + sCode.replace(/-/g, "_");
			return oBundle.hasText(sKey) ? oBundle.getText(sKey) : sCode;
		}
	};

	// fmtHas<Section>(editMode, error): visibility of the sections; the third part (any value of the document)
	// makes the binding run again after setDocument/refresh
	Object.keys(SECTIONS).forEach(function (sName) {
		const oSection = SECTIONS[sName];
		oPrototype["fmtHas" + sName] = function (bEditMode, sError) {
			if (sError) {
				return false;
			}
			if (bEditMode) {
				return !!oSection.edit;
			}
			return this._resources().some(oSection.match);
		};
	});

	return MioObjectPageController.extend("medunited.mio.diga.controller.DigaObjectPage", oPrototype);
});
