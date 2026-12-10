/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	const BUNDLE_PROFILE = "https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_MR_Bundle";

	return {
		id: "mothersrecord",
		title: "Mutterpass",
		library: "medunited.mio.mothersrecord",
		/** the create mode writes Mutterpass 1.1.0, so its IG comes first (upload of new documents uses igs[0]) */
		igs: ["mothersrecord_V_1_1_0", "mothersrecord"],
		mimeType: "application/fhir+xml",
		viewName: "medunited.mio.mothersrecord.view.MothersRecordObjectPage",
		/** the Object Page supports startCreate (new Gravidogramm entry for the current patient) */
		canCreate: true,
		createTitle: "Vorsorgeuntersuchung erfassen",
		/** example documents (Maven module src/main/resources/mio/mothersrecord/examples), relative to the library */
		examples: [
			"examples/mothersrecord-v110-full.xml",
			"examples/mothersrecord-v110-birth.xml",
			"examples/mothersrecord-v100-laboratory.xml",
			"examples/mothersrecord-v100-chart.xml",
			"examples/mothersrecord-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a Bundle with the KBV Mutterpass Bundle profile (1.0.0 and 1.1.0)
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
				const sProfile = e.localName === "profile" ? e.getAttribute("value") || "" : "";
				return sProfile === BUNDLE_PROFILE || sProfile.indexOf(BUNDLE_PROFILE + "|") === 0;
			});
		},

		/**
		 * @param {Document} oXml parsed document
		 * @returns {string} IG of the document's version: "mothersrecord" for 1.0.0, "mothersrecord_V_1_1_0" otherwise
		 */
		igFor: function (oXml) {
			const oRoot = oXml && oXml.documentElement;
			const oProfile = oRoot && oRoot.getElementsByTagNameNS("http://hl7.org/fhir", "profile")[0];
			return /\|1\.0\./.test(oProfile ? oProfile.getAttribute("value") || "" : "") ? "mothersrecord" : "mothersrecord_V_1_1_0";
		}
	};
});
