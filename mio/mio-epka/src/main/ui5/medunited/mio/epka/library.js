/**
 * medunited.mio.epka - display and creation of the KBV MIO Patientenkurzakte (kbv.mio.patientenkurzakte 1.0.0,
 * ePA IG "epka_V_1_0": Notfalldatensatz NFD and Datensatz persoenliche Erklaerungen DPE) in the SAP Fiori
 * Object Page floorplan. Specification: mio/mio-epka/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.epka",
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
