/**
 * Object Page of the eAU (Arbeitsunfähigkeitsbescheinigung, kbv.ita.eau). The view binds to the FHIR XML document
 * (model "mio", XMLModel); new documents (kbv.ita.eau 1.2) are filled from templates/ (mio/mio-eau/SPEC.md, chapter 5).
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"medunited/mio/common/fhir/FhirXml",
	"sap/ui/model/json/JSONModel"
], function (MioObjectPageController, FhirXml, JSONModel) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const TEMPLATES = "medunited/mio/eau/templates/";
	const KBV = "https://fhir.kbv.de/StructureDefinition/";
	const PROFILE = {
		icd: KBV + "KBV_PR_EAU_Condition_ICD",
		text: KBV + "KBV_PR_EAU_Condition_Text",
		au: KBV + "KBV_PR_EAU_Condition_AU",
		step: KBV + "KBV_PR_EAU_ServiceRequest_steps"
	};
	const URL = {
		certainty: "http://fhir.de/StructureDefinition/icd-10-gm-diagnosesicherheit",
		streetName: "http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-streetName",
		houseNumber: "http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-houseNumber"
	};
	const AU_TYPE = "https://fhir.kbv.de/CodeSystem/KBV_CS_EAU_AU_Type";
	/** Diagnosesicherheit → Condition.clinicalStatus / verificationStatus (KBV examples; A: refuted without clinicalStatus) */
	const CERTAINTY_STATUS = {
		G: ["active", "confirmed"],
		V: ["active", "provisional"],
		Z: ["resolved", "confirmed"],
		A: [null, "refuted"]
	};
	/** ServiceRequest_steps only for PKV insured persons (constraint eau-angabeStationaereHeilbehandlungPKV) */
	const PKV_ONLY_STEPS = ["stationaere_heilbehandlung"];
	const MAX_DIAGNOSES = 6;

	function children(oElement, sName) {
		return oElement ? Array.prototype.filter.call(oElement.children, (e) => e.localName === sName) : [];
	}

	function profileOf(oResource) {
		return FhirXml.value(oResource, "meta/profile");
	}

	/** resources of the document whose profile starts with the canonical URL */
	function resourcesByProfile(oDoc, sProfile) {
		if (!oDoc || !oDoc.documentElement) {
			return [];
		}
		return children(oDoc.documentElement, "entry")
			.map((e) => { const oResource = FhirXml.child(e, "resource"); return oResource && oResource.firstElementChild; })
			.filter((r) => r && profileOf(r).indexOf(sProfile) === 0);
	}

	function fullUrlOf(oResource) {
		return FhirXml.value(oResource.parentNode.parentNode, "fullUrl");
	}

	return MioObjectPageController.extend("medunited.mio.eau.controller.EauObjectPage", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			// code lists of kbv.ita.eau / kbv.ita.for / KBV Schluesseltabellen (tools/generate_terminology.py)
			const oTerminology = new JSONModel(sap.ui.require.toUrl("medunited/mio/eau/model/terminology.json"));
			this.getView().setModel(oTerminology, "terminology");
		},

		getI18nBundleName: function () {
			return "medunited.mio.eau.i18n.i18n";
		},

		getCreateTemplate: function () {
			return TEMPLATES + "eau.xml";
		},

		/** Identifier order of the template: 0 = Telematik-ID (card), 1 = LANR / BSNR (not on the card). */
		getAdditionalData: function () {
			return {
				Practitioner: [
					"identifier/1/value/@value",
					"qualification/0/code/coding/code/@value",
					"qualification/1/code/text/@value"
				],
				Organization: [
					"identifier/1/value/@value",
					"telecom/value/@value",
					"address/line/@value",
					"address/postalCode/@value",
					"address/city/@value"
				]
			};
		},

		/** Defaults that additional data may override, the payor type of the context and the first diagnosis. */
		onCreated: function () {
			const oDoc = this.getDocument();
			const oModel = this.getView().getModel("mio");
			const sQualification = FhirXml.resourcePath(oDoc, "Practitioner") + "/qualification/0/code/coding/code/@value";
			if (!oModel.getProperty(sQualification)) {
				oModel.setProperty(sQualification, "00");
			}
			const mCoverage = this._mCreateContext.coverage || {};
			return this.getView().getModel("terminology").dataLoaded().then(() => {
				if (mCoverage.type) {
					const oType = this._terminology("payorTypes").find((t) => t.code === mCoverage.type);
					if (oType) {
						this._setPayorType(oType.system + "|" + oType.code);
					}
				}
				return this.onAddDiagnosis();
			});
		},

		// ---- create mode: diagnoses, further steps, payor type, flags ----

		onAddDiagnosis: function () {
			const oDoc = this.getDocument();
			if (resourcesByProfile(oDoc, PROFILE.icd).length >= MAX_DIAGNOSES) {
				return Promise.resolve();
			}
			return Promise.all([this.loadTemplate(TEMPLATES + "icd-entry.xml"), this.loadTemplate(TEMPLATES + "section.xml")])
				.then(([sEntry, sSection]) => {
					const oEntry = FhirXml.parseElement(oDoc, FhirXml.fill(sEntry, {
						patient: FhirXml.fullUrl(oDoc, "Patient"),
						practitioner: FhirXml.fullUrl(oDoc, "Practitioner"),
						year: String(new Date().getFullYear())
					}));
					this._addWithSection(oEntry, FhirXml.parseElement(oDoc, FhirXml.fill(sSection, { code: "ICD" })));
				});
		},

		onDeleteDiagnosis: function (oEvent) {
			const oContext = oEvent.getSource().getBindingContext("mio");
			this._removeWithSection(oContext.getProperty("fullUrl/@value"));
		},

		/** Weitere Schritte: one ServiceRequest_steps per selected code (KBV_VS_EAU_WeitereSchritte_Type). */
		onFurtherStepsChange: function (oEvent) {
			return this._setFurtherSteps(oEvent.getSource().getSelectedKeys());
		},

		/** the type decides whether "AU seit" is asked: re-evaluate the formatters on the document */
		onAuTypeChange: function () {
			this.getView().getModel("mio").refresh(true);
		},

		onPayorTypeChange: function (oEvent) {
			this._setPayorType(oEvent.getSource().getSelectedKey());
		},

		/** CheckBox of a boolean extension with fixed value true (KBV_EX_EAU_7_weeks): "true" or empty (pruned). */
		onFlagSelect: function (oEvent) {
			const oCheckBox = oEvent.getSource();
			oCheckBox.getModel("mio").setProperty("valueBoolean/@value", oEvent.getParameter("selected") ? "true" : "",
				oCheckBox.getBindingContext("mio"));
		},

		beforeSave: function (oDoc) {
			const fnText = this._text.bind(this);
			// optional coded extensions left without code (WOP, Seitenlokalisation): FhirXml.prune keeps valueCoding/system
			Array.prototype.slice.call(oDoc.getElementsByTagNameNS(NS, "extension")).forEach((oExtension) => {
				const oValue = FhirXml.child(oExtension, "valueCoding");
				if (oValue && !FhirXml.value(oValue, "code") && oExtension.parentNode) {
					oExtension.parentNode.removeChild(oExtension);
				}
			});
			const sAuType = this._auType(oDoc);
			const oAu = resourcesByProfile(oDoc, PROFILE.au)[0];
			const oPeriod = FhirXml.child(oAu, "onsetPeriod");
			const oStart = FhirXml.child(oPeriod, "start");
			// "arbeitsunfähig seit" only on an Erstbescheinigung (eau-angabeAUseitErst-/Folgebescheinigung)
			if (sAuType.indexOf("FOLGE") === 0) {
				if (oStart) {
					oPeriod.removeChild(oStart);
				}
			} else if (!oStart || !oStart.getAttribute("value")) {
				throw new Error(fnText("errAuSince"));
			}
			const sStart = FhirXml.value(oPeriod, "start");
			const sEnd = FhirXml.value(oPeriod, "end");
			if (sStart && sEnd && sEnd < sStart) {
				throw new Error(fnText("errAuPeriod"));
			}

			const aDiagnoses = resourcesByProfile(oDoc, PROFILE.icd);
			if (!aDiagnoses.length) {
				throw new Error(fnText("errNoDiagnosis"));
			}
			aDiagnoses.forEach((oCondition) => {
				const oCoding = FhirXml.child(FhirXml.child(oCondition, "code"), "coding");
				const oCode = FhirXml.child(oCoding, "code");
				const sCode = (oCode.getAttribute("value") || "").trim().toUpperCase();
				if (!/^[A-Z][0-9]{2}(\.[0-9A-Z-]{1,2})?$/.test(sCode)) {
					throw new Error(fnText("errIcdCode", [sCode]));
				}
				oCode.setAttribute("value", sCode);
				const oCertainty = children(oCoding, "extension").find((e) => e.getAttribute("url") === URL.certainty);
				const aStatus = CERTAINTY_STATUS[FhirXml.value(oCertainty, "valueCoding/code")] || CERTAINTY_STATUS.G;
				const oClinical = FhirXml.child(oCondition, "clinicalStatus");
				if (aStatus[0]) {
					FhirXml.child(FhirXml.child(oClinical, "coding"), "code").setAttribute("value", aStatus[0]);
				} else {
					oCondition.removeChild(oClinical);
				}
				FhirXml.child(FhirXml.child(FhirXml.child(oCondition, "verificationStatus"), "coding"), "code")
					.setAttribute("value", aStatus[1]);
			});

			// Diagnoseklartext is optional: without text the Condition_Text and its section go
			resourcesByProfile(oDoc, PROFILE.text).forEach((oText) => {
				if (!FhirXml.value(oText, "code/text").trim()) {
					this._removeWithSection(fullUrlOf(oText), oDoc);
				}
			});

			const oCoverage = resourcesByProfile(oDoc, KBV + "KBV_PR_FOR_Coverage")[0];
			const sPayorType = FhirXml.value(oCoverage, "type/coding/code");
			if (!/^[0-9]{9}$/.test(FhirXml.value(oCoverage, "payor/identifier/value"))) {
				throw new Error(fnText("errIk"));
			}
			const bPkvOnly = resourcesByProfile(oDoc, PROFILE.step).some((r) => PKV_ONLY_STEPS.indexOf(FhirXml.value(r, "code/coding/code")) >= 0);
			if (bPkvOnly && sPayorType !== "PKV") {
				throw new Error(fnText("errPkvOnlyStep"));
			}
			const oPatient = resourcesByProfile(oDoc, KBV + "KBV_PR_FOR_Patient")[0];
			if (!/^[A-Z][0-9]{9}$/.test(FhirXml.value(oPatient, "identifier/value"))) {
				throw new Error(fnText("errKvnr"));
			}
			const oPractitioner = resourcesByProfile(oDoc, KBV + "KBV_PR_FOR_Practitioner")[0];
			const oLanr = children(oPractitioner, "identifier").find((i) => FhirXml.value(i, "type/coding/code") === "LANR");
			if (!/^[0-9]{9}$/.test(FhirXml.value(oLanr, "value"))) {
				throw new Error(fnText("errLanr"));
			}
			const oOrganization = resourcesByProfile(oDoc, KBV + "KBV_PR_FOR_Organization")[0];
			const oBsnr = children(oOrganization, "identifier").find((i) => FhirXml.value(i, "type/coding/code") === "BSNR");
			if (!/^[0-9]{9}$/.test(FhirXml.value(oBsnr, "value"))) {
				throw new Error(fnText("errBsnr"));
			}
			// address line: street name and house number as ISO 21090 parts (adresszeilenAufbau constraints)
			[oPatient, oOrganization].forEach((oResource) => this._splitAddressLine(FhirXml.child(oResource, "address")));
		},

		// ---- formatters (this = controller) ----

		/** display text of a code from a list of terminology.json */
		fmtDisplay: function (sCode, aList) {
			const oEntry = (aList || []).find((e) => e.code === sCode);
			return oEntry ? oEntry.display : sCode || "";
		},

		/** "kbv.ita.eau 1.2" from the Bundle profile */
		fmtVersion: function (sProfile) {
			const i = (sProfile || "").indexOf("|");
			return i < 0 ? "" : "eAU " + sProfile.substring(i + 1);
		},

		fmtFlag: function (sValue) {
			return sValue === "true" ? this._text("yes") : "";
		},

		fmtIdentifierLabel: function (sTypeCode, sSystem) {
			const mLabels = { LANR: "LANR", PRN: "Telematik-ID", ZANR: "ZANR", BSNR: "BSNR", KSN: this._text("siteNumber"),
				XX: "IK", KZVA: this._text("kzvNumber") };
			return mLabels[sTypeCode] || (sSystem || "").split("/").pop();
		},

		/** role of a practitioner: Composition.author (issuing person) or Composition.attester (responsible person) */
		fmtPractitionerRole: function (sFullUrl, sId) {
			const oComposition = resourcesByProfile(this.getDocument(), KBV + "KBV_PR_EAU_Composition")[0];
			const aIds = [sFullUrl, "Practitioner/" + sId];
			const bAttester = children(oComposition, "attester").some((a) => aIds.indexOf(FhirXml.value(a, "party/reference")) >= 0);
			return this._text(bAttester ? "roleResponsible" : "roleIssuing");
		},

		fmtHasSteps: function (bEditMode, sError) {
			return bEditMode || (!sError && resourcesByProfile(this.getDocument(), PROFILE.step).length > 0);
		},

		fmtHasDiagnosisText: function () {
			return resourcesByProfile(this.getDocument(), PROFILE.text).some((r) => !!FhirXml.value(r, "code/text"));
		},

		fmtDiagnosisCount: function () {
			return String(resourcesByProfile(this.getDocument(), PROFILE.icd).length);
		},

		/** duration of the incapacity in days (start and end inclusive); empty without start (Folgebescheinigung) */
		fmtDays: function (sStart, sEnd) {
			if (!/^\d{4}-\d{2}-\d{2}$/.test(sStart || "") || !/^\d{4}-\d{2}-\d{2}$/.test(sEnd || "")) {
				return "";
			}
			const iDays = Math.round((Date.parse(sEnd) - Date.parse(sStart)) / 86400000) + 1;
			return iDays > 0 ? this._text("days", [iDays]) : "";
		},

		/** "AU seit" is asked on an Erstbescheinigung (ERST, ERST_END) only (part: any value of the document) */
		fmtIsFirst: function () {
			return this._auType(this.getDocument()).indexOf("ERST") === 0;
		},

		/** label of a date extension of ServiceRequest_steps */
		fmtStepDateLabel: function (sUrl) {
			const mKeys = {};
			mKeys[KBV + "KBV_EX_EAU_reintegration_date"] = "stepReintegration";
			mKeys[KBV + "KBV_EX_EAU_admission_date"] = "stepAdmission";
			mKeys[KBV + "KBV_EX_EAU_discharge_date"] = "stepDischarge";
			return mKeys[sUrl] ? this._text(mKeys[sUrl]) : (sUrl || "").split("/").pop();
		},

		/** Qualification_Type → display, Berufsbezeichnung → text, ASV-Fachgruppennummer → number */
		fmtQualification: function (sSystem, sCode, sText, aTypes) {
			if (sSystem === "https://fhir.kbv.de/CodeSystem/KBV_CS_FOR_Qualification_Type") {
				return this.fmtDisplay(sCode, aTypes);
			}
			if (sSystem === "https://fhir.kbv.de/NamingSystem/KBV_NS_FOR_Fachgruppennummer_ASV") {
				return this._text("asvGroupNumber") + " " + sCode;
			}
			return sText || sCode || "";
		},

		/** selectedKeys of the further steps MultiComboBox (part: any value, so it runs again after refresh) */
		fmtStepKeys: function () {
			return resourcesByProfile(this.getDocument(), PROFILE.step).map((r) => FhirXml.value(r, "code/coding/code"));
		},

		fmtFlagSelected: function (sValue) {
			return sValue === "true";
		},

		// ---- helpers ----

		/** code of Composition.type.coding:Art_eAU (ERST, FOLGE, ERST_END, FOLGE_END) */
		_auType: function (oDoc) {
			const oComposition = resourcesByProfile(oDoc, KBV + "KBV_PR_EAU_Composition")[0];
			return children(FhirXml.child(oComposition, "type"), "coding")
				.filter((c) => FhirXml.value(c, "system") === AU_TYPE).map((c) => FhirXml.value(c, "code"))[0] || "";
		},

		_terminology: function (sList) {
			return this.getView().getModel("terminology").getProperty("/" + sList) || [];
		},

		_text: function (sKey, aArgs) {
			return this.getView().getModel("mioI18n").getResourceBundle().getText(sKey, aArgs);
		},

		_setPayorType: function (sKey) {
			const oModel = this.getView().getModel("mio");
			const sPath = FhirXml.resourcePath(this.getDocument(), "Coverage") + "/type/coding";
			const i = (sKey || "").lastIndexOf("|");
			oModel.setProperty(sPath + "/system/@value", i < 0 ? "" : sKey.substring(0, i));
			oModel.setProperty(sPath + "/code/@value", i < 0 ? "" : sKey.substring(i + 1));
		},

		_setFurtherSteps: function (aCodes) {
			const oDoc = this.getDocument();
			resourcesByProfile(oDoc, PROFILE.step).forEach((r) => this._removeWithSection(fullUrlOf(r), oDoc));
			return Promise.all([this.loadTemplate(TEMPLATES + "step-entry.xml"), this.loadTemplate(TEMPLATES + "section.xml")])
				.then(([sEntry, sSection]) => {
					const sConditionAu = fullUrlOf(resourcesByProfile(oDoc, PROFILE.au)[0]);
					this._terminology("furtherSteps").filter((s) => aCodes.indexOf(s.code) >= 0).forEach((oStep) => {
						const oEntry = FhirXml.parseElement(oDoc, FhirXml.fill(sEntry, {
							patient: FhirXml.fullUrl(oDoc, "Patient"),
							practitioner: FhirXml.fullUrl(oDoc, "Practitioner"),
							conditionAu: sConditionAu,
							system: oStep.system,
							code: oStep.code
						}));
						this._addWithSection(oEntry, FhirXml.parseElement(oDoc, FhirXml.fill(sSection, { code: "AU_weiter" })));
					});
					this.getView().getModel("mio").refresh(true);
				});
		},

		/** Appends a Bundle entry and its own Composition section referencing it. */
		_addWithSection: function (oEntry, oSection) {
			const oDoc = this.getDocument();
			const oComposition = resourcesByProfile(oDoc, KBV + "KBV_PR_EAU_Composition")[0];
			oComposition.appendChild(oSection);
			FhirXml.addEntry(oDoc, oEntry, oSection);
			this.getView().getModel("mio").refresh(true);
		},

		/**
		 * Removes a Bundle entry and the Composition section(s) left without entry. In the document of the model
		 * an empty <entry/> takes the place of the removed one at the end: bindings still holding the context of the
		 * last index (/entry/n) would crash the XMLModel otherwise. FhirXml.prune drops the empty entries on save.
		 */
		_removeWithSection: function (sFullUrl, oDoc) {
			const oDocument = oDoc || this.getDocument();
			const iEntries = children(oDocument.documentElement, "entry").length;
			FhirXml.removeEntry(oDocument, sFullUrl);
			if (oDocument === this.getDocument()) {
				for (let i = children(oDocument.documentElement, "entry").length; i < iEntries; i++) {
					oDocument.documentElement.appendChild(oDocument.createElementNS(NS, "entry"));
				}
			}
			resourcesByProfile(oDocument, KBV + "KBV_PR_EAU_Composition").forEach((oComposition) => {
				children(oComposition, "section").filter((s) => !FhirXml.child(s, "entry")).forEach((s) => oComposition.removeChild(s));
			});
			if (!oDoc) {
				this.getView().getModel("mio").refresh(true);
			}
		},

		/** line "Musterstr. 1" → streetName "Musterstr.", houseNumber "1" (extensions of the template) */
		_splitAddressLine: function (oAddress) {
			const oLine = FhirXml.child(oAddress, "line");
			if (!oLine) {
				return;
			}
			const sLine = (oLine.getAttribute("value") || "").trim();
			const m = /^(.*\S)\s+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)$/.exec(sLine);
			const mParts = {};
			mParts[URL.streetName] = m ? m[1] : sLine;
			mParts[URL.houseNumber] = m ? m[2] : "";
			children(oLine, "extension").forEach((oExtension) => {
				const oValue = FhirXml.child(oExtension, "valueString");
				if (oValue && Object.prototype.hasOwnProperty.call(mParts, oExtension.getAttribute("url"))) {
					oValue.setAttribute("value", mParts[oExtension.getAttribute("url")]);
				}
			});
		}
	});
});
