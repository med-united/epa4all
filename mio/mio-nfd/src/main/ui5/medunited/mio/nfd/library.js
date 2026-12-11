/**
 * medunited.mio.nfd - display of the Notfalldatensatz (gematik NFDM, NFD_Document 1.4.0, ePA IG "nfd")
 * in the SAP Fiori Object Page floorplan. Specification: mio/mio-nfd/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.nfd",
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
