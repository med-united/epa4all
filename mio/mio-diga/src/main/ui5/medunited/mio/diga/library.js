/**
 * medunited.mio.diga - display and capture of the KBV MIO DiGA Toolkit (kbv.mio.diga 1.1.0, ePA IG "diga_V_1_1")
 * in the SAP Fiori Object Page floorplan. Specification: mio/mio-diga/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.diga",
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
