/**
 * medunited.mio.dpe - display and creation of the Datensatz Persoenliche Erklaerungen (gematik NFDM DPE_Document 1.1,
 * ePA IG "dpe") in the SAP Fiori Object Page floorplan. Specification: mio/mio-dpe/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.dpe",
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
