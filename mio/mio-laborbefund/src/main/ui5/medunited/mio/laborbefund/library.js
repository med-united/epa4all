/**
 * medunited.mio.laborbefund - display and creation of the MIO Laborbefund (gematik de.gematik.mio.lab 1.0.0,
 * ePA IG "laboratory_V_1_0", formatCode urn:gematik:ig:laboratory:v1.0) in the SAP Fiori Object Page floorplan.
 * Specification: mio/mio-laborbefund/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.laborbefund",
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
