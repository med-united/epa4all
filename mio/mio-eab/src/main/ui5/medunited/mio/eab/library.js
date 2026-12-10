/**
 * medunited.mio.eab - display of the eArztbrief (KBV Richtlinie eArztbrief, § 383 SGB V; VHitG Arztbrief 1.50 CDA R2
 * in the gematik DischargeLetterContainer, ePA IG "eab") in the SAP Fiori Object Page floorplan.
 * Specification: mio/mio-eab/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.eab",
		apiVersion: 2,
		version: "1.0.0",
		dependencies: ["sap.ui.core", "sap.m", "sap.uxap", "sap.ui.layout", "sap.ui.codeeditor", "medunited.mio.common"],
		noLibraryCSS: true,
		types: [],
		interfaces: [],
		controls: ["medunited.mio.eab.cda.Narrative"],
		elements: []
	});
});
