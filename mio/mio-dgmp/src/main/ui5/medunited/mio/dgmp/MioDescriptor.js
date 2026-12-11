/**
 * Contract between this library and the frontend (mio/SPECIFICATION.md 5.2, mio/mio-dgmp/SPEC.md).
 * The dgMP is no XDS document but a FHIR service: the library never matches a document; the patient page opens it
 * through its own button ("Medikationsplan (dgMP)") and calls controller.start(mContext).
 */
sap.ui.define([], function () {
	"use strict";

	return {
		id: "dgmp",
		title: "Medikationsplan (dgMP)",
		library: "medunited.mio.dgmp",
		igs: [],
		viewName: "medunited.mio.dgmp.view.Dgmp",
		/** FHIR data service instead of a document: started with controller.start({ patient, fhirModel, loadOrganization }) */
		service: true,
		canCreate: false,
		examples: [],
		matches: function () {
			return false;
		}
	};
});
