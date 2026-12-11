/**
 * Object Page of the eDMP Chronische Herzinsuffizienz (mio/mio-dmp-hi/SPEC.md). Everything eDMP-generic (header,
 * paragraphs, create mode, Zusatzdaten, upload checks) is in CdaObjectPageController of medunited.mio.common; this
 * controller names the library's files, adds the HI key facts of the header and drops the paragraph
 * "Relevante Ereignisse" from an Erstdokumentation (the KBV interface uses it in the Verlaufsdokumentation only).
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaObjectPageController",
	"medunited/mio/common/cda/CdaXml"
], function (CdaObjectPageController, CdaXml) {
	"use strict";

	const FINDINGS = "Anamnese- und Befunddaten";
	const EVENTS = "Relevante Ereignisse";
	const PLANNING = "Behandlungsplanung";

	return CdaObjectPageController.extend("medunited.mio.dmphi.controller.DmpHiObjectPage", {

		getI18nBundleName: function () {
			return "medunited.mio.dmphi.i18n.i18n";
		},

		getCreateTemplate: function () {
			return "medunited/mio/dmphi/templates/dmp-hi.xml";
		},

		getTerminologyUrl: function () {
			return "medunited/mio/dmphi/model/terminology.json";
		},

		/**
		 * Before upload (on a copy): paragraphs whose parameters all belong to the other document kind are removed
		 * (EE: "Relevante Ereignisse", Schnittstellenbeschreibung HI 6.1.6: five paragraphs), then the eDMP checks.
		 */
		beforeSave: function (oDoc) {
			const sType = CdaXml.documentType(oDoc);
			const oTerminology = this.getView().getModel("terminology").getData() || {};
			(oTerminology.paragraphs || []).forEach((oParagraph) => {
				if (oParagraph.parameters.every((p) => !this.isApplicable(p, sType))) {
					CdaXml.paragraphs(oDoc).filter((p) => CdaXml.caption(p) === oParagraph.caption).forEach(function (p) {
						p.parentNode.removeChild(p);
					});
				}
			});
			return CdaObjectPageController.prototype.beforeSave.apply(this, arguments);
		},

		// ---- key facts of the header (part: view>/source, so they run again for every document) ----

		/** NYHA class */
		fmtSymptoms: function () {
			return this.observationText(FINDINGS, "Symptomatik");
		},

		/** "130/80 mmHg" */
		fmtBloodPressure: function () {
			const sSystolic = this.observationText(FINDINGS, "Blutdruck systolisch");
			const sDiastolic = this.observationText(FINDINGS, "Blutdruck diastolisch");
			return sSystolic || sDiastolic ? (sSystolic.replace(" mmHg", "") || "–") + "/" + sDiastolic : "";
		},

		/** "80 kg" (the KBV value is zero padded: 080) */
		fmtWeight: function () {
			return this.observationText(FINDINGS, "Körpergewicht").replace(/^0+(?=\d)/, "");
		},

		fmtInterval: function () {
			return this.observationText(PLANNING, "Dokumentationsintervall");
		},

		/** count of unplanned hospital admissions (Verlaufsdokumentation only) */
		fmtAdmissions: function () {
			return this.observationText(EVENTS, "Ungeplante stationäre Behandlung, wegen Herzinsuffizienz, seit der letzten Dokumentation");
		},

		fmtHasAdmissions: function () {
			return !!this.fmtAdmissions();
		}
	});
});
