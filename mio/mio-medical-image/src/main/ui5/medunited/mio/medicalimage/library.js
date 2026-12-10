/**
 * medunited.mio.medicalimage - display and upload of medical images (ePA IG "medical-image": JPEG, PNG, TIFF, PDF)
 * in the SAP Fiori Object Page floorplan. Specification: mio/mio-medical-image/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.medicalimage",
		apiVersion: 2,
		version: "1.0.0",
		dependencies: ["sap.ui.core", "sap.m", "sap.uxap", "sap.ui.layout", "sap.ui.unified", "sap.ui.codeeditor", "medunited.mio.common"],
		noLibraryCSS: true,
		types: [],
		interfaces: [],
		controls: [],
		elements: []
	});
});
