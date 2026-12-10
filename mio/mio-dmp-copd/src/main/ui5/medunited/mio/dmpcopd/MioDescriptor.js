/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Depends only on CdaXml (no UI), so the registry can load all descriptors cheaply.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaXml"
], function (CdaXml) {
	"use strict";

	/** document_type_cd of the eDMP COPD: erstmalige (EE) and Verlaufsdokumentation (EV), also the pseudonymised "_A" record */
	const DOCUMENT_TYPE = /^EDMP_COPD_E[EV](_A)?$/;

	return {
		id: "dmp-copd",
		title: "eDMP COPD",
		library: "medunited.mio.dmpcopd",
		igs: ["dmp_copd_V_4"],
		mimeType: "application/hl7-v3",
		viewName: "medunited.mio.dmpcopd.view.DmpCopdObjectPage",
		/** the Object Page supports startCreate (new eDMP documentation for the current patient) */
		canCreate: true,
		createTitle: "eDMP COPD dokumentieren",
		/** example documents (Maven module src/main/resources/mio/dmpcopd/examples), relative to the library */
		examples: [
			"examples/dmp-copd-ee-full.xml",
			"examples/dmp-copd-ev-full.xml",
			"examples/dmp-copd-ee-minimal.xml",
			"examples/dmp-copd-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a KBV eDMP levelone with a document type of COPD
		 */
		matches: function (oXml) {
			return DOCUMENT_TYPE.test(CdaXml.documentType(oXml));
		}
	};
});
