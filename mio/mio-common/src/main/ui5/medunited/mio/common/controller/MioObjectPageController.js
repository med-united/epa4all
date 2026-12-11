/**
 * Base controller of every MIO Object Page view (mio/SPECIFICATION.md, 5.2 and 5.5).
 *
 * Models of the view:
 *   mio            the document itself: XMLModel for XML documents (FHIR XML, HL7 v3, other XML)
 *   view           JSONModel { editMode, source, error }
 *   mioI18n        ResourceModel of the library (getI18nBundleName())
 *   mioCommonI18n  ResourceModel of medunited.mio.common
 *
 * Display: the frontend calls setDocument(sXml). There is no mapping: the view binds to the document.
 * Create (libraries with descriptor.canCreate): the frontend calls startCreate(mContext) with data it loaded
 * itself (patient, practitioner, organization, see 5.6) and the callbacks submit(sXml) and cancel().
 * The library's template (getCreateTemplate()) is filled with mContext, edited in place and saved as is.
 * The library never calls a server.
 */
sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/model/json/JSONModel",
	"sap/ui/model/xml/XMLModel",
	"sap/ui/model/resource/ResourceModel",
	"sap/base/Log",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"../fhir/FhirXml",
	"../AuthorStore"
], function (Controller, JSONModel, XMLModel, ResourceModel, Log, MessageBox, MessageToast, FhirXml, AuthorStore) {
	"use strict";

	const LOCALES = { supportedLocales: ["", "de", "en"], fallbackLocale: "" };

	function humanName(oElement) {
		const oName = oElement && FhirXml.child(oElement, "name");
		if (!oName) {
			return "";
		}
		if (oName.getAttribute("value")) {
			return oName.getAttribute("value"); // Organization.name
		}
		return FhirXml.value(oElement, "name/text") || ["prefix", "given", "family"].map(function (s) {
			return FhirXml.value(oElement, "name/" + s);
		}).filter(Boolean).join(" ");
	}

	const MioObjectPageController = Controller.extend("medunited.mio.common.controller.MioObjectPageController", {

		onInit: function () {
			const oView = this.getView();
			const oModel = new XMLModel();
			oModel.setSizeLimit(1000);
			oView.setModel(oModel, "mio");
			oView.setModel(new JSONModel({ editMode: false, source: "", error: "" }), "view");
			oView.setModel(new ResourceModel(Object.assign({ bundleName: this.getI18nBundleName() }, LOCALES)), "mioI18n");
			oView.setModel(new ResourceModel(Object.assign({ bundleName: "medunited.mio.common.i18n.i18n" }, LOCALES)), "mioCommonI18n");
		},

		/** @abstract @returns {string} e.g. "medunited.mio.vaccination.i18n.i18n" */
		getI18nBundleName: function () {
			throw new Error("getI18nBundleName not implemented");
		},

		/** @abstract optional (create mode) @returns {string} module path of the template, e.g. "medunited/mio/vaccination/templates/vaccination-prime.xml" */
		getCreateTemplate: function () {
			throw new Error("This MIO library does not support creating documents");
		},

		/**
		 * Optional (create mode): fields the cards do not carry (5.6, Zusatzdaten), per resource type, relative to
		 * the resource; kept in the browser per Telematik-ID of the card.
		 * @returns {object} e.g. { Practitioner: ["telecom/value/@value"], Organization: ["address/city/@value"] }
		 */
		getAdditionalData: function () {
			return {};
		},

		/** Optional hook: called with a copy of the document before pruning and upload; throw an Error to stop. */
		beforeSave: function (oDoc) {
		},

		/** Optional hook: called after the template was filled (e.g. to add a first row). */
		onCreated: function () {
		},

		getDocument: function () {
			return this.getView().getModel("mio").getData();
		},

		setDocument: function (sXml) {
			const oView = this.getView();
			let sError = "";
			try {
				oView.getModel("mio").setData(FhirXml.parse(sXml));
			} catch (oError) {
				Log.error("Cannot read MIO document", oError, this.getMetadata().getName());
				sError = oError.message;
			}
			oView.getModel("view").setData({ editMode: false, source: sXml, error: sError });
		},

		/** Loads a template shipped with the library (a static file, no server data). */
		loadTemplate: function (sModulePath) {
			this._mTemplates = this._mTemplates || {};
			if (!this._mTemplates[sModulePath]) {
				this._mTemplates[sModulePath] = fetch(sap.ui.require.toUrl(sModulePath)).then(function (oResponse) {
					return oResponse.ok ? oResponse.text() : Promise.reject(new Error(sModulePath + ": " + oResponse.status));
				});
			}
			return this._mTemplates[sModulePath];
		},

		/**
		 * Switches to the create mode.
		 * @param {object} mContext { patient, practitioner, organization (FHIR names, 5.7), submit(sXml) → Promise, cancel() }
		 */
		startCreate: function (mContext) {
			this._mCreateContext = mContext || {};
			return this.loadTemplate(this.getCreateTemplate()).then((sTemplate) => {
				const oModel = this.getView().getModel("mio");
				oModel.setData(FhirXml.parse(FhirXml.fill(sTemplate, this._mCreateContext)));
				this._forEachAdditional(function (sPath, sKey, mStored) {
					if (mStored[sKey] && !oModel.getProperty(sPath)) {
						oModel.setProperty(sPath, mStored[sKey]);
					}
				});
				this.getView().getModel("view").setData({ editMode: true, source: "", error: "" });
				return this.onCreated();
			});
		},

		/** Footer button "In ePA hochladen". */
		onMioSave: function () {
			if (this._markRequired()) {
				MessageBox.error(this._commonText("requiredMissing"), { title: this._commonText("validationTitle") });
				return;
			}
			let sXml;
			try {
				const oCopy = this.getDocument().cloneNode(true);
				this.beforeSave(oCopy);
				sXml = FhirXml.serialize(FhirXml.prune(oCopy));
			} catch (oError) {
				MessageBox.error(oError.message, { title: this._commonText("validationTitle") });
				return;
			}
			const oView = this.getView();
			oView.setBusy(true);
			Promise.resolve(this._mCreateContext.submit ? this._mCreateContext.submit(sXml) : undefined)
				.then(() => {
					this._storeAdditional();
					this.setDocument(sXml);
					MessageToast.show(this._commonText("uploaded"));
				})
				.catch((oError) => {
					if (oError && oError.message) {
						MessageBox.error(oError.message);
					}
				})
				.finally(() => oView.setBusy(false));
		},

		/** Footer button "Abbrechen". */
		onMioCancel: function () {
			if (this._mCreateContext && this._mCreateContext.cancel) {
				this._mCreateContext.cancel();
			}
		},

		// ---- formatters for documents (bound with ".fmt…", this = controller) ----

		/** FHIR date/dateTime → German date in the precision given (YYYY, MM.YYYY, DD.MM.YYYY) */
		fmtDate: function (sValue) {
			const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(sValue || "");
			return m ? [m[3], m[2], m[1]].filter(Boolean).join(".") : "";
		},

		fmtGender: function (sCode) {
			return sCode ? this._commonText("gender_" + sCode) : "";
		},

		fmtAge: function (sBirthDate) {
			const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sBirthDate || "");
			if (!m) {
				return "";
			}
			const oNow = new Date();
			let iAge = oNow.getFullYear() - Number(m[1]);
			if (oNow.getMonth() + 1 < Number(m[2]) || (oNow.getMonth() + 1 === Number(m[2]) && oNow.getDate() < Number(m[3]))) {
				iAge--;
			}
			return String(iAge);
		},

		/** Display text of a reference: name of a Patient/Practitioner/Organization, "person, organization" of a PractitionerRole */
		fmtReference: function (sReference) {
			const oDoc = this.getDocument();
			const oResource = FhirXml.resolve(oDoc, sReference);
			if (!oResource) {
				return "";
			}
			if (oResource.localName === "PractitionerRole") {
				return [FhirXml.value(oResource, "practitioner/reference"), FhirXml.value(oResource, "organization/reference")]
					.map(function (sRef) {
						return humanName(FhirXml.resolve(oDoc, sRef));
					}).filter(Boolean).join(", ");
			}
			return humanName(oResource);
		},

		/** "system|code" key of a coding, for ComboBoxes over codes from several systems */
		fmtCodingKey: function (sSystem, sCode) {
			return sCode ? sSystem + "|" + sCode : "";
		},

		/** Sets system, code, display (and the German display extension, if the template has it) of a coding. */
		setCoding: function (sCodingPath, oEntry) {
			const oModel = this.getView().getModel("mio");
			oModel.setProperty(sCodingPath + "/system/@value", oEntry.system || "http://snomed.info/sct");
			oModel.setProperty(sCodingPath + "/code/@value", oEntry.code || "");
			oModel.setProperty(sCodingPath + "/display/@value", oEntry.display || "");
			oModel.setProperty(sCodingPath + "/display/extension/extension/valueString/@value", oEntry.german || "");
		},

		_forEachAdditional: function (fnCallback) {
			const oDoc = this.getDocument();
			const mAdditional = this.getAdditionalData();
			Object.keys(mAdditional).forEach((sType) => {
				const sBase = FhirXml.resourcePath(oDoc, sType);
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

		_storeAdditional: function () {
			const oModel = this.getView().getModel("mio");
			const mValues = {};
			this._forEachAdditional(function (sPath, sKey, mStored, sType, sTelematikId) {
				const sId = sType + "." + sTelematikId;
				mValues[sId] = mValues[sId] || { type: sType, telematikId: sTelematikId, values: {} };
				mValues[sId].values[sKey] = oModel.getProperty(sPath) || "";
			});
			Object.keys(mValues).forEach(function (sId) {
				AuthorStore.save(mValues[sId].type, mValues[sId].telematikId, mValues[sId].values);
			});
		},

		/** Marks empty, rendered controls with fieldGroupIds="mioRequired". @returns {boolean} true if one is empty */
		_markRequired: function () {
			let bMissing = false;
			this.getView().getControlsByFieldGroupId("mioRequired").forEach(function (oControl) {
				// only input controls: an opened ComboBox list adds inner controls (ValueStateHeader) to the field group
				if (!oControl.getDomRef() || !oControl.isA(["sap.m.InputBase", "sap.m.Select"])) {
					return;
				}
				const bEmpty = MioObjectPageController.isEmptyControl(oControl);
				oControl.setValueState(bEmpty ? "Error" : "None");
				if (bEmpty) {
					MioObjectPageController.clearErrorOnInput(oControl);
				}
				bMissing = bMissing || bEmpty;
			});
			return bMissing;
		},

		_commonText: function (sKey, aArgs) {
			return this.getView().getModel("mioCommonI18n").getResourceBundle().getText(sKey, aArgs);
		}
	});

	/** @returns {boolean} true if a required input control has no value */
	MioObjectPageController.isEmptyControl = function (oControl) {
		const vValue = oControl.isA("sap.m.MultiComboBox") ? oControl.getSelectedKeys() :
			oControl.isA(["sap.m.ComboBox", "sap.m.Select"]) ? oControl.getSelectedKey() : oControl.getValue();
		return Array.isArray(vValue) ? !vValue.length : !String(vValue || "").trim();
	};

	/** Removes the Error value state as soon as the user fills the control (once per control). */
	MioObjectPageController.clearErrorOnInput = function (oControl) {
		if (oControl.data("mioClearErrorOnInput")) {
			return;
		}
		oControl.data("mioClearErrorOnInput", true);
		const fnCheck = function () {
			if (oControl.getValueState() === "Error" && !MioObjectPageController.isEmptyControl(oControl)) {
				oControl.setValueState("None");
			}
		};
		["change", "liveChange", "selectionChange", "selectionFinish"].forEach(function (sEvent) {
			if (oControl.getMetadata().hasEvent(sEvent)) {
				oControl.attachEvent(sEvent, fnCheck);
			}
		});
	};

	return MioObjectPageController;
});