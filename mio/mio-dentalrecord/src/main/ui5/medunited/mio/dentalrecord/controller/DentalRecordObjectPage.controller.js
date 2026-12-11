/**
 * Object Page of the KBV MIO Zahnbonusheft (kbv.mio.zaeb 1.1.0). The view binds to the FHIR XML document
 * (model "mio", XMLModel); new documents are filled from templates/ (mio/mio-dentalrecord/SPEC.md, chapter 5).
 * One document is one Bonusheft entry: at most one preventive check-up and at most one transfer from the paper
 * booklet (gapless documentation), at least one of both. The author is the dental practice (SMC-B).
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"medunited/mio/common/fhir/FhirXml",
	"sap/ui/model/json/JSONModel"
], function (MioObjectPageController, FhirXml, JSONModel) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const TEMPLATES = "medunited/mio/dentalrecord/templates/";
	const CHECK_UP = "KBV_PR_MIO_ZAEB_Observation_Dental_Check_Up";
	const GAPLESS = "KBV_PR_MIO_ZAEB_Observation_Gapless_Documentation";
	const CHILD = "2115003";
	const ADULT = "63963009";
	const KZVA = "http://fhir.de/NamingSystem/kzbv/kzvabrechnungsnummer";
	const TELEMATIK_ID = "https://gematik.de/fhir/sid/telematik-id";
	const STREET_NAME = "http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-streetName";
	const HOUSE_NUMBER = "http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-houseNumber";
	const IDENTIFIER_LABELS = {
		"http://fhir.de/NamingSystem/kzbv/kzvabrechnungsnummer": "identifierKzva",
		"https://gematik.de/fhir/sid/telematik-id": "identifierTelematikId",
		"https://fhir.kbv.de/NamingSystem/KBV_NS_Base_BSNR": "identifierBsnr",
		"http://fhir.de/NamingSystem/arge-ik/iknr": "identifierIknr"
	};

	function children(oElement, sName) {
		return oElement ? Array.prototype.filter.call(oElement.children, (e) => e.localName === sName) : [];
	}

	function extensionValue(oElement, sUrl) {
		const oExtension = children(oElement, "extension").find((e) => e.getAttribute("url") === sUrl);
		return oExtension ? FhirXml.child(oExtension, "valueString") : undefined;
	}

	return MioObjectPageController.extend("medunited.mio.dentalrecord.controller.DentalRecordObjectPage", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			// checkUpTypes of kbv.mio.zaeb (tools/generate_terminology.py)
			this.getView().setModel(new JSONModel(sap.ui.require.toUrl("medunited/mio/dentalrecord/model/terminology.json")), "terminology");
		},

		getI18nBundleName: function () {
			return "medunited.mio.dentalrecord.i18n.i18n";
		},

		getCreateTemplate: function () {
			return TEMPLATES + "dentalrecord.xml";
		},

		/** The SMC-B carries neither the KZV-Abrechnungsnummer nor (always) the address: kept per SMC-B. */
		getAdditionalData: function () {
			return {
				Organization: [
					"identifier/0/value/@value",
					"address/line/@value",
					"address/postalCode/@value",
					"address/city/@value",
					"telecom/value/@value"
				]
			};
		},

		onCreated: function () {
			return this.onAddCheckUp();
		},

		/** Adds the preventive check-up; the kind is preselected from the age of the patient (under 18: child). */
		onAddCheckUp: function () {
			return this._addEntry("dental-check-up-entry.xml").then((sPath) => {
				const oModel = this.getView().getModel("mio");
				const sBirthDate = oModel.getProperty(FhirXml.resourcePath(this.getDocument(), "Patient") + "/birthDate/@value");
				const sAge = this.fmtAge(sBirthDate);
				return this._setCheckUpType(sPath + "/resource/Observation", sAge !== "" && Number(sAge) < 18 ? CHILD : ADULT);
			});
		},

		onAddGapless: function () {
			return this._addEntry("gapless-documentation-entry.xml");
		},

		/** Delete buttons of both sections: the entry is the binding context of the button. */
		onDeleteEntry: function (oEvent) {
			const oContext = oEvent.getSource().getBindingContext("mio");
			FhirXml.removeEntry(this.getDocument(), oContext.getProperty("fullUrl/@value"));
			oContext.getModel().refresh(true);
		},

		onCheckUpTypeChange: function (oEvent) {
			const oComboBox = oEvent.getSource();
			this._setCheckUpType(oComboBox.getBindingContext("mio").getPath() + "/resource/Observation", oComboBox.getSelectedKey());
		},

		beforeSave: function (oDoc) {
			const oBundle = this.getView().getModel("mioI18n").getResourceBundle();
			const aObservations = Array.prototype.slice.call(oDoc.getElementsByTagNameNS(NS, "Observation"));
			if (!aObservations.length) {
				throw new Error(oBundle.getText("errNoObservation"));
			}
			// Organization.identifier 1..1: the KZV-Abrechnungsnummer (if given) replaces the Telematik-ID
			const oOrganization = FhirXml.resolve(oDoc, FhirXml.fullUrl(oDoc, "Organization"));
			const aIdentifiers = children(oOrganization, "identifier");
			const oKzva = aIdentifiers.find((e) => FhirXml.value(e, "system") === KZVA);
			if (oKzva && FhirXml.value(oKzva, "value").trim()) {
				aIdentifiers.filter((e) => e !== oKzva).forEach((e) => oOrganization.removeChild(e));
			} else if (oKzva) {
				oOrganization.removeChild(oKzva);
			}
			// address lines: streetName/houseNumber (KBV base: Strasse is 1..1 per line of the Strassenanschrift)
			Array.prototype.forEach.call(oDoc.getElementsByTagNameNS(NS, "line"), function (oLine) {
				const sLine = (oLine.getAttribute("value") || "").trim();
				const oStreet = extensionValue(oLine, STREET_NAME);
				const oNumber = extensionValue(oLine, HOUSE_NUMBER);
				if (!sLine || !oStreet || oStreet.getAttribute("value")) {
					return;
				}
				const m = /^(.*\D)\s+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)$/.exec(sLine);
				oLine.setAttribute("value", sLine);
				oStreet.setAttribute("value", m ? m[1].trim() : sLine);
				if (oNumber) {
					oNumber.setAttribute("value", m ? m[2] : "");
				}
			});
		},

		// ---- formatters (part: any value of the document, so they run again after refresh) ----

		/** sections of the display mode are hidden without entries, in the create mode they are always shown */
		fmtShowCheckUp: function (bEditMode, sError) {
			return !sError && (bEditMode || this._observations(CHECK_UP).length > 0);
		},

		fmtShowGapless: function (bEditMode, sError) {
			return !sError && (bEditMode || this._observations(GAPLESS).length > 0);
		},

		/** "add" buttons: create mode and no entry of the kind yet (the Bundle allows at most one of each) */
		fmtCanAddCheckUp: function (bEditMode) {
			return !!bEditMode && this._observations(CHECK_UP).length === 0;
		},

		fmtCanAddGapless: function (bEditMode) {
			return !!bEditMode && this._observations(GAPLESS).length === 0;
		},

		fmtCheckUpDate: function () {
			const oCheckUp = this._observations(CHECK_UP)[0];
			return oCheckUp ? this.fmtDate(FhirXml.value(oCheckUp, "effectiveDateTime")) : this._text("notSpecified");
		},

		fmtCheckUpType: function () {
			const oCheckUp = this._observations(CHECK_UP)[0];
			return oCheckUp ? this.fmtCodingText(FhirXml.value(oCheckUp, "code/coding/display/extension/extension/valueString"),
				FhirXml.value(oCheckUp, "code/coding/display")) : this._text("notSpecified");
		},

		fmtGaplessSince: function () {
			const oGapless = this._observations(GAPLESS)[0];
			return oGapless ? this.fmtDate(FhirXml.value(oGapless, "valueDateTime")) : this._text("notSpecified");
		},

		/** header status: child / adult check-up, or only the transfer from the paper booklet */
		fmtKind: function () {
			const sCode = this._checkUpCode();
			return sCode === CHILD ? this._text("kindChild") : sCode === ADULT ? this._text("kindAdult")
				: this._observations(GAPLESS).length ? this._text("kindGapless") : "";
		},

		fmtKindState: function () {
			const sCode = this._checkUpCode();
			return sCode === CHILD ? "Indication05" : sCode === ADULT ? "Information" : "Warning";
		},

		/** German display (KBV_EX_Base_Terminology_German) before the SNOMED CT display */
		fmtCodingText: function (sGerman, sDisplay) {
			return sGerman || sDisplay || "";
		},

		/** address of the resource with the fullUrl: every line, then postal code and city (one per row) */
		fmtAddress: function (sFullUrl) {
			const oAddress = FhirXml.child(FhirXml.resolve(this.getDocument(), sFullUrl) || { children: [] }, "address");
			if (!oAddress) {
				return "";
			}
			return children(oAddress, "line").map((e) => e.getAttribute("value") || "")
				.concat([[FhirXml.value(oAddress, "postalCode"), FhirXml.value(oAddress, "city")].filter(Boolean).join(" ")])
				.filter(Boolean).join("\n");
		},

		fmtIdentifierLabel: function (sSystem) {
			return this._text(IDENTIFIER_LABELS[sSystem] || "identifierOther");
		},

		/** formatters run as soon as the model "mio" is set in onInit, before the ResourceModel exists */
		_text: function (sKey) {
			const oI18n = this.getView().getModel("mioI18n");
			return oI18n ? oI18n.getResourceBundle().getText(sKey) : "";
		},

		_checkUpCode: function () {
			const oCheckUp = this._observations(CHECK_UP)[0];
			return oCheckUp ? FhirXml.value(oCheckUp, "code/coding/code") : "";
		},

		/** @returns {Element[]} Observations of the document with the profile (canonical without version) */
		_observations: function (sProfile) {
			const oDoc = this.getDocument();
			if (!oDoc || !oDoc.documentElement) {
				return [];
			}
			return Array.prototype.filter.call(oDoc.getElementsByTagNameNS(NS, "Observation"),
				(e) => FhirXml.value(e, "meta/profile").indexOf(sProfile) >= 0);
		},

		/** @returns {Promise<string>} model path of the new entry, e.g. /entry/3 */
		_addEntry: function (sTemplate) {
			return this.loadTemplate(TEMPLATES + sTemplate).then((sXml) => {
				const oDoc = this.getDocument();
				const oModel = this.getView().getModel("mio");
				const oEntry = FhirXml.parseElement(oDoc, FhirXml.fill(sXml, { patient: FhirXml.fullUrl(oDoc, "Patient") }));
				FhirXml.addEntry(oDoc, oEntry, oModel.getObject(FhirXml.resourcePath(oDoc, "Composition") + "/section"));
				oModel.refresh(true);
				return "/entry/" + (children(oDoc.documentElement, "entry").length - 1);
			});
		},

		/** Sets the coding of the check-up (SNOMED CT, German display) from terminology.json; waits for the file. */
		_setCheckUpType: function (sObservationPath, sCode) {
			const oTerminology = this.getView().getModel("terminology");
			return oTerminology.dataLoaded().then(() => {
				const oEntry = (oTerminology.getProperty("/checkUpTypes") || []).find((t) => t.code === sCode) || { code: "" };
				this.setCoding(sObservationPath + "/code/coding", oEntry);
				this.getView().getModel("mio").refresh(true);
			});
		}
	});
});
