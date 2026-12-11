sap.ui.define([
    "medunited/base/controller/AbstractController",
    "../../utils/Formatter"
], function (AbstractController, Formatter) {
    "use strict";

    /**
     * Controller of the collapsed and the expanded document block. Both views show the
     * "documents" JSON model that the patient detail controller fills with the documents of the
     * currently selected patient (see Detail.controller.js#_loadPatientDocuments).
     */
    return AbstractController.extend("medunited.care.SharedBlocks.document.DocumentBlockController", {

        formatter: Formatter,

        onInit: function () {
            this.oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            this.oRouter.getRoute("patient-detail").attachPatternMatched(this.onPatientRouteMatched, this);
        },

        onExit: function () {
            this.oRouter.getRoute("patient-detail").detachPatternMatched(this.onPatientRouteMatched, this);
        },

        onPatientRouteMatched: function (oEvent) {
            this._entity = oEvent.getParameter("arguments").patient;
        },

        onDocumentItemPress: function (oEvent) {
            const sHref = oEvent.getSource().getBindingContext("documents").getProperty("href");
            const oPatientContext = this.getView().getBindingContext();
            const sPatient = oPatientContext ? oPatientContext.getPath().split(/\//).pop() : this._entity;
            this.oRouter.navTo("patient-detail", {
                "patient": sPatient,
                "layout": "ThreeColumnsEndExpanded",
                "document": encodeURIComponent(sHref)
            });
        },

        addDocument: function () {

        },

        deleteDocument: function () {

        }
    });
});
