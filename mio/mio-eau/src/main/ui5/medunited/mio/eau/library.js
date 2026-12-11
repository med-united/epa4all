/**
 * medunited.mio.eau - display and creation of the eAU Arbeitsunfähigkeitsbescheinigung (kbv.ita.eau 1.0.2, 1.1.x,
 * 1.2.x; ePA IGs "eau", "eau_V_1_1", "eau_V_1_1-1", "eau_V_1_2")
 * in the SAP Fiori Object Page floorplan. Specification: mio/mio-eau/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.eau",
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
