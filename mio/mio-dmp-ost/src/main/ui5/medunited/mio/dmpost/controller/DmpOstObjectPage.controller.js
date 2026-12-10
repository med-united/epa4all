/**
 * Object Page of the eDMP Osteoporose (mio/mio-dmp-ost/SPEC.md). Everything eDMP-generic (header, paragraphs,
 * create mode, Zusatzdaten, upload checks) is in CdaObjectPageController of medunited.mio.common; this controller
 * names the library's files, adds the osteoporosis key facts of the header and handles the count unit "{Anzahl}".
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaObjectPageController",
	"medunited/mio/common/cda/CdaXml"
], function (CdaObjectPageController, CdaXml) {
	"use strict";

	const FINDINGS = "Anamnese- und Befunddaten";
	const MEDICATION = "Medikamentöse Behandlung";
	const PLANNING = "Behandlungsplanung";
	/** unit of the falls in the eDMP Osteoporose (UCUM annotation); the shared code only knows "Anzahl" as count */
	const COUNT = "{Anzahl}";

	return CdaObjectPageController.extend("medunited.mio.dmpost.controller.DmpOstObjectPage", {

		getI18nBundleName: function () {
			return "medunited.mio.dmpost.i18n.i18n";
		},

		getCreateTemplate: function () {
			return "medunited/mio/dmpost/templates/dmp-ost.xml";
		},

		getTerminologyUrl: function () {
			return "medunited/mio/dmpost/model/terminology.json";
		},

		/** counts are shown without unit: "{Anzahl}" like "Anzahl" */
		fmtCdaValue: function (sValue, sUnit) {
			return CdaXml.formatValue(sValue, sUnit === COUNT ? "Anzahl" : sUnit);
		},

		/**
		 * Edit row of a count: the shared factory would show the unit as text, and "{Anzahl}" in a control setting is
		 * parsed as a binding; it gets the unit "Anzahl" (not shown). The document keeps U="{Anzahl}" of the template.
		 */
		_createField: function (oDefinition, oContext) {
			const aUnits = oDefinition.units || [];
			if (oDefinition.kind === "value" && aUnits.length === 1 && aUnits[0].unit === COUNT) {
				oDefinition = Object.assign({}, oDefinition, { units: [Object.assign({}, aUnits[0], { unit: "Anzahl" })] });
			}
			return CdaObjectPageController.prototype._createField.call(this, oDefinition, oContext);
		},

		/** upload checks of the shared controller; range messages of counts without the unit "{Anzahl}" */
		beforeSave: function (oDoc) {
			try {
				return CdaObjectPageController.prototype.beforeSave.apply(this, arguments);
			} catch (oError) {
				throw new Error(oError.message.split(" " + COUNT).join(""));
			}
		},

		/** observation text without the count unit */
		_text: function (sCaption, sParameter) {
			return this.observationText(sCaption, sParameter).replace(" " + COUNT, "");
		},

		// ---- key facts of the header (part: view>/source, so they run again for every document) ----

		fmtMedication: function () {
			return this._text(MEDICATION, "Aktuelle osteoporosespezifische Medikation");
		},

		fmtMedicationDuration: function () {
			return this._text(MEDICATION, "Dauer der osteoporosespezifischen Medikation");
		},

		/** fracture (EE: last 12 months, EV: since the last documentation) with its localisation: "Ja (Beckenfraktur; Radiusfraktur)" */
		fmtFracture: function () {
			const sFracture = this._text(FINDINGS, "Osteoporosebedingte Fraktur in den letzten 12 Monaten") ||
				this._text(FINDINGS, "Neu aufgetretene osteoporosebedingte Fraktur seit der letzten Dokumentation");
			const sLocalisation = this._text(FINDINGS, "Lokalisation der osteoporosebedingten Fraktur");
			return sFracture && sLocalisation ? sFracture + " (" + sLocalisation + ")" : sFracture || sLocalisation;
		},

		/** falls (EE: last 6 months, EV: since the last documentation) */
		fmtFalls: function () {
			return this._text(FINDINGS, "Stürze in den letzten 6 Monaten") || this._text(FINDINGS, "Stürze seit der letzten Dokumentation");
		},

		fmtInterval: function () {
			return this._text(PLANNING, "Dokumentationsintervall");
		}
	});
});
