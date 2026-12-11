/**
 * Object Page of the eDMP Koronare Herzkrankheit (mio/mio-dmp-khk/SPEC.md). Everything eDMP-generic (header,
 * paragraphs, create mode, Zusatzdaten, upload checks) is in CdaObjectPageController of medunited.mio.common; this
 * controller only names the library's files and adds the KHK key facts of the header.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaObjectPageController"
], function (CdaObjectPageController) {
	"use strict";

	const FINDINGS = "Anamnese- und Befunddaten";
	const MEDICATION = "Medikamente";
	const PLANNING = "Behandlungsplanung";

	return CdaObjectPageController.extend("medunited.mio.dmpkhk.controller.DmpKhkObjectPage", {

		getI18nBundleName: function () {
			return "medunited.mio.dmpkhk.i18n.i18n";
		},

		getCreateTemplate: function () {
			return "medunited/mio/dmpkhk/templates/dmp-khk.xml";
		},

		getTerminologyUrl: function () {
			return "medunited/mio/dmpkhk/model/terminology.json";
		},

		// ---- key facts of the header (part: view>/source, so they run again for every document) ----

		fmtLdl: function () {
			return this.observationText(FINDINGS, "LDL-Cholesterin");
		},

		/** "130/80 mmHg" */
		fmtBloodPressure: function () {
			const sSystolic = this.observationText(FINDINGS, "Blutdruck systolisch");
			const sDiastolic = this.observationText(FINDINGS, "Blutdruck diastolisch");
			return sSystolic || sDiastolic ? (sSystolic.replace(" mmHg", "") || "–") + "/" + sDiastolic : "";
		},

		fmtAnginaPectoris: function () {
			return this.observationText(FINDINGS, "Angina pectoris");
		},

		fmtStatinDose: function () {
			return this.observationText(MEDICATION, "Aktuelle Statin-Dosis");
		},

		fmtInterval: function () {
			return this.observationText(PLANNING, "Dokumentationsintervall");
		}
	});
});
