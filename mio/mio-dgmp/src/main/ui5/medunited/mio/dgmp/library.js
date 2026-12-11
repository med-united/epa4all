/**
 * medunited.mio.dgmp - digital gestützter Medikationsprozess (dgMP): view and maintain the electronic medication
 * plan (eMP) and the electronic medication list (eML) of the ePA Medication Service (gematik IG epa-medication 1.3.0)
 * with sap.fhir.model.r4.FHIRModel. Specification: mio/mio-dgmp/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.dgmp",
		apiVersion: 2,
		version: "1.0.0",
		dependencies: ["sap.ui.core", "sap.m", "sap.uxap", "sap.ui.layout", "sap.fhir", "medunited.mio.common"],
		noLibraryCSS: true,
		types: [],
		interfaces: [],
		controls: [],
		elements: []
	});
});
