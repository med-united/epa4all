/**
 * Object Page of the KBV MIO Mutterpass (1.0.0 and 1.1.0). The view binds to the FHIR XML document (model "mio",
 * XMLModel): every Object Page section shows a section of the Composition, its rows are the references of the
 * section, resolved by the formatters below. New documents are filled from templates/ (mio/mio-mothersrecord/SPEC.md,
 * chapter 5): one Gravidogramm entry (Vorsorgeuntersuchung) per document.
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"medunited/mio/common/fhir/FhirXml",
	"sap/ui/model/json/JSONModel"
], function (MioObjectPageController, FhirXml, JSONModel) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const TEMPLATES = "medunited/mio/mothersrecord/templates/";
	const GERMAN = "https://fhir.kbv.de/StructureDefinition/KBV_EX_Base_Terminology_German";
	const ADDITIONAL_COMMENT = "https://fhir.kbv.de/StructureDefinition/KBV_EX_Base_Additional_Comment";
	const WEEK_AND_DAY = "https://fhir.kbv.de/StructureDefinition/KBV_EX_MIO_MR_Pregnancy_Week_And_Day";
	const STREET_NAME = "http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-streetName";
	const HOUSE_NUMBER = "http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-houseNumber";
	const IDENTIFIER_TYPES = {
		"http://fhir.de/NamingSystem/gkv/kvid-10": "KVNR",
		"https://fhir.kbv.de/NamingSystem/KBV_NS_Base_ANR": "LANR",
		"http://fhir.de/NamingSystem/bundesaerztekammer/efn": "EFN",
		"http://fhir.de/NamingSystem/arge-ik/iknr": "IK",
		"https://fhir.kbv.de/NamingSystem/KBV_NS_Base_BSNR": "BSNR",
		"https://gematik.de/fhir/sid/telematik-id": "Telematik-ID"
	};

	// ---- DOM helpers on FHIR XML elements ----

	function children(oElement, sName) {
		return oElement ? Array.prototype.filter.call(oElement.children, (e) => e.localName === sName) : [];
	}

	function extension(oElement, sUrl) {
		return children(oElement, "extension").find((e) => e.getAttribute("url") === sUrl);
	}

	function attr(oElement) {
		return oElement ? oElement.getAttribute("value") || "" : "";
	}

	/** first child whose name starts with value (value[x]) */
	function valueElement(oElement) {
		return oElement ? Array.prototype.find.call(oElement.children, (e) => /^value[A-Z]/.test(e.localName)) : undefined;
	}

	function profile(oResource) {
		return FhirXml.value(oResource, "meta/profile");
	}

	/** German display (KBV_EX_Base_Terminology_German) of a coding, else its display */
	function codingText(oCoding) {
		const oDisplay = FhirXml.child(oCoding, "display");
		const oGerman = oDisplay && extension(oDisplay, GERMAN);
		return (oGerman && FhirXml.value(oGerman, "extension/valueString")) || attr(oDisplay);
	}

	/** text of a CodeableConcept: a German display first, then display, then text */
	function conceptText(oConcept) {
		if (!oConcept) {
			return "";
		}
		const aTexts = children(oConcept, "coding").map(codingText).filter(Boolean);
		return aTexts[0] || FhirXml.value(oConcept, "text") || FhirXml.value(oConcept, "coding/code");
	}

	function number(sValue) {
		return sValue ? sValue.replace(".", ",") : "";
	}

	function quantityText(oQuantity) {
		const sValue = FhirXml.value(oQuantity, "value");
		return sValue ? [FhirXml.value(oQuantity, "comparator") + number(sValue), FhirXml.value(oQuantity, "unit")].filter(Boolean).join(" ") : "";
	}

	/** "28+4" from the Pregnancy_Week_And_Day extension of a date element */
	function weekAndDay(oDate, sSuffix) {
		const oExtension = oDate && extension(oDate, WEEK_AND_DAY);
		const oPoint = oExtension && extension(oExtension, "schwangerschaftszeitpunkt" + sSuffix);
		if (!oPoint) {
			return "";
		}
		const sWeek = FhirXml.value(extension(oPoint, "schwangerschaftswoche" + sSuffix), "valueQuantity/value");
		const sDays = FhirXml.value(extension(oPoint, "ergaenzendeTage" + sSuffix), "valueQuantity/value");
		return sWeek ? sWeek + "+" + (sDays || "0") : "";
	}

	function dateElement(oResource) {
		return ["effectiveDateTime", "performedDateTime", "occurrenceDateTime"].map((s) => FhirXml.child(oResource, s)).find(Boolean);
	}

	return MioObjectPageController.extend("medunited.mio.mothersrecord.controller.MothersRecordObjectPage", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			// specialFindings and qualifications of kbv.mio.mutterpass 1.1.0 (tools/generate_terminology.py)
			const oTerminology = new JSONModel(sap.ui.require.toUrl("medunited/mio/mothersrecord/model/terminology.json"));
			oTerminology.setSizeLimit(500);
			this.getView().setModel(oTerminology, "terminology");
		},

		getI18nBundleName: function () {
			return "medunited.mio.mothersrecord.i18n.i18n";
		},

		getCreateTemplate: function () {
			return TEMPLATES + "mothersrecord-chart.xml";
		},

		getAdditionalData: function () {
			return {
				Practitioner: [
					// identifier/0 = EFN, identifier/1 = Hebammen-IK (templates/mothersrecord-chart.xml)
					"identifier/0/value/@value",
					"identifier/1/value/@value",
					"qualification/code/coding/system/@value",
					"qualification/code/coding/code/@value",
					"qualification/code/coding/display/@value",
					"telecom/value/@value"
				],
				Organization: [
					"address/line/@value",
					"address/postalCode/@value",
					"address/city/@value",
					"telecom/value/@value"
				]
			};
		},

		_text: function (sKey, aArgs) {
			return this.getView().getModel("mioI18n").getResourceBundle().getText(sKey, aArgs);
		},

		_resource: function (sReference) {
			return FhirXml.resolve(this.getDocument(), sReference);
		},

		/** resources whose profile contains "_MR_<sName>|" */
		_resources: function (sName) {
			const oDoc = this.getDocument();
			if (!oDoc || !oDoc.documentElement) {
				return [];
			}
			return children(oDoc.documentElement, "entry").map((e) => {
				const oResource = FhirXml.child(e, "resource");
				return oResource && oResource.firstElementChild;
			}).filter((r) => r && profile(r).indexOf("_MR_" + sName + "|") >= 0);
		},

		// ---- create mode ----

		onQualificationChange: function (oEvent) {
			const oComboBox = oEvent.getSource();
			const oEntry = this.getView().getModel("terminology").getProperty("/qualifications")
				.find((q) => q.system + "|" + q.code === oComboBox.getSelectedKey()) || {};
			this.setCoding(oComboBox.getBindingContext("mio").getPath() + "/resource/Practitioner/qualification/code/coding",
				Object.assign({ system: "" }, oEntry, { german: "" }));
		},

		/** selectedKeys of the Katalog B MultiComboBox: codes of ClinicalImpression.finding (part: fullUrl of the entry) */
		fmtFindingKeys: function (sFullUrl) {
			return children(this._resource(sFullUrl), "finding").map((f) => FhirXml.value(f, "itemCodeableConcept/coding/code"));
		},

		onSpecialFindingsChange: function (oEvent) {
			const oMultiComboBox = oEvent.getSource();
			return this.setSpecialFindings(oMultiComboBox.getBindingContext("mio").getProperty("fullUrl/@value"),
				oMultiComboBox.getSelectedKeys());
		},

		/** Replaces ClinicalImpression.finding by the codes of KBV_VS_MIO_MR_Special_Findings (template special-finding.xml). */
		setSpecialFindings: function (sFullUrl, aCodes) {
			return this.loadTemplate(TEMPLATES + "special-finding.xml").then((sTemplate) => {
				const oImpression = this._resource(sFullUrl);
				const aFindings = this.getView().getModel("terminology").getProperty("/specialFindings");
				children(oImpression, "finding").forEach((e) => oImpression.removeChild(e));
				aCodes.forEach((sCode) => {
					const oFinding = aFindings.find((f) => f.code === sCode);
					if (oFinding) {
						oImpression.insertBefore(FhirXml.parseElement(this.getDocument(), FhirXml.fill(sTemplate, oFinding)),
							FhirXml.child(oImpression, "note") || null);
					}
				});
				this.getView().getModel("mio").refresh(true);
			});
		},

		/**
		 * Gravidogramm findings without a value are removed (with their reference); the date of the examination goes
		 * to the Encounter and every Observation; the street of the addresses is split for the ISO 21090 extensions.
		 */
		beforeSave: function (oDoc) {
			const oImpression = oDoc.getElementsByTagNameNS(NS, "ClinicalImpression")[0];
			const oInvestigation = FhirXml.child(oImpression, "investigation");
			const sDate = FhirXml.value(oImpression, "effectiveDateTime");
			Array.prototype.slice.call(oDoc.getElementsByTagNameNS(NS, "Observation")).forEach((oObservation) => {
				const aComponents = children(oObservation, "component").map((c) => FhirXml.value(c, "valueQuantity/value"));
				const oValue = valueElement(oObservation);
				const bValue = oValue ? !!(attr(oValue) || FhirXml.value(oValue, "value")) : aComponents.every(Boolean);
				if (!oValue && aComponents.some(Boolean) && !bValue) {
					throw new Error(this._text("errBloodPressure"));
				}
				const sFullUrl = FhirXml.value(oObservation.parentNode.parentNode, "fullUrl");
				if (!bValue) {
					FhirXml.removeEntry(oDoc, sFullUrl);
					children(oInvestigation, "item").filter((i) => FhirXml.value(i, "reference") === sFullUrl)
						.forEach((i) => oInvestigation.removeChild(i));
				} else {
					FhirXml.child(oObservation, "effectiveDateTime").setAttribute("value", sDate);
				}
			});
			if (!children(oInvestigation, "item").length) {
				throw new Error(this._text("errNoFinding"));
			}
			const oEncounter = oDoc.getElementsByTagNameNS(NS, "Encounter")[0];
			FhirXml.child(FhirXml.child(oEncounter, "period"), "start").setAttribute("value", sDate);

			const oPractitioner = oDoc.getElementsByTagNameNS(NS, "Practitioner")[0];
			if (!children(oPractitioner, "identifier").some((i) => FhirXml.value(i, "value").trim())) {
				throw new Error(this._text("errPractitionerIdentifier"));
			}
			Array.prototype.forEach.call(oDoc.getElementsByTagNameNS(NS, "line"), (oLine) => {
				const m = /^(.*?)\s+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)$/.exec(attr(oLine).trim());
				FhirXml.child(extension(oLine, STREET_NAME), "valueString").setAttribute("value", m ? m[1] : attr(oLine).trim());
				FhirXml.child(extension(oLine, HOUSE_NUMBER), "valueString").setAttribute("value", m ? m[2] : "");
			});
		},

		// ---- formatters: visibility (part mio>/type/@value: run again after refresh) ----

		/**
		 * @param {string} sPath titles of nested Composition sections, separated by ">" (titles contain "/"),
		 *   alternatives by "|" (e.g. "Untersuchungen>Cardiotokografie|Cardiotokographie")
		 * @returns {boolean} display mode, no error and the section has at least one entry (also in subsections)
		 */
		fmtHasSection: function (bEditMode, sError, sType, sPath) {
			if (bEditMode || sError) {
				return false;
			}
			const oDoc = this.getDocument();
			const oComposition = oDoc && oDoc.documentElement && oDoc.getElementsByTagNameNS(NS, "Composition")[0];
			let aSections = oComposition ? [oComposition] : [];
			sPath.split(">").forEach((sTitles) => {
				const aTitles = sTitles.split("|");
				aSections = aSections.reduce((a, s) => a.concat(children(s, "section")
					.filter((c) => aTitles.indexOf(FhirXml.value(c, "title")) >= 0)), []);
			});
			return aSections.some((s) => s.getElementsByTagNameNS(NS, "reference").length > 0);
		},

		fmtHasChartEntries: function (bEditMode, sError) {
			return !bEditMode && !sError && this._resources("ClinicalImpression_Pregnancy_Chart_Entry").length > 0;
		},

		fmtHasChildren: function (bEditMode, sError) {
			return !bEditMode && !sError && this._resources("Patient_Child").length > 0;
		},

		// ---- formatters: header ----

		/** "MIO 1.1.0" from the Bundle profile */
		fmtVersion: function () {
			const oDoc = this.getDocument();
			const m = oDoc && oDoc.documentElement && /\|(\d+\.\d+\.\d+)$/.exec(FhirXml.value(oDoc.documentElement, "meta/profile"));
			return m ? this._text("version", [m[1]]) : "";
		},

		fmtDeliveryDate: function () {
			const oObservation = this._resources("Observation_Calculated_Delivery_Date")[0];
			return oObservation ? this.fmtDate(FhirXml.value(oObservation, "valueDateTime")) : "";
		},

		fmtGravidaPara: function () {
			const sGravida = this._count("Observation_Gravida");
			const sPara = this._count("Observation_Para");
			return sGravida || sPara ? (sGravida || "–") + " / " + (sPara || "–") : "";
		},

		/** value of a counting Observation (Gravida, Para: valueQuantity with UCUM "1") */
		_count: function (sName) {
			const oObservation = this._resources(sName)[0];
			return FhirXml.value(oObservation, "valueQuantity/value") || FhirXml.value(oObservation, "valueInteger");
		},

		/** date and week of pregnancy of the latest Gravidogramm entry */
		fmtLastChartEntry: function () {
			const oLast = this._resources("ClinicalImpression_Pregnancy_Chart_Entry")
				.sort((a, b) => FhirXml.value(a, "effectiveDateTime").localeCompare(FhirXml.value(b, "effectiveDateTime"))).pop();
			if (!oLast) {
				return "";
			}
			const sWeek = weekAndDay(FhirXml.child(oLast, "effectiveDateTime"), "");
			return this.fmtDate(FhirXml.value(oLast, "effectiveDateTime")) + (sWeek ? " · " + this._text("gestationalAge", [sWeek]) : "");
		},

		// ---- formatters: rows (part: reference of a Composition section entry or a fullUrl) ----

		/** name of the finding: German display of the code (+ identification of the child, e.g. twins) */
		fmtEntryTitle: function (sReference) {
			const oResource = this._resource(sReference);
			if (!oResource) {
				return "";
			}
			let sTitle;
			switch (oResource.localName) {
				case "Encounter":
					sTitle = conceptText(FhirXml.child(oResource, "type")) || FhirXml.value(oResource, "class/display");
					break;
				case "Appointment":
					sTitle = FhirXml.value(oResource, "description") || this._text("appointment");
					break;
				case "Patient":
					sTitle = FhirXml.value(extension(oResource, ADDITIONAL_COMMENT), "valueString") || this._text("child");
					break;
				case "Practitioner":
				case "Organization":
					sTitle = this.fmtReference(sReference);
					break;
				default:
					sTitle = conceptText(FhirXml.child(oResource, "code"));
			}
			const sIdentification = FhirXml.value(extension(FhirXml.child(oResource, "bodySite"), ADDITIONAL_COMMENT), "valueString");
			return sIdentification && sIdentification !== "Identifikation" ? sTitle + " (" + sIdentification + ")" : sTitle;
		},

		/** result: value[x] or components of an Observation, summary of the other resources */
		fmtEntryValue: function (sReference) {
			const oResource = this._resource(sReference);
			if (!oResource) {
				return "";
			}
			switch (oResource.localName) {
				case "Observation":
					return this._observationValue(oResource);
				case "Procedure":
					return children(oResource, "reasonCode").map(conceptText).filter(Boolean).join("; ");
				case "DiagnosticReport":
					return [this._weekText(oResource), FhirXml.value(oResource, "conclusion"),
						children(oResource, "conclusionCode").map(conceptText).join("; ")].filter(Boolean).join(" · ");
				case "ClinicalImpression":
					return [this._weekText(oResource)].concat(children(oResource, "finding").map((f) =>
						conceptText(FhirXml.child(f, "itemCodeableConcept")) || this.fmtEntryText(FhirXml.value(f, "itemReference/reference"))))
						.filter(Boolean).join(" · ");
				case "Encounter":
					return [this.fmtDate(FhirXml.value(oResource, "period/start")), this.fmtDate(FhirXml.value(oResource, "period/end"))]
						.filter(Boolean).join(" – ") || children(oResource, "diagnosis").map((d) => FhirXml.value(d, "condition/display")).join("; ");
				case "Appointment":
					return [FhirXml.value(oResource, "start"), FhirXml.value(oResource, "end")].filter(Boolean)
						.map((s) => this.fmtDate(s) + (s.length > 10 ? " " + s.substring(11, 16) : "")).join(" – ");
				case "Patient":
					return [this.fmtGender(FhirXml.value(oResource, "gender")), this.fmtDate(FhirXml.value(oResource, "birthDate"))]
						.filter(Boolean).join(", ");
				default:
					return "";
			}
		},

		_weekText: function (oResource) {
			const sWeek = weekAndDay(dateElement(oResource), "");
			const sCorrected = weekAndDay(dateElement(oResource), "Korrigiert");
			return sWeek ? this._text("gestationalAge", [sWeek]) + (sCorrected && sCorrected !== sWeek
				? " (" + this._text("gestationalAgeCorrected", [sCorrected]) + ")" : "") : "";
		},

		_observationValue: function (oObservation) {
			const oValue = valueElement(oObservation);
			let sValue = oValue ? this._value(oValue) : "";
			const aComponents = children(oObservation, "component");
			if (!oValue && aComponents.length) {
				const aValues = aComponents.map((c) => valueElement(c));
				if (aValues.length === 2 && aValues.every((v) => v && v.localName === "valueQuantity") &&
					FhirXml.value(oObservation, "code/coding/code") === "75367002") {
					// blood pressure: 120/80 mmHg
					sValue = aValues.map((v) => number(FhirXml.value(v, "value"))).join("/") + " " + FhirXml.value(aValues[0], "unit");
				} else {
					sValue = aComponents.map((c, i) => [conceptText(FhirXml.child(c, "code")), aValues[i] ? this._value(aValues[i]) : ""]
						.filter(Boolean).join(": ")).join("; ");
				}
			}
			if (!oValue && !aComponents.length) {
				sValue = conceptText(FhirXml.child(oObservation, "dataAbsentReason"));
			}
			const sInterpretation = children(oObservation, "interpretation").map(conceptText).filter(Boolean).join(", ");
			return sInterpretation && sInterpretation !== sValue ? sValue + " (" + sInterpretation + ")" : sValue;
		},

		_value: function (oValue) {
			switch (oValue.localName) {
				case "valueQuantity":
					return quantityText(oValue);
				case "valueCodeableConcept":
					return conceptText(oValue);
				case "valueBoolean":
					return this._text(attr(oValue) === "true" ? "yes" : "no");
				case "valueDateTime":
					return this.fmtDate(attr(oValue));
				case "valuePeriod":
					return [FhirXml.value(oValue, "start"), FhirXml.value(oValue, "end")].map((s) => this.fmtDate(s)).filter(Boolean).join(" – ");
				case "valueRange":
					return [quantityText(FhirXml.child(oValue, "low")), quantityText(FhirXml.child(oValue, "high"))].filter(Boolean).join(" – ");
				default:
					return attr(oValue);
			}
		},

		/** date of the finding (effective, performed, issued, period, appointment start) */
		fmtEntryDate: function (sReference) {
			const oResource = this._resource(sReference);
			if (!oResource || oResource.localName === "Encounter" || oResource.localName === "Appointment") {
				return "";
			}
			const oDate = dateElement(oResource);
			return this.fmtDate(attr(oDate) || FhirXml.value(oResource, "effectivePeriod/start") || FhirXml.value(oResource, "issued"));
		},

		fmtEntryNote: function (sReference) {
			const oResource = this._resource(sReference);
			return oResource ? children(oResource, "note").map((n) => FhirXml.value(n, "text")).filter(Boolean).join(" ") : "";
		},

		/** "Befund: Ergebnis", e.g. for the findings of a Gravidogramm entry */
		fmtEntryText: function (sReference) {
			return [this.fmtEntryTitle(sReference), this.fmtEntryValue(sReference)].filter(Boolean).join(": ");
		},

		/** week of pregnancy of a resource (part: fullUrl) */
		fmtGestationalAge: function (sFullUrl) {
			const oResource = this._resource(sFullUrl);
			const sWeek = weekAndDay(dateElement(oResource), "");
			const sCorrected = weekAndDay(dateElement(oResource), "Korrigiert");
			return sWeek + (sCorrected && sCorrected !== sWeek ? " (" + this._text("gestationalAgeCorrected", [sCorrected]) + ")" : "");
		},

		/** German text of a CodeableConcept below a resource (parts: fullUrl, path), e.g. Katalog B findings */
		fmtConcept: function (sFullUrl, sPath) {
			const oResource = this._resource(sFullUrl);
			return children(oResource, sPath).map((e) => conceptText(FhirXml.child(e, "itemCodeableConcept")) ||
				this.fmtEntryTitle(FhirXml.value(e, "itemReference/reference"))).filter(Boolean).join(", ");
		},

		/** input kind of a Gravidogramm finding in the create mode: "string", "quantity" or "components" (part: fullUrl) */
		fmtValueKind: function (sFullUrl) {
			const oObservation = this._resource(sFullUrl);
			const oValue = valueElement(oObservation);
			return oValue ? (oValue.localName === "valueQuantity" ? "quantity" : "string") : "components";
		},

		/** "EFN", "LANR", "IK", … for an identifier system */
		fmtIdentifierType: function (sSystem) {
			return IDENTIFIER_TYPES[sSystem] || this._text("identifier");
		},

		fmtBoolean: function (sValue) {
			return sValue ? this._text(sValue === "true" ? "yes" : "no") : "";
		},

		/** German display of the Practitioner function (qualification) */
		fmtQualification: function (sFullUrl) {
			const oPractitioner = this._resource(sFullUrl);
			return children(oPractitioner, "qualification").map((q) => conceptText(FhirXml.child(q, "code"))).filter(Boolean).join(", ");
		}
	});
});
