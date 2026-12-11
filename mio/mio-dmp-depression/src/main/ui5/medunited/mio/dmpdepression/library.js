/**
 * medunited.mio.dmpdepression - display and creation of the eDMP Depression (KBV Schnittstelle V1.03,
 * HL7 CDA R1 "levelone" with SCIPHOX observations, ePA IG "dmp_depression_V_1") in the SAP Fiori Object Page floorplan.
 * Specification: mio/mio-dmp-depression/SPEC.md. Shared eDMP code: medunited.mio.common (cda/, view/Edmp*).
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.dmpdepression",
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
