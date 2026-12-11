/**
 * Object Page of the KBV MIO Patientenkurzakte (Notfalldatensatz NFD and Datensatz persoenliche Erklaerungen DPE).
 * The view binds to the FHIR XML document (model "mio", XMLModel); new Notfalldatensaetze are filled from templates/
 * (mio/mio-epka/SPEC.md, chapter 5).
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/common/AuthorStore",
	"sap/ui/model/json/JSONModel"
], function (MioObjectPageController, FhirXml, AuthorStore, JSONModel) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const TEMPLATES = "medunited/mio/epka/templates/";
	const KBV = "https://fhir.kbv.de/StructureDefinition/";
	const STREET = "http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-streetName";
	const HOUSE_NUMBER = "http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-houseNumber";
	const DATA_ABSENT = "http://hl7.org/fhir/StructureDefinition/data-absent-reason";
	const ICD10 = "http://fhir.de/CodeSystem/dimdi/icd-10-gm";
	const PZN = "http://fhir.de/CodeSystem/ifa/pzn";
	const MEDICATION_NAME = KBV + "KBV_EX_MIO_NFD_Medication_Name";
	/** Composition section codes of KBV_PR_MIO_NFD_Composition_NFD that the create mode fills */
	const SECTION = { allergyIntolerance: "722446000", condition: "29548-5", medicationStatement: "736378000" };
	/**
	 * Zusatzdaten (SPECIFICATION.md 5.6) and the resource that carries them: the NFD has no Organization resource for
	 * the author, the address of the SMC-B is the address of the Practitioner (KBV_PR_MIO_NFD_Practitioner).
	 */
	const ADDITIONAL_RESOURCE = { Practitioner: "Practitioner", Organization: "Practitioner" };

	function children(oElement, sName) {
		return oElement ? Array.prototype.filter.call(oElement.children, (e) => e.localName === sName) : [];
	}

	function extension(oElement, sUrl) {
		return children(oElement, "extension").find((e) => e.getAttribute("url") === sUrl);
	}

	function profileOf(oResource) {
		return FhirXml.value(oResource, "meta/profile");
	}

	/** "Musterstr. 1a" → ["Musterstr.", "1a"]; without a house number the whole line is the street */
	function splitLine(sLine) {
		const m = /^(.*?)\s+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)$/.exec((sLine || "").trim());
		return m ? [m[1], m[2]] : [(sLine || "").trim(), ""];
	}

	/** PZN (8 digits): check digit = sum of the first seven digits times 1..7, modulo 11 (10 is not allowed) */
	function isPzn(sPzn) {
		if (!/^\d{8}$/.test(sPzn)) {
			return false;
		}
		let iSum = 0;
		for (let i = 0; i < 7; i++) {
			iSum += Number(sPzn[i]) * (i + 1);
		}
		return iSum % 11 === Number(sPzn[7]);
	}

	return MioObjectPageController.extend("medunited.mio.epka.controller.EpkaObjectPage", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			// Deleting a row shifts the /entry indices; nested list bindings of rows that are about to be removed are
			// still updated once with their old context (e.g. /entry/12/resource/MedicationStatement/dosage/0), and the
			// XMLModel fails on a missing indexed node. Missing nodes resolve to "no children" instead.
			const oModel = this.getView().getModel("mio");
			const fnChildren = oModel._getChildElementsByTagName;
			oModel._getChildElementsByTagName = function (oNode, sName) {
				return oNode ? fnChildren.call(this, oNode, sName) : [];
			};
			// reactions and person/institution codes of kbv.mio.patientenkurzakte (tools/generate_terminology.py)
			this.getView().setModel(new JSONModel(sap.ui.require.toUrl("medunited/mio/epka/model/terminology.json")), "terminology");
		},

		getI18nBundleName: function () {
			return "medunited.mio.epka.i18n.i18n";
		},

		getCreateTemplate: function () {
			return TEMPLATES + "epka-nfd.xml";
		},

		getAdditionalData: function () {
			return {
				Practitioner: ["telecom/value/@value"],
				Organization: ["address/postalCode/@value", "address/city/@value"]
			};
		},

		/**
		 * Like the base implementation, but the Zusatzdaten of the SMC-B (Organization) live in the Practitioner
		 * resource (ADDITIONAL_RESOURCE); they are still stored under the Telematik-ID of the SMC-B.
		 */
		_forEachAdditional: function (fnCallback) {
			const oDoc = this.getDocument();
			const mAdditional = this.getAdditionalData();
			Object.keys(mAdditional).forEach((sType) => {
				const sBase = FhirXml.resourcePath(oDoc, ADDITIONAL_RESOURCE[sType] || sType);
				const oContext = this._mCreateContext[sType.charAt(0).toLowerCase() + sType.substring(1)] || {};
				const sTelematikId = oContext.identifier && oContext.identifier.telematikId;
				if (!sBase || !sTelematikId) {
					return;
				}
				const mStored = AuthorStore.load(sType, sTelematikId);
				mAdditional[sType].forEach(function (sKey) {
					fnCallback(sBase + "/" + sKey, sKey, mStored, sType, sTelematikId);
				});
			});
		},

		/** street name and house number of the address lines from the line of the SMC-B; a first diagnosis row */
		onCreated: function () {
			const oDoc = this.getDocument();
			Array.prototype.forEach.call(oDoc.getElementsByTagNameNS(NS, "line"), function (oLine) {
				const aParts = splitLine(oLine.getAttribute("value"));
				FhirXml.child(extension(oLine, STREET), "valueString").setAttribute("value", aParts[0]);
				FhirXml.child(extension(oLine, HOUSE_NUMBER), "valueString").setAttribute("value", aParts[1]);
			});
			this.getView().getModel("mio").refresh(true);
			return this.onAddCondition();
		},

		// ---- entries of the create mode ----

		_addEntry: function (sTemplate, sSection, mData) {
			return this.loadTemplate(TEMPLATES + sTemplate).then((sXml) => {
				const oDoc = this.getDocument();
				const oEntry = FhirXml.parseElement(oDoc, FhirXml.fill(sXml, Object.assign({ patient: FhirXml.fullUrl(oDoc, "Patient") }, mData)));
				FhirXml.addEntry(oDoc, oEntry, sSection && this._section(oDoc, sSection));
				return oEntry;
			});
		},

		_section: function (oDoc, sCode) {
			const oComposition = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Composition"));
			return children(oComposition, "section").find((s) => FhirXml.value(s, "code/coding/code") === sCode);
		},

		onAddCondition: function () {
			return this._addEntry("condition-entry.xml", SECTION.condition).then(() => this.getView().getModel("mio").refresh(true));
		},

		onAddAllergy: function () {
			return this._addEntry("allergy-entry.xml", SECTION.allergyIntolerance).then(() => this.getView().getModel("mio").refresh(true));
		},

		/** a MedicationStatement (referenced by the section) and its Medication */
		onAddMedication: function () {
			const sMedication = FhirXml.uuid();
			return this._addEntry("medication-entry.xml", null, { medication: sMedication })
				.then(() => this._addEntry("medication-statement-entry.xml", SECTION.medicationStatement, { medication: "urn:uuid:" + sMedication }))
				.then(() => this.getView().getModel("mio").refresh(true));
		},

		/** delete button of a row: the entry, its section reference and, for a medication, the Medication */
		onDeleteEntry: function (oEvent) {
			const oContext = oEvent.getSource().getBindingContext("mio");
			const oDoc = this.getDocument();
			const sMedication = oContext.getProperty("resource/MedicationStatement/medicationReference/reference/@value");
			FhirXml.removeEntry(oDoc, oContext.getProperty("fullUrl/@value"));
			if (sMedication) {
				FhirXml.removeEntry(oDoc, sMedication);
			}
			oContext.getModel().refresh(true);
		},

		onReactionChange: function (oEvent) {
			const oComboBox = oEvent.getSource();
			const sPath = oComboBox.getBindingContext("mio").getPath() + "/resource/AllergyIntolerance/reaction/manifestation/coding";
			const oReaction = this.getView().getModel("terminology").getProperty("/reactions")
				.find((r) => r.code === oComboBox.getSelectedKey()) || { system: "http://snomed.info/sct" };
			this.setCoding(sPath, oReaction);
		},

		/** name or PZN of the Medication of a MedicationStatement row (the Medication is a separate entry) */
		onMedicationChange: function (oEvent) {
			const oInput = oEvent.getSource();
			const sReference = oInput.getBindingContext("mio").getProperty("resource/MedicationStatement/medicationReference/reference/@value");
			const sPath = this._entryPath(sReference) + "/resource/Medication";
			const oModel = this.getView().getModel("mio");
			const sValue = oInput.getValue().trim();
			if (oInput.data("field") === "pzn") {
				oModel.setProperty(sPath + "/code/coding/code/@value", sValue);
			} else {
				// the name is the display of the PZN coding as well (Coding.display 1..1)
				oModel.setProperty(sPath + "/extension/valueString/@value", sValue);
				oModel.setProperty(sPath + "/code/coding/display/@value", sValue);
			}
			// the name/PZN formatters bind the unchanged medicationReference: re-run them (display after upload)
			oModel.refresh(true);
		},

		_entryPath: function (sFullUrl) {
			const oDoc = this.getDocument();
			const i = children(oDoc.documentElement, "entry").findIndex((e) => FhirXml.value(e, "fullUrl") === sFullUrl);
			return i < 0 ? undefined : "/entry/" + i;
		},

		/**
		 * Address lines from street name and house number, Ablageort of the consent as text; empty notes,
		 * data-absent-reason where a value was given, sections without entries (cmp-2) are removed.
		 */
		beforeSave: function (oDoc) {
			const oBundle = this.getView().getModel("mioI18n").getResourceBundle();
			if (!oDoc.getElementsByTagNameNS(NS, "Consent").length) {
				throw new Error(oBundle.getText("errNoConsent"));
			}
			Array.prototype.forEach.call(oDoc.getElementsByTagNameNS(NS, "line"), function (oLine) {
				const oStreet = extension(oLine, STREET);
				const oNumber = extension(oLine, HOUSE_NUMBER);
				if (!oStreet || !oNumber) {
					return; // a line without parts is kept as it is
				}
				const sStreet = FhirXml.value(oStreet, "valueString").trim();
				const sNumber = FhirXml.value(oNumber, "valueString").trim();
				if (!!sStreet !== !!sNumber) {
					throw new Error(oBundle.getText("errStreetAndNumber"));
				}
				oLine.setAttribute("value", sStreet && sStreet + " " + sNumber);
			});
			Array.prototype.forEach.call(oDoc.getElementsByTagNameNS(NS, "sourceReference"), function (oSource) {
				const oAddress = FhirXml.child(FhirXml.child(FhirXml.child(oSource, "display"), "extension"), "valueAddress");
				if (oAddress) {
					const sLine = FhirXml.value(oAddress, "line");
					const sCity = [FhirXml.value(oAddress, "postalCode"), FhirXml.value(oAddress, "city")].filter(Boolean).join(" ");
					FhirXml.child(oSource, "display").setAttribute("value", [sLine, sCity, FhirXml.value(oAddress, "country")].filter(Boolean).join(", "));
				}
			});
			Array.prototype.forEach.call(oDoc.getElementsByTagNameNS(NS, "Medication"), function (oMedication) {
				const sPzn = FhirXml.value(oMedication, "code/coding/code");
				if (FhirXml.value(oMedication, "code/coding/system") === PZN && !isPzn(sPzn)) {
					throw new Error(oBundle.getText("errInvalidPzn", [sPzn]));
				}
			});
			// optional notes of the template
			Array.prototype.slice.call(oDoc.getElementsByTagNameNS(NS, "Observation")).forEach(function (oObservation) {
				if (!FhirXml.value(oObservation, "valueString").trim()) {
					FhirXml.removeEntry(oDoc, FhirXml.value(oObservation.parentNode.parentNode, "fullUrl"));
				}
			});
			Array.prototype.forEach.call(oDoc.getElementsByTagNameNS(NS, "manifestation"), function (oManifestation) {
				if (FhirXml.value(oManifestation, "coding/code") && extension(oManifestation, DATA_ABSENT)) {
					oManifestation.removeChild(extension(oManifestation, DATA_ABSENT));
				}
			});
			Array.prototype.forEach.call(oDoc.getElementsByTagNameNS(NS, "dosage"), function (oDosage) {
				if (FhirXml.value(oDosage, "text").trim() && extension(oDosage, DATA_ABSENT)) {
					oDosage.removeChild(extension(oDosage, DATA_ABSENT));
				}
			});
			const oComposition = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Composition"));
			children(oComposition, "section").filter((s) => !children(s, "entry").length).forEach((s) => oComposition.removeChild(s));
		},

		// ---- formatters (part: any value of the document, so they run again after refresh) ----

		_resources: function (sType, aProfiles) {
			const oDoc = this.getDocument();
			if (!oDoc || !oDoc.documentElement) {
				return [];
			}
			return Array.prototype.filter.call(oDoc.getElementsByTagNameNS(NS, sType), function (oResource) {
				return oResource.parentNode && oResource.parentNode.localName === "resource" &&
					(!aProfiles || aProfiles.some((s) => profileOf(oResource).indexOf(KBV + s + "|") === 0));
			});
		},

		_visible: function (bEditMode, sError, iCount, bInEditMode) {
			return !sError && (bEditMode ? !!bInEditMode : iCount > 0);
		},

		/** NFD or DPE (Composition profile) */
		fmtIsDpe: function (sProfile) {
			return (sProfile || "").indexOf(KBV + "KBV_PR_MIO_DPE_Composition_DPE") === 0;
		},

		fmtKind: function (sProfile) {
			return this._text(this.fmtIsDpe(sProfile) ? "kindDpe" : "kindNfd");
		},

		fmtConditionCount: function () {
			return String(this._resources("Condition", ["KBV_PR_MIO_NFD_Condition"]).length);
		},

		fmtMedicationCount: function () {
			return String(this._resources("MedicationStatement").length);
		},

		fmtAllergyCount: function () {
			return String(this._resources("AllergyIntolerance").length);
		},

		fmtHasConsent: function (bEditMode, sError) {
			return this._visible(bEditMode, sError, this._resources("Consent").length, true);
		},

		fmtHasCondition: function (bEditMode, sError) {
			return this._visible(bEditMode, sError, this._resources("Condition", ["KBV_PR_MIO_NFD_Condition"]).length, true);
		},

		fmtHasMedication: function (bEditMode, sError) {
			return this._visible(bEditMode, sError, this._resources("MedicationStatement").length + this._resources("Medication", ["KBV_PR_MIO_NFD_Medication_Recipe"]).length, true);
		},

		fmtHasAllergy: function (bEditMode, sError) {
			return this._visible(bEditMode, sError, this._resources("AllergyIntolerance").length, true);
		},

		fmtHasRisk: function (bEditMode, sError) {
			return this._visible(bEditMode, sError, this._resources("Condition",
				["KBV_PR_MIO_NFD_Condition_Communication_Disorder", "KBV_PR_MIO_NFD_Condition_Runaway_Risk"]).length, false);
		},

		fmtHasDevice: function (bEditMode, sError) {
			return this._visible(bEditMode, sError, this._resources("Device").length, false);
		},

		fmtHasProcedure: function (bEditMode, sError) {
			return this._visible(bEditMode, sError, this._resources("Procedure").length, false);
		},

		fmtHasPregnancy: function (bEditMode, sError) {
			return this._visible(bEditMode, sError, this._resources("Observation",
				["KBV_PR_MIO_NFD_Observation_Pregnancy_Status", "KBV_PR_MIO_NFD_Observation_Pregnancy_Calculated_Delivery_Date"]).length, false);
		},

		fmtHasNote: function (bEditMode, sError) {
			return this._visible(bEditMode, sError, this._resources("Observation",
				["KBV_PR_MIO_NFD_Observation_Note", "KBV_PR_MIO_NFD_Observation_Voluntary_Additional_Information"]).length, true);
		},

		fmtHasRelatedPerson: function (bEditMode, sError) {
			return this._visible(bEditMode, sError, this._resources("RelatedPerson").length, false);
		},

		fmtHasPractitionerRole: function (bEditMode, sError) {
			return this._visible(bEditMode, sError, this._resources("PractitionerRole").length, false);
		},

		/** Composition.author: person and organization (PractitionerRole.organization is display only in the NFD) */
		fmtAuthor: function (sReference) {
			const oResource = FhirXml.resolve(this.getDocument(), sReference);
			if (!oResource) {
				return sReference ? sReference : this._text("authorUnknown");
			}
			if (oResource.localName === "PractitionerRole") {
				return [this.fmtReference(FhirXml.value(oResource, "practitioner/reference")),
					FhirXml.value(oResource, "organization/display") || this.fmtReference(FhirXml.value(oResource, "organization/reference"))]
					.filter(Boolean).join(", ");
			}
			return this.fmtReference(sReference);
		},

		/** kind of a Consent: German text of the declaration type (SNOMED/LOINC code of policyRule) */
		fmtPolicyRule: function (sCode, sGerman, sDisplay) {
			const oModel = this.getView().getModel("mioI18n");
			const oBundle = oModel && oModel.getResourceBundle();
			return oBundle && oBundle.hasText("policyRule_" + sCode) ? oBundle.getText("policyRule_" + sCode) : sGerman || sDisplay || "";
		},

		/** name of a person of Consent.provision.actor: display or the referenced RelatedPerson */
		fmtActor: function (sDisplay, sReference) {
			return sDisplay || this.fmtReference(sReference);
		},

		/** Medication of a MedicationStatement: trade name, else the PZN display, else the free text of a recipe */
		fmtMedicationName: function (sReference) {
			const oMedication = FhirXml.resolve(this.getDocument(), sReference);
			if (!oMedication) {
				return "";
			}
			const oName = extension(oMedication, MEDICATION_NAME);
			return (oName && FhirXml.value(oName, "valueString")) || FhirXml.value(oMedication, "code/coding/display") ||
				FhirXml.value(oMedication, "code/text");
		},

		fmtMedicationPzn: function (sReference) {
			const oMedication = FhirXml.resolve(this.getDocument(), sReference);
			const oCoding = oMedication && children(FhirXml.child(oMedication, "code"), "coding").find((c) => FhirXml.value(c, "system") === PZN);
			return oCoding ? FhirXml.value(oCoding, "code") : "";
		},

		/** PZN display of the Medication, shown below the trade name when it differs */
		fmtMedicationProduct: function (sReference) {
			const oMedication = FhirXml.resolve(this.getDocument(), sReference);
			const sDisplay = oMedication ? FhirXml.value(oMedication, "code/coding/display") : "";
			return sDisplay !== this.fmtMedicationName(sReference) ? sDisplay : "";
		},

		/** ICD-10-GM code of a diagnosis (Condition.code.coding sliced by system) */
		fmtIcd: function (sFullUrl) {
			const oCondition = FhirXml.resolve(this.getDocument(), sFullUrl);
			const oCoding = oCondition && children(FhirXml.child(oCondition, "code"), "coding").find((c) => FhirXml.value(c, "system") === ICD10);
			return oCoding ? FhirXml.value(oCoding, "code") : "";
		},

		/** implantation date of a Device: DeviceUseStatement.timingPeriod (extension Date_Implantation or start) */
		fmtImplantDate: function (sDeviceFullUrl) {
			const oStatement = this._resources("DeviceUseStatement").find((s) => FhirXml.value(s, "device/reference") === sDeviceFullUrl);
			if (!oStatement) {
				return "";
			}
			const oPeriod = FhirXml.child(oStatement, "timingPeriod");
			const oDate = extension(oPeriod, KBV + "KBV_EX_MIO_NFD_Date_Implantation");
			return this.fmtDate(FhirXml.value(oPeriod, "start")) || (oDate && FhirXml.value(oDate, "valueString")) || "";
		},

		/** value of an Observation: German display or display of valueCodeableConcept, or valueDateTime */
		fmtObservationValue: function (sGerman, sDisplay, sDateTime) {
			return sGerman || sDisplay || this.fmtDate(sDateTime);
		},

		/** FHIR date or free text (onsetString, performedString) */
		fmtDateOrText: function (sDate, sText) {
			return this.fmtDate(sDate) || sText || "";
		},

		/** postal code and city */
		fmtCity: function (sPostalCode, sCity) {
			return [sPostalCode, sCity].filter(Boolean).join(" ");
		},

		/** text of the library; "" while onInit of the base controller is still setting the models */
		_text: function (sKey, aArgs) {
			const oModel = this.getView().getModel("mioI18n");
			return oModel ? oModel.getResourceBundle().getText(sKey, aArgs) : "";
		}
	});
});
