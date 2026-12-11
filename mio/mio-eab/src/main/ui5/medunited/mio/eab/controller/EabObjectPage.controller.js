/**
 * Object Page of the eArztbrief (mio/mio-eab/SPEC.md). The document in the ePA is a gematik DischargeLetterContainer
 * with the letter as PDF/A and the VHitG 1.50 CDA, both base64. setDocument unwraps the container: model "mio"
 * (XMLModel) is the CDA ClinicalDocument itself, the view binds to it; the PDF is shown from a blob URL.
 * Display only (canCreate false, SPEC.md chapter 5).
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/eab/cda/Cda",
	"sap/base/Log"
], function (MioObjectPageController, FhirXml, Cda, Log) {
	"use strict";

	const V3 = Cda.V3;
	const KVNR_ROOTS = ["1.2.276.0.76.4.8", "1.2.276.0.76.4.1"];
	/** LOINC document code → i18n key of the document type */
	const DOCUMENT_TYPES = {
		"11488-4": "docTypeConsultation", "57133-1": "docTypeReferral", "11492-6": "docTypeHistoryPhysical",
		"11490-0": "docTypeDischarge", "18842-5": "docTypeDischarge", "34105-7": "docTypeDischarge",
		"34106-5": "docTypeDischarge", "34133-9": "docTypeSummary"
	};

	return MioObjectPageController.extend("medunited.mio.eab.controller.EabObjectPage", {

		getI18nBundleName: function () {
			return "medunited.mio.eab.i18n.i18n";
		},

		onExit: function () {
			this._revokePdf();
		},

		/**
		 * Shows a DischargeLetterContainer (as stored in the ePA) or a bare CDA ClinicalDocument.
		 * view model: { editMode, source (the CDA as text), error, container, level, pdfUrl, pdfSize }
		 */
		setDocument: function (sXml) {
			const oView = this.getView();
			const mState = { editMode: false, source: sXml, error: "", container: false, level: "", pdfUrl: "", pdfSize: 0 };
			let oCda = document.implementation.createDocument(null, null, null);
			this._revokePdf();
			try {
				const oParsed = FhirXml.parse(sXml);
				let aPdf = null;
				if (Cda.isContainer(oParsed)) {
					const mContent = Cda.unwrap(oParsed);
					oCda = FhirXml.parse(mContent.cda);
					aPdf = mContent.pdf;
					Object.assign(mState, { container: true, source: mContent.cda, level: mContent.level });
				} else {
					oCda = oParsed;
				}
				const oRoot = oCda.documentElement;
				if (oRoot.localName !== "ClinicalDocument" || oRoot.namespaceURI !== V3) {
					throw new Error(this._text("errNoArztbrief"));
				}
				aPdf = aPdf || Cda.nonXmlBodyPdf(oCda);
				mState.level = mState.level || Cda.level(oCda);
				if (aPdf) {
					mState.pdfUrl = this._sPdfUrl = URL.createObjectURL(new Blob([aPdf], { type: "application/pdf" }));
					mState.pdfSize = aPdf.length;
				}
			} catch (oError) {
				Log.error("Cannot read eArztbrief", oError, this.getMetadata().getName());
				oCda = document.implementation.createDocument(null, null, null);
				mState.error = oError.message;
			}
			oView.getModel("mio").setData(oCda);
			oView.getModel("view").setData(mState);
		},

		onOpenPdf: function () {
			const sUrl = this.getView().getModel("view").getProperty("/pdfUrl");
			if (sUrl) {
				window.open(sUrl, "_blank", "noopener");
			}
		},

		_revokePdf: function () {
			if (this._sPdfUrl) {
				URL.revokeObjectURL(this._sPdfUrl);
				this._sPdfUrl = "";
			}
		},

		_text: function (sKey, aArgs) {
			// formatters may run in onInit of the base controller, before the i18n model is set
			const oI18n = this.getView().getModel("mioI18n");
			return oI18n ? oI18n.getResourceBundle().getText(sKey, aArgs) : "";
		},

		/** same as the base, but safe before onInit of the base controller has set the i18n models */
		_commonText: function (sKey, aArgs) {
			const oI18n = this.getView().getModel("mioCommonI18n");
			return oI18n ? oI18n.getResourceBundle().getText(sKey, aArgs) : "";
		},

		_count: function (sName) {
			const oDoc = this.getDocument();
			return oDoc && oDoc.documentElement ? oDoc.getElementsByTagNameNS(V3, sName).length : 0;
		},

		_diagnoses: function () {
			const oDoc = this.getDocument();
			return oDoc && oDoc.documentElement ? Array.prototype.filter.call(oDoc.getElementsByTagNameNS(V3, "observation"), function (o) {
				const oValue = Array.prototype.find.call(o.children, (e) => e.localName === "value");
				return !!oValue && (oValue.getAttribute("codeSystem") || "").indexOf("1.2.276.0.76.5.") === 0;
			}) : [];
		},

		// ---- formatters (part: any value of the document, so they run again after setDocument) ----

		/** HL7 v3 TS (YYYYMMDD[HHMM[SS]][+ZZZZ]) → German date (with time if given) */
		fmtTs: function (sValue) {
			const m = /^(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?/.exec(sValue || "");
			if (!m) {
				return "";
			}
			const sDate = [m[3], m[2], m[1]].filter(Boolean).join(".");
			return m[4] && m[5] ? sDate + " " + m[4] + ":" + m[5] : sDate;
		},

		/** interval low/high → "von – bis" */
		fmtPeriod: function (sLow, sHigh) {
			return [this.fmtTs(sLow), this.fmtTs(sHigh)].filter(Boolean).join(" – ");
		},

		fmtCdaAge: function (sBirthTime) {
			const m = /^(\d{4})(\d{2})(\d{2})/.exec(sBirthTime || "");
			return m ? this.fmtAge(m[1] + "-" + m[2] + "-" + m[3]) : "";
		},

		/** AdministrativeGender M/F/UN */
		fmtCdaGender: function (sCode) {
			return { M: this.fmtGender("male"), F: this.fmtGender("female"), UN: this.fmtGender("other") }[sCode] || sCode || "";
		},

		/** PN: prefix given family, or the unstructured name */
		fmtName: function (sPrefix, sGiven, sFamily, sWhole) {
			const sName = [sPrefix, sGiven, sFamily].filter(Boolean).join(" ");
			return sName || (sWhole || "").replace(/\s+/g, " ").trim();
		},

		/** AD: streetAddressLine or streetName houseNumber, postalCode city */
		fmtAddress: function (sLine, sStreet, sHouseNumber, sPostalCode, sCity) {
			const sStreetLine = sLine || [sStreet, sHouseNumber].filter(Boolean).join(" ");
			return [sStreetLine, [sPostalCode, sCity].filter(Boolean).join(" ")].filter(Boolean).join(", ");
		},

		/** TEL: tel:/fax:/mailto: URL → readable text */
		fmtTelecom: function (sValue) {
			const m = /^(tel|fax|mailto|http|https):(.*)$/.exec(sValue || "");
			if (!m) {
				return sValue || "";
			}
			const sKey = { tel: "telecomPhone", fax: "telecomFax", mailto: "telecomMail" }[m[1]];
			return sKey ? this._text(sKey) + " " + m[2] : sValue;
		},

		/** II: root and extension */
		fmtId: function (sRoot, sExtension) {
			return sExtension ? sExtension + (sRoot ? " (" + sRoot + ")" : "") : sRoot || "";
		},

		fmtDocumentType: function (sCode, sDisplayName) {
			return DOCUMENT_TYPES[sCode] ? this._text(DOCUMENT_TYPES[sCode]) : (sDisplayName || "").replace(/\s+/g, " ").trim() || this._text("title");
		},

		fmtConfidentiality: function (sCode) {
			return { N: this._text("confidentialityN"), R: this._text("confidentialityR"), V: this._text("confidentialityV") }[sCode] || sCode || "";
		},

		fmtLevel: function (sLevel) {
			return sLevel ? this._text("cdaLevel" + sLevel) : "";
		},

		/** relatedDocument typeCode APND/RPLC/XFRM */
		fmtRelation: function (sTypeCode) {
			return { APND: this._text("relationAPND"), RPLC: this._text("relationRPLC"), XFRM: this._text("relationXFRM") }[sTypeCode] || sTypeCode || "";
		},

		/** informationRecipient typeCode PRCP (Empfänger) / TRC (Kopie an) */
		fmtRecipientType: function (sTypeCode) {
			return sTypeCode === "TRC" ? this._text("recipientTRC") : this._text("recipientPRCP");
		},

		/** S_KBV_VERSICHERTENSTATUS (participant HLD, code/translation) */
		fmtInsuranceStatus: function (sCode) {
			return { 1: this._text("insuranceStatus1"), 3: this._text("insuranceStatus3"), 5: this._text("insuranceStatus5") }[sCode] || sCode || "";
		},

		/** Diagnosesicherheit (qualifier value G/V/A/Z, KBV S_ICD_DIAGNOSESICHERHEIT) */
		fmtCertainty: function (sCode) {
			return ["G", "V", "A", "Z"].indexOf(sCode) >= 0 ? this._text("certainty" + sCode) : sCode || "";
		},

		fmtCertaintyState: function (sCode, sNegation) {
			return sCode === "A" || sNegation === "true" ? "Warning" : sCode === "V" ? "Information" : "None";
		},

		/** diagnosis text: the narrative referenced by originalText/reference, otherwise displayName */
		fmtDiagnosisText: function (sReference, sDisplayName) {
			const oContent = sReference && sReference.charAt(0) === "#" ? Cda.byId(this.getDocument(), sReference.substring(1)) : undefined;
			const sText = oContent ? oContent.textContent : sDisplayName;
			return (sText || "").replace(/\s+/g, " ").trim();
		},

		fmtDiagnosisCount: function () {
			return String(this._diagnoses().length);
		},

		fmtHasDiagnoses: function (sError) {
			return !sError && this._diagnoses().length > 0;
		},

		fmtHasBody: function (sError) {
			return !sError && this._count("structuredBody") > 0;
		},

		fmtHasRecipients: function (sError) {
			return !sError && this._count("informationRecipient") > 0;
		},

		fmtHasLegalAuthenticator: function (sError) {
			return !sError && this._count("legalAuthenticator") > 0;
		},

		fmtHasInsurance: function (sError) {
			const oDoc = this.getDocument();
			return !sError && !!oDoc && !!oDoc.documentElement && Array.prototype.some.call(oDoc.documentElement.children, function (e) {
				return e.localName === "participant" && e.getAttribute("typeCode") === "HLD";
			});
		},

		/** CDA Level 1 without a PDF in the container (only a reference to an external file) */
		fmtPdfMissing: function (sError, sPdfUrl) {
			return !sError && !sPdfUrl && !!this.getDocument() && !!this.getDocument().documentElement;
		},

		/** KVNR of the patient (id with the eGK OIDs), for the header */
		fmtKvnr: function () {
			const oDoc = this.getDocument();
			const oPatientRole = oDoc && oDoc.documentElement && oDoc.getElementsByTagNameNS(V3, "patientRole")[0];
			const oId = oPatientRole && Array.prototype.find.call(oPatientRole.children, function (e) {
				return e.localName === "id" && KVNR_ROOTS.indexOf(e.getAttribute("root")) >= 0;
			});
			return oId ? oId.getAttribute("extension") || "" : "";
		},

		fmtPdfSize: function (iSize) {
			return iSize ? Math.max(1, Math.round(iSize / 1024)) + " KB" : "";
		}
	});
});
