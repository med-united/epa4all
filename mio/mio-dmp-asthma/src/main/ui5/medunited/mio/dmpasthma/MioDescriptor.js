/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Depends only on CdaXml (no UI), so the registry can load all descriptors cheaply.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaXml"
], function (CdaXml) {
	"use strict";

	/** document_type_cd of the eDMP Asthma bronchiale: erstmalige (EE) and Verlaufsdokumentation (EV), also the pseudonymised "_A" record */
	const DOCUMENT_TYPE = /^EDMP_ASTHMA_E[EV](_A)?$/;

	return {
		id: "dmp-asthma",
		title: "eDMP Asthma bronchiale",
		library: "medunited.mio.dmpasthma",
		igs: ["dmp_asthma_V_4"],
		mimeType: "application/hl7-v3",
		viewName: "medunited.mio.dmpasthma.view.DmpAsthmaObjectPage",
		/** the Object Page supports startCreate (new eDMP documentation for the current patient) */
		canCreate: true,
		createTitle: "eDMP Asthma bronchiale dokumentieren",
		/** example documents (Maven module src/main/resources/mio/dmpasthma/examples), relative to the library */
		examples: [
			"examples/dmp-asthma-ee-full.xml",
			"examples/dmp-asthma-ev-full.xml",
			"examples/dmp-asthma-ee-minimal.xml",
			"examples/dmp-asthma-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a KBV eDMP levelone with a document type of Asthma bronchiale
		 */
		matches: function (oXml) {
			return DOCUMENT_TYPE.test(CdaXml.documentType(oXml));
		}
	};
});
