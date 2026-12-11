/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	/** namespace of the eMP/AMTS data, followed by the version of the information model, e.g. "v1.6" */
	const NAMESPACE_PREFIX = "http://ws.gematik.de/fa/amtss/AMTS_Document/";

	return {
		id: "emp",
		title: "Elektronischer Medikationsplan",
		library: "medunited.mio.emp",
		igs: ["emp"],
		mimeType: "application/xml",
		viewName: "medunited.mio.emp.view.EmpObjectPage",
		/**
		 * No create mode (mio/mio-emp/SPEC.md, chapter 5): the ePA IG "emp" (ePA-27) is client read-only from
		 * 2026-10-31, the medication plan is kept in the ePA medication service (FHIR) since then.
		 */
		canCreate: false,
		/** example documents (Maven module src/main/resources/mio/emp/examples), relative to the library */
		examples: [
			"examples/emp-full.xml",
			"examples/emp-minimal.xml",
			"examples/emp-pharmacy.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for an MP element in the namespace of the gematik eMP/AMTS data (any version)
		 */
		matches: function (oXml) {
			const oRoot = oXml && oXml.documentElement;
			return !!oRoot && oRoot.localName === "MP" && (oRoot.namespaceURI || "").indexOf(NAMESPACE_PREFIX) === 0;
		}
	};
});
