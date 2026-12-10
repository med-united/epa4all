/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Depends only on CdaXml (no UI), so the registry can load all descriptors cheaply.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaXml"
], function (CdaXml) {
	"use strict";

	/**
	 * document_type_cd of the eDMP Brustkrebs: Erst- (DMP_BRK_EE) and Folgedokumentation (DMP_BRK_EF), also the
	 * "4a-Datensatz" (DMP_BRK_EE_4A, DMP_BRK_EF_4A)
	 */
	const DOCUMENT_TYPE = /^DMP_BRK_E[EF](_4A)?$/;

	return {
		id: "dmp-brk",
		title: "eDMP Brustkrebs",
		library: "medunited.mio.dmpbrk",
		igs: ["dmp_brk_V_4"],
		mimeType: "application/hl7-v3",
		viewName: "medunited.mio.dmpbrk.view.DmpBrkObjectPage",
		/** the Object Page supports startCreate (new eDMP documentation for the current patient) */
		canCreate: true,
		createTitle: "eDMP Brustkrebs dokumentieren",
		/** example documents (Maven module src/main/resources/mio/dmpbrk/examples), relative to the library */
		examples: [
			"examples/dmp-brk-ee-full.xml",
			"examples/dmp-brk-ee-metastases.xml",
			"examples/dmp-brk-ef-full.xml",
			"examples/dmp-brk-ef-minimal.xml",
			"examples/dmp-brk-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a KBV eDMP levelone with a document type of Brustkrebs
		 */
		matches: function (oXml) {
			return DOCUMENT_TYPE.test(CdaXml.documentType(oXml));
		}
	};
});
