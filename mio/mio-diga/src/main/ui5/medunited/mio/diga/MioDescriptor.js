/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	const BUNDLE_PROFILE = "https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_DIGA_Bundle";

	return {
		id: "diga",
		title: "DiGA-Daten",
		library: "medunited.mio.diga",
		igs: ["diga_V_1_1"],
		/** the IG also allows application/pdf; PDF exports are shown by the frontend's PDF viewer, not by this library */
		mimeType: "application/fhir+xml",
		viewName: "medunited.mio.diga.view.DigaObjectPage",
		/** the Object Page supports startCreate (DiGA readings brought to the practice, see SPEC.md chapter 5) */
		canCreate: true,
		createTitle: "DiGA-Messwerte erfassen",
		/** example documents (Maven module src/main/resources/mio/diga/examples), relative to the library */
		examples: [
			"examples/diga-full.xml",
			"examples/diga-medication.xml",
			"examples/diga-questionnaire.xml",
			"examples/diga-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a Bundle with the KBV DiGA Toolkit Bundle profile (any version)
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
