/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Depends only on CdaXml (no UI), so the registry can load all descriptors cheaply.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaXml"
], function (CdaXml) {
	"use strict";

	/** document_type_cd of the eDMP CR: erstmalige (EE) and Verlaufsdokumentation (EV), also the pseudonymised "_A" record */
	const DOCUMENT_TYPE = /^EDMP_CR_E[EV](_A)?$/;

	return {
		id: "dmp-cr",
		title: "eDMP Chronischer Rückenschmerz",
		library: "medunited.mio.dmpcr",
		igs: ["dmp_cr_V_1"],
		mimeType: "application/hl7-v3",
		viewName: "medunited.mio.dmpcr.view.DmpCrObjectPage",
		/** the Object Page supports startCreate (new eDMP documentation for the current patient) */
		canCreate: true,
		createTitle: "eDMP Chronischer Rückenschmerz dokumentieren",
		/** example documents (Maven module src/main/resources/mio/dmpcr/examples), relative to the library */
		examples: [
			"examples/dmp-cr-ee-full.xml",
			"examples/dmp-cr-ev-full.xml",
			"examples/dmp-cr-ee-minimal.xml",
			"examples/dmp-cr-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a KBV eDMP levelone with a document type of Chronischer Rückenschmerz
		 */
		matches: function (oXml) {
			return DOCUMENT_TYPE.test(CdaXml.documentType(oXml));
		}
	};
});
