/**
 * Object Page of the Datensatz Persoenliche Erklaerungen (gematik NFDM, DPE_Document 1.1).
 * The view binds to the DPE XML document (model "mio", XMLModel with the prefixes DPE and NFDM); new documents are
 * filled from templates/ (mio/mio-dpe/SPEC.md, chapter 5). There is no mapping layer and no server call.
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/common/AuthorStore",
	"sap/m/MessageBox"
], function (MioObjectPageController, FhirXml, AuthorStore, MessageBox) {
	"use strict";

	const TEMPLATES = "medunited/mio/dpe/templates/";
	const DPE_NS = "http://ws.gematik.de/fa/nfds/DPE_Document/v1.1";
	const NFDM_NS = "http://ws.gematik.de/fa/nfds/common/NFDM_Common/v1.1";

	/** children of Persoenliche_Erklaerungen in the order of DPE_Document.xsd */
	const ORDER = ["DPE_Versicherter", "DPE_Versicherter_Einwilligung", "DPE_Gewebe_Organspendeerklaerung",
		"DPE_Vorsorgevollmacht", "DPE_Patientenverfuegung"];

	/** the three kinds of declaration: element, template, i18n key of the name */
	const DECLARATIONS = {
		DPE_Gewebe_Organspendeerklaerung: { template: "declaration-organ-donation.xml", text: "sectionOrganDonation" },
		DPE_Vorsorgevollmacht: { template: "declaration-power-of-attorney.xml", text: "sectionPowerOfAttorney" },
		DPE_Patientenverfuegung: { template: "declaration-advance-directive.xml", text: "sectionAdvanceDirective" }
	};

	/** optional storage locations: removed on save when left empty */
	const OPTIONAL_LOCATIONS = ["DPE_GO_Ablageort", "DPE_VV_Ablageort", "DPE_PV_Ablageort"];

	/** optional leaf elements of the schemas: removed on save when empty */
	const OPTIONAL_LEAVES = ["Vorsatzwort", "Namenszusatz", "Titel", "Anschriftenzusatz", "Wohnsitzlaendercode",
		"DPE_VV_E-Mail", "DPE_VV_Faxnummer"];

	/** NFDM:Adresse parts that are mandatory once an address is given */
	const ADDRESS_MANDATORY = ["NFDM:Postleitzahl", "NFDM:Ort", "NFDM:Strasse", "NFDM:Hausnummer"];

	/** addresses the schema requires (consent location, address of the attorney) */
	const REQUIRED_ADDRESSES = ["DPE:DPE_VE_Ablageort/NFDM:Adresse", "DPE:DPE_VV_Adresse_Bevollmaechtigter/NFDM:Adresse"];

	/** FHIR AdministrativeGender → NFDM:Geschlecht (NFDM_Common_v1_1.xsd, pattern M|W|D|X) */
	const GENDER = { female: "W", male: "M", other: "D", unknown: "X" };

	/** Zusatzdaten of the SMC-B, stored under the FHIR paths used by all MIO libraries (SPECIFICATION.md 5.6) */
	const ORGANIZATION_LINE = "address/line/@value";
	const ORGANIZATION_POSTAL_CODE = "address/postalCode/@value";
	const ORGANIZATION_CITY = "address/city/@value";

	function elements(oNode, sLocalName) {
		return oNode ? Array.prototype.slice.call(oNode.getElementsByTagNameNS("*", sLocalName)) : [];
	}

	function text(oElement) {
		return oElement ? (oElement.textContent || "").trim() : "";
	}

	/** Re-indents the document: whitespace-only text nodes are replaced (leaf values stay as they are). */
	function indent(oElement, sIndent) {
		Array.prototype.slice.call(oElement.childNodes).forEach(function (oNode) {
			if (oNode.nodeType === 3 && !oNode.nodeValue.trim()) {
				oElement.removeChild(oNode);
			}
		});
		const aChildren = Array.prototype.slice.call(oElement.children);
		if (!aChildren.length) {
			return;
		}
		const oDoc = oElement.ownerDocument;
		aChildren.forEach(function (oChild) {
			oElement.insertBefore(oDoc.createTextNode("\n" + sIndent + "  "), oChild);
			indent(oChild, sIndent + "  ");
		});
		oElement.appendChild(oDoc.createTextNode("\n" + sIndent));
	}

	/** "Musterstr. 1" → ["Musterstr.", "1"]; without a trailing number the whole line is the street */
	function splitLine(sLine) {
		const m = /^(.*\S)\s+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)$/.exec((sLine || "").trim());
		return m ? [m[1], m[2]] : [(sLine || "").trim(), ""];
	}

	return MioObjectPageController.extend("medunited.mio.dpe.controller.DpeObjectPage", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			this._useNamespaces(DPE_NS, NFDM_NS);
		},

		getI18nBundleName: function () {
			return "medunited.mio.dpe.i18n.i18n";
		},

		getCreateTemplate: function () {
			return TEMPLATES + "dpe.xml";
		},

		/** Binds the prefixes DPE and NFDM to the namespaces the document uses (v1.0 or v1.1), then shows it. */
		setDocument: function (sXml) {
			let oDoc;
			try {
				oDoc = FhirXml.parse(sXml);
			} catch (e) {
				oDoc = undefined; // the base class reports the error
			}
			const oRoot = oDoc && oDoc.documentElement;
			const oPatient = elements(oDoc, "Versicherter")[0];
			this._useNamespaces(oRoot && oRoot.localName === "DPE_Document" ? oRoot.namespaceURI : DPE_NS,
				oPatient ? oPatient.namespaceURI : NFDM_NS);
			MioObjectPageController.prototype.setDocument.apply(this, arguments);
			this._selectFirstSection();
		},

		/** The host's submit is wrapped so the Zusatzdaten of the SMC-B are stored after a successful upload. */
		startCreate: function (mContext) {
			const mOwn = Object.assign({}, mContext);
			const fnSubmit = mContext && mContext.submit;
			mOwn.submit = (sXml) => Promise.resolve(fnSubmit ? fnSubmit(sXml) : undefined).then((vResult) => {
				this._storeOrganizationData();
				return vResult;
			});
			this._useNamespaces(DPE_NS, NFDM_NS);
			return MioObjectPageController.prototype.startCreate.call(this, mOwn);
		},

		/** Converts the FHIR values of the context into the NFDM formats and fills empty fields with Zusatzdaten. */
		onCreated: function () {
			const oModel = this.getView().getModel("mio");
			const sPatient = "/DPE:Persoenliche_Erklaerungen/DPE:DPE_Versicherter/NFDM:Versicherter/";
			const sAddress = "/DPE:Persoenliche_Erklaerungen/DPE:DPE_Versicherter_Einwilligung/DPE:DPE_VE_Ablageort/NFDM:Adresse/";
			const sBirthDate = oModel.getProperty(sPatient + "NFDM:Geburtsdatum");
			if (/^\d{4}-\d{2}-\d{2}$/.test(sBirthDate)) {
				oModel.setProperty(sPatient + "NFDM:Geburtsdatum", sBirthDate.replace(/-/g, ""));
			}
			oModel.setProperty(sPatient + "NFDM:Geschlecht", GENDER[oModel.getProperty(sPatient + "NFDM:Geschlecht")] || "");

			const aLine = splitLine(oModel.getProperty(sAddress + "NFDM:Strasse"));
			oModel.setProperty(sAddress + "NFDM:Strasse", aLine[0]);
			oModel.setProperty(sAddress + "NFDM:Hausnummer", aLine[1]);
			oModel.setProperty(sAddress + "NFDM:Anschriftenzusatz", oModel.getProperty(sAddress + "NFDM:Anschriftenzusatz").substring(0, 40));

			const sTelematikId = this._organizationTelematikId();
			if (sTelematikId) {
				const mStored = AuthorStore.load("Organization", sTelematikId);
				if (mStored[ORGANIZATION_LINE] && !oModel.getProperty(sAddress + "NFDM:Strasse") && !oModel.getProperty(sAddress + "NFDM:Hausnummer")) {
					const aStored = splitLine(mStored[ORGANIZATION_LINE]);
					oModel.setProperty(sAddress + "NFDM:Strasse", aStored[0]);
					oModel.setProperty(sAddress + "NFDM:Hausnummer", aStored[1]);
				}
				if (mStored[ORGANIZATION_POSTAL_CODE] && !oModel.getProperty(sAddress + "NFDM:Postleitzahl")) {
					oModel.setProperty(sAddress + "NFDM:Postleitzahl", mStored[ORGANIZATION_POSTAL_CODE]);
				}
				if (mStored[ORGANIZATION_CITY] && !oModel.getProperty(sAddress + "NFDM:Ort")) {
					oModel.setProperty(sAddress + "NFDM:Ort", mStored[ORGANIZATION_CITY]);
				}
			}
			oModel.refresh(true);
			this._selectFirstSection();
		},

		/** Switch of a declaration: adds the element from its template (in schema order) or removes it. */
		onToggleDeclaration: function (oEvent) {
			const oSwitch = oEvent.getSource();
			return this.setDeclaration(oSwitch.data("declaration"), oEvent.getParameter("state"));
		},

		/**
		 * @param {string} sName element name of the declaration, e.g. "DPE_Vorsorgevollmacht"
		 * @param {boolean} bPresent add (from the template) or remove the declaration
		 * @returns {Promise} resolved when the document was changed
		 */
		setDeclaration: function (sName, bPresent) {
			const oModel = this.getView().getModel("mio");
			const oDoc = this.getDocument();
			const oParent = elements(oDoc, "Persoenliche_Erklaerungen")[0];
			const oExisting = Array.prototype.find.call(oParent.children, (e) => e.localName === sName);
			if (!bPresent) {
				if (oExisting) {
					oParent.removeChild(oExisting);
				}
				oModel.refresh(true);
				return Promise.resolve();
			}
			if (oExisting) {
				return Promise.resolve();
			}
			return this.loadTemplate(TEMPLATES + DECLARATIONS[sName].template).then((sTemplate) => {
				const oElement = FhirXml.parseElement(oDoc, FhirXml.fill(sTemplate, {}));
				oElement.removeAttributeNS("http://www.w3.org/2000/xmlns/", "NFDM"); // declared on the root
				const iOrder = ORDER.indexOf(sName);
				const oBefore = Array.prototype.find.call(oParent.children, (e) => ORDER.indexOf(e.localName) > iOrder);
				oParent.insertBefore(oElement, oBefore || null);
				oModel.refresh(true);
			});
		},

		/** Footer "In ePA hochladen": addresses are checked as a whole before the common required-field check. */
		onMioSave: function () {
			if (this._markAddresses()) {
				MessageBox.error(this._text("errAddress"), { title: this._commonText("validationTitle") });
				return;
			}
			MioObjectPageController.prototype.onMioSave.apply(this, arguments);
		},

		/** Profile rules on the copy that is uploaded (DPE_Document.xsd, NFDM_Common_v1_1.xsd); throws to stop. */
		beforeSave: function (oDoc) {
			const oDeclarations = elements(oDoc, "Persoenliche_Erklaerungen")[0];
			if (!Object.keys(DECLARATIONS).some((sName) => elements(oDeclarations, sName).length)) {
				throw new Error(this._text("errNoDeclaration"));
			}
			if (!/^[A-Z][0-9]{9}$/.test(text(elements(oDoc, "Versicherten_ID")[0]))) {
				throw new Error(this._text("errKvnr"));
			}
			if (!/^\d{4}(0[0-9]|1[012])(0[0-9]|[12][0-9]|3[01])$/.test(text(elements(oDoc, "Geburtsdatum")[0]))) {
				throw new Error(this._text("errBirthDate"));
			}
			OPTIONAL_LOCATIONS.forEach(function (sName) {
				elements(oDoc, sName).filter((e) => !text(e)).forEach((e) => e.parentNode.removeChild(e));
			});
			OPTIONAL_LEAVES.forEach(function (sName) {
				elements(oDoc, sName).filter((e) => !text(e)).forEach((e) => e.parentNode.removeChild(e));
			});
			elements(oDoc, "Adresse").forEach((oAddress) => {
				if (["Postleitzahl", "Ort", "Strasse", "Hausnummer"].some((s) => !text(elements(oAddress, s)[0]))) {
					throw new Error(this._text("errAddress"));
				}
			});
			indent(oDoc.documentElement, "");
			// time of this write access (gemSpec_InfoNFDM 5.4)
			const sNow = FhirXml.dateTime();
			oDeclarations.setAttribute("DPE_letzte_Aktualisierung_date", sNow.substring(0, 10));
			oDeclarations.setAttribute("DPE_letzte_Aktualisierung_time", sNow.substring(11, 19));
		},

		// ---- formatters (this = controller) ----

		/** NFDM date YYYYMMDD (00 for unknown parts) → DD.MM.YYYY, MM.YYYY or YYYY */
		fmtNfdmDate: function (sValue) {
			const m = /^(\d{4})(\d{2})(\d{2})$/.exec(sValue || "");
			if (!m) {
				return sValue || "";
			}
			if (m[1] === "0000") {
				return this._text("birthDateUnknown");
			}
			return [m[3] !== "00" ? m[3] : "", m[2] !== "00" ? m[2] : "", m[1]].filter(Boolean).join(".");
		},

		fmtNfdmAge: function (sValue) {
			const m = /^(\d{4})(\d{2})(\d{2})$/.exec(sValue || "");
			return m && m[2] !== "00" && m[3] !== "00" ? this.fmtAge(m[1] + "-" + m[2] + "-" + m[3]) : "";
		},

		fmtNfdmGender: function (sCode) {
			return sCode ? this._text("gender_" + sCode) : "";
		},

		fmtDateTime: function (sDate, sTime) {
			return [this.fmtDate(sDate), (sTime || "").substring(0, 5)].filter(Boolean).join(", ");
		},

		/** NFDM:Adresse → "Strasse Hausnummer, Zusatz, PLZ Ort, Land" */
		fmtAddress: function (sStreet, sHouseNumber, sAddition, sPostalCode, sCity, sCountry) {
			return [[sStreet, sHouseNumber].filter(Boolean).join(" "), sAddition, [sPostalCode, sCity].filter(Boolean).join(" "), sCountry]
				.filter(Boolean).join(", ");
		},

		/** number of declarations (part: any value of the document, so it runs again after refresh) */
		fmtDeclarationCount: function () {
			return String(this._presentDeclarations().length);
		},

		fmtDeclarationList: function () {
			const aNames = this._presentDeclarations().map((sName) => this._text(DECLARATIONS[sName].text));
			return aNames.length ? aNames.join(", ") : this._text("noDeclarations");
		},

		// ---- internals ----

		/**
		 * Without a document only the patient section is visible and the Object Page selects it; once the declarations
		 * appear, the page would stay scrolled to the patient. Selects the first visible section instead.
		 */
		_selectFirstSection: function () {
			const oLayout = this.byId("dpeObjectPage");
			const oFirst = oLayout && oLayout.getSections().find((oSection) => oSection.getVisible());
			if (oFirst) {
				oLayout.setSelectedSection(oFirst);
			}
		},

		_presentDeclarations: function () {
			const oDoc = this.getDocument();
			return oDoc && oDoc.documentElement ? Object.keys(DECLARATIONS).filter((sName) => elements(oDoc, sName).length) : [];
		},

		_useNamespaces: function (sDpe, sNfdm) {
			const oModel = this.getView().getModel("mio");
			oModel.setNameSpace(sDpe, "DPE");
			oModel.setNameSpace(sNfdm, "NFDM");
		},

		_organizationTelematikId: function () {
			const oOrganization = this._mCreateContext && this._mCreateContext.organization;
			return oOrganization && oOrganization.identifier && oOrganization.identifier.telematikId;
		},

		/** Keeps the practice address of the consent as Zusatzdaten of the SMC-B (merged with other libraries' values). */
		_storeOrganizationData: function () {
			const sTelematikId = this._organizationTelematikId();
			if (!sTelematikId) {
				return;
			}
			const oModel = this.getView().getModel("mio");
			const sAddress = "/DPE:Persoenliche_Erklaerungen/DPE:DPE_Versicherter_Einwilligung/DPE:DPE_VE_Ablageort/NFDM:Adresse/";
			const mValues = AuthorStore.load("Organization", sTelematikId);
			mValues[ORGANIZATION_LINE] = [oModel.getProperty(sAddress + "NFDM:Strasse"), oModel.getProperty(sAddress + "NFDM:Hausnummer")]
				.filter(Boolean).join(" ");
			mValues[ORGANIZATION_POSTAL_CODE] = oModel.getProperty(sAddress + "NFDM:Postleitzahl");
			mValues[ORGANIZATION_CITY] = oModel.getProperty(sAddress + "NFDM:Ort");
			AuthorStore.save("Organization", sTelematikId, mValues);
		},

		/**
		 * Marks the rendered address fields (fieldGroupIds="mioAddress"): an address the schema requires, or an
		 * optional one with any value, needs postal code, city, street and house number.
		 * @returns {boolean} true if a mandatory part is missing
		 */
		_markAddresses: function () {
			const mGroups = {};
			this.getView().getControlsByFieldGroupId("mioAddress").forEach(function (oControl) {
				const oContext = oControl.getBindingContext("mio");
				if (oControl.getDomRef() && oContext) {
					(mGroups[oContext.getPath()] = mGroups[oContext.getPath()] || []).push(oControl);
				}
			});
			let bMissing = false;
			Object.keys(mGroups).forEach(function (sPath) {
				const aControls = mGroups[sPath];
				const bRequired = REQUIRED_ADDRESSES.some((s) => sPath.endsWith(s)) ||
					aControls.some((c) => String(c.getValue() || "").trim());
				aControls.forEach(function (oControl) {
					const bEmpty = bRequired && ADDRESS_MANDATORY.indexOf(oControl.getBindingPath("value")) >= 0 &&
						!String(oControl.getValue() || "").trim();
					oControl.setValueState(bEmpty ? "Error" : "None");
					if (bEmpty) {
						MioObjectPageController.clearErrorOnInput(oControl);
					}
					bMissing = bMissing || bEmpty;
				});
			});
			return bMissing;
		},

		_text: function (sKey, aArgs) {
			// formatters may run while onInit sets the models, before the i18n model exists
			const oI18n = this.getView().getModel("mioI18n");
			return oI18n ? oI18n.getResourceBundle().getText(sKey, aArgs) : "";
		}
	});
});
