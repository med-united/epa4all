/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	const BUNDLE_PROFILE = "https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_NFDxDPE_Bundle";

	return {
		id: "epka",
		title: "Patientenkurzakte",
		library: "medunited.mio.epka",
		igs: ["epka_V_1_0"],
		mimeType: "application/fhir+xml",
		viewName: "medunited.mio.epka.view.EpkaObjectPage",
		/** the Object Page supports startCreate (new Notfalldatensatz for the current patient) */
		canCreate: true,
		createTitle: "Patientenkurzakte (ePKA) erfassen",
		/** example documents (Maven module src/main/resources/mio/epka/examples), relative to the library */
		examples: [
			"examples/epka-nfd-full.xml",
			"examples/epka-nfd-minimal.xml",
			"examples/epka-dpe-organspende.xml",
			"examples/epka-dpe-vorsorgevollmacht.xml",
			"examples/epka-nfd-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a Bundle with the KBV Patientenkurzakte Bundle profile (NFD or DPE)
		 */
		matches: function (oXml) {
			const oRoot = oXml && oXml.documentElement;
			if (!oRoot || oRoot.localName !== "Bundle" || oRoot.namespaceURI !== "http://hl7.org/fhir") {
				return false;
			}
			const oMeta = Array.prototype.find.call(oRoot.children, function (e) {
				return e.localName === "meta";
			});
			return !!oMeta && Array.prototype.some.call(oMeta.children, function (e) {
				return e.localName === "profile" && (e.getAttribute("value") || "").indexOf(BUNDLE_PROFILE) === 0;
			});
		}
	};
});
