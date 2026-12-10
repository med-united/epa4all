/**
 * Object Page of the Notfalldatensatz (gematik NFDM, NFD_Document 1.4.0). The view binds to the NFD XML document
 * itself (model "mio", XMLModel, mio/mio-nfd/SPEC.md chapter 4). Display only: an NFD needs the QES of the
 * physician, see SPEC.md chapter 5.
 *
 * Paths in the view use the element names of the schema with fixed prefixes, independent of the prefixes of the
 * document: no prefix = NFD_Document namespace, "NFDM:" = NFDM_Common, "ds:" = XML-DSig, "xades:" = XAdES.
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController"
], function (MioObjectPageController) {
	"use strict";

	const NFD_NS = "http://ws.gematik.de/fa/nfds/NFD_Document/v1.4";
	const NFDM_NS = "http://ws.gematik.de/fa/nfds/common/NFDM_Common/v1.1";
	const NFDM_PREFIX = "http://ws.gematik.de/fa/nfds/common/NFDM_Common/";
	const DS_NS = "http://www.w3.org/2000/09/xmldsig#";
	const XADES_NS = "http://uri.etsi.org/01903/v1.3.2#";

	function elementChildren(oElement, sLocalName) {
		return oElement ? Array.prototype.filter.call(oElement.children, function (c) {
			return c.localName === sLocalName;
		}) : [];
	}

	return MioObjectPageController.extend("medunited.mio.nfd.controller.NfdObjectPage", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			this._setNameSpaces(NFD_NS, NFDM_NS);
		},

		getI18nBundleName: function () {
			return "medunited.mio.nfd.i18n.i18n";
		},

		/** Shows the document; the namespaces of the model follow the NFD version of the document (v1.x). */
		setDocument: function (sXml) {
			MioObjectPageController.prototype.setDocument.apply(this, arguments);
			const oRoot = this._root();
			if (oRoot && oRoot.namespaceURI && (oRoot.namespaceURI !== this._sNfdNs || this._commonNs(oRoot) !== this._sNfdmNs)) {
				this._setNameSpaces(oRoot.namespaceURI, this._commonNs(oRoot));
				this.getView().getModel("mio").refresh(true);
			}
			// sections are shown or hidden by the content: start at the first visible one (the page would otherwise
			// keep the section selected while the document was empty, e.g. "Patient")
			const oLayout = this.byId("nfdObjectPage");
			const oFirst = oLayout.getSections().find((s) => s.getVisible());
			if (oFirst) {
				oLayout.setSelectedSection(oFirst);
			}
		},

		_setNameSpaces: function (sNfd, sNfdm) {
			const oModel = this.getView().getModel("mio");
			this._sNfdNs = sNfd;
			this._sNfdmNs = sNfdm;
			oModel.setNameSpace(sNfd);
			oModel.setNameSpace(sNfdm, "NFDM");
			oModel.setNameSpace(DS_NS, "ds");
			oModel.setNameSpace(XADES_NS, "xades");
		},

		_commonNs: function (oRoot) {
			const oElement = Array.prototype.find.call(oRoot.getElementsByTagName("*"), function (e) {
				return (e.namespaceURI || "").indexOf(NFDM_PREFIX) === 0;
			});
			return oElement ? oElement.namespaceURI : NFDM_NS;
		},

		_root: function () {
			const oDoc = this.getDocument();
			return oDoc && oDoc.documentElement && oDoc.documentElement.localName === "NFD_Document" ? oDoc.documentElement : null;
		},

		/** @returns {Element[]} elements at a path of local names below NFD_Document, e.g. "Notfalldaten/NFD_Befunddaten/Diagnosen" */
		_nodes: function (sPath) {
			const oRoot = this._root();
			return !oRoot ? [] : sPath.split("/").reduce(function (aElements, sName) {
				return aElements.reduce(function (aResult, e) {
					return aResult.concat(elementChildren(e, sName));
				}, []);
			}, [oRoot]);
		},

		/** i18n text; "" while the view is created (bindings to "view" resolve before the i18n model is set) */
		_text: function (sKey, aArgs) {
			const oI18n = this.getView().getModel("mioI18n");
			return oI18n ? oI18n.getResourceBundle().getText(sKey, aArgs) : "";
		},

		// ---- formatters (parts include view>/source so they run again for every document) ----

		_count: function (sPath) {
			return this._nodes(sPath).length;
		},

		fmtDiagnosisCount: function () {
			return String(this._count("Notfalldaten/NFD_Befunddaten/Diagnosen"));
		},

		fmtMedicationCount: function () {
			return String(this._count("Notfalldaten/NFD_Medikationseintrag"));
		},

		fmtAllergyCount: function () {
			return String(this._count("Notfalldaten/NFD_Befunddaten/Allergien_Unvertraeglichkeiten"));
		},

		/** sections are hidden without content (SPECIFICATION.md 5.3) */
		fmtHasDiagnoses: function (sError) {
			return !sError && this._count("Notfalldaten/NFD_Befunddaten/Diagnosen") > 0;
		},

		fmtHasMedication: function (sError) {
			return !sError && this._count("Notfalldaten/NFD_Medikationseintrag") > 0;
		},

		fmtHasAllergies: function (sError) {
			return !sError && this._count("Notfalldaten/NFD_Befunddaten/Allergien_Unvertraeglichkeiten") > 0;
		},

		fmtHasNotes: function (sError) {
			return !sError && this._count("Notfalldaten/NFD_Befunddaten/Besondere_Hinweise") > 0 &&
				this._nodes("Notfalldaten/NFD_Befunddaten/Besondere_Hinweise")[0].children.length > 0;
		},

		/** one formatter per kind of special note (sub sections of Besondere Hinweise) */
		fmtHasNote: function (sError, sSource, sKind) {
			return !sError && this._count("Notfalldaten/NFD_Befunddaten/Besondere_Hinweise/" + sKind) > 0;
		},

		fmtHasPregnancy: function (sError, sSource) {
			return this.fmtHasNote(sError, sSource, "Schwangerschaft");
		},

		fmtHasImplants: function (sError, sSource) {
			return this.fmtHasNote(sError, sSource, "Implantate");
		},

		fmtHasCommunicationDisorders: function (sError, sSource) {
			return this.fmtHasNote(sError, sSource, "Kommunikationsstoerungen");
		},

		fmtHasRunawayRisk: function (sError, sSource) {
			return this.fmtHasNote(sError, sSource, "Weglaufgefaehrdung");
		},

		fmtHasOtherNotes: function (sError, sSource) {
			return this.fmtHasNote(sError, sSource, "Sonstige_Hinweise");
		},

		fmtHasAdditionalInformation: function (sError) {
			return !sError && this._nodes("Notfalldaten/NFD_Freiwillige_Zusatzinformationen/Freiwillige_Zusatzinformationen")
				.some((e) => !!e.textContent.trim());
		},

		fmtHasTreating: function (sError) {
			return !sError && this._count("Notfalldaten/NFD_Versicherter/NFD_Behandelnder_Arzt_Institution") > 0;
		},

		fmtHasContact: function (sError) {
			return !sError && this._count("Notfalldaten/NFD_Versicherter/NFD_Benachrichtigungskontakt") > 0;
		},

		fmtHasContacts: function (sError, sSource) {
			return this.fmtHasTreating(sError, sSource) || this.fmtHasContact(sError, sSource);
		},

		/** title of a treating physician/institution: "Hans Topp-Glücklich (Hausarzt)" */
		fmtTreatingTitle: function (sGiven, sFamily, sRole) {
			const sName = [sGiven, sFamily].filter(Boolean).join(" ");
			return sRole ? sName + " (" + sRole + ")" : sName;
		},

		/** @returns {boolean} SignatureArzt carries a ds:Signature (QES of the physician) */
		_isSigned: function () {
			return this._nodes("SignatureArzt").some(function (e) {
				return e.getElementsByTagNameNS(DS_NS, "Signature").length > 0;
			});
		},

		fmtIsSigned: function () {
			return this._isSigned();
		},

		fmtSignatureText: function () {
			return this._text(this._isSigned() ? "signed" : "unsigned");
		},

		fmtSignatureState: function () {
			return this._isSigned() ? "Success" : "Warning";
		},

		/** SigningTime of the XAdES signature, as German date and time */
		fmtSigningTime: function () {
			const oTime = this._nodes("SignatureArzt").map((e) => e.getElementsByTagNameNS(XADES_NS, "SigningTime")[0]).find(Boolean);
			const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(oTime ? oTime.textContent.trim() : "");
			return m ? m[3] + "." + m[2] + "." + m[1] + " " + m[4] + ":" + m[5] : "";
		},

		/** NFD dates: YYYYMMDD (NFDM ISO8601Date), YYYYMM, YYYY, xs:date; other free text as is */
		fmtNfdDate: function (sValue) {
			const s = (sValue || "").trim();
			const m = /^(\d{4})(\d{2})?(\d{2})?$/.exec(s);
			if (m) {
				return [m[3], m[2], m[1]].filter(Boolean).join(".");
			}
			return /^\d{4}-\d{2}(-\d{2})?/.test(s) ? this.fmtDate(s) : s;
		},

		/** date and time of the last update (attributes of Notfalldaten) */
		fmtUpdated: function (sDate, sTime) {
			const sResult = this.fmtNfdDate(sDate);
			return sResult && sTime ? sResult + " " + sTime.substring(0, 5) : sResult;
		},

		fmtNfdAge: function (sBirthDate) {
			const m = /^(\d{4})(\d{2})(\d{2})$/.exec((sBirthDate || "").trim());
			return m ? this.fmtAge(m[1] + "-" + m[2] + "-" + m[3]) : "";
		},

		/** Geschlecht M, W, D, X (NFDM_Common) */
		fmtNfdGender: function (sCode) {
			return sCode ? this._text("gender_" + sCode.trim()) : "";
		},

		fmtPersonName: function (sTitle, sGiven, sPrefix, sFamily, sSuffix) {
			return [sTitle, sGiven, sPrefix, sFamily, sSuffix].map((s) => (s || "").trim()).filter(Boolean).join(" ");
		},

		fmtAddress: function (sStreet, sHouseNumber, sPostalCode, sCity, sAddition) {
			const sLine = [sStreet, sHouseNumber].filter(Boolean).join(" ");
			const sCityLine = [sPostalCode, sCity].filter(Boolean).join(" ");
			return [sLine, sAddition, sCityLine].filter(Boolean).join(", ");
		},

		/** Telefonnummer, Faxnummer, E-Mail of one Kommunikationsdaten element */
		fmtCommunication: function (sPhone, sFax, sEmail) {
			return [
				sPhone ? this._text("phone") + " " + sPhone : "",
				sFax ? this._text("fax") + " " + sFax : "",
				sEmail ? this._text("email") + " " + sEmail : ""
			].filter(Boolean).join(" · ");
		},

		/** diagnostiziert_indiziert: DI_Arzt (name, field, place) or DI_Institution (name, department, place) */
		fmtDiagnosedBy: function (sName, sField, sPlace, sInstitution, sDepartment, sInstitutionPlace) {
			const sPerson = [sName, sField].filter(Boolean).join(", ");
			const sOrganization = [sInstitution, sDepartment].filter(Boolean).join(", ");
			return [sPerson, sOrganization, sPlace || sInstitutionPlace].filter(Boolean).join(", ");
		},

		/** Diagnosesicherheit A, G, V, Z */
		fmtCertainty: function (sCode) {
			const s = (sCode || "").trim();
			return s ? this._text("certainty_" + s) : "";
		},

		fmtCertaintyState: function (sCode) {
			return { G: "Success", V: "Warning", A: "None", Z: "Information" }[(sCode || "").trim()] || "None";
		},

		/** Seitenlokalisation L, R, B */
		fmtSide: function (sCode) {
			const s = (sCode || "").trim();
			return s ? this._text("side_" + s) : "";
		},

		fmtCodeSystem: function (sCode, sSystem, sVersion) {
			if (!sCode) {
				return "";
			}
			const sSystemText = [sSystem, sVersion].filter(Boolean).join(" ");
			return sSystemText ? sCode + " (" + sSystemText + ")" : sCode;
		},

		fmtYesNo: function (sValue) {
			const s = (sValue || "").trim();
			return s === "1" || s === "true" ? this._text("yes") : s === "0" || s === "false" ? this._text("no") : "";
		},

		/** Medikation (M): Arzneimittelname; Rezeptur (R): free text */
		fmtMedicationName: function (sName, sRecipe, sFirstActiveIngredient) {
			return sName || sRecipe || sFirstActiveIngredient || "";
		},

		fmtPzn: function (sPzn) {
			return sPzn ? "PZN " + sPzn : "";
		},

		/** 4-part scheme "1-0-1-0" (missing parts "0") or the free text dosage, followed by the dosage unit */
		fmtDosage: function (sMorning, sNoon, sEvening, sNight, sFreeText, sUnitCode, sUnitText) {
			const aScheme = [sMorning, sNoon, sEvening, sNight];
			const sScheme = aScheme.some(Boolean) ? aScheme.map((s) => s || "0").join("-") : "";
			const sUnit = sUnitText || (sUnitCode ? this._text("unitCode", [sUnitCode]) : "");
			return [sScheme || sFreeText || "", sScheme || sFreeText ? sUnit : ""].filter(Boolean).join(" ");
		},

		/** Darreichungsform: free text, otherwise the IFA code */
		fmtDoseForm: function (sCode, sText) {
			return sText || sCode || "";
		},

		/** Wirkstärke: free text or structured (e.g. 5mg/1ml) */
		fmtStrength: function (sIngredient, sStrength, sStructured) {
			return [sIngredient, sStrength || sStructured].filter(Boolean).join(" ");
		},

		/** "Arzt" / "Institution" of BAI_Art and DI_Art */
		fmtKind: function (sKind) {
			return sKind ? this._text("kind_" + sKind) : "";
		}
	});
});
