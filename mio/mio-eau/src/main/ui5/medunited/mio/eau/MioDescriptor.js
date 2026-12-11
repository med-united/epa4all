/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	/** KBV_PR_EAU_Bundle of kbv.ita.eau 1.0.x (|1.0.2), 1.1.x (|1.1.0) and 1.2.x (|1.2); not the Storno bundle */
	const BUNDLE_PROFILE = "https://fhir.kbv.de/StructureDefinition/KBV_PR_EAU_Bundle";

	return {
		id: "eau",
		title: "Arbeitsunfähigkeitsbescheinigung (eAU)",
		library: "medunited.mio.eau",
		/** newest first: igs[0] is used for documents created with this library (kbv.ita.eau 1.2) */
		igs: ["eau_V_1_2", "eau_V_1_1-1", "eau_V_1_1", "eau"],
		/** Content-Type of the documents this library reads and writes (FHIR XML, unsigned) */
		mimeType: "application/fhir+xml",
		/**
		 * The IGs eau_V_1_1-1 and eau_V_1_2 allow only application/pkcs7-mime: the eAU is signed (CMS; the
		 * frontend signs with the SMC-B). The library never signs; the host has to sign the created XML before uploading it with
		 * one of these IGs (mio/mio-eau/SPEC.md, chapter 5).
		 */
		signature: {
			required: true,
			mimeType: "application/pkcs7-mime",
			igs: ["eau_V_1_2", "eau_V_1_1-1"]
		},
		viewName: "medunited.mio.eau.view.EauObjectPage",
		/** the Object Page supports startCreate (new eAU kbv.ita.eau 1.2 for the current patient) */
		canCreate: true,
		createTitle: "Arbeitsunfähigkeit bescheinigen",
		/** example documents (Maven module src/main/resources/mio/eau/examples), relative to the library */
		examples: [
			"examples/eau-folge-pkv-full.xml",
			"examples/eau-erst-gkv.xml",
			"examples/eau-erst-end-asv-minimal.xml",
			"examples/eau-v1_0_2-folge-end.xml",
			"examples/eau-created-by-ui.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a Bundle with the KBV eAU Bundle profile (any version)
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
		}
	};
});
