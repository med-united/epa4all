/**
 * Object Page of the KBV MIO Impfpass. The view binds to the FHIR XML document (model "mio", XMLModel);
 * new documents are filled from templates/ (mio/mio-vaccination/SPEC.md, chapter 5).
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"medunited/mio/common/fhir/FhirXml",
	"sap/ui/model/json/JSONModel"
], function (MioObjectPageController, FhirXml, JSONModel) {
	"use strict";

	const TEMPLATES = "medunited/mio/vaccination/templates/";
	const ATC = "http://fhir.de/CodeSystem/dimdi/atc";

	return MioObjectPageController.extend("medunited.mio.vaccination.controller.VaccinationObjectPage", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			// vaccineCodes, targetDiseases, qualifications of kbv.mio.impfpass (tools/generate_terminology.py)
			const oTerminology = new JSONModel(sap.ui.require.toUrl("medunited/mio/vaccination/model/terminology.json"));
			oTerminology.setSizeLimit(500);
			this.getView().setModel(oTerminology, "terminology");
		},

		getI18nBundleName: function () {
			return "medunited.mio.vaccination.i18n.i18n";
		},

		getCreateTemplate: function () {
			return TEMPLATES + "vaccination-prime.xml";
		},

		getAdditionalData: function () {
			return {
				Practitioner: [
					"qualification/code/coding/system/@value",
					"qualification/code/coding/code/@value",
					"qualification/code/coding/display/@value",
					"telecom/value/@value"
				],
				Organization: [
					"address/line/@value",
					"address/postalCode/@value",
					"address/city/@value",
					"telecom/value/@value"
				]
			};
		},

		onCreated: function () {
			return this.onAddImmunization();
		},

		onAddImmunization: function () {
			return this.loadTemplate(TEMPLATES + "immunization-entry.xml").then((sTemplate) => {
				const oDoc = this.getDocument();
				const oModel = this.getView().getModel("mio");
				const oEntry = FhirXml.parseElement(oDoc, FhirXml.fill(sTemplate, {
					patient: FhirXml.fullUrl(oDoc, "Patient"),
					practitionerRole: FhirXml.fullUrl(oDoc, "PractitionerRole")
				}));
				FhirXml.addEntry(oDoc, oEntry, oModel.getObject(FhirXml.resourcePath(oDoc, "Composition") + "/section"));
				oModel.refresh(true);
			});
		},

		onDeleteImmunization: function (oEvent) {
			const oContext = oEvent.getSource().getBindingContext("mio");
			FhirXml.removeEntry(this.getDocument(), oContext.getProperty("fullUrl/@value"));
			oContext.getModel().refresh(true);
		},

		/** Vaccine chosen: SNOMED + ATC coding, text and the target diseases of KBV_CM_MIO_Vaccination_Vaccine_Targetdisease. */
		onVaccineChange: function (oEvent) {
			const oComboBox = oEvent.getSource();
			const sPath = oComboBox.getBindingContext("mio").getPath() + "/resource/Immunization";
			const oVaccine = this.getView().getModel("terminology").getProperty("/vaccineCodes")
				.find((v) => v.code === oComboBox.getSelectedKey()) || {};
			this.setCoding(sPath + "/vaccineCode/coding/0", oVaccine);
			this.setCoding(sPath + "/vaccineCode/coding/1", Object.assign({ system: ATC }, oVaccine.atc));
			this.getView().getModel("mio").setProperty(sPath + "/vaccineCode/text/@value", oVaccine.german || "");
			if (oVaccine.targetDiseases && oVaccine.targetDiseases.length) {
				this._setTargetDiseases(sPath, oVaccine.targetDiseases.map((d) => d.code));
			}
		},

		onTargetDiseaseChange: function (oEvent) {
			const oMultiComboBox = oEvent.getSource();
			this._setTargetDiseases(oMultiComboBox.getBindingContext("mio").getPath() + "/resource/Immunization",
				oMultiComboBox.getSelectedKeys());
		},

		onQualificationChange: function (oEvent) {
			const oComboBox = oEvent.getSource();
			const oEntry = this.getView().getModel("terminology").getProperty("/qualifications")
				.find((q) => q.system + "|" + q.code === oComboBox.getSelectedKey()) || {};
			this.setCoding(oComboBox.getBindingContext("mio").getPath() + "/resource/Practitioner/qualification/code/coding",
				Object.assign({ system: "" }, oEntry));
		},

		beforeSave: function (oDoc) {
			const aImmunizations = Array.prototype.slice.call(oDoc.getElementsByTagNameNS("http://hl7.org/fhir", "Immunization"));
			if (!aImmunizations.length) {
				throw new Error(this.getView().getModel("mioI18n").getResourceBundle().getText("errNoImmunization"));
			}
			// no dose: "unknown" with data-absent-reason (as in the KBV examples), otherwise without the extension
			aImmunizations.forEach(function (oImmunization) {
				const oDose = FhirXml.child(FhirXml.child(oImmunization, "protocolApplied"), "doseNumberString");
				if (oDose.getAttribute("value")) {
					oDose.removeChild(FhirXml.child(oDose, "extension"));
				} else {
					oDose.setAttribute("value", "unknown");
				}
			});
		},

		// ---- header formatters (part: any value of the document, so they run again after refresh) ----

		/** sections of the display mode are hidden without entries (SPECIFICATION.md 5.3) */
		fmtHasObservation: function (bEditMode, sError) {
			return !bEditMode && !sError && this._count("Observation") > 0;
		},

		fmtHasCondition: function (bEditMode, sError) {
			return !bEditMode && !sError && this._count("Condition") > 0;
		},

		_count: function (sType) {
			const oDoc = this.getDocument();
			return oDoc && oDoc.documentElement ? oDoc.getElementsByTagNameNS("http://hl7.org/fhir", sType).length : 0;
		},

		fmtImmunizationCount: function () {
			return String(this._count("Immunization"));
		},

		fmtLastOccurrence: function () {
			const oDoc = this.getDocument();
			const aDates = oDoc && oDoc.documentElement ? Array.prototype.map.call(
				oDoc.getElementsByTagNameNS("http://hl7.org/fhir", "occurrenceDateTime"), (e) => e.getAttribute("value")) : [];
			return this.fmtDate(aDates.sort().pop());
		},

		/** selectedKeys of the target disease MultiComboBox: codes in the document (part: fullUrl of the row) */
		fmtTargetDiseaseKeys: function (sFullUrl) {
			const oImmunization = FhirXml.resolve(this.getDocument(), sFullUrl);
			return oImmunization ? Array.prototype.map.call(oImmunization.getElementsByTagNameNS("http://hl7.org/fhir", "targetDisease"),
				(e) => FhirXml.value(e, "coding/code")) : [];
		},

		_setTargetDiseases: function (sImmunizationPath, aCodes) {
			return this.loadTemplate(TEMPLATES + "target-disease.xml").then((sTemplate) => {
				const oModel = this.getView().getModel("mio");
				const oProtocol = oModel.getObject(sImmunizationPath + "/protocolApplied");
				const aDiseases = this.getView().getModel("terminology").getProperty("/targetDiseases");
				Array.prototype.slice.call(oProtocol.children).filter((e) => e.localName === "targetDisease")
					.forEach((e) => oProtocol.removeChild(e));
				aCodes.forEach((sCode) => {
					const oDisease = aDiseases.find((d) => d.code === sCode) || { code: sCode };
					oProtocol.insertBefore(FhirXml.parseElement(this.getDocument(), FhirXml.fill(sTemplate, oDisease)),
						FhirXml.child(oProtocol, "doseNumberString"));
				});
				oModel.refresh(true);
			});
		}
	});
});
