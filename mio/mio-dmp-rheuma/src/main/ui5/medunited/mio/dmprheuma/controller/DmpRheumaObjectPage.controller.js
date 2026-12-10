/**
 * Object Page of the eDMP Rheumatoide Arthritis (mio/mio-dmp-rheuma/SPEC.md). Everything eDMP-generic (header,
 * paragraphs, create mode, Zusatzdaten, upload checks) is in CdaObjectPageController of medunited.mio.common; this
 * controller only names the library's files and adds the rheumatoid arthritis key facts of the header.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaObjectPageController"
], function (CdaObjectPageController) {
	"use strict";

	const FINDINGS = "Anamnese- und Befunddaten";
	const MEASURES = "Medikamentöse und sonstige Maßnahmen";
	const PLANNING = "Behandlungsplanung";

	return CdaObjectPageController.extend("medunited.mio.dmprheuma.controller.DmpRheumaObjectPage", {

		getI18nBundleName: function () {
			return "medunited.mio.dmprheuma.i18n.i18n";
		},

		getCreateTemplate: function () {
			return "medunited/mio/dmprheuma/templates/dmp-rheuma.xml";
		},

		getTerminologyUrl: function () {
			return "medunited/mio/dmprheuma/model/terminology.json";
		},

		// ---- key facts of the header (part: view>/source, so they run again for every document) ----

		/** "4,1": the DAS-28 score without the UCUM annotation unit {Punktzahl} */
		fmtDas28: function () {
			return this.observationText(FINDINGS, "Aktuelle Krankheitsaktivität - DAS-28-Wert").replace(/\s*\{Punktzahl\}/, "");
		},

		/** "130/80 mmHg" */
		fmtBloodPressure: function () {
			const sSystolic = this.observationText(FINDINGS, "Blutdruck systolisch");
			const sDiastolic = this.observationText(FINDINGS, "Blutdruck diastolisch");
			return sSystolic || sDiastolic ? (sSystolic.replace(" mmHg", "") || "–") + "/" + sDiastolic : "";
		},

		fmtDmard: function () {
			return this.observationText(MEASURES, "Aktuelle DMARD-Therapie");
		},

		fmtGlucocorticoid: function () {
			return this.observationText(MEASURES, "Aktuelle Glukokortikoidtherapie wegen rheumatoider Arthritis");
		},

		fmtInterval: function () {
			return this.observationText(PLANNING, "Dokumentationsintervall");
		}
	});
});
