/**
 * Data the cards do not carry (Zusatzdaten, mio/SPECIFICATION.md 5.6), kept in the browser's local storage
 * per resource type and Telematik-ID of the card: medunited.mio.<Practitioner|Organization>.<Telematik-ID>.
 * Values are keyed by their path relative to the resource. No patient data.
 */
sap.ui.define([], function () {
	"use strict";

	const PREFIX = "medunited.mio.";

	return {
		load: function (sType, sTelematikId) {
			try {
				return JSON.parse(window.localStorage.getItem(PREFIX + sType + "." + sTelematikId)) || {};
			} catch (e) {
				return {};
			}
		},

		/** Merges mValues into the stored values, so libraries keep each other's Zusatzdaten of the same card. */
		save: function (sType, sTelematikId, mValues) {
			try {
				const mMerged = Object.assign(this.load(sType, sTelematikId), mValues);
				window.localStorage.setItem(PREFIX + sType + "." + sTelematikId, JSON.stringify(mMerged));
			} catch (e) {
				// storage full or disabled: the values are asked again next time
			}
		}
	};
});
