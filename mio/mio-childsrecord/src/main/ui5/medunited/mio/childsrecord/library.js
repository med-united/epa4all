/**
 * medunited.mio.childsrecord - display of the KBV MIO Kinderuntersuchungsheft (kbv.mio.u-heft 1.0.0 and 1.0.1,
 * ePA IGs "childsrecord" and "childsrecord_V1_0_1") in the SAP Fiori Object Page floorplan.
 * Specification: mio/mio-childsrecord/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib",
	"medunited/mio/common/library"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.childsrecord",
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
