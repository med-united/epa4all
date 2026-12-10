/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Depends only on CdaXml (no UI), so the registry can load all descriptors cheaply.
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaXml"
], function (CdaXml) {
	"use strict";

	/** document_type_cd of the eDMP Osteoporose: erstmalige (EE) and Verlaufsdokumentation (EV), also the pseudonymised "_A" record */
	const DOCUMENT_TYPE = /^EDMP_OST_E[EV](_A)?$/;

	return {
		id: "dmp-ost",
		title: "eDMP Osteoporose",
		library: "medunited.mio.dmpost",
		igs: ["dmp_ost_V_1"],
		mimeType: "application/hl7-v3",
		viewName: "medunited.mio.dmpost.view.DmpOstObjectPage",
		/** the Object Page supports startCreate (new eDMP documentation for the current patient) */
		canCreate: true,
		createTitle: "eDMP Osteoporose dokumentieren",
		/** example documents (Maven module src/main/resources/mio/dmpost/examples), relative to the library */
		examples: [
			"examples/dmp-ost-ee-full.xml",
			"examples/dmp-ost-ev-full.xml",
			"examples/dmp-ost-ee-minimal.xml",
			"examples/dmp-ost-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a KBV eDMP levelone with a document type of Osteoporose
		 */
		matches: function (oXml) {
			return DOCUMENT_TYPE.test(CdaXml.documentType(oXml));
		}
	};
});
