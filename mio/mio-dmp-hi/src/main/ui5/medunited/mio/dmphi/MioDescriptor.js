/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Depends only on CdaXml (no UI), so the registry can load all descriptors cheaply.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaXml"
], function (CdaXml) {
	"use strict";

	/** document_type_cd of the eDMP HI: erstmalige (EE) and Verlaufsdokumentation (EV), also the pseudonymised "_A" record */
	const DOCUMENT_TYPE = /^EDMP_HI_E[EV](_A)?$/;

	return {
		id: "dmp-hi",
		title: "eDMP Chronische Herzinsuffizienz",
		library: "medunited.mio.dmphi",
		igs: ["dmp_hi_V_1"],
		mimeType: "application/hl7-v3",
		viewName: "medunited.mio.dmphi.view.DmpHiObjectPage",
		/** the Object Page supports startCreate (new eDMP documentation for the current patient) */
		canCreate: true,
		createTitle: "eDMP Chronische Herzinsuffizienz dokumentieren",
		/** example documents (Maven module src/main/resources/mio/dmphi/examples), relative to the library */
		examples: [
			"examples/dmp-hi-ee-full.xml",
			"examples/dmp-hi-ev-full.xml",
			"examples/dmp-hi-ee-minimal.xml",
			"examples/dmp-hi-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a KBV eDMP levelone with a document type of Chronische Herzinsuffizienz
		 */
		matches: function (oXml) {
			return DOCUMENT_TYPE.test(CdaXml.documentType(oXml));
		}
	};
});
