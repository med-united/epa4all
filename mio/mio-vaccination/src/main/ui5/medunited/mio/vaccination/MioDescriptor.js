/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	const BUNDLE_PROFILE = "https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_Vaccination_Bundle_Entry";

	return {
		id: "vaccination",
		title: "Impfpass",
		library: "medunited.mio.vaccination",
		igs: ["vaccination"],
		mimeType: "application/fhir+xml",
		viewName: "medunited.mio.vaccination.view.VaccinationObjectPage",
		/** the Object Page supports startCreate (new Impfeintrag for the current patient) */
		canCreate: true,
		createTitle: "Impfeintrag erfassen",
		/** example documents (Maven module src/main/resources/mio/vaccination/examples), relative to the library */
		examples: [
			"examples/vaccination-prime-full.xml",
			"examples/vaccination-prime-minimal.xml",
			"examples/vaccination-addendum.xml",
			"examples/vaccination-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a Bundle with the KBV Impfpass Bundle profile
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
