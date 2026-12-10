/**
 * Base controller of the eDMP Object Pages (KBV eDMP, HL7 CDA R1 "levelone" + SCIPHOX; mio/mio-dmp-dm2/SPEC.md,
 * chapter "Vorlage für weitere eDMP-Module"). Extends MioObjectPageController:
 *
 *   mio          XMLModel on the document with the namespaces "" = urn::hl7-org/cda and "sciphox" = urn::sciphox-org/sciphox,
 *                so views bind with sciphox:Beobachtung whatever prefix a document uses
 *   terminology  JSONModel of the library's model/terminology.json (generated from the KBV XSD by tools/):
 *                { documentTypes: [{ code, display, kind }], paragraphs: [{ caption, parameters: [{ parameter, kind,
 *                multiple, values, units, documentKinds, required, children }] }] }
 *   cdaI18n      texts of the shared eDMP fragments (medunited/mio/common/cda/i18n)
 *
 * The shared fragments (medunited.mio.common.view.Edmp*) bind to the eDMP header and the paragraphs; the edit rows of
 * the observations come from cdaObservationFactory, which picks the control from the terminology entry of the
 * parameter and binds it to the observation in the document. There is no mapping layer.
 *
 * A library implements getI18nBundleName(), getCreateTemplate() and getTerminologyUrl().
 */
sap.ui.define([
	"../controller/MioObjectPageController",
	"./CdaXml",
	"../AuthorStore",
	"sap/ui/model/json/JSONModel",
	"sap/ui/model/resource/ResourceModel",
	"sap/ui/core/Item",
	"sap/m/ColumnListItem",
	"sap/m/Label",
	"sap/m/Text",
	"sap/m/Input",
	"sap/m/Select",
	"sap/m/MultiComboBox",
	"sap/m/DatePicker",
	"sap/m/HBox",
	"sap/m/VBox"
], function (MioObjectPageController, CdaXml, AuthorStore, JSONModel, ResourceModel, Item, ColumnListItem, Label, Text, Input,
	Select, MultiComboBox, DatePicker, HBox, VBox) {
	"use strict";

	/**
	 * XMLModel resolves "a/3/b" as [a[3]] and then reads b of undefined, which throws. Bindings with an index segment are
	 * created by every list binding (row contexts like .../Beobachtung/12); when the document is replaced (next example,
	 * uploaded document after the create mode) the old rows are updated once against the new document before the list
	 * binding removes them, and a shorter document makes them throw. A missing node therefore resolves to "nothing".
	 */
	function tolerateMissingNodes(oModel) {
		const fnChildren = oModel._getChildElementsByTagName;
		const fnAttribute = oModel._getAttribute;
		oModel._getChildElementsByTagName = function (oNode) {
			return oNode ? fnChildren.apply(this, arguments) : [];
		};
		oModel._getAttribute = function (oNode) {
			return oNode ? fnAttribute.apply(this, arguments) : undefined;
		};
	}

	const HEADER = "/clinical_document_header";
	/** the provider/person element holds the data of the eHBA (name, LANR) and of the SMC-B (BSNR, address, phone) */
	const PROVIDER = HEADER + "/provider/person";
	const DOCUMENT_TYPE = HEADER + "/document_type_cd/@V";

	function items(aValues, bEmpty) {
		return (bEmpty ? [""] : []).concat(aValues || []).map(function (v) {
			return new Item({ key: v, text: v });
		});
	}

	return MioObjectPageController.extend("medunited.mio.common.cda.CdaObjectPageController", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			const oView = this.getView();
			const oModel = oView.getModel("mio");
			oModel.setNameSpace(CdaXml.NS.cda);
			oModel.setNameSpace(CdaXml.NS.sciphox, "sciphox");
			tolerateMissingNodes(oModel);
			oView.setModel(new ResourceModel({ bundleName: "medunited.mio.common.cda.i18n.i18n", supportedLocales: ["", "de", "en"],
				fallbackLocale: "" }), "cdaI18n");
			const oTerminology = new JSONModel();
			oTerminology.setSizeLimit(500);
			oView.setModel(oTerminology, "terminology");
			this._oTerminologyLoaded = oTerminology.loadData(sap.ui.require.toUrl(this.getTerminologyUrl()));
		},

		/** @abstract @returns {string} module path of the terminology, e.g. "medunited/mio/dmpdm2/model/terminology.json" */
		getTerminologyUrl: function () {
			throw new Error("getTerminologyUrl not implemented");
		},

		/** @returns {Promise} resolves when the terminology is loaded */
		terminologyLoaded: function () {
			return this._oTerminologyLoaded;
		},

		/**
		 * Zusatzdaten (5.6) of the eDMP header: LANR per eHBA; BSNR, practice address and phone per SMC-B.
		 * Paths relative to clinical_document_header/provider/person; the template has id[0] = BSNR, id[1] = LANR.
		 */
		getAdditionalData: function () {
			return {
				Practitioner: ["id/1/@EX"],
				Organization: ["id/0/@EX", "addr/STR/@V", "addr/HNR/@V", "addr/ZIP/@V", "addr/CTY/@V", "telecom/@V"]
			};
		},

		/** @returns {string} model path the additional data of a resource type are relative to */
		getAdditionalDataBase: function () {
			return PROVIDER;
		},

		/** Create mode: waits for the terminology (edit rows) and adds the address parts STR/HNR to the context. */
		startCreate: function (mContext) {
			return this.terminologyLoaded().then(() =>
				MioObjectPageController.prototype.startCreate.call(this, CdaXml.createContext(mContext)));
		},

		/** After filling the template: the HL7 gender code from the FHIR gender of the context. */
		onCreated: function () {
			const oPatient = this._mCreateContext.patient || {};
			this.getView().getModel("mio").setProperty(HEADER + "/patient/administrative_gender_cd/@V", CdaXml.fromFhirGender(oPatient.gender));
		},

		/**
		 * Before upload (on a copy): service_tmr = origination_dttm, BSNR as root of the document and patient ids,
		 * "tel:" for the phone, then CdaXml.finalize (EE/EV, values, prune, required fields).
		 */
		beforeSave: function (oDoc) {
			const oHeader = CdaXml.element(oDoc.documentElement, "clinical_document_header");
			const oPerson = CdaXml.element(oHeader, "provider/person");
			const oBsnr = CdaXml.children(oPerson, "id").find((e) => e.getAttribute("RT") === "BSNR");
			const sBsnr = oBsnr ? oBsnr.getAttribute("EX").trim() : "";
			["id", "set_id", "patient/person/id"].forEach(function (sPath) {
				const oId = CdaXml.element(oHeader, sPath);
				if (oId) {
					oId.setAttribute("RT", sBsnr);
				}
			});
			CdaXml.element(oHeader, "service_tmr").setAttribute("V", CdaXml.attribute(oHeader, "origination_dttm", "V"));
			CdaXml.children(oPerson, "telecom").forEach(function (oTelecom) {
				const sValue = (oTelecom.getAttribute("V") || "").trim();
				oTelecom.setAttribute("V", sValue && !/^(tel|fax|mailto|http|ftp):/.test(sValue) ? "tel:" + sValue : sValue);
			});
			const aProblems = CdaXml.finalize(oDoc, this.getView().getModel("terminology").getData());
			if (aProblems.length) {
				const fmt = (f, iDecimals) => f === undefined ? "" : (iDecimals ? f.toFixed(iDecimals) : String(f)).replace(".", ",");
				throw new Error(aProblems.map((p) => this._cdaText("problem_" + p.type, [p.paragraph, p.parameter,
					fmt(p.min, p.decimals), fmt(p.max, p.decimals), p.unit || ""])).join("\n"));
			}
		},

		// ---- edit mode: one table row per observation of the template ----

		/**
		 * Factory of the edit rows (list binding of the observations of a paragraph): label and control by the
		 * terminology entry of the parameter, bound to the observation in the document.
		 */
		cdaObservationFactory: function (sId, oContext) {
			const oObservation = oContext.getObject();
			const oDefinition = this.definition(CdaXml.paragraphOf(oObservation), CdaXml.parameter(oObservation)) || {};
			return new ColumnListItem(sId, {
				vAlign: "Middle",
				visible: { path: "mio>" + DOCUMENT_TYPE, formatter: (sType) => this.isApplicable(oDefinition, sType) },
				cells: [
					new Label({ text: { path: "mio>sciphox:Parameter/@DN" }, required: !!oDefinition.required, wrapping: true }),
					this._createField(oDefinition, oContext)
				]
			});
		},

		/** @returns {object|undefined} terminology entry of a parameter in a paragraph */
		definition: function (sCaption, sParameter) {
			const oData = this.getView().getModel("terminology").getData() || {};
			const oParagraph = (oData.paragraphs || []).find((p) => p.caption === sCaption);
			return oParagraph && oParagraph.parameters.find((p) => p.parameter === sParameter);
		},

		/** @returns {boolean} the parameter belongs to the kind (EE/EV) of the document type */
		isApplicable: function (oDefinition, sDocumentType) {
			const sKind = CdaXml.documentKind(sDocumentType);
			return !oDefinition || !oDefinition.documentKinds || !sKind || oDefinition.documentKinds.indexOf(sKind) >= 0;
		},

		_createField: function (oDefinition, oContext) {
			const aRequired = oDefinition.required ? ["mioRequired"] : [];
			switch (oDefinition.kind) {
				case "value": {
					const aUnits = oDefinition.units || [];
					const aItems = [new Input({
						value: { path: "mio>sciphox:Ergebniswert/@V" }, width: "8rem", placeholder: this._cdaRange(aUnits[0]),
						// with text alternatives (e.g. eGFR "Nicht bestimmt") one of both is required: checked in beforeSave
						fieldGroupIds: oDefinition.values && oDefinition.values.length ? [] : aRequired
					}).addStyleClass("sapUiTinyMarginEnd")];
					if (aUnits.length > 1) {
						aItems.push(new Select({ selectedKey: { path: "mio>sciphox:Ergebniswert/@U" }, items: items(aUnits.map((u) => u.unit)) }));
					} else if (aUnits[0] && aUnits[0].unit !== "Anzahl") {
						aItems.push(new Text({ text: aUnits[0].unit }));
					}
					if (oDefinition.values && oDefinition.values.length) {
						aItems.push(new Select({ forceSelection: false, selectedKey: { path: "mio>sciphox:Ergebnistext/@V" },
							items: items(oDefinition.values, true) }).addStyleClass("sapUiSmallMarginBegin"));
					}
					return new HBox({ alignItems: "Center", wrap: "Wrap", items: aItems });
				}
				case "date":
					return new DatePicker({ value: { path: "mio>sciphox:Zeitpunkt_dttm/@V" }, valueFormat: "yyyy-MM-dd",
						displayFormat: "dd.MM.yyyy", width: "12rem", fieldGroupIds: aRequired });
				case "group":
					return new VBox({
						items: {
							path: "mio>sciphox:Beobachtungen/sciphox:Beobachtung",
							templateShareable: false,
							template: new HBox({ alignItems: "Center", items: [
								new Text({ text: { path: "mio>sciphox:Parameter/@DN" }, width: "12rem" }),
								new Select({ forceSelection: false, selectedKey: { path: "mio>sciphox:Ergebnistext/@V" },
									items: items(oDefinition.values, true) })
							] })
						}
					});
				default:
					if (oDefinition.multiple) {
						return new MultiComboBox({
							width: "100%",
							fieldGroupIds: aRequired,
							items: items(oDefinition.values),
							selectedKeys: { path: "mio>sciphox:Parameter/@DN", mode: "OneWay", formatter: () => CdaXml.texts(oContext.getObject()) },
							selectionFinish: (oEvent) => {
								CdaXml.setTexts(oContext.getObject(), oEvent.getSource().getSelectedKeys(), oDefinition.values);
								oContext.getModel().refresh(true);
							}
						});
					}
					return new Select({ forceSelection: false, width: "100%", fieldGroupIds: aRequired,
						selectedKey: { path: "mio>sciphox:Ergebnistext/@V" }, items: items(oDefinition.values, true) });
			}
		},

		/** Document type chosen in the create mode: DN of the code from the terminology. */
		onCdaDocumentTypeChange: function () {
			const oModel = this.getView().getModel("mio");
			const sCode = oModel.getProperty(DOCUMENT_TYPE);
			const oType = (this.getView().getModel("terminology").getProperty("/documentTypes") || []).find((t) => t.code === sCode);
			oModel.setProperty(HEADER + "/document_type_cd/@DN", oType ? oType.display : "");
		},

		// ---- formatters (this = controller) ----

		/** "Erstdokumentation" / "Verlaufsdokumentation" for a document type code */
		fmtCdaKind: function (sDocumentType) {
			const sKind = CdaXml.documentKind(sDocumentType);
			return sKind ? this._cdaText("kind" + sKind) : "";
		},

		fmtCdaGender: function (sCode) {
			return this.fmtGender(CdaXml.toFhirGender(sCode));
		},

		fmtCdaValue: function (sValue, sUnit) {
			return CdaXml.formatValue(sValue, sUnit);
		},

		/** "tel:(0221)4449-0" → "(0221)4449-0" */
		fmtCdaTelecom: function (sValue) {
			return (sValue || "").replace(/^(tel|fax|mailto):/, "");
		},

		/** Versichertenart (1, 3, 5) as text */
		fmtCdaInsuredType: function (sCode) {
			return sCode ? this._cdaText("insuredType_" + sCode) : "";
		},

		/** Text of an observation of the current document, e.g. for key facts: observationText("Anamnese- und Befunddaten", "HbA1c") */
		observationText: function (sCaption, sParameter) {
			const oDoc = this.getDocument();
			return oDoc && oDoc.documentElement ? CdaXml.observationText(CdaXml.observation(oDoc, sCaption, sParameter)) : "";
		},

		/** paragraph sections exist in the display mode and (template) in the create mode */
		fmtCdaHasParagraphs: function (sError) {
			const oDoc = this.getDocument();
			return !sError && !!oDoc && CdaXml.paragraphs(oDoc).length > 0;
		},

		// ---- Zusatzdaten (5.6): relative to the eDMP provider instead of a FHIR resource ----

		_forEachAdditional: function (fnCallback) {
			const mAdditional = this.getAdditionalData();
			Object.keys(mAdditional).forEach((sType) => {
				const sBase = this.getAdditionalDataBase(sType);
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

		_cdaRange: function (oUnit) {
			if (!oUnit || oUnit.min === undefined) {
				return "";
			}
			const fmt = (f) => (oUnit.decimals ? f.toFixed(oUnit.decimals) : String(f)).replace(".", ",");
			return fmt(oUnit.min) + "–" + fmt(oUnit.max);
		},

		_cdaText: function (sKey, aArgs) {
			return this.getView().getModel("cdaI18n").getResourceBundle().getText(sKey, aArgs);
		}
	});
});
