/**
 * medunited.mio.vaccination - display of the KBV MIO Impfpass (kbv.mio.impfpass 1.1.0, ePA IG "vaccination")
 * in the SAP Fiori Object Page floorplan. Specification: mio/mio-vaccination/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.vaccination",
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
