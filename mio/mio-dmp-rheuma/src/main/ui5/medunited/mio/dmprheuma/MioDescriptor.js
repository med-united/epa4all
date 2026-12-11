/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Depends only on CdaXml (no UI), so the registry can load all descriptors cheaply.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaXml"
], function (CdaXml) {
	"use strict";

	/** document_type_cd of the eDMP Rheumatoide Arthritis: erstmalige (EE) and Verlaufsdokumentation (EV), also the pseudonymised "_A" record */
	const DOCUMENT_TYPE = /^EDMP_RHEUMATOIDE_ARTHRITIS_E[EV](_A)?$/;

	return {
		id: "dmp-rheuma",
		title: "eDMP Rheumatoide Arthritis",
		library: "medunited.mio.dmprheuma",
		igs: ["dmp_rheuma_V_1"],
		mimeType: "application/hl7-v3",
		viewName: "medunited.mio.dmprheuma.view.DmpRheumaObjectPage",
		/** the Object Page supports startCreate (new eDMP documentation for the current patient) */
		canCreate: true,
		createTitle: "eDMP Rheumatoide Arthritis dokumentieren",
		/** example documents (Maven module src/main/resources/mio/dmprheuma/examples), relative to the library */
		examples: [
			"examples/dmp-rheuma-ee-full.xml",
			"examples/dmp-rheuma-ev-full.xml",
			"examples/dmp-rheuma-ev-minimal.xml",
			"examples/dmp-rheuma-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a KBV eDMP levelone with a document type of Rheumatoide Arthritis
		 */
		matches: function (oXml) {
			return DOCUMENT_TYPE.test(CdaXml.documentType(oXml));
		}
	};
});
