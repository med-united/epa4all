/**
 * Object Page of the elektronischer Medikationsplan (eMP/AMTS-Daten, AMTS_Document v1.6). The view binds to the
 * XML document (model "mio", XMLModel with the AMTS namespace); there is no create mode (mio/mio-emp/SPEC.md).
 * Codes (dose form, dose unit, block heading) are shown with the KBV key tables in model/terminology.json.
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"sap/ui/model/json/JSONModel"
], function (MioObjectPageController, JSONModel) {
	"use strict";

	const NAMESPACE = "http://ws.gematik.de/fa/amtss/AMTS_Document/v1.6";
	const GENDER = { M: "male", W: "female", D: "other", X: "unknown" };

	return MioObjectPageController.extend("medunited.mio.emp.controller.EmpObjectPage", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			this.getView().getModel("mio").setNameSpace(NAMESPACE);
			// headings, doseForms, doseUnits of the BMP key tables (tools/generate_terminology.py)
			this.getView().setModel(new JSONModel(sap.ui.require.toUrl("medunited/mio/emp/model/terminology.json")), "terminology");
		},

		getI18nBundleName: function () {
			return "medunited.mio.emp.i18n.i18n";
		},

		/** Binds the model in the namespace of the document (older versions of the information model have their own). */
		setDocument: function (sXml) {
			MioObjectPageController.prototype.setDocument.apply(this, arguments);
			const oDoc = this.getDocument();
			const oModel = this.getView().getModel("mio");
			oModel.setNameSpace((oDoc && oDoc.documentElement && oDoc.documentElement.namespaceURI) || NAMESPACE);
			oModel.refresh(true);
			// the sections depend on the document: select the first visible one, otherwise the Object Page keeps the
			// section it selected while the document-dependent sections were hidden (e.g. "Patient")
			const oPage = this.byId("empObjectPage");
			const oFirst = oPage && oPage.getSections().find(function (oSection) {
				return oSection.getVisible();
			});
			if (oFirst) {
				oPage.setSelectedSection(oFirst);
			}
		},

		/**
		 * Controls of a block (MP/S) carry the custom data "entries", e.g. "M R X:false": shown if the block has entries
		 * of these names that are (true) or are not (false) historised. Called when the block context is set.
		 */
		onBlockContextChange: function (oEvent) {
			const oControl = oEvent.getSource();
			const oContext = oControl.getBindingContext("mio");
			const oBlock = oContext && oContext.getObject();
			const aSpec = String(oControl.data("entries") || "").split(":");
			const aNames = aSpec[0].split(" ");
			const bHistorised = aSpec[1] === "true";
			oControl.setVisible(!!oBlock && !!oBlock.children && Array.prototype.some.call(oBlock.children, function (e) {
				return aNames.indexOf(e.localName) >= 0 && (e.getAttribute("hi") === "true") === bHistorised;
			}));
		},

		// ---- counts over the document (parts: any value of the document, so they run again after setDocument) ----

		_entries: function (aNames, bHistorised) {
			const oDoc = this.getDocument();
			if (!oDoc || !oDoc.documentElement) {
				return [];
			}
			const sNamespace = oDoc.documentElement.namespaceURI;
			return aNames.reduce(function (aAll, sName) {
				return aAll.concat(Array.prototype.filter.call(oDoc.getElementsByTagNameNS(sNamespace, sName), function (e) {
					return e.parentNode.localName === "S" && (bHistorised === undefined || (e.getAttribute("hi") === "true") === bHistorised);
				}));
			}, []);
		},

		_child: function (sName) {
			const oDoc = this.getDocument();
			return oDoc && oDoc.documentElement ? Array.prototype.find.call(oDoc.documentElement.children, function (e) {
				return e.localName === sName;
			}) : undefined;
		},

		fmtCurrentCount: function () {
			return String(this._entries(["M", "R"], false).length);
		},

		fmtHasCurrent: function (sError) {
			return !sError && this._entries(["M", "R", "X"], false).length > 0;
		},

		fmtHasHistorised: function (sError) {
			return !sError && this._entries(["M", "R", "X"], true).length > 0;
		},

		fmtHasAllergies: function (sError) {
			const oObservation = this._child("O");
			return !sError && (!!this._child("U") || !!(oObservation && oObservation.getAttribute("ai")));
		},

		fmtHasDrugAllergies: function () {
			return !!this._child("U");
		},

		fmtHasParameters: function (sError) {
			const oObservation = this._child("O");
			return !sError && !!oObservation && ["w", "h", "c", "p", "b", "et", "x"].some(function (s) {
				return oObservation.hasAttribute(s);
			});
		},

		// ---- formatters for values of the document ----

		/** YYYYMMDD (birth date, "00" for unknown day/month) → DD.MM.YYYY */
		fmtBirthDate: function (sValue) {
			const m = /^(\d{4})(\d{2})(\d{2})$/.exec(sValue || "");
			return m ? [m[3], m[2], m[1]].filter(function (s) {
				return s !== "00";
			}).join(".") : "";
		},

		fmtBirthDateAge: function (sValue) {
			const m = /^(\d{4})(\d{2})(\d{2})$/.exec(sValue || "");
			return m && m[2] !== "00" && m[3] !== "00" ? this.fmtAge(m[1] + "-" + m[2] + "-" + m[3]) : "";
		},

		/** M, W, D, X → German/English text of mio-common */
		fmtBmpGender: function (sCode) {
			return this.fmtGender(GENDER[sCode]);
		},

		/** title, prefix (Vorsatzwort), given name, suffix (Namenszusatz), family name */
		fmtPersonName: function (sTitle, sPrefix, sGiven, sSuffix, sFamily) {
			return [sTitle, sGiven, sSuffix, sPrefix, sFamily].filter(Boolean).join(" ");
		},

		/** YYYY-MM-DDThh:mm:ss → DD.MM.YYYY hh:mm */
		fmtDateTime: function (sValue) {
			const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(sValue || "");
			return m ? m[3] + "." + m[2] + "." + m[1] + " " + m[4] + ":" + m[5] : this.fmtDate(sValue);
		},

		/** "026" → "2.6" */
		fmtBmpVersion: function (sValue) {
			const m = /^0*(\d)(\d)$/.exec(sValue || "");
			return m ? m[1] + "." + m[2] : sValue || "";
		},

		/** decimal with comma (68.5 → 68,5) and unit */
		fmtQuantity: function (sValue, sUnit) {
			return sValue ? String(sValue).replace(".", ",") + (sUnit ? " " + sUnit : "") : "";
		},

		fmtYes: function (sValue) {
			return sValue === "1" || sValue === "true" ? this._text("yes") : "";
		},

		/** "~" marks a manual line break in the BMP free texts */
		fmtLines: function (sValue) {
			return (sValue || "").replace(/~/g, "\n");
		},

		/** heading of a block: free text, else the code of S_BMP_ZWISCHENUEBERSCHRIFT, else the default of the first block */
		fmtHeading: function (sText, sCode, mHeadings) {
			return sText || (sCode && ((mHeadings || {})[sCode] || sCode)) || this._text("blockDefault");
		},

		/** trade name, else the (modified) PZN with leading zeros */
		fmtMedicationName: function (sName, sPzn) {
			return sName || (sPzn ? "PZN " + ("00000000" + sPzn).slice(-8) : "");
		},

		/** dose form: free text, else the IFA name of S_BMP_DARREICHUNGSFORM */
		fmtDoseForm: function (sCode, sText, mForms) {
			const oForm = sCode && (mForms || {})[sCode];
			return sText || (oForm ? oForm.name : sCode || "");
		},

		/** morning-noon-evening-night ("0" if missing), or the free text dosage */
		fmtDosage: function (sMorning, sNoon, sEvening, sNight, sText) {
			if (sText) {
				return sText;
			}
			const aValues = [sMorning, sNoon, sEvening, sNight];
			return aValues.some(Boolean) ? aValues.map(function (s) {
				return s || "0";
			}).join(" – ") : "";
		},

		/** dose unit: free text, else S_BMP_DOSIEREINHEIT */
		fmtDoseUnit: function (sCode, sText, mUnits) {
			return sText || (sCode && ((mUnits || {})[sCode] || sCode)) || "";
		},

		/** strength of an active ingredient (free text or structured) */
		fmtStrength: function (sText, sStructured) {
			return sText || sStructured || "";
		},

		/** "seit 01.04.2025", "01.04.2025 – 30.06.2026" */
		fmtPeriod: function (sFirst, sEnd) {
			if (sEnd) {
				return this._text("periodRange", [this.fmtDate(sFirst), this.fmtDate(sEnd)]);
			}
			return sFirst ? this._text("periodSince", [this.fmtDate(sFirst)]) : "";
		},

		/** flags of an entry: Dauermedikation, not part of the BMP print */
		fmtFlags: function (sLongTerm, sBmp) {
			return [sLongTerm === "true" ? this._text("flagLongTerm") : "", sBmp === "false" ? this._text("flagNotBmp") : ""]
				.filter(Boolean).join(" · ");
		},

		/** identifier of the last update: LANR, pharmacy IDF or hospital IK */
		fmtAuthorIdentifier: function (sLanr, sIdf, sKik) {
			return sLanr ? "LANR " + sLanr : sIdf ? "IDF " + sIdf : sKik ? "IK " + sKik : "";
		},

		fmtAddress: function (sStreet, sPostalCode, sCity) {
			return [sStreet, [sPostalCode, sCity].filter(Boolean).join(" ")].filter(Boolean).join(", ");
		},

		_text: function (sKey, aArgs) {
			return this.getView().getModel("mioI18n").getResourceBundle().getText(sKey, aArgs);
		}
	});
});
