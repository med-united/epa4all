/**
 * Object Page of the eDMP COPD (mio/mio-dmp-copd/SPEC.md). Everything eDMP-generic (header, paragraphs, create mode,
 * Zusatzdaten, upload checks) is in CdaObjectPageController of medunited.mio.common; this controller names the
 * library's files, adds the COPD key facts of the header and leaves the paragraph "Relevante Ereignisse" out of an
 * Erstdokumentation (KBV Schnittstellenbeschreibung COPD 6.1.6: the paragraph is only used in the EV).
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaObjectPageController",
	"medunited/mio/common/cda/CdaXml"
], function (CdaObjectPageController, CdaXml) {
	"use strict";

	const FINDINGS = "Anamnese- und Befunddaten";
	const EVENTS = "Relevante Ereignisse";
	const PLANNING = "Behandlungsplanung";

	return CdaObjectPageController.extend("medunited.mio.dmpcopd.controller.DmpCopdObjectPage", {

		getI18nBundleName: function () {
			return "medunited.mio.dmpcopd.i18n.i18n";
		},

		getCreateTemplate: function () {
			return "medunited/mio/dmpcopd/templates/dmp-copd.xml";
		},

		getTerminologyUrl: function () {
			return "medunited/mio/dmpcopd/model/terminology.json";
		},

		/**
		 * Before upload (on a copy): paragraphs without a parameter for the document kind (EE: "Relevante Ereignisse")
		 * are removed, otherwise CdaXml.finalize would report them as empty; then the shared eDMP checks.
		 */
		beforeSave: function (oDoc) {
			const sType = CdaXml.documentType(oDoc);
			const oTerminology = this.getView().getModel("terminology").getData() || {};
			(oTerminology.paragraphs || []).filter((p) => !p.parameters.some((d) => this.isApplicable(d, sType))).forEach((p) => {
				CdaXml.paragraphs(oDoc).filter((e) => CdaXml.caption(e) === p.caption).forEach((e) => {
					const oBefore = e.previousSibling;
					if (oBefore && oBefore.nodeType === 3 && !oBefore.nodeValue.trim()) {
						e.parentNode.removeChild(oBefore);
					}
					e.parentNode.removeChild(e);
				});
			});
			return CdaObjectPageController.prototype.beforeSave.apply(this, arguments);
		},

		// ---- key facts of the header (part: view>/source, so they run again for every document) ----

		/** "110,0 Prozent des Soll-Wertes" (unit of the KBV interface) or "Nicht durchgeführt" */
		fmtFev1: function () {
			return this.observationText(FINDINGS, "Aktueller FEV1-Wert (alle sechs bis zwölf Monate)");
		},

		fmtSmoker: function () {
			return this.observationText(FINDINGS, "Raucher");
		},

		/** count of exacerbations since the last documentation (EV only) */
		fmtExacerbations: function () {
			return this.observationText(EVENTS, "Häufigkeit von Exazerbationen seit der letzten Dokumentation");
		},

		fmtInterval: function () {
			return this.observationText(PLANNING, "Dokumentationsintervall");
		}
	});
});
