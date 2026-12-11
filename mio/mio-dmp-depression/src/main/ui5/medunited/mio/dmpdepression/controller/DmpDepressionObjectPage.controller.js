/**
 * Object Page of the eDMP Depression (mio/mio-dmp-depression/SPEC.md). Everything eDMP-generic (header, paragraphs,
 * create mode, Zusatzdaten, upload checks) is in CdaObjectPageController of medunited.mio.common; this controller names
 * the library's files, adds the Depression key facts of the header, shows the PHQ-9 unit "{Punktzahl}" as text and
 * checks the plausibility rules that depend on other answers (Schweregrad / Dauer der aktuellen depressiven Episode).
 */
sap.ui.define([
	"medunited/mio/common/cda/CdaObjectPageController",
	"medunited/mio/common/cda/CdaXml"
], function (CdaObjectPageController, CdaXml) {
	"use strict";

	const FINDINGS = "Anamnese- und Befunddaten";
	const TREATMENT = "Nicht-medikamentöse und medikamentöse Behandlung";
	const PLANNING = "Behandlungsplanung";
	const PHQ9 = "Aktuelle Symptomatik - PHQ-9 Summenwert";
	const SEVERITY = "Schweregrad zu Beginn der aktuellen depressiven Episode";
	const DURATION = "Dauer der aktuellen depressiven Episode";
	/** value of SEVERITY that only the Verlaufsdokumentation allows (plausibility rules Depression, fields 2 and 3) */
	const NO_EPISODE = "Aktuell keine depressive Episode";
	/** UCUM annotation unit of the PHQ-9 sum score (DMP_Depression_SSUS.xsd) */
	const SCORE_UNIT = "{Punktzahl}";

	return CdaObjectPageController.extend("medunited.mio.dmpdepression.controller.DmpDepressionObjectPage", {

		getI18nBundleName: function () {
			return "medunited.mio.dmpdepression.i18n.i18n";
		},

		getCreateTemplate: function () {
			return "medunited/mio/dmpdepression/templates/dmp-depression.xml";
		},

		getTerminologyUrl: function () {
			return "medunited/mio/dmpdepression/model/terminology.json";
		},

		/**
		 * Plausibility rules between fields (EXT_ITA_VGEX_Plausi_eDMP_Depression, fields 1-4), checked on the copy before
		 * the generic checks; all problems are reported together.
		 *  - PHQ-9 sum score: integer (the generic range check would round decimals)
		 *  - Schweregrad "Aktuell keine depressive Episode": only in the Verlaufsdokumentation
		 *  - Dauer: required in the Erstdokumentation and in the Verlaufsdokumentation with a depressive episode,
		 *    not allowed in the Verlaufsdokumentation without one
		 */
		beforeSave: function (oDoc) {
			const aProblems = [];
			const sKind = CdaXml.documentKind(CdaXml.documentType(oDoc));
			const sScore = CdaXml.attribute(CdaXml.observation(oDoc, FINDINGS, PHQ9), "Ergebniswert", "V").trim();
			if (sScore && !/^\d+$/.test(sScore)) {
				aProblems.push(this._text("problemInteger", [FINDINGS, PHQ9]));
			}
			const sSeverity = CdaXml.texts(CdaXml.observation(oDoc, FINDINGS, SEVERITY))[0] || "";
			const bDuration = CdaXml.texts(CdaXml.observation(oDoc, FINDINGS, DURATION)).length > 0;
			if (sKind === "EE" && sSeverity === NO_EPISODE) {
				aProblems.push(this._text("problemNoEpisodeInEE", [FINDINGS, SEVERITY, NO_EPISODE]));
			}
			if (sKind === "EV" && sSeverity === NO_EPISODE) {
				if (bDuration) {
					aProblems.push(this._text("problemDurationNotAllowed", [FINDINGS, DURATION, NO_EPISODE]));
				}
			} else if (!bDuration && (sKind === "EE" || sSeverity)) {
				aProblems.push(this._cdaText("problem_required", [FINDINGS, DURATION]));
			}
			try {
				CdaObjectPageController.prototype.beforeSave.call(this, oDoc);
			} catch (oError) {
				aProblems.push(oError.message);
			}
			if (aProblems.length) {
				throw new Error(aProblems.join("\n"));
			}
		},

		/** Edit rows: the unit "{Punktzahl}" would be read as a binding by the generic Text of the unit; show it as text. */
		cdaObservationFactory: function (sId, oContext) {
			const oRow = CdaObjectPageController.prototype.cdaObservationFactory.apply(this, arguments);
			const oField = oRow.getCells()[1];
			if (oField && oField.isA("sap.m.HBox")) {
				oField.getItems().filter((c) => c.isA("sap.m.Text")).forEach((oText) => {
					const oDefinition = this.definition(CdaXml.paragraphOf(oContext.getObject()), CdaXml.parameter(oContext.getObject()));
					if (oDefinition && oDefinition.units && oDefinition.units[0].unit === SCORE_UNIT) {
						oText.unbindProperty("text");
						oText.setText(this._text("unitScore"));
					}
				});
			}
			return oRow;
		},

		/** Value with unit; the PHQ-9 unit "{Punktzahl}" as "Punkte". */
		fmtCdaValue: function (sValue, sUnit) {
			return sUnit === SCORE_UNIT ? CdaXml.formatValue(sValue, "Anzahl") + (sValue ? " " + this._text("unitScore") : "")
				: CdaObjectPageController.prototype.fmtCdaValue.apply(this, arguments);
		},

		// ---- key facts of the header (part: view>/source, so they run again for every document) ----

		/** PHQ-9 sum score without unit, e.g. "8" */
		fmtPhq9: function () {
			const oDoc = this.getDocument();
			const oObservation = oDoc && oDoc.documentElement ? CdaXml.observation(oDoc, FINDINGS, PHQ9) : undefined;
			return CdaXml.attribute(oObservation, "Ergebniswert", "V");
		},

		fmtSeverity: function () {
			return this.observationText(FINDINGS, SEVERITY);
		},

		fmtPsychotherapy: function () {
			return this.observationText(TREATMENT, "Aktuelle Psychotherapie");
		},

		fmtAntidepressants: function () {
			return this.observationText(TREATMENT, "Aktuelle medikamentöse Therapie mit Antidepressiva");
		},

		fmtInterval: function () {
			return this.observationText(PLANNING, "Dokumentationsintervall");
		},

		_text: function (sKey, aArgs) {
			return this.getView().getModel("mioI18n").getResourceBundle().getText(sKey, aArgs);
		}
	});
});
