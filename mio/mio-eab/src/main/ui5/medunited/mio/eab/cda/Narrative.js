/**
 * Renders a CDA narrative block (section/text: paragraph, list, table, content with styleCode, ...) as HTML.
 * Binds to the document like any other control: "value" is bound to the narrative element (its text content, so
 * the control re-renders when the document changes); the markup is taken from the element itself at "path"
 * relative to the binding context of the model "modelName". The HTML is built from escaped text and a fixed set
 * of tags (Cda.toHtml) and additionally sanitized.
 */
sap.ui.define([
	"sap/ui/core/Control",
	"sap/base/security/sanitizeHTML",
	"./Cda"
], function (Control, sanitizeHTML, Cda) {
	"use strict";

	return Control.extend("medunited.mio.eab.cda.Narrative", {
		metadata: {
			library: "medunited.mio.eab",
			properties: {
				/** bound to the narrative element; only used to detect changes */
				value: { type: "string", defaultValue: "" },
				/** path of the narrative element relative to the binding context */
				path: { type: "string", defaultValue: "section/text" },
				modelName: { type: "string", defaultValue: "mio" }
			}
		},

		/** @returns {string} HTML of the bound narrative element */
		getHtml: function () {
			const oContext = this.getBindingContext(this.getModelName());
			const oElement = oContext && oContext.getObject(this.getPath());
			return oElement && oElement.nodeType === 1 ? sanitizeHTML(Cda.toHtml(oElement)) : "";
		},

		renderer: {
			apiVersion: 2,
			render: function (oRm, oControl) {
				oRm.openStart("div", oControl).class("mioEabNarrative").openEnd();
				oRm.unsafeHtml(oControl.getHtml());
				oRm.close("div");
			}
		}
	});
});
