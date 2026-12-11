/**
 * Object Page of the MIO Laborbefund (gematik de.gematik.mio.lab 1.0.0). The view binds to the FHIR XML document
 * (model "mio", XMLModel); new documents are filled from templates/ (mio/mio-laborbefund/SPEC.md, chapter 5).
 *
 * Display: results are shown per group (Observation mio-lab-observation-laboratory-study-group, in document order);
 * the rows are the group's hasMember references, resolved by the fmtResult… formatters.
 * Create: one row per result (Observation mio-lab-observation-laboratory-study); choosing the analysis of the catalog of
 * prioritized analyses (model/terminology.json) sets codes and units and links the result to its group and specimen,
 * which are created on demand. beforeSave writes the derived parts (sorting, references, PDF).
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"medunited/mio/common/fhir/FhirXml",
	"medunited/mio/laborbefund/pdf/ReportPdf",
	"sap/ui/model/json/JSONModel"
], function (MioObjectPageController, FhirXml, ReportPdf, JSONModel) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const TEMPLATES = "medunited/mio/laborbefund/templates/";
	const PROFILE = "https://gematik.de/fhir/mio-lab/StructureDefinition/";
	const STUDY = PROFILE + "mio-lab-observation-laboratory-study";
	const GROUP = PROFILE + "mio-lab-observation-laboratory-study-group";
	const TEST_PROFILE = "https://gematik.de/fhir/ti/StructureDefinition/test-profile-laboratory-extension";
	const ALTERNATIVE = "https://gematik.de/fhir/ti/StructureDefinition/alternative-result-laboratory-extension";
	const SORTING = "https://gematik.de/fhir/ti/StructureDefinition/sorting-number-extension";
	const VERSION = "http://hl7.org/fhir/5.0/StructureDefinition/extension-Composition.version";
	const RECIPIENT = "http://hl7.eu/fhir/StructureDefinition/information-recipient";
	const UCUM = "http://unitsofmeasure.org";
	const SNOMED = "http://snomed.info/sct";
	const INTERPRETATION = "http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation";
	/** SNOMED CT "Negative" (value set laboratory-study-value) */
	const NEGATIVE = "260385009";
	/** interpretation codes shown as normal */
	const NORMAL = ["", "N", "NEG"];

	// ---- DOM helpers (the document is the model; these only walk FHIR elements) ----

	function children(oElement, sName) {
		return oElement ? Array.prototype.filter.call(oElement.children, (e) => e.localName === sName) : [];
	}

	/** @returns {Element|undefined} element at a relative path of first children, e.g. "code/coding" */
	function element(oElement, sPath) {
		return sPath.split("/").reduce((e, sName) => e && FhirXml.child(e, sName), oElement);
	}

	function set(oElement, sPath, sValue) {
		const oTarget = element(oElement, sPath);
		if (oTarget) {
			oTarget.setAttribute("value", sValue === undefined || sValue === null ? "" : String(sValue));
		}
	}

	function extension(oElement, sUrl) {
		return children(oElement, "extension").find((e) => e.getAttribute("url") === sUrl);
	}

	function remove(oElement) {
		if (oElement && oElement.parentNode) {
			oElement.parentNode.removeChild(oElement);
		}
	}

	function create(oDoc, sName, sValue) {
		const oElement = oDoc.createElementNS(NS, sName);
		if (sValue !== undefined) {
			oElement.setAttribute("value", sValue);
		}
		return oElement;
	}

	/** inserts oNew before the first child named in aBefore (FHIR element order), otherwise appends */
	function insert(oParent, oNew, aBefore) {
		const oNext = Array.prototype.find.call(oParent.children, (e) => aBefore.indexOf(e.localName) >= 0);
		oParent.insertBefore(oNew, oNext || null);
	}

	function reference(oDoc, sName, sReference) {
		const oElement = create(oDoc, sName);
		oElement.appendChild(create(oDoc, "reference", sReference));
		return oElement;
	}

	function profileOf(oResource) {
		return FhirXml.value(oResource, "meta/profile").split("|")[0];
	}

	/** @returns {Array<{fullUrl: string, resource: Element}>} entries of the Bundle with resources of the type */
	function entries(oDoc, sType, sProfile) {
		if (!oDoc || !oDoc.documentElement) {
			return [];
		}
		return children(oDoc.documentElement, "entry").map((e) => ({
			fullUrl: FhirXml.value(e, "fullUrl"),
			resource: element(e, "resource") && element(e, "resource").firstElementChild
		})).filter((o) => o.resource && o.resource.localName === sType && (!sProfile || profileOf(o.resource) === sProfile));
	}

	function number(sValue) {
		return (sValue || "").replace(".", ",");
	}

	/** ComboBox filter: every word of the input occurs in the name or in "LOINC-code unit" of the catalog entry */
	function matchesAnalysis(sTerm, oItem) {
		const sText = (oItem.getText() + " " + (oItem.getAdditionalText ? oItem.getAdditionalText() : "")).toLowerCase();
		return String(sTerm || "").toLowerCase().split(/\s+/).filter(Boolean).every((sWord) => sText.indexOf(sWord) >= 0);
	}

	function pad(s, i) {
		s = String(s || "");
		return s.length >= i ? s.substring(0, i) : s + " ".repeat(i - s.length);
	}

	return MioObjectPageController.extend("medunited.mio.laborbefund.controller.LaborbefundObjectPage", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			// catalog of prioritized analyses, specimen types, interpretations (tools/generate_terminology.py)
			const oTerminology = new JSONModel(sap.ui.require.toUrl("medunited/mio/laborbefund/model/terminology.json"));
			oTerminology.setSizeLimit(500);
			this.getView().setModel(oTerminology, "terminology");
		},

		getI18nBundleName: function () {
			return "medunited.mio.laborbefund.i18n.i18n";
		},

		getCreateTemplate: function () {
			return TEMPLATES + "laborbefund.xml";
		},

		getAdditionalData: function () {
			return {
				Practitioner: ["telecom/value/@value"],
				Organization: [
					"address/line/@value",
					"address/postalCode/@value",
					"address/city/@value",
					"telecom/value/@value"
				]
			};
		},

		/** the order number (ServiceRequest.identifier AE) is prefilled with date and time, e.g. 20261210-1432 */
		startCreate: function (mContext) {
			const sNow = FhirXml.dateTime();
			const sOrder = sNow.substring(0, 10).replace(/-/g, "") + "-" + sNow.substring(11, 16).replace(":", "");
			return MioObjectPageController.prototype.startCreate.call(this, Object.assign({ orderNumber: sOrder }, mContext));
		},

		onCreated: function () {
			return this.onAddResult();
		},

		/**
		 * Refreshes the bindings after the document changed: absolute list bindings first, so rows of removed entries
		 * get their new contexts before their property bindings are updated (XMLModel fails on paths like /entry/12/…
		 * that no longer exist).
		 */
		_refresh: function () {
			const oModel = this.getView().getModel("mio");
			oModel.getBindings().filter((b) => b.isA("sap.ui.model.ListBinding") && !b.isRelative()).forEach((b) => b.checkUpdate(true));
			oModel.refresh(true);
		},

		_text: function (sKey, aArgs) {
			return this.getView().getModel("mioI18n").getResourceBundle().getText(sKey, aArgs);
		},

		_terminology: function (sPath) {
			return this.getView().getModel("terminology").getProperty(sPath) || [];
		},

		/** @returns {object|undefined} analysis of the catalog for a LOINC code (and unit, if given) */
		_analysis: function (sCode, sUnit) {
			const aAnalyses = this._terminology("/analyses");
			return aAnalyses.find((a) => a.code === sCode && (sUnit === undefined || a.unit === sUnit)) ||
				aAnalyses.find((a) => a.code === sCode);
		},

		_context: function (oDoc) {
			return {
				patient: {
					reference: FhirXml.fullUrl(oDoc, "Patient"),
					kvid10: FhirXml.value(entries(oDoc, "Patient")[0].resource, "identifier/value")
				},
				performer: FhirXml.fullUrl(oDoc, "PractitionerRole"),
				orderNumber: FhirXml.value(entries(oDoc, "ServiceRequest")[0].resource, "identifier/value")
			};
		},

		// ---- create mode: results ----

		onAddResult: function () {
			return this.loadTemplate(TEMPLATES + "observation-entry.xml").then((sTemplate) => {
				const oDoc = this.getDocument();
				const oEntry = FhirXml.parseElement(oDoc, FhirXml.fill(sTemplate, Object.assign(this._context(oDoc), { identifier: "" })));
				FhirXml.addEntry(oDoc, oEntry);
				this._refresh();
			});
		},

		onDeleteResult: function (oEvent) {
			const oContext = oEvent.getSource().getBindingContext("mio");
			const sFullUrl = oContext.getProperty("fullUrl/@value");
			const oDoc = this.getDocument();
			FhirXml.removeEntry(oDoc, sFullUrl);
			this._unlink(oDoc, sFullUrl);
			this._removeUnused(oDoc);
			this._refresh();
		},

		/**
		 * Rows of the result table (re)created: the analysis ComboBox searches anywhere in the name and in LOINC code and
		 * unit (e.g. "HbA1c" finds "Hämoglobin A1c (HbA1c)"), not only at the start.
		 */
		onResultRowsUpdated: function (oEvent) {
			oEvent.getSource().getItems().forEach((oItem) => {
				const oComboBox = oItem.getCells()[0];
				if (oComboBox && oComboBox.isA("sap.m.ComboBox") && !oComboBox.data("mioLabFilter")) {
					oComboBox.data("mioLabFilter", true);
					oComboBox.setFilterFunction(matchesAnalysis);
				}
			});
		},

		/** Analysis chosen: codes, units, alternative LOINC, group and specimen of the catalog entry. */
		onAnalysisChange: function (oEvent) {
			const oComboBox = oEvent.getSource();
			const oModel = this.getView().getModel("mio");
			const sEntryPath = oComboBox.getBindingContext("mio").getPath();
			const oAnalysis = this._terminology("/analyses").find((a) => a.key === oComboBox.getSelectedKey());
			if (!oAnalysis) {
				return Promise.resolve();
			}
			const oDoc = this.getDocument();
			const sFullUrl = oModel.getProperty(sEntryPath + "/fullUrl/@value");
			const oObservation = oModel.getObject(sEntryPath + "/resource/Observation");
			const oGroup = this._terminology("/groups").find((g) => g.code === oAnalysis.group);
			const sLoinc = this._terminology("/loincVersion");

			const oTestProfile = element(extension(oObservation, TEST_PROFILE), "valueCodeableConcept");
			set(oTestProfile, "coding/code", oGroup.code);
			set(oTestProfile, "coding/display", oGroup.display);
			set(oTestProfile, "text", oGroup.display);
			const oStudyType = children(oObservation, "category")[1];
			set(oStudyType, "coding/version", sLoinc);
			set(oStudyType, "coding/code", oGroup.studyType.code);
			set(oStudyType, "coding/display", oGroup.studyType.display);
			set(oStudyType, "text", oGroup.studyType.display);
			set(oObservation, "code/coding/code", oAnalysis.code);
			set(oObservation, "code/coding/display", oAnalysis.display);
			set(oObservation, "code/text", oAnalysis.name);
			set(oObservation, "identifier/value", this._context(oDoc).orderNumber + "-" + oAnalysis.code);

			const sUnit = oAnalysis.qualitative ? "" : oAnalysis.unit;
			const oQuantity = element(oObservation, "valueQuantity");
			set(oQuantity, "unit", sUnit);
			set(oQuantity, "system", sUnit ? UCUM : "");
			set(oQuantity, "code", sUnit);
			if (oAnalysis.qualitative) {
				set(oQuantity, "value", "");
			} else {
				["system", "version", "code", "display"].forEach((s) => set(oObservation, "valueCodeableConcept/coding/" + s, ""));
				set(oObservation, "valueCodeableConcept/text", "");
			}
			["low", "high"].forEach((s) => {
				set(oObservation, "referenceRange/" + s + "/unit", sUnit);
				set(oObservation, "referenceRange/" + s + "/code", sUnit);
				if (oAnalysis.qualitative) {
					set(oObservation, "referenceRange/" + s + "/value", "");
				}
			});

			const oAlternative = extension(oObservation, ALTERNATIVE);
			const oAlt = oAnalysis.alternative || { code: "", display: "", unit: "" };
			set(extension(oAlternative, "code"), "valueCodeableConcept/coding/code", oAlt.code);
			set(extension(oAlternative, "code"), "valueCodeableConcept/coding/display", oAlt.display);
			const oRange = extension(oAlternative, "referenceRange");
			[extension(oAlternative, "value"), extension(oRange, "low"), extension(oRange, "high")].forEach((oExtension) => {
				set(oExtension, "valueQuantity/unit", oAlt.unit);
				set(oExtension, "valueQuantity/code", oAlt.unit);
				if (!oAnalysis.alternative) {
					set(oExtension, "valueQuantity/value", "");
				}
			});

			return Promise.all([this._group(oDoc, oGroup), this._specimen(oDoc, oAnalysis.specimenType)]).then((aResults) => {
				this._unlink(oDoc, sFullUrl);
				const oHasMember = reference(oDoc, "hasMember", sFullUrl);
				const oSorting = create(oDoc, "extension");
				oSorting.setAttribute("url", SORTING);
				oSorting.appendChild(create(oDoc, "valuePositiveInt", "1"));
				oHasMember.insertBefore(oSorting, oHasMember.firstChild);
				aResults[0].appendChild(oHasMember);
				set(oObservation, "specimen/reference", aResults[1]);
				this._removeUnused(oDoc);
				this._interpret(oObservation);
				this._refresh();
			});
		},

		/** @returns {Promise<Element>} group Observation of the catalog group, created if missing */
		_group: function (oDoc, oGroup) {
			const oExisting = entries(oDoc, "Observation", GROUP).find((o) =>
				FhirXml.value(extension(o.resource, TEST_PROFILE), "valueCodeableConcept/coding/code") === oGroup.code);
			if (oExisting) {
				return Promise.resolve(oExisting.resource);
			}
			return this.loadTemplate(TEMPLATES + "group-entry.xml").then((sTemplate) => {
				const oEntry = FhirXml.parseElement(oDoc, FhirXml.fill(sTemplate, Object.assign(this._context(oDoc), { group: oGroup })));
				FhirXml.addEntry(oDoc, oEntry);
				return element(oEntry, "resource/Observation");
			});
		},

		/** @returns {Promise<string>} fullUrl of the specimen of the type, created if missing */
		_specimen: function (oDoc, sSpecimenType) {
			const oExisting = entries(oDoc, "Specimen").find((o) => FhirXml.value(o.resource, "type/coding/code") === sSpecimenType);
			if (oExisting) {
				return Promise.resolve(oExisting.fullUrl);
			}
			const oType = this._terminology("/specimenTypes").find((s) => s.code === sSpecimenType);
			return this.loadTemplate(TEMPLATES + "specimen-entry.xml").then((sTemplate) => {
				const sNow = FhirXml.dateTime().substring(0, 16) + ":00" + FhirXml.dateTime().substring(19);
				const oEntry = FhirXml.parseElement(oDoc, FhirXml.fill(sTemplate, Object.assign(this._context(oDoc), {
					specimenType: oType, collected: sNow, identifier: ""
				})));
				FhirXml.addEntry(oDoc, oEntry);
				return FhirXml.value(oEntry, "fullUrl");
			});
		},

		/** removes every hasMember that references the result */
		_unlink: function (oDoc, sFullUrl) {
			entries(oDoc, "Observation", GROUP).forEach((o) => {
				children(o.resource, "hasMember").filter((e) => FhirXml.value(e, "reference") === sFullUrl).forEach(remove);
			});
		},

		/** removes groups without members and specimens no result references */
		_removeUnused: function (oDoc) {
			entries(oDoc, "Observation", GROUP).filter((o) => !children(o.resource, "hasMember").length)
				.forEach((o) => FhirXml.removeEntry(oDoc, o.fullUrl));
			const aUsed = entries(oDoc, "Observation", STUDY).map((o) => FhirXml.value(o.resource, "specimen/reference"));
			entries(oDoc, "Specimen").filter((o) => aUsed.indexOf(o.fullUrl) < 0)
				.forEach((o) => FhirXml.removeEntry(oDoc, o.fullUrl));
		},

		/** value or reference range edited: decimal point, interpretation H/L/N from the reference range */
		onValueChange: function (oEvent) {
			const oInput = oEvent.getSource();
			const sValue = (oInput.getValue() || "").trim().replace(",", ".");
			oInput.setValue(sValue);
			const oBinding = oInput.getBinding("value");
			oBinding.getModel().setProperty(oBinding.getPath(), sValue, oBinding.getContext());
			const oObservation = this._observationOf(oInput);
			this._interpret(oObservation);
			this._refresh();
		},

		/** valueQuantity of the alternative result (sPart: value, low or high) */
		_alternativeQuantity: function (oObservation, sPart) {
			const oAlternative = oObservation && extension(oObservation, ALTERNATIVE);
			const oExtension = sPart === "value" ? extension(oAlternative, "value") : extension(extension(oAlternative, "referenceRange"), sPart);
			return element(oExtension, "valueQuantity");
		},

		/**
		 * Alternative result edited (inputs bound one-way by formatter: the alternative-result extension is optional, an
		 * indexed binding path would fail for results without it).
		 */
		onAlternativeChange: function (oEvent) {
			const oInput = oEvent.getSource();
			const sValue = (oInput.getValue() || "").trim().replace(",", ".");
			oInput.setValue(sValue);
			set(this._alternativeQuantity(this._observationOf(oInput), oInput.data("alternative")), "value", sValue);
			this._refresh();
		},

		fmtAlternativeValue: function (sFullUrl) {
			return FhirXml.value(this._alternativeQuantity(FhirXml.resolve(this.getDocument(), sFullUrl), "value"), "value");
		},

		fmtAlternativeLow: function (sFullUrl) {
			return FhirXml.value(this._alternativeQuantity(FhirXml.resolve(this.getDocument(), sFullUrl), "low"), "value");
		},

		fmtAlternativeHigh: function (sFullUrl) {
			return FhirXml.value(this._alternativeQuantity(FhirXml.resolve(this.getDocument(), sFullUrl), "high"), "value");
		},

		_observationOf: function (oControl) {
			const oContext = oControl.getBindingContext("mio");
			const oElement = oContext.getObject();
			return oElement.localName === "Observation" ? oElement : element(oElement, "resource/Observation");
		},

		/** sets the interpretation from value and reference range (quantitative results with a range only) */
		_interpret: function (oObservation) {
			const fValue = parseFloat(FhirXml.value(oObservation, "valueQuantity/value"));
			const fLow = parseFloat(FhirXml.value(oObservation, "referenceRange/low/value"));
			const fHigh = parseFloat(FhirXml.value(oObservation, "referenceRange/high/value"));
			if (isNaN(fValue) || (isNaN(fLow) && isNaN(fHigh))) {
				return;
			}
			const sCode = !isNaN(fLow) && fValue < fLow ? "L" : !isNaN(fHigh) && fValue > fHigh ? "H" : "N";
			this._setInterpretation(oObservation, sCode);
		},

		_setInterpretation: function (oObservation, sCode) {
			const oEntry = this._terminology("/interpretations").find((i) => i.code === sCode) || { code: "", display: "", text: "" };
			const oInterpretation = element(oObservation, "interpretation");
			set(oInterpretation, "coding/system", oEntry.code ? INTERPRETATION : "");
			set(oInterpretation, "coding/version", oEntry.code ? "4.0.0" : "");
			set(oInterpretation, "coding/code", oEntry.code);
			set(oInterpretation, "coding/display", oEntry.display);
			set(oInterpretation, "text", oEntry.text);
		},

		onInterpretationChange: function (oEvent) {
			const oSelect = oEvent.getSource();
			this._setInterpretation(this._observationOf(oSelect), oSelect.getSelectedKey());
			this._refresh();
		},

		/** qualitative result (value set laboratory-study-value, SNOMED CT) */
		onQualitativeChange: function (oEvent) {
			const oSelect = oEvent.getSource();
			const oObservation = this._observationOf(oSelect);
			const oValue = this._terminology("/qualitativeValues").find((v) => v.code === oSelect.getSelectedKey()) || {};
			const oConcept = element(oObservation, "valueCodeableConcept");
			set(oConcept, "coding/system", oValue.code ? SNOMED : "");
			set(oConcept, "coding/version", oValue.code ? this._terminology("/snomedVersion") : "");
			set(oConcept, "coding/code", oValue.code);
			set(oConcept, "coding/display", oValue.display);
			set(oConcept, "text", oValue.text);
			// negative is the normal finding of the qualitative analyses of the catalog (urine test strip), anything else abnormal
			this._setInterpretation(oObservation, !oValue.code ? "" : oValue.code === NEGATIVE ? "N" : "A");
			this._refresh();
		},

		// ---- save ----

		beforeSave: function (oDoc) {
			const aResults = entries(oDoc, "Observation", STUDY);
			if (!aResults.length || aResults.some((o) => !FhirXml.value(o.resource, "code/coding/code"))) {
				throw new Error(this._text("errNoResult"));
			}
			const sNow = FhirXml.dateTime();
			const oPatient = entries(oDoc, "Patient")[0].resource;
			const sKvnr = FhirXml.value(oPatient, "identifier/value");
			const sOrder = FhirXml.value(entries(oDoc, "ServiceRequest")[0].resource, "identifier/value");
			const aCodes = [];

			aResults.forEach((o) => {
				const oObservation = o.resource;
				const sName = FhirXml.value(oObservation, "code/text");
				const sCode = FhirXml.value(oObservation, "code/coding/code");
				if (aCodes.indexOf(sCode) >= 0) {
					throw new Error(this._text("errDuplicateAnalysis", [sName]));
				}
				aCodes.push(sCode);
				set(oObservation, "identifier/value", sOrder + "-" + sCode);
				set(oObservation, "issued", sNow);
				// quantities without value are removed with their unit; a range needs low or high (rng-2)
				["valueQuantity", "referenceRange/low", "referenceRange/high"].forEach((sPath) => {
					const oQuantity = element(oObservation, sPath);
					if (oQuantity && !FhirXml.value(oQuantity, "value")) {
						remove(oQuantity);
					}
				});
				const fLow = parseFloat(FhirXml.value(oObservation, "referenceRange/low/value"));
				const fHigh = parseFloat(FhirXml.value(oObservation, "referenceRange/high/value"));
				if (fLow > fHigh) {
					throw new Error(this._text("errRangeOrder", [sName]));
				}
				const oRange = element(oObservation, "referenceRange");
				if (oRange && !element(oRange, "low") && !element(oRange, "high")) {
					remove(oRange);
				}
				const oAlternative = extension(oObservation, ALTERNATIVE);
				const oAltRange = extension(oAlternative, "referenceRange");
				const aAlt = [extension(oAlternative, "value"), extension(oAltRange, "low"), extension(oAltRange, "high")]
					.map((e) => FhirXml.value(e, "valueQuantity/value"));
				if (aAlt.every((s) => !s)) {
					remove(oAlternative);
				} else if (aAlt.some((s) => !s) || !FhirXml.value(extension(oAlternative, "code"), "valueCodeableConcept/coding/code")) {
					throw new Error(this._text("errAlternativeRange", [sName]));
				}
				// clinical reference time = collection time of the specimen (IG-LAB79489ELH)
				const oSpecimen = FhirXml.resolve(oDoc, FhirXml.value(oObservation, "specimen/reference"));
				set(oObservation, "effectiveDateTime", FhirXml.value(oSpecimen, "collection/collectedDateTime"));
			});

			this._sortAndReference(oDoc);

			// subject identifiers follow the edited KVNR, names get their text
			Array.prototype.forEach.call(oDoc.getElementsByTagNameNS(NS, "subject"), (oSubject) => set(oSubject, "identifier/value", sKvnr));
			[oPatient, entries(oDoc, "Practitioner")[0].resource].forEach((oPerson) => {
				set(oPerson, "name/text", ["prefix", "given", "family"].map((s) => FhirXml.value(oPerson, "name/" + s)).filter(Boolean).join(" "));
			});
			const oRequest = entries(oDoc, "ServiceRequest")[0].resource;
			const oReason = element(oRequest, "reasonCode");
			if (oReason && !FhirXml.value(oReason, "text")) {
				remove(oReason);
			}

			// times of the release
			set(oDoc.documentElement, "timestamp", sNow);
			const oComposition = entries(oDoc, "Composition")[0].resource;
			set(oComposition, "date", sNow);
			set(oComposition, "attester/time", sNow);
			const oProvenance = entries(oDoc, "Provenance")[0].resource;
			set(oProvenance, "occurredDateTime", sNow);
			set(oProvenance, "recorded", sNow);
			const oReport = entries(oDoc, "DiagnosticReport")[0].resource;
			set(oReport, "issued", sNow);
			set(oReport, "presentedForm/creation", sNow);

			const sTitle = "Laborbefund " + FhirXml.value(oPatient, "name/given") + " " + FhirXml.value(oPatient, "name/family") +
				" " + this.fmtDate(sNow);
			const oDiv = element(oComposition, "section/text").getElementsByTagNameNS("http://www.w3.org/1999/xhtml", "div")[0];
			oDiv.textContent = "Laborgesamtbefund " + FhirXml.value(oPatient, "name/given") + " " + FhirXml.value(oPatient, "name/family") +
				" vom " + this.fmtDate(sNow);
			set(oReport, "presentedForm/title", sTitle);
			set(oReport, "presentedForm/data", ReportPdf.base64(sTitle, this._pdfLines(oDoc)));
		},

		/**
		 * Sorting numbers in the order of the catalog (groups, then analyses), DiagnosticReport.result/specimen,
		 * specimen numbers and Provenance.target.
		 */
		_sortAndReference: function (oDoc) {
			const aGroups = this._terminology("/groups");
			const fnGroupSort = (o) => {
				const oGroup = aGroups.find((g) => g.code === FhirXml.value(extension(o.resource, TEST_PROFILE), "valueCodeableConcept/coding/code"));
				return oGroup ? oGroup.sort : Number.MAX_SAFE_INTEGER;
			};
			const fnSort = (sReference) => {
				const oObservation = FhirXml.resolve(oDoc, sReference);
				const oAnalysis = oObservation && this._analysis(FhirXml.value(oObservation, "code/coding/code"),
					FhirXml.value(oObservation, "valueQuantity/code"));
				return oAnalysis ? oAnalysis.sort : Number.MAX_SAFE_INTEGER;
			};
			const oReport = entries(oDoc, "DiagnosticReport")[0].resource;
			children(oReport, "result").concat(children(oReport, "specimen")).forEach(remove);
			const aSpecimens = [];
			entries(oDoc, "Observation", GROUP).sort((a, b) => fnGroupSort(a) - fnGroupSort(b)).forEach((o, i) => {
				const aMembers = children(o.resource, "hasMember").sort((a, b) =>
					fnSort(FhirXml.value(a, "reference")) - fnSort(FhirXml.value(b, "reference")));
				aMembers.forEach((oMember, j) => {
					o.resource.appendChild(oMember);
					set(extension(oMember, SORTING), "valuePositiveInt", j + 1);
					const sSpecimen = FhirXml.value(FhirXml.resolve(oDoc, FhirXml.value(oMember, "reference")), "specimen/reference");
					if (sSpecimen && aSpecimens.indexOf(sSpecimen) < 0) {
						aSpecimens.push(sSpecimen);
					}
				});
				const oResult = reference(oDoc, "result", o.fullUrl);
				const oSorting = create(oDoc, "extension");
				oSorting.setAttribute("url", SORTING);
				oSorting.appendChild(create(oDoc, "valuePositiveInt", String(i + 1)));
				oResult.insertBefore(oSorting, oResult.firstChild);
				insert(oReport, oResult, ["imagingStudy", "media", "conclusion", "conclusionCode", "presentedForm"]);
			});
			const sOrder = FhirXml.value(entries(oDoc, "ServiceRequest")[0].resource, "identifier/value");
			aSpecimens.forEach((sSpecimen, i) => {
				insert(oReport, reference(oDoc, "specimen", sSpecimen), ["result", "imagingStudy", "media", "conclusion", "conclusionCode", "presentedForm"]);
				set(FhirXml.resolve(oDoc, sSpecimen), "identifier/value", sOrder + "-" + (i + 1));
			});
			const oProvenance = entries(oDoc, "Provenance")[0].resource;
			children(oProvenance, "target").forEach(remove);
			entries(oDoc, "Observation", STUDY).forEach((o) => {
				insert(oProvenance, reference(oDoc, "target", o.fullUrl), ["occurredPeriod", "occurredDateTime", "recorded"]);
			});
		},

		/** lines of the PDF (same layout as tools/build_examples.py) */
		_pdfLines: function (oDoc) {
			const oReport = entries(oDoc, "DiagnosticReport")[0].resource;
			const oPatient = entries(oDoc, "Patient")[0].resource;
			const oRequest = entries(oDoc, "ServiceRequest")[0].resource;
			const fnLine = (sText, bBold, iSize) => ({ text: sText, bold: !!bBold, size: iSize || 9 });
			const aLines = [fnLine("Laborbefund", true, 14), fnLine("")];
			aLines.push(fnLine("Patient:       " + this._name(oPatient) + ", geb. " + this.fmtDate(FhirXml.value(oPatient, "birthDate")) +
				", KVNR " + FhirXml.value(oPatient, "identifier/value")));
			aLines.push(fnLine("Labor:         " + this._referenceText(oDoc, FhirXml.value(oReport, "performer/reference"))));
			aLines.push(fnLine("Einsender:     " + this._referenceText(oDoc, FhirXml.value(oRequest, "requester/reference"))));
			aLines.push(fnLine("Auftrag:       " + FhirXml.value(oRequest, "identifier/value")));
			aLines.push(fnLine("Befunddatum:   " + this.fmtDateTime(FhirXml.value(oReport, "issued")) + " (Status " +
				FhirXml.value(oReport, "status") + ")"));
			children(oReport, "result").forEach((oResult) => {
				const oGroup = FhirXml.resolve(oDoc, FhirXml.value(oResult, "reference"));
				if (!oGroup) {
					return;
				}
				aLines.push(fnLine(""));
				aLines.push(fnLine(this._groupTitle(oGroup), true));
				aLines.push(fnLine(pad("Analyse", 34) + " " + pad("Ergebnis", 12) + " " + pad("Einheit", 14) + " " + pad("Referenzbereich", 16), true));
				children(oGroup, "hasMember").forEach((oMember) => {
					const sReference = FhirXml.value(oMember, "reference");
					const sFlag = this._interpretationCode(sReference);
					aLines.push(fnLine(pad(this.fmtResultName(sReference), 34) + " " + pad(this.fmtResultValue(sReference, oDoc), 12) + " " +
						pad(this.fmtResultUnit(sReference, oDoc), 14) + " " + pad(this.fmtResultRange(sReference, oDoc), 16) + " " +
						(NORMAL.indexOf(sFlag) >= 0 ? "" : sFlag)));
				});
			});
			aLines.push(fnLine(""));
			aLines.push(fnLine("Untersuchungsmaterial", true));
			children(oReport, "specimen").forEach((oSpecimenReference) => {
				const oSpecimen = FhirXml.resolve(oDoc, FhirXml.value(oSpecimenReference, "reference"));
				if (oSpecimen) {
					aLines.push(fnLine((FhirXml.value(oSpecimen, "type/text") || FhirXml.value(oSpecimen, "type/coding/display")) +
						", entnommen " + this.fmtDateTime(FhirXml.value(oSpecimen, "collection/collectedDateTime")) +
						", Eingang " + this.fmtDateTime(FhirXml.value(oSpecimen, "receivedTime"))));
				}
			});
			const sConclusion = FhirXml.value(oReport, "conclusion");
			if (sConclusion) {
				aLines.push(fnLine(""));
				aLines.push(fnLine("Befundbericht", true));
				sConclusion.split("\n").forEach((sParagraph) => {
					let s = sParagraph;
					while (s) {
						let iCut = s.length <= 90 ? s.length : s.lastIndexOf(" ", 90);
						iCut = iCut > 0 ? iCut : 90;
						aLines.push(fnLine(s.substring(0, iCut).trim()));
						s = s.substring(iCut).trim();
					}
				});
			}
			return aLines;
		},

		// ---- display ----

		/** Opens the PDF of DiagnosticReport.presentedForm in a new window. */
		onOpenPdf: function () {
			const oReport = entries(this.getDocument(), "DiagnosticReport")[0];
			const sData = oReport ? FhirXml.value(oReport.resource, "presentedForm/data") : "";
			if (!sData) {
				return undefined;
			}
			const sBinary = window.atob(sData);
			const aBytes = new Uint8Array(sBinary.length);
			for (let i = 0; i < sBinary.length; i++) {
				aBytes[i] = sBinary.charCodeAt(i);
			}
			const sUrl = URL.createObjectURL(new Blob([aBytes], { type: FhirXml.value(oReport.resource, "presentedForm/contentType") || "application/pdf" }));
			return window.open(sUrl, "_blank");
		},

		_name: function (oPerson) {
			if (!oPerson) {
				return "";
			}
			return FhirXml.value(oPerson, "name/text") || ["prefix", "given", "family"].map((s) => FhirXml.value(oPerson, "name/" + s))
				.filter(Boolean).join(" ") || FhirXml.value(oPerson, "name");
		},

		_referenceText: function (oDoc, sReference) {
			const oResource = FhirXml.resolve(oDoc, sReference);
			if (oResource && oResource.localName === "PractitionerRole") {
				return [FhirXml.value(oResource, "practitioner/reference"), FhirXml.value(oResource, "organization/reference")]
					.map((s) => this._name(FhirXml.resolve(oDoc, s))).filter(Boolean).join(", ");
			}
			return this._name(oResource);
		},

		_groupTitle: function (oGroup) {
			const oTestProfile = element(extension(oGroup, TEST_PROFILE), "valueCodeableConcept");
			const oStudyType = children(oGroup, "category").find((c) => FhirXml.value(c, "coding/system") === "http://loinc.org");
			return FhirXml.value(oTestProfile, "text") || FhirXml.value(oTestProfile, "coding/display") ||
				FhirXml.value(oStudyType, "text") || FhirXml.value(oStudyType, "coding/display") || this._text("groupDefault");
		},

		/** title of a result group (part: fullUrl of the group entry) */
		fmtGroupTitle: function (sFullUrl) {
			const oGroup = FhirXml.resolve(this.getDocument(), sFullUrl);
			return oGroup ? this._groupTitle(oGroup) : "";
		},

		fmtDateTime: function (sValue) {
			const m = /T(\d{2}):(\d{2})/.exec(sValue || "");
			return this.fmtDate(sValue) + (m ? " " + m[1] + ":" + m[2] : "");
		},

		fmtStatus: function (sStatus) {
			return sStatus ? this._text("status_" + sStatus) : "";
		},

		fmtStatusState: function (sStatus) {
			return sStatus === "final" ? "Success" : sStatus === "preliminary" || sStatus === "partial" ? "Warning" :
				sStatus === "corrected" || sStatus === "amended" || sStatus === "appended" ? "Information" : sStatus ? "Error" : "None";
		},

		_studies: function () {
			return entries(this.getDocument(), "Observation").filter((o) => profileOf(o.resource) !== GROUP && !!element(o.resource, "code"));
		},

		/** number of results (part: any value of the document, so it runs again after refresh) */
		fmtResultCount: function () {
			return String(this._studies().filter((o) => profileOf(o.resource) === STUDY || !profileOf(o.resource)).length);
		},

		fmtAbnormalCount: function () {
			return String(this._studies().filter((o) => NORMAL.indexOf(FhirXml.value(o.resource, "interpretation/coding/code")) < 0).length);
		},

		fmtAbnormalState: function () {
			return this.fmtAbnormalCount() === "0" ? "Success" : "Warning";
		},

		fmtVersion: function () {
			const oComposition = entries(this.getDocument(), "Composition")[0];
			return oComposition ? FhirXml.value(extension(oComposition.resource, VERSION), "valueString") : "";
		},

		fmtRecipient: function () {
			const oComposition = entries(this.getDocument(), "Composition")[0];
			return oComposition ? this.fmtReference(FhirXml.value(extension(oComposition.resource, RECIPIENT), "valueReference/reference")) : "";
		},

		// ---- formatters of a result (part: reference from a hasMember of a group) ----

		_result: function (sReference, oDoc) {
			return FhirXml.resolve(oDoc || this.getDocument(), sReference);
		},

		fmtResultName: function (sReference) {
			const o = this._result(sReference);
			return o ? FhirXml.value(o, "code/text") || FhirXml.value(o, "code/coding/display") : "";
		},

		/** LOINC code (secondary text of the analysis) */
		fmtResultCode: function (sReference) {
			const o = this._result(sReference);
			const sCode = o ? FhirXml.value(o, "code/coding/code") : "";
			return sCode ? "LOINC " + sCode : "";
		},

		/** long common name of the LOINC code (tooltip of the analysis) */
		fmtResultDisplay: function (sReference) {
			const o = this._result(sReference);
			return o ? FhirXml.value(o, "code/coding/display") : "";
		},

		fmtResultValue: function (sReference, oDoc) {
			const o = this._result(sReference, oDoc);
			if (!o) {
				return "";
			}
			if (element(o, "valueQuantity")) {
				return [FhirXml.value(o, "valueQuantity/comparator"), number(FhirXml.value(o, "valueQuantity/value"))].filter(Boolean).join(" ");
			}
			if (element(o, "valueCodeableConcept")) {
				return FhirXml.value(o, "valueCodeableConcept/text") || FhirXml.value(o, "valueCodeableConcept/coding/display");
			}
			if (element(o, "valueRange")) {
				return number(FhirXml.value(o, "valueRange/low/value")) + " – " + number(FhirXml.value(o, "valueRange/high/value"));
			}
			if (element(o, "valueRatio")) {
				return number(FhirXml.value(o, "valueRatio/numerator/value")) + " : " + number(FhirXml.value(o, "valueRatio/denominator/value"));
			}
			return FhirXml.value(o, "valueString") || FhirXml.value(o, "dataAbsentReason/text") || FhirXml.value(o, "dataAbsentReason/coding/display");
		},

		fmtResultUnit: function (sReference, oDoc) {
			const o = this._result(sReference, oDoc);
			if (!o) {
				return "";
			}
			const oQuantity = element(o, "valueQuantity") || element(o, "valueRange/low") || element(o, "valueRatio/numerator");
			return oQuantity ? FhirXml.value(oQuantity, "unit") || FhirXml.value(oQuantity, "code") : "";
		},

		fmtResultRange: function (sReference, oDoc) {
			const o = this._result(sReference, oDoc);
			const oRange = o && element(o, "referenceRange");
			if (!oRange) {
				return "";
			}
			const sLow = number(FhirXml.value(oRange, "low/value"));
			const sHigh = number(FhirXml.value(oRange, "high/value"));
			return FhirXml.value(oRange, "text") || (sLow && sHigh ? sLow + " – " + sHigh : sLow ? "≥ " + sLow : sHigh ? "≤ " + sHigh : "");
		},

		/** who the reference range applies to (e.g. male-typical) */
		fmtResultRangeAppliesTo: function (sReference) {
			const o = this._result(sReference);
			return o ? FhirXml.value(o, "referenceRange/appliesTo/text") || FhirXml.value(o, "referenceRange/appliesTo/coding/display") : "";
		},

		_interpretationCode: function (sReference, oDoc) {
			const o = this._result(sReference, oDoc);
			return o ? FhirXml.value(o, "interpretation/coding/code") : "";
		},

		fmtResultInterpretation: function (sReference) {
			const o = this._result(sReference);
			if (!o) {
				return "";
			}
			const sCode = FhirXml.value(o, "interpretation/coding/code");
			const oEntry = this._terminology("/interpretations").find((i) => i.code === sCode);
			return FhirXml.value(o, "interpretation/text") || (oEntry ? oEntry.text : FhirXml.value(o, "interpretation/coding/display"));
		},

		fmtResultState: function (sReference) {
			const sCode = this._interpretationCode(sReference);
			const oEntry = this._terminology("/interpretations").find((i) => i.code === sCode);
			return oEntry ? oEntry.state : NORMAL.indexOf(sCode) >= 0 ? "None" : "Warning";
		},

		/** result in the alternative unit (LOINC pair of the catalog), e.g. "115 mg/dL (70 – 100)" */
		fmtResultAlternative: function (sReference) {
			const o = this._result(sReference);
			const oAlternative = o && extension(o, ALTERNATIVE);
			if (!oAlternative) {
				return "";
			}
			const oValue = element(extension(oAlternative, "value"), "valueQuantity");
			const oRange = extension(oAlternative, "referenceRange");
			const sLow = number(FhirXml.value(extension(oRange, "low"), "valueQuantity/value"));
			const sHigh = number(FhirXml.value(extension(oRange, "high"), "valueQuantity/value"));
			return [FhirXml.value(oValue, "comparator"), number(FhirXml.value(oValue, "value")), FhirXml.value(oValue, "unit") || FhirXml.value(oValue, "code")]
				.filter(Boolean).join(" ") + (sLow || sHigh ? " (" + [sLow, sHigh].filter(Boolean).join(" – ") + ")" : "");
		},

		fmtResultNote: function (sReference) {
			const o = this._result(sReference);
			return o ? [FhirXml.value(o, "note/text"), FhirXml.value(o, "method/text") || FhirXml.value(o, "method/coding/display")]
				.filter(Boolean).join(" · ") : "";
		},

		fmtResultHasAlternative: function (sReference) {
			return !!this.fmtResultAlternative(sReference);
		},

		fmtResultHasNote: function (sReference) {
			return !!this.fmtResultNote(sReference);
		},

		/** status of a single result when it differs from final (e.g. "Vorläufig") */
		fmtResultStatus: function (sReference) {
			const o = this._result(sReference);
			const sStatus = o ? FhirXml.value(o, "status") : "";
			return sStatus && sStatus !== "final" ? this.fmtStatus(sStatus) : "";
		},

		// ---- create mode formatters (part: LOINC code of the row) ----

		fmtAnalysisKey: function (sCode, sUnit) {
			const oAnalysis = sCode ? this._analysis(sCode, sUnit || "") : undefined;
			return oAnalysis ? oAnalysis.key : "";
		},

		fmtQuantitative: function (sCode) {
			const oAnalysis = sCode ? this._analysis(sCode) : undefined;
			return !oAnalysis || !oAnalysis.qualitative;
		},

		fmtQualitative: function (sCode) {
			const oAnalysis = sCode ? this._analysis(sCode) : undefined;
			return !!oAnalysis && oAnalysis.qualitative;
		},

		fmtHasAlternative: function (sCode) {
			const oAnalysis = sCode ? this._analysis(sCode) : undefined;
			return !!oAnalysis && !!oAnalysis.alternative;
		},

		fmtAlternativeUnit: function (sCode) {
			const oAnalysis = sCode ? this._analysis(sCode) : undefined;
			return oAnalysis && oAnalysis.alternative ? oAnalysis.alternative.unit : "";
		},

		// ---- section visibility (display mode: hidden without content, 5.3) ----

		_count: function (sType) {
			return entries(this.getDocument(), sType).length;
		},

		fmtHasConclusion: function (bEditMode, sError) {
			const oReport = entries(this.getDocument(), "DiagnosticReport")[0];
			return !sError && (bEditMode || (!!oReport && !!FhirXml.value(oReport.resource, "conclusion")));
		},

		fmtHasSpecimen: function (bEditMode, sError) {
			return !sError && (bEditMode || this._count("Specimen") > 0);
		},

		fmtHasOrder: function (bEditMode, sError) {
			return !sError && this._count("ServiceRequest") > 0;
		},

		fmtHasCondition: function () {
			return this._count("Condition") > 0;
		},

		fmtHasPdf: function (bEditMode, sError) {
			const oReport = entries(this.getDocument(), "DiagnosticReport")[0];
			return !sError && !bEditMode && !!oReport && !!FhirXml.value(oReport.resource, "presentedForm/data");
		}
	});
});
