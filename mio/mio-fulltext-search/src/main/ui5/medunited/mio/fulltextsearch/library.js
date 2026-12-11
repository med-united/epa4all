/**
 * medunited.mio.fulltextsearch - full-text search over the documents of a patient's ePA through the MHD FHIR API
 * of the ePA document service (gemSpec ePA MHD IG 1.1.2, DocumentReference search with _content).
 * Specification: mio/mio-fulltext-search/SPEC.md
 */
sap.ui.define([
	"sap/ui/core/Lib"
], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.fulltextsearch",
		apiVersion: 2,
		version: "1.0.0",
		// sap.fhir is loaded by the app (index.html); the controller requires sap/fhir/model/r4/FHIRModel directly
		dependencies: ["sap.ui.core", "sap.m"],
		noLibraryCSS: true,
		types: [],
		interfaces: [],
		controls: [],
		elements: []
	});
});
