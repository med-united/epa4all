/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	/** namespace of DPE_Document.xsd without the version (v1.1 is current, v1.0 has the same structure) */
	const DPE_NS_PREFIX = "http://ws.gematik.de/fa/nfds/DPE_Document/v1.";

	return {
		id: "dpe",
		title: "Persönliche Erklärungen",
		library: "medunited.mio.dpe",
		igs: ["dpe"],
		mimeType: "application/xml",
		viewName: "medunited.mio.dpe.view.DpeObjectPage",
		/** the Object Page supports startCreate (new DPE for the current patient, no signature required) */
		canCreate: true,
		createTitle: "Persönliche Erklärungen erfassen",
		/** example documents (Maven module src/main/resources/mio/dpe/examples), relative to the library */
		examples: [
			"examples/dpe-full.xml",
			"examples/dpe-minimal.xml",
			"examples/dpe-without-consent.xml",
			"examples/dpe-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a gematik DPE_Document (root element in the DPE namespace)
		 */
		matches: function (oXml) {
			const oRoot = oXml && oXml.documentElement;
			return !!oRoot && oRoot.localName === "DPE_Document" &&
				(oRoot.namespaceURI || "").indexOf(DPE_NS_PREFIX) === 0;
		}
	};
});
