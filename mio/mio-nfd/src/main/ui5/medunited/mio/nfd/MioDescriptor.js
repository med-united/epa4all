/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	/** namespace of NFD_Document, followed by the version (v1.4 in NFD 1.4.0) */
	const NFD_NAMESPACE = "http://ws.gematik.de/fa/nfds/NFD_Document/v";

	return {
		id: "nfd",
		title: "Notfalldatensatz",
		library: "medunited.mio.nfd",
		igs: ["nfd"],
		mimeType: "application/xml",
		viewName: "medunited.mio.nfd.view.NfdObjectPage",
		/**
		 * No create mode: a Notfalldatensatz needs the QES of the physician (eHBA, XAdES in SignatureArzt, created by
		 * the Konnektor), which a library cannot produce without calling a server (mio/mio-nfd/SPEC.md, chapter 5).
		 */
		canCreate: false,
		/** example documents (Maven module src/main/resources/mio/nfd/examples), relative to the library */
		examples: [
			"examples/nfd-full.xml",
			"examples/nfd-minimal.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for an NFD_Document of the gematik NFDM schema (any 1.x version)
		 */
		matches: function (oXml) {
			const oRoot = oXml && oXml.documentElement;
			return !!oRoot && oRoot.localName === "NFD_Document" && (oRoot.namespaceURI || "").indexOf(NFD_NAMESPACE + "1.") === 0;
		}
	};
});
