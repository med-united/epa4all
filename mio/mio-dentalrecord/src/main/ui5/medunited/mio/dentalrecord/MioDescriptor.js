/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	const BUNDLE_PROFILE = "https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_ZAEB_Bundle";

	return {
		id: "dentalrecord",
		title: "Zahnbonusheft",
		library: "medunited.mio.dentalrecord",
		igs: ["dentalrecord"],
		mimeType: "application/fhir+xml",
		viewName: "medunited.mio.dentalrecord.view.DentalRecordObjectPage",
		/** the Object Page supports startCreate (new Bonusheft entry for the current patient) */
		canCreate: true,
		createTitle: "Bonusheft-Eintrag erfassen",
		/** example documents (Maven module src/main/resources/mio/dentalrecord/examples), relative to the library */
		examples: [
			"examples/dentalrecord-full.xml",
			"examples/dentalrecord-checkup-minimal.xml",
			"examples/dentalrecord-gapless-only.xml",
			"examples/dentalrecord-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a Bundle with the KBV Zahnbonusheft Bundle profile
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
