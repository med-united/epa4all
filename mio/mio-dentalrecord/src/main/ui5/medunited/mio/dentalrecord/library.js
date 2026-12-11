/**
 * medunited.mio.dentalrecord - display and creation of the KBV MIO Zahnbonusheft (kbv.mio.zaeb 1.1.0, ePA IG
 * "dentalrecord") in the SAP Fiori Object Page floorplan. Specification: mio/mio-dentalrecord/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.dentalrecord",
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
