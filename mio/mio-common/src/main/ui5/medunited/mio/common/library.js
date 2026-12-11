/**
 * medunited.mio.common - shared building blocks for the MIO libraries (medunited.mio.*):
 * FHIR XML helpers for the XMLModel, formatters in the Object Page base controller, the source section,
 * the Konnektor context (MioContext) and the store for data the cards do not carry (AuthorStore).
 * See mio/SPECIFICATION.md, chapter 5.1.
 */
sap.ui.define(["sap/ui/core/Lib"], function (Lib) {
	"use strict";

	return Lib.init({
		name: "medunited.mio.common",
		apiVersion: 2,
		version: "1.0.0",
		dependencies: ["sap.ui.core", "sap.m", "sap.uxap", "sap.ui.layout"],
		noLibraryCSS: true,
		types: [],
		interfaces: [],
		controls: [],
		elements: []
	});
});
