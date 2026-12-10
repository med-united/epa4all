/**
 * Object Page of the eDMP Brustkrebs (mio/mio-dmp-brk/SPEC.md). Everything eDMP-generic (header, paragraphs, create
 * mode, Zusatzdaten, upload checks) is in CdaObjectPageController of medunited.mio.common. Brustkrebs differs from the
 * other eDMP, and this controller adds what the shared code does not cover yet (SPEC.md, Offene Punkte):
 *
 *  - document kinds EE (DMP_BRK_EE) and EF (Folgedokumentation, DMP_BRK_EF) instead of EE/EV; CdaXml.documentKind
 *    only knows EE/EV
 *  - the two kinds have different paragraphs (two KBV schemas): the template holds both, a paragraph of the other
 *    kind is hidden in the create mode and removed before upload ("documentKinds" on paragraphs of terminology.json)
 *  - paragraphs whose fields are all conditional ("optional" in terminology.json) are left out when empty
 *  - field kind "dateText": a date and/or result texts in one observation ("TT.MM.JJJJ / Nein" of the
 *    Folgedokumentation)
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaObjectPageController",
	"medunited/mio/common/cda/CdaXml",
	"sap/ui/core/Item",
	"sap/m/DatePicker",
	"sap/m/Select",
	"sap/m/MultiComboBox",
	"sap/m/HBox"
], function (CdaObjectPageController, CdaXml, Item, DatePicker, Select, MultiComboBox, HBox) {
	"use strict";

	const ENROLMENT_EE = "Einschreibung";
	const ENROLMENT_EF = "Einschreibung erfolgte wegen";
	const FINDINGS = "Aktueller Befundstatus des Primärtumors/kontralateralen Brustkrebses";
	const TREATMENT_EE = "Behandlung des Primärtumors/kontralateralen Brustkrebses";
	const TREATMENT_EF = "Behandlungsstatus nach operativer Therapie des Primärtumors/kontralateralen Brustkrebses (adjuvante Therapie)";
	const ENDOCRINE = "Aktuelle adjuvante endokrine Therapie";
	const PLANNING = "Behandlungsplanung";

	/** @returns {string} "EE" (Erstdokumentation) or "EF" (Folgedokumentation) of DMP_BRK_EE, DMP_BRK_EF, DMP_BRK_EF_4A */
	function brkKind(sDocumentType) {
		const m = /_(E[EF])(?:_|$)/.exec(sDocumentType || "");
		return m ? m[1] : "";
	}

	/** @returns {boolean} a terminology entry (paragraph or parameter) belongs to the kind; true without kind */
	function belongsTo(oDefinition, sKind) {
		return !oDefinition || !oDefinition.documentKinds || !sKind || oDefinition.documentKinds.indexOf(sKind) >= 0;
	}

	/** Removes an element together with the indentation before it. */
	function remove(oElement) {
		const oBefore = oElement.previousSibling;
		if (oBefore && oBefore.nodeType === 3 && !oBefore.nodeValue.trim()) {
			oElement.parentNode.removeChild(oBefore);
		}
		oElement.parentNode.removeChild(oElement);
	}

	function items(aValues, bEmpty) {
		return (bEmpty ? [""] : []).concat(aValues || []).map((v) => new Item({ key: v, text: v }));
	}

	return CdaObjectPageController.extend("medunited.mio.dmpbrk.controller.DmpBrkObjectPage", {

		getI18nBundleName: function () {
			return "medunited.mio.dmpbrk.i18n.i18n";
		},

		getCreateTemplate: function () {
			return "medunited/mio/dmpbrk/templates/dmp-brk.xml";
		},

		getTerminologyUrl: function () {
			return "medunited/mio/dmpbrk/model/terminology.json";
		},

		// ---- document kinds EE / EF ----

		/** @returns {object|undefined} terminology entry of a paragraph */
		paragraphDefinition: function (sCaption) {
			const oData = this.getView().getModel("terminology").getData() || {};
			return (oData.paragraphs || []).find((p) => p.caption === sCaption);
		},

		/** edit rows: the parameter and its paragraph belong to the kind (EE/EF) of the document type */
		isApplicable: function (oDefinition, sDocumentType) {
			return belongsTo(oDefinition, brkKind(sDocumentType));
		},

		/** sub section of a paragraph: hidden in the create mode if the paragraph belongs to the other kind */
		fmtBrkParagraphVisible: function (sCaption, sDocumentType) {
			return belongsTo(this.paragraphDefinition(sCaption), brkKind(sDocumentType));
		},

		/** "Erstdokumentation" / "Folgedokumentation" */
		fmtCdaKind: function (sDocumentType) {
			const sKind = brkKind(sDocumentType);
			return sKind ? this.getView().getModel("mioI18n").getResourceBundle().getText("kind" + sKind) : "";
		},

		/**
		 * Before upload (on a copy). Same steps as CdaObjectPageController.beforeSave, but CdaXml.finalize gets the
		 * terminology of the document kind only (it knows EE/EV, not EF): paragraphs and observations of the other kind
		 * and empty optional paragraphs are removed first.
		 */
		beforeSave: function (oDoc) {
			const sKind = brkKind(CdaXml.documentType(oDoc));
			CdaXml.paragraphs(oDoc).forEach((oParagraph) => {
				const oDefinition = this.paragraphDefinition(CdaXml.caption(oParagraph));
				if (!belongsTo(oDefinition, sKind)) {
					remove(oParagraph);
					return;
				}
				CdaXml.observations(oParagraph).forEach((oObservation) => {
					if (!belongsTo(this.definition(CdaXml.caption(oParagraph), CdaXml.parameter(oObservation)), sKind)) {
						remove(oObservation);
					}
				});
			});
			CdaXml.prune(oDoc);
			CdaXml.paragraphs(oDoc).forEach((oParagraph) => {
				const oDefinition = this.paragraphDefinition(CdaXml.caption(oParagraph));
				if (oDefinition && oDefinition.optional && !CdaXml.observations(oParagraph).length) {
					remove(oParagraph);
				}
			});

			// header: as CdaObjectPageController.beforeSave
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

			const oTerminology = this.getView().getModel("terminology").getData();
			const oOwnKind = {
				paragraphs: oTerminology.paragraphs.filter((p) => belongsTo(p, sKind)).map((p) => ({
					caption: p.caption,
					parameters: p.parameters.filter((d) => belongsTo(d, sKind)).map((d) => Object.assign({}, d, { documentKinds: undefined }))
				}))
			};
			const aProblems = CdaXml.finalize(oDoc, oOwnKind);
			if (aProblems.length) {
				const fmt = (f, iDecimals) => f === undefined ? "" : (iDecimals ? f.toFixed(iDecimals) : String(f)).replace(".", ",");
				throw new Error(aProblems.map((p) => this._cdaText("problem_" + p.type, [p.paragraph, p.parameter,
					fmt(p.min, p.decimals), fmt(p.max, p.decimals), p.unit || ""])).join("\n"));
			}
		},

		// ---- edit rows: field kind "dateText" (date and/or result texts) ----

		_createField: function (oDefinition, oContext) {
			if (oDefinition.kind !== "dateText") {
				return CdaObjectPageController.prototype._createField.apply(this, arguments);
			}
			// one of both is required: checked by CdaXml.finalize (observation missing after prune)
			const aItems = [new DatePicker({ value: { path: "mio>sciphox:Zeitpunkt_dttm/@V" }, valueFormat: "yyyy-MM-dd",
				displayFormat: "dd.MM.yyyy", width: "12rem" }).addStyleClass("sapUiSmallMarginEnd")];
			if (oDefinition.multiple) {
				aItems.push(new MultiComboBox({
					width: "20rem",
					items: items(oDefinition.values),
					selectedKeys: { path: "mio>sciphox:Parameter/@DN", mode: "OneWay", formatter: () => CdaXml.texts(oContext.getObject()) },
					selectionFinish: (oEvent) => {
						CdaXml.setTexts(oContext.getObject(), oEvent.getSource().getSelectedKeys(), oDefinition.values);
						oContext.getModel().refresh(true);
					}
				}));
			} else {
				aItems.push(new Select({ forceSelection: false, selectedKey: { path: "mio>sciphox:Ergebnistext/@V" },
					items: items(oDefinition.values, true) }));
			}
			return new HBox({ alignItems: "Center", wrap: "Wrap", items: aItems });
		},

		// ---- key facts of the header (part: view>/source, so they run again for every document) ----

		/** EE: the dates of the enrolment ("Primärtumor: 02.02.2023"); EF: the reason of the enrolment */
		fmtEnrolment: function () {
			const oDoc = this.getDocument();
			if (!oDoc || !oDoc.documentElement) {
				return "";
			}
			const sReason = this.observationText(ENROLMENT_EF, ENROLMENT_EF);
			if (sReason) {
				return sReason;
			}
			const oParagraph = CdaXml.paragraphs(oDoc).find((p) => CdaXml.caption(p) === ENROLMENT_EE);
			return CdaXml.observations(oParagraph).filter((o) => CdaXml.attribute(o, "Zeitpunkt_dttm", "V"))
				.map((o) => CdaXml.parameter(o).replace(/ Datum .*$/, "") + ": " + this.fmtDate(CdaXml.attribute(o, "Zeitpunkt_dttm", "V")))
				.join(", ");
		},

		/** TNM of the Erstdokumentation, e.g. "pTX N3 M0" (prefix p, c or yp from the TNM-Klassifizierung) */
		fmtTnm: function () {
			const aTnm = ["T", "N", "M"].map((s) => this.observationText(FINDINGS, s));
			if (!aTnm.some(Boolean)) {
				return "";
			}
			const m = /^\((\w+)\)/.exec(this.observationText(FINDINGS, "TNM-Klassifizierung"));
			return (m ? m[1] : "") + ["T", "N", "M"].map((s, i) => aTnm[i] ? s + aTnm[i] : "").filter(Boolean).join(" ");
		},

		fmtEndocrine: function () {
			return this.observationText(TREATMENT_EE, ENDOCRINE) || this.observationText(TREATMENT_EF, ENDOCRINE);
		},

		fmtInterval: function () {
			return this.observationText(PLANNING, "Dokumentationsintervall");
		}
	});
});
