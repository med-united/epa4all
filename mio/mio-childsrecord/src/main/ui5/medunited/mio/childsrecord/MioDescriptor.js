/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	/** the three document types of the U-Heft (kbv.mio.u-heft 1.0.0 and 1.0.1): U-examinations, Teilnahmekarte, Elternnotiz */
	const BUNDLE_PROFILES = [
		"https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_CMR_Bundle",
		"https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_PC_Bundle",
		"https://fhir.kbv.de/StructureDefinition/KBV_PR_MIO_PN_Bundle"
	];

	return {
		id: "childsrecord",
		title: "Kinderuntersuchungsheft",
		library: "medunited.mio.childsrecord",
		/** the create mode writes profile version 1.0.1, so its IG comes first (igs[0] is used for the upload) */
		igs: ["childsrecord_V1_0_1", "childsrecord"],
		mimeType: "application/fhir+xml",
		viewName: "medunited.mio.childsrecord.view.ChildsRecordObjectPage",
		/** the Object Page supports startCreate (new U-examination U4 ... U9 for the current patient) */
		canCreate: true,
		createTitle: "U-Untersuchung erfassen",
		/** example documents (Maven module src/main/resources/mio/childsrecord/examples), relative to the library */
		examples: [
			"examples/childsrecord-u2-full.xml",
			"examples/childsrecord-u3.xml",
			"examples/childsrecord-u9-v1.0.0.xml",
			"examples/childsrecord-participation-card.xml",
			"examples/childsrecord-parental-notes.xml",
			"examples/childsrecord-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a Bundle with one of the Bundle profiles of the KBV U-Heft (any version)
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
				return BUNDLE_PROFILES.some(function (sPrefix) {
					return sProfile === sPrefix || sProfile.indexOf(sPrefix + "|") === 0;
				});
			});
		}
	};
});
