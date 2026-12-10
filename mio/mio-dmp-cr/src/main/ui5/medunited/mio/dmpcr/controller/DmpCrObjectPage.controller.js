/**
 * Object Page of the eDMP Chronischer Rückenschmerz (mio/mio-dmp-cr/SPEC.md). Everything eDMP-generic (header,
 * paragraphs, create mode, Zusatzdaten, upload checks) is in CdaObjectPageController of medunited.mio.common; this
 * controller names the library's files, adds the CR key facts of the header and handles the paragraph
 * "Relevante Ereignisse", which only the Verlaufsdokumentation (EV) has (KBV Schnittstellenbeschreibung CR 6.1.6).
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaObjectPageController",
	"medunited/mio/common/cda/CdaXml"
], function (CdaObjectPageController, CdaXml) {
	"use strict";

	const MEDICATION = "Medikamente";
	const OTHER_TREATMENT = "Sonstige Behandlung";
	const PLANNING = "Behandlungsplanung";
	const OPIOIDS = "Aktuelle kreuzschmerzbedingte Schmerzmedikation: Opioidanalgetika";
	const NON_OPIOIDS = "Aktuelle kreuzschmerzbedingte Schmerzmedikation: Nicht-Opioidanalgetika";
	const CPG_PAIN = "CPG Item 3: Durchschnittliche Stärke der Kreuzschmerzen in den letzten drei Monaten " +
		"(0 = \"Keine\" bis 10 = \"Stärkster Schmerz\")";
	const CPG_DISABILITY = "CPG Item 5: Kreuzschmerzbedingte Beeinträchtigung der alltäglichen Aktivitäten (Ankleiden, Waschen, " +
		"Essen, Einkaufen etc.) in den letzten drei Monaten (0 = \"Keine\" bis 10 = \"Maximale Beeinträchtigung\")";
	const DOCUMENT_TYPE = "/clinical_document_header/document_type_cd/@V";
	/** unit of the CPG scores (Ergebniswert/@U) */
	const SCORE = "{Punktzahl}";

	return CdaObjectPageController.extend("medunited.mio.dmpcr.controller.DmpCrObjectPage", {

		onInit: function () {
			// before the models exist (no sub section is cloned yet): sub sections of paragraphs without a field for
			// the chosen document kind (EE: "Relevante Ereignisse") are hidden in the create mode
			const oSection = this.getView().findAggregatedObjects(true, (c) => c.isA("sap.uxap.ObjectPageSection") &&
				!!c.getBindingInfo("subSections"))[0];
			if (oSection) {
				oSection.getBindingInfo("subSections").template.bindProperty("visible", {
					parts: ["mio>caption/caption_cd/@DN", "mio>" + DOCUMENT_TYPE, "view>/editMode"],
					formatter: this.fmtParagraphVisible.bind(this)
				});
			}
			CdaObjectPageController.prototype.onInit.apply(this, arguments);
		},

		getI18nBundleName: function () {
			return "medunited.mio.dmpcr.i18n.i18n";
		},

		getCreateTemplate: function () {
			return "medunited/mio/dmpcr/templates/dmp-cr.xml";
		},

		getTerminologyUrl: function () {
			return "medunited/mio/dmpcr/model/terminology.json";
		},

		/** @returns {boolean} false in the create mode for a paragraph none of whose fields belongs to the document kind */
		fmtParagraphVisible: function (sCaption, sDocumentType, bEditMode) {
			return !bEditMode || this._applicableParameters(sCaption, sDocumentType).length > 0;
		},

		/**
		 * Before upload: paragraphs without a field for the document kind (EE: "Relevante Ereignisse") are removed,
		 * the KBV forbids them in an Erstdokumentation; then the generic eDMP checks.
		 */
		beforeSave: function (oDoc) {
			const sType = CdaXml.documentType(oDoc);
			CdaXml.paragraphs(oDoc).forEach((oParagraph) => {
				if (!this._applicableParameters(CdaXml.caption(oParagraph), sType).length) {
					oParagraph.parentNode.removeChild(oParagraph);
				}
			});
			CdaObjectPageController.prototype.beforeSave.apply(this, arguments);
		},

		_applicableParameters: function (sCaption, sDocumentType) {
			const oData = this.getView().getModel("terminology").getData() || {};
			const oParagraph = (oData.paragraphs || []).find((p) => p.caption === sCaption);
			// unknown paragraph (no terminology yet): keep it
			return oParagraph ? oParagraph.parameters.filter((p) => this.isApplicable(p, sDocumentType)) : [true];
		},

		/**
		 * Value with unit for the display table; the CPG scores have the UCUM annotation "{Punktzahl}" as unit, which
		 * is shown as "5 / 10" (the scale 0–10 is part of the parameter name).
		 */
		fmtCdaValue: function (sValue, sUnit) {
			return sUnit === SCORE ? this._score(sValue) : CdaObjectPageController.prototype.fmtCdaValue.apply(this, arguments);
		},

		_score: function (sValue) {
			return sValue ? sValue + " / 10" : "";
		},

		// ---- key facts of the header (part: view>/source, so they run again for every document) ----

		/** "5 / 10" */
		fmtPainIntensity: function () {
			return this._score(this.observationText(OTHER_TREATMENT, CPG_PAIN).replace(" " + SCORE, ""));
		},

		/** "10 / 10" */
		fmtDisability: function () {
			return this._score(this.observationText(OTHER_TREATMENT, CPG_DISABILITY).replace(" " + SCORE, ""));
		},

		fmtOpioids: function () {
			return this.observationText(MEDICATION, OPIOIDS);
		},

		fmtNonOpioids: function () {
			return this.observationText(MEDICATION, NON_OPIOIDS);
		},

		fmtInterval: function () {
			return this.observationText(PLANNING, "Dokumentationsintervall");
		}
	});
});
