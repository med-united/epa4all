/**
 * Object Page of the eDMP Asthma bronchiale (mio/mio-dmp-asthma/SPEC.md). Everything eDMP-generic (header,
 * paragraphs, create mode, Zusatzdaten, upload checks) is in CdaObjectPageController of medunited.mio.common; this
 * controller names the library's files, adds the asthma key facts of the header and handles the paragraph
 * "Relevante Ereignisse", which only the Verlaufsdokumentation has (terminology.json: paragraph documentKinds).
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaObjectPageController",
	"medunited/mio/common/cda/CdaXml"
], function (CdaObjectPageController, CdaXml) {
	"use strict";

	const FINDINGS = "Anamnese- und Befunddaten";
	const PLANNING = "Behandlungsplanung";
	const DOCUMENT_TYPE = "/clinical_document_header/document_type_cd/@V";

	return CdaObjectPageController.extend("medunited.mio.dmpasthma.controller.DmpAsthmaObjectPage", {

		onInit: function () {
			CdaObjectPageController.prototype.onInit.apply(this, arguments);
			// the paragraph sub sections come from a list binding of the shared fragment EdmpDocumentSections: in the
			// create mode a paragraph of the other document kind (EE/EV) is hidden like its parameters
			const oSection = this.getView().findAggregatedObjects(true, (c) => c.isA("sap.uxap.ObjectPageSection") &&
				!!c.getBindingInfo("subSections"))[0];
			const oTemplate = oSection && oSection.getBindingInfo("subSections").template;
			if (oTemplate) {
				oTemplate.bindProperty("visible", {
					parts: ["view>/editMode", "mio>" + DOCUMENT_TYPE, "mio>caption/caption_cd/@DN"],
					formatter: this.fmtParagraphVisible.bind(this)
				});
			}
		},

		getI18nBundleName: function () {
			return "medunited.mio.dmpasthma.i18n.i18n";
		},

		getCreateTemplate: function () {
			return "medunited/mio/dmpasthma/templates/dmp-asthma.xml";
		},

		getTerminologyUrl: function () {
			return "medunited/mio/dmpasthma/model/terminology.json";
		},

		/** @returns {object|undefined} terminology entry of a paragraph */
		paragraphDefinition: function (sCaption) {
			const oData = this.getView().getModel("terminology").getData() || {};
			return (oData.paragraphs || []).find((p) => p.caption === sCaption);
		},

		/** create mode: a paragraph is shown if it belongs to the kind (EE/EV) of the document type; display: always */
		fmtParagraphVisible: function (bEditMode, sDocumentType, sCaption) {
			return !bEditMode || this.isApplicable(this.paragraphDefinition(sCaption), sDocumentType);
		},

		/**
		 * Before upload: a paragraph of the other document kind is removed as a whole (the KBV schema allows 5..6
		 * paragraphs, "Relevante Ereignisse" is not allowed in the Erstdokumentation), then the generic checks.
		 */
		beforeSave: function (oDoc) {
			const sDocumentType = CdaXml.documentType(oDoc);
			CdaXml.paragraphs(oDoc).forEach((oParagraph) => {
				if (!this.isApplicable(this.paragraphDefinition(CdaXml.caption(oParagraph)), sDocumentType)) {
					const oBefore = oParagraph.previousSibling;
					if (oBefore && oBefore.nodeType === 3 && !oBefore.nodeValue.trim()) {
						oParagraph.parentNode.removeChild(oBefore);
					}
					oParagraph.parentNode.removeChild(oParagraph);
				}
			});
			return CdaObjectPageController.prototype.beforeSave.apply(this, arguments);
		},

		// ---- key facts of the header (part: view>/source, so they run again for every document) ----

		fmtFev1: function () {
			return this.observationText(FINDINGS, "Aktueller FEV1-Wert (mindestens alle 12 Monate)")
				.replace(/^0+(?=\d)/, "").replace("Prozent des Sollwertes", "% des Sollwertes");
		},

		fmtSymptoms: function () {
			return this.observationText(FINDINGS, "In den letzten 4 Wochen: Häufigkeit von Asthma-Symptomen tagsüber");
		},

		fmtReliever: function () {
			return this.observationText(FINDINGS, "In den letzten 4 Wochen: Häufigkeit des Einsatzes der Bedarfsmedikation");
		},

		fmtInterval: function () {
			return this.observationText(PLANNING, "Dokumentationsintervall");
		},

		fmtSelfManagement: function () {
			return this.observationText(PLANNING, "Schriftlicher Selbstmanagementplan");
		}
	});
});
