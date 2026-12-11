/**
 * medunited.mio.dmpcopd - display and creation of the eDMP COPD (chronisch obstruktive Lungenerkrankung, KBV Schnittstelle V4.07,
 * HL7 CDA R1 "levelone" with SCIPHOX observations, ePA IG "dmp_copd_V_4") in the SAP Fiori Object Page floorplan.
 * Specification: mio/mio-dmp-copd/SPEC.md. Shared eDMP code: medunited.mio.common (cda/, view/Edmp*).
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.dmpcopd",
		apiVersion: 2,
		version: "1.0.0",
		dependencies: ["sap.ui.core", "sap.m", "sap.uxap", "sap.ui.layout", "sap.ui.codeeditor", "medunited.mio.common"],
		noLibraryCSS: true,
		types: [],
		interfaces: [],
		controls: [],
		elements: []
	});
});
