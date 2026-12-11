/**
 * medunited.mio.mothersrecord - display of the KBV MIO Mutterpass (kbv.mio.mutterpass 1.0.0 and 1.1.0,
 * ePA IGs "mothersrecord" and "mothersrecord_V_1_1_0") in the SAP Fiori Object Page floorplan and creation of
 * Gravidogramm entries. Specification: mio/mio-mothersrecord/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.mothersrecord",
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
