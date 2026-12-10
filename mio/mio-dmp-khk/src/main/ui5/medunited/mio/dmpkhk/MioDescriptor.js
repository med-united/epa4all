/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Depends only on CdaXml (no UI), so the registry can load all descriptors cheaply.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaXml"
], function (CdaXml) {
	"use strict";

	/** document_type_cd of the eDMP KHK: erstmalige (EE) and Verlaufsdokumentation (EV), also the pseudonymised "_A" record */
	const DOCUMENT_TYPE = /^EDMP_KHK_E[EV](_A)?$/;

	return {
		id: "dmp-khk",
		title: "eDMP Koronare Herzkrankheit",
		library: "medunited.mio.dmpkhk",
		igs: ["dmp_khk_V_4"],
		mimeType: "application/hl7-v3",
		viewName: "medunited.mio.dmpkhk.view.DmpKhkObjectPage",
		/** the Object Page supports startCreate (new eDMP documentation for the current patient) */
		canCreate: true,
		createTitle: "eDMP Koronare Herzkrankheit dokumentieren",
		/** example documents (Maven module src/main/resources/mio/dmpkhk/examples), relative to the library */
		examples: [
			"examples/dmp-khk-ee-full.xml",
			"examples/dmp-khk-ev-full.xml",
			"examples/dmp-khk-ev-minimal.xml",
			"examples/dmp-khk-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a KBV eDMP levelone with a document type of Koronare Herzkrankheit (KHK)
		 */
		matches: function (oXml) {
			return DOCUMENT_TYPE.test(CdaXml.documentType(oXml));
		}
	};
});
