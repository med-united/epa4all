/**
 * medunited.mio.dmprheuma - display and creation of the eDMP Rheumatoide Arthritis (KBV Schnittstelle V1.01,
 * HL7 CDA R1 "levelone" with SCIPHOX observations, ePA IG "dmp_rheuma_V_1") in the SAP Fiori Object Page floorplan.
 * Specification: mio/mio-dmp-rheuma/SPEC.md. Shared eDMP code: medunited.mio.common (cda/, view/Edmp*).
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.dmprheuma",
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
