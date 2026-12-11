/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Depends only on CdaXml (no UI), so the registry can load all descriptors cheaply.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaXml"
], function (CdaXml) {
	"use strict";

	/** document_type_cd of the eDMP DM2: erstmalige (EE) and Verlaufsdokumentation (EV), also the pseudonymised "_A" record */
	const DOCUMENT_TYPE = /^EDMP_DIABETES2_E[EV](_A)?$/;

	return {
		id: "dmp-dm2",
		title: "eDMP Diabetes mellitus Typ 2",
		library: "medunited.mio.dmpdm2",
		igs: ["dmp_dm2_V_6"],
		mimeType: "application/hl7-v3",
		viewName: "medunited.mio.dmpdm2.view.DmpDm2ObjectPage",
		/** the Object Page supports startCreate (new eDMP documentation for the current patient) */
		canCreate: true,
		createTitle: "eDMP Diabetes mellitus Typ 2 dokumentieren",
		/** example documents (Maven module src/main/resources/mio/dmpdm2/examples), relative to the library */
		examples: [
			"examples/dmp-dm2-ee-full.xml",
			"examples/dmp-dm2-ev-full.xml",
			"examples/dmp-dm2-ee-minimal.xml",
			"examples/dmp-dm2-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a KBV eDMP levelone with a document type of Diabetes mellitus Typ 2
		 */
		matches: function (oXml) {
			return DOCUMENT_TYPE.test(CdaXml.documentType(oXml));
		}
	};
});
