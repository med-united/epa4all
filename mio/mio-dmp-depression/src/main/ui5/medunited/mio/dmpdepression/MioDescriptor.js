/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Depends only on CdaXml (no UI), so the registry can load all descriptors cheaply.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaXml"
], function (CdaXml) {
	"use strict";

	/** document_type_cd of the eDMP Depression: erstmalige (EE) and Verlaufsdokumentation (EV), also the pseudonymised "_A" record */
	const DOCUMENT_TYPE = /^EDMP_DEPRESSION_E[EV](_A)?$/;

	return {
		id: "dmp-depression",
		title: "eDMP Depression",
		library: "medunited.mio.dmpdepression",
		igs: ["dmp_depression_V_1"],
		mimeType: "application/hl7-v3",
		viewName: "medunited.mio.dmpdepression.view.DmpDepressionObjectPage",
		/** the Object Page supports startCreate (new eDMP documentation for the current patient) */
		canCreate: true,
		createTitle: "eDMP Depression dokumentieren",
		/** example documents (Maven module src/main/resources/mio/dmpdepression/examples), relative to the library */
		examples: [
			"examples/dmp-depression-ee-full.xml",
			"examples/dmp-depression-ev-full.xml",
			"examples/dmp-depression-ev-minimal.xml",
			"examples/dmp-depression-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a KBV eDMP levelone with a document type of Depression
		 */
		matches: function (oXml) {
			return DOCUMENT_TYPE.test(CdaXml.documentType(oXml));
		}
	};
});
