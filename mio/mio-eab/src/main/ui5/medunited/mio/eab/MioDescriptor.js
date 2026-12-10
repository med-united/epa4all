/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 */
sap.ui.define([], function () {
	"use strict";

	/** gematik PHR_Common.xsd: DischargeLetterContainer { PDF, CDA } (ePA 1.x/2.x namespace version v1.1 and later) */
	const CONTAINER_NS_PREFIX = "http://ws.gematik.de/fa/phr/v";
	const V3 = "urn:hl7-org:v3";
	/** provisional templateId of the VHitG Arztbrief (guide 1.50, chapter "templateID") */
	const TEMPLATE_ROOT = "1.2.276.0.76.3.1.13.10";
	/** LOINC document codes of letters (VHitG guide, chapter "Dokumententyp", and the codes used by the examples) */
	const LETTER_CODES = ["11488-4", "11490-0", "11492-6", "18842-5", "34105-7", "34106-5", "34133-9", "57133-1"];

	function children(oElement, sName) {
		return Array.prototype.filter.call(oElement.children, function (e) {
			return e.localName === sName && e.namespaceURI === V3;
		});
	}

	function isArztbrief(oRoot) {
		if (oRoot.localName !== "ClinicalDocument" || oRoot.namespaceURI !== V3) {
			return false;
		}
		const bCdaR2 = children(oRoot, "typeId").some(function (e) {
			return e.getAttribute("extension") === "POCD_HD000040";
		});
		const bTemplate = children(oRoot, "templateId").some(function (e) {
			return e.getAttribute("root") === TEMPLATE_ROOT;
		});
		const bLetterCode = children(oRoot, "code").some(function (e) {
			return e.getAttribute("codeSystem") === "2.16.840.1.113883.6.1" && LETTER_CODES.indexOf(e.getAttribute("code")) >= 0;
		});
		return bCdaR2 && (bTemplate || bLetterCode);
	}

	return {
		id: "eab",
		title: "eArztbrief",
		library: "medunited.mio.eab",
		igs: ["eab"],
		/** documentEntry.mimeType of ig-eab.json */
		mimeType: "application/xml",
		viewName: "medunited.mio.eab.view.EabObjectPage",
		/**
		 * No create mode (mio/mio-eab/SPEC.md, chapter 5): the letter is a PDF/A signed with QES (eHBA) by a
		 * KBV-certified PVS module, and the ePA-27 IG ig-eab.json is clientReadOnly from 2026-04-01.
		 */
		canCreate: false,
		/** example documents (Maven module src/main/resources/mio/eab/examples), relative to the library */
		examples: [
			"examples/eab-consultation-full.xml",
			"examples/eab-discharge.xml",
			"examples/eab-header-only.xml"
		],

		/**
		 * @param {Document} oXml parsed document
		 * @returns {boolean} true for a gematik DischargeLetterContainer and for a bare VHitG Arztbrief (CDA R2 with the
		 *   Arztbrief templateId or a LOINC letter code)
		 */
		matches: function (oXml) {
			const oRoot = oXml && oXml.documentElement;
			if (!oRoot) {
				return false;
			}
			if (oRoot.localName === "DischargeLetterContainer") {
				return (oRoot.namespaceURI || "").indexOf(CONTAINER_NS_PREFIX) === 0;
			}
			return isArztbrief(oRoot);
		}
	};
});
