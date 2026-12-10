/**
 * medunited.mio.emp - display of the elektronischer Medikationsplan (eMP/AMTS-Daten, gematik AMTS_Document_v1_6.xsd,
 * ePA IG "emp") in the SAP Fiori Object Page floorplan. Specification: mio/mio-emp/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.emp",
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
