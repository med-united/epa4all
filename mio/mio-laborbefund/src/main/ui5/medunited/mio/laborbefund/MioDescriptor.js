/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	const BUNDLE_PROFILE = "https://gematik.de/fhir/mio-lab/StructureDefinition/mio-lab-bundle";

	return {
		id: "laborbefund",
		title: "Laborbefund",
		library: "medunited.mio.laborbefund",
		igs: ["laboratory_V_1_0"],
		mimeType: "application/fhir+xml",
		viewName: "medunited.mio.laborbefund.view.LaborbefundObjectPage",
		/** the Object Page supports startCreate (report of the practice laboratory for the current patient) */
		canCreate: true,
		createTitle: "Laborbefund erfassen",
		/** example documents (Maven module src/main/resources/mio/laborbefund/examples), relative to the library */
		examples: [
			"examples/laborbefund-full.xml",
			"examples/laborbefund-minimal.xml",
			"examples/laborbefund-urine.xml",
			"examples/laborbefund-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a Bundle with the profile mio-lab-bundle (MIO Laborbefund)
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
				const sProfile = e.getAttribute("value") || "";
				return e.localName === "profile" && (sProfile === BUNDLE_PROFILE || sProfile.indexOf(BUNDLE_PROFILE + "|") === 0);
			});
		}
	};
});
