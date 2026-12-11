/**
 * Object Page of the eDMP Diabetes mellitus Typ 2 (mio/mio-dmp-dm2/SPEC.md). Everything eDMP-generic (header,
 * paragraphs, create mode, Zusatzdaten, upload checks) is in CdaObjectPageController of medunited.mio.common; this
 * controller only names the library's files and adds the DM2 key facts of the header.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaObjectPageController"
], function (CdaObjectPageController) {
	"use strict";

	const FINDINGS = "Anamnese- und Befunddaten";
	const PLANNING = "Behandlungsplanung";

	return CdaObjectPageController.extend("medunited.mio.dmpdm2.controller.DmpDm2ObjectPage", {

		getI18nBundleName: function () {
			return "medunited.mio.dmpdm2.i18n.i18n";
		},

		getCreateTemplate: function () {
			return "medunited/mio/dmpdm2/templates/dmp-dm2.xml";
		},

		getTerminologyUrl: function () {
			return "medunited/mio/dmpdm2/model/terminology.json";
		},

		// ---- key facts of the header (part: view>/source, so they run again for every document) ----

		fmtHbA1c: function () {
			return this.observationText(FINDINGS, "HbA1c");
		},

		fmtHbA1cTarget: function () {
			return this.observationText(PLANNING, "HbA1c-Zielwert");
		},

		/** "130/80 mmHg" */
		fmtBloodPressure: function () {
			const sSystolic = this.observationText(FINDINGS, "Blutdruck systolisch");
			const sDiastolic = this.observationText(FINDINGS, "Blutdruck diastolisch");
			return sSystolic || sDiastolic ? (sSystolic.replace(" mmHg", "") || "–") + "/" + sDiastolic : "";
		},

		fmtInterval: function () {
			return this.observationText(PLANNING, "Dokumentationsintervall");
		}
	});
});
