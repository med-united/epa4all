/**
 * Object Page of the KBV MIO Kinderuntersuchungsheft (U-Heft 1.0.0 and 1.0.1): U-examinations and screenings
 * (KBV_PR_MIO_CMR_Bundle), Teilnahmekarte (KBV_PR_MIO_PC_Bundle) and Elternnotiz (KBV_PR_MIO_PN_Bundle).
 * The view binds to the FHIR XML document (model "mio", XMLModel); the sections of the Composition are shown as
 * they are, their entries are resolved by formatters. New U-examinations (U4 ... U9) are filled from templates/
 * (mio/mio-childsrecord/SPEC.md, chapter 5).
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"medunited/mio/common/fhir/FhirXml",
	"sap/ui/model/json/JSONModel"
], function (MioObjectPageController, FhirXml, JSONModel) {
	"use strict";

	const NS = "http://hl7.org/fhir";
	const XHTML = "http://www.w3.org/1999/xhtml";
	const TEMPLATES = "medunited/mio/childsrecord/templates/";
	const GERMAN = "https://fhir.kbv.de/StructureDefinition/KBV_EX_Base_Terminology_German";
	/** SNOMED codes of the result entries of templates/cmr-examination.xml */
	const CODE = {
		noAbnormality: "281900007",
		bodyMeasures: "248326004",
		bodyHeight: "248334005",
		bodyWeight: "27113001",
		headCircumference: "363812007",
		bmi: "60621009",
		comments: "703852005",
		immunizationStatus: "171258008",
		appointment: "390840006:42752001=243788004"
	};
	const DATE_ELEMENTS = ["effectiveDateTime", "performedDateTime", "occurrenceDateTime", "issued", "start", "recordedDate"];

	function children(oElement, sName) {
		return oElement ? Array.prototype.filter.call(oElement.children, (c) => c.localName === sName) : [];
	}

	function resourceOf(oEntry) {
		const oResource = FhirXml.child(oEntry, "resource");
		return oResource && oResource.firstElementChild;
	}

	function entries(oDoc) {
		return oDoc && oDoc.documentElement ? children(oDoc.documentElement, "entry") : [];
	}

	/** German display of a Coding (KBV_EX_Base_Terminology_German), otherwise display or code */
	function codingText(oCoding) {
		if (!oCoding) {
			return "";
		}
		const oDisplay = FhirXml.child(oCoding, "display");
		const oGerman = oDisplay && children(oDisplay, "extension").find((e) => e.getAttribute("url") === GERMAN);
		return (oGerman && FhirXml.value(oGerman, "extension/valueString")) || (oDisplay && oDisplay.getAttribute("value")) ||
			FhirXml.value(oCoding, "code");
	}

	/** text of a CodeableConcept: German display of the first coding that has one, otherwise text */
	function conceptText(oConcept) {
		if (!oConcept) {
			return "";
		}
		const aCodings = children(oConcept, "coding");
		const oGerman = aCodings.find((c) => {
			const oDisplay = FhirXml.child(c, "display");
			return oDisplay && children(oDisplay, "extension").some((e) => e.getAttribute("url") === GERMAN);
		});
		return codingText(oGerman || aCodings[0]) || FhirXml.value(oConcept, "text");
	}

	return MioObjectPageController.extend("medunited.mio.childsrecord.controller.ChildsRecordObjectPage", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			// examinations (U4 ... U9) and qualifications of kbv.mio.u-heft 1.0.1 (tools/generate_terminology.py)
			const oTerminology = new JSONModel(sap.ui.require.toUrl("medunited/mio/childsrecord/model/terminology.json"));
			oTerminology.setSizeLimit(500);
			this.getView().setModel(oTerminology, "terminology");
		},

		/**
		 * The formatters resolve references in the whole document; after a new document with the same fullUrls (e.g.
		 * the saved one) their bound values do not change, so the bindings are updated forcibly.
		 */
		setDocument: function () {
			const vResult = MioObjectPageController.prototype.setDocument.apply(this, arguments);
			this.getView().getModel("mio").refresh(true);
			return vResult;
		},

		getI18nBundleName: function () {
			return "medunited.mio.childsrecord.i18n.i18n";
		},

		getCreateTemplate: function () {
			return TEMPLATES + "cmr-examination.xml";
		},

		getAdditionalData: function () {
			return {
				Practitioner: [
					"qualification/code/coding/system/@value",
					"qualification/code/coding/version/@value",
					"qualification/code/coding/code/@value",
					"qualification/code/coding/display/@value",
					"qualification/code/coding/display/extension/extension/valueString/@value",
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

		// ---- create mode ----

		/** Examination chosen: inserts its Composition (templates/composition-<U>.xml) and sets the dependent values. */
		onExaminationChange: function (oEvent) {
			return this.setExamination(oEvent.getSource().getSelectedKey());
		},

		/** @param {string} sTitle U4 ... U9 (terminology.json/examinations) */
		setExamination: function (sTitle) {
			const oExamination = this._examination(sTitle);
			if (!oExamination) {
				return Promise.resolve();
			}
			return this.loadTemplate(TEMPLATES + "composition-" + sTitle + ".xml").then((sTemplate) => {
				const oDoc = this.getDocument();
				const oModel = this.getView().getModel("mio");
				const mFullUrls = {
					patient: FhirXml.fullUrl(oDoc, "Patient"),
					encounter: FhirXml.fullUrl(oDoc, "Encounter"),
					practitioner: FhirXml.fullUrl(oDoc, "Practitioner"),
					organization: FhirXml.fullUrl(oDoc, "Organization")
				};
				Object.keys(CODE).forEach((sKey) => {
					mFullUrls[sKey] = mFullUrls[sKey] || this._fullUrlByCode(oDoc, CODE[sKey]);
				});
				const oOld = entries(oDoc).find((e) => resourceOf(e).localName === "Composition");
				if (oOld) {
					oDoc.documentElement.removeChild(oOld);
				}
				const oEntry = FhirXml.parseElement(oDoc, FhirXml.fill(sTemplate, mFullUrls));
				oDoc.documentElement.insertBefore(oEntry, entries(oDoc)[0]);

				const sEncounter = FhirXml.resourcePath(oDoc, "Encounter") + "/type/coding";
				oModel.setProperty(sEncounter + "/code/@value", oExamination.code);
				oModel.setProperty(sEncounter + "/display/@value", oExamination.display);
				oModel.setProperty(sEncounter + "/display/extension/extension/valueString/@value", oExamination.german);
				const oReport = this._resourceByCode(oDoc, CODE.bodyMeasures);
				FhirXml.child(FhirXml.child(oReport, "meta"), "profile").setAttribute("value", oExamination.bodyMeasuresProfile);
				const oWeight = this._resourceByCode(oDoc, CODE.bodyWeight);
				FhirXml.child(FhirXml.child(oWeight, "meta"), "profile").setAttribute("value", oExamination.bodyWeightProfile);
				children(FhirXml.child(oWeight, "code"), "coding").forEach((oCoding) => {
					FhirXml.child(FhirXml.child(FhirXml.child(FhirXml.child(oCoding, "display"), "extension"), "extension"), "valueString")
						.setAttribute("value", oExamination.bodyWeightGerman);
				});
				const oQuantity = FhirXml.child(oWeight, "valueQuantity");
				const sOldUnit = FhirXml.value(oQuantity, "unit");
				FhirXml.child(oQuantity, "unit").setAttribute("value", oExamination.bodyWeightUnit);
				FhirXml.child(oQuantity, "code").setAttribute("value", oExamination.bodyWeightUnit);
				this._convertWeight(FhirXml.child(oQuantity, "value"), sOldUnit, oExamination.bodyWeightUnit);
				this.getView().getModel("create").setProperty("/examination", oExamination);
				this._updateBmi();
				oModel.refresh(true);
			});
		},

		startCreate: function (mContext) {
			this.getView().setModel(new JSONModel({ examination: null }), "create");
			return MioObjectPageController.prototype.startCreate.apply(this, arguments);
		},

		onBodyMeasureChange: function () {
			this._updateBmi();
			this.getView().getModel("mio").refresh(true);
		},

		/** CheckBox "keine Auffälligkeiten": valueBoolean is fixed to true, the entry is removed when unchecked */
		onNoAbnormalityChange: function (oEvent) {
			const oContext = oEvent.getSource().getBindingContext("mio");
			oContext.getModel().setProperty(oContext.getPath() + "/resource/Observation/valueBoolean/@value",
				oEvent.getParameter("selected") ? "true" : "");
		},

		onQualificationChange: function (oEvent) {
			const oComboBox = oEvent.getSource();
			const oEntry = this.getView().getModel("terminology").getProperty("/qualifications")
				.find((q) => q.system + "|" + q.code === oComboBox.getSelectedKey()) || {};
			const sPath = oComboBox.getBindingContext("mio").getPath() + "/resource/Practitioner/qualification/code/coding";
			this.setCoding(sPath, Object.assign({ system: "" }, oEntry));
			this.getView().getModel("mio").setProperty(sPath + "/version/@value", oEntry.version || "");
		},

		beforeSave: function (oDoc) {
			const oComposition = entries(oDoc).map(resourceOf).find((r) => r.localName === "Composition");
			if (!oComposition) {
				throw new Error(this._text("errNoExamination"));
			}
			const oExamination = this._examination(FhirXml.value(oComposition, "title")) || {};
			const sDate = FhirXml.value(this._resource(oDoc, "Encounter"), "period/start");
			// results are documented on the day of the examination
			entries(oDoc).map(resourceOf).forEach((oResource) => {
				const oEffective = FhirXml.child(oResource, "effectiveDateTime");
				if (oEffective) {
					oEffective.setAttribute("value", sDate);
				}
			});
			const isEmpty = (sKey, sPath) => {
				const oResource = this._resourceByCode(oDoc, CODE[sKey]);
				return !oResource || !FhirXml.value(oResource, sPath);
			};
			const aRemove = [];
			if (FhirXml.value(this._resourceByCode(oDoc, CODE.noAbnormality), "valueBoolean") !== "true") {
				aRemove.push("noAbnormality");
			}
			["bodyHeight", "bodyWeight", "headCircumference", "bmi"].forEach((sKey) => {
				if (isEmpty(sKey, "valueQuantity/value") || (sKey === "headCircumference" && !oExamination.headCircumference) ||
					(sKey === "bmi" && !oExamination.bmi)) {
					aRemove.push(sKey);
				}
			});
			if (isEmpty("comments", "valueString")) {
				aRemove.push("comments");
			}
			const oStatus = this._resourceByCode(oDoc, CODE.immunizationStatus);
			if (isEmpty("immunizationStatus", "valueBoolean")) {
				aRemove.push("immunizationStatus");
			} else if (FhirXml.value(oStatus, "valueBoolean") === "true" || !FhirXml.value(oStatus, "component/valueString")) {
				oStatus.removeChild(FhirXml.child(oStatus, "component")); // missing vaccinations only when incomplete
			}
			if (isEmpty("appointment", "requestedPeriod/start")) {
				aRemove.push("appointment");
			}
			aRemove.forEach((sKey) => this._removeResource(oDoc, this._fullUrlByCode(oDoc, CODE[sKey])));
			if (!children(this._resourceByCode(oDoc, CODE.bodyMeasures), "result").length) {
				this._removeResource(oDoc, this._fullUrlByCode(oDoc, CODE.bodyMeasures));
			}
			// sections: emptyReason only without entries, narrative of the entries
			Array.prototype.forEach.call(oComposition.getElementsByTagNameNS(NS, "section"), (oSection) => {
				const aEntries = children(oSection, "entry");
				if (!aEntries.length) {
					return;
				}
				const oEmpty = FhirXml.child(oSection, "emptyReason");
				if (oEmpty) {
					oSection.removeChild(oEmpty);
				}
				const oDiv = FhirXml.child(FhirXml.child(oSection, "text"), "div");
				while (oDiv.firstChild) {
					oDiv.removeChild(oDiv.firstChild);
				}
				const oTitle = oDiv.appendChild(oDoc.createElementNS(XHTML, "p"));
				oTitle.textContent = FhirXml.value(oSection, "title");
				const oList = oDiv.appendChild(oDoc.createElementNS(XHTML, "ul"));
				aEntries.forEach((oEntry) => {
					const sReference = FhirXml.value(oEntry, "reference");
					const oItem = oList.appendChild(oDoc.createElementNS(XHTML, "li"));
					oItem.textContent = [this._title(oDoc, sReference), this._value(oDoc, sReference)].filter(Boolean).join(" ");
				});
			});
		},

		// ---- formatters (part: any value of the document, so they run again after refresh) ----

		fmtHasComposition: function (bEditMode, sError) {
			return !bEditMode && !sError && !!this._composition();
		},

		fmtHasSections: function (bEditMode, sError) {
			const oComposition = this._composition();
			return !bEditMode && !sError && !!oComposition && children(oComposition, "section").length > 0;
		},

		fmtHasNotes: function (bEditMode, sError) {
			const oComposition = this._composition();
			return !bEditMode && !sError && !!oComposition &&
				children(oComposition, "extension").some((e) => !!FhirXml.value(e, "valueString"));
		},

		/** Elternnotiz: neither practitioner nor organization */
		fmtHasPersons: function (bEditMode, sError) {
			return !sError && (bEditMode || this.fmtHasPractitioner(false) || this.fmtHasOrganization(false));
		},

		fmtHasPractitioner: function (bEditMode) {
			return !!bEditMode || !!this._resource(this.getDocument(), "Practitioner");
		},

		fmtHasOrganization: function (bEditMode) {
			return !!bEditMode || !!this._resource(this.getDocument(), "Organization");
		},

		fmtHasEncounter: function (bEditMode, sError) {
			return !bEditMode && !sError && !!this._resource(this.getDocument(), "Encounter");
		},

		/** kind of the document: examination (title of the Composition), Teilnahmekarte or Elternnotiz */
		fmtKind: function () {
			const oComposition = this._composition();
			const sProfile = FhirXml.value(oComposition, "meta/profile");
			if (sProfile.indexOf("KBV_PR_MIO_PC_") > -1) {
				return this._text("kindParticipationCard");
			}
			if (sProfile.indexOf("KBV_PR_MIO_PN_") > -1) {
				return this._text("kindParentalNotes");
			}
			return FhirXml.value(oComposition, "title");
		},

		/** version of the profiles (1.0.0 or 1.0.1) from the Bundle profile */
		fmtProfileVersion: function () {
			const oDoc = this.getDocument();
			const sProfile = oDoc && oDoc.documentElement ? FhirXml.value(oDoc.documentElement, "meta/profile") : "";
			return sProfile.indexOf("|") > -1 ? sProfile.split("|")[1] : "";
		},

		fmtExaminationName: function () {
			const oEncounter = this._resource(this.getDocument(), "Encounter");
			return oEncounter ? conceptText(FhirXml.child(oEncounter, "type")) : "";
		},

		fmtExaminationDate: function () {
			return this.fmtDate(FhirXml.value(this._resource(this.getDocument(), "Encounter"), "period/start"));
		},

		/** number of entries the Composition sections reference */
		fmtEntryCount: function () {
			const oComposition = this._composition();
			return String(oComposition ? Array.prototype.filter.call(oComposition.getElementsByTagNameNS(NS, "entry"),
				(e) => !!FhirXml.value(e, "reference")).length : 0);
		},

		/** author: reference (name) or display (Elternnotiz: "Eltern") */
		fmtAuthor: function (sReference, sDisplay) {
			return this.fmtReference(sReference) || sDisplay || "";
		},

		fmtEntryTitle: function (sReference) {
			return this._title(this.getDocument(), sReference);
		},

		fmtEntryValue: function (sReference) {
			return this._value(this.getDocument(), sReference);
		},

		fmtEntryDate: function (sReference) {
			const oResource = FhirXml.resolve(this.getDocument(), sReference);
			if (!oResource) {
				return "";
			}
			for (const sName of DATE_ELEMENTS) {
				const sValue = FhirXml.value(oResource, sName);
				if (sValue) {
					return this.fmtDate(sValue);
				}
			}
			return this.fmtDate(FhirXml.value(oResource, "requestedPeriod/start") || FhirXml.value(oResource, "period/start"));
		},

		/** "keine Angaben" for sections without entries (emptyReason) */
		fmtSectionEmpty: function (sEmptyCode) {
			return sEmptyCode ? this._text("sectionEmpty") : "";
		},

		fmtExaminationKey: function () {
			return FhirXml.value(this._composition(), "title");
		},

		// ---- internals ----

		_composition: function () {
			return this._resource(this.getDocument(), "Composition");
		},

		_resource: function (oDoc, sType) {
			return entries(oDoc).map(resourceOf).find((r) => r && r.localName === sType);
		},

		_examination: function (sTitle) {
			const aExaminations = this.getView().getModel("terminology").getProperty("/examinations") || [];
			return aExaminations.find((e) => e.title === sTitle);
		},

		_resourceByCode: function (oDoc, sCode) {
			const oEntry = this._entryByCode(oDoc, sCode);
			return oEntry && resourceOf(oEntry);
		},

		_fullUrlByCode: function (oDoc, sCode) {
			const oEntry = this._entryByCode(oDoc, sCode);
			return oEntry ? FhirXml.value(oEntry, "fullUrl") : "";
		},

		_entryByCode: function (oDoc, sCode) {
			return entries(oDoc).find((e) => {
				const oResource = resourceOf(e);
				const oConcept = FhirXml.child(oResource, "code") || FhirXml.child(oResource, "serviceType");
				return oConcept && children(oConcept, "coding").some((c) => FhirXml.value(c, "code") === sCode);
			});
		},

		/** removes the entry and every reference to it (Composition section entries, DiagnosticReport results) */
		_removeResource: function (oDoc, sFullUrl) {
			if (!sFullUrl) {
				return;
			}
			Array.prototype.slice.call(oDoc.getElementsByTagNameNS(NS, "reference"))
				.filter((r) => r.getAttribute("value") === sFullUrl)
				.forEach((r) => r.parentNode.parentNode.removeChild(r.parentNode));
			FhirXml.removeEntry(oDoc, sFullUrl);
		},

		_convertWeight: function (oValue, sFrom, sTo) {
			const fValue = parseFloat(oValue.getAttribute("value"));
			if (!isNaN(fValue) && sFrom !== sTo) {
				oValue.setAttribute("value", String(sTo === "kg" ? Math.round(fValue) / 1000 : Math.round(fValue * 1000)));
			}
		},

		/** BMI (U7 ... U9) from weight in kg and height in cm, one decimal */
		_updateBmi: function () {
			const oDoc = this.getDocument();
			const oBmi = this._resourceByCode(oDoc, CODE.bmi);
			const oExamination = this.getView().getModel("create").getProperty("/examination");
			if (!oBmi) {
				return;
			}
			const fWeight = parseFloat(FhirXml.value(this._resourceByCode(oDoc, CODE.bodyWeight), "valueQuantity/value"));
			const fHeight = parseFloat(FhirXml.value(this._resourceByCode(oDoc, CODE.bodyHeight), "valueQuantity/value"));
			const bValid = oExamination && oExamination.bmi && fWeight > 0 && fHeight > 0;
			FhirXml.child(FhirXml.child(oBmi, "valueQuantity"), "value").setAttribute("value",
				bValid ? String(Math.round(fWeight / Math.pow(fHeight / 100, 2) * 10) / 10) : "");
		},

		/** text of the library; formatters may run before onInit set the i18n model */
		_text: function (sKey) {
			const oModel = this.getView().getModel("mioI18n");
			return oModel ? oModel.getResourceBundle().getText(sKey) : "";
		},

		/** display name of a referenced entry */
		_title: function (oDoc, sReference) {
			const oResource = FhirXml.resolve(oDoc, sReference);
			if (!oResource) {
				return "";
			}
			if (oResource.localName === "MedicationStatement") {
				const sNote = children(oResource, "extension").map((e) => FhirXml.value(e, "valueString")).filter(Boolean)[0];
				return sNote || conceptText(FhirXml.child(oResource, "medicationCodeableConcept"));
			}
			if (oResource.localName === "CarePlan") {
				const oActivity = FhirXml.child(FhirXml.child(oResource, "activity"), "detail");
				return FhirXml.value(oResource, "title") || conceptText(FhirXml.child(oActivity, "code")) ||
					FhirXml.value(oResource, "description");
			}
			const oConcept = ["code", "serviceType", "category", "type"].map((s) => FhirXml.child(oResource, s)).find(Boolean);
			return conceptText(oConcept);
		},

		/** display value of a referenced entry (value[x], results, status, dates) */
		_value: function (oDoc, sReference) {
			const oResource = FhirXml.resolve(oDoc, sReference);
			if (!oResource) {
				return "";
			}
			const aParts = [];
			switch (oResource.localName) {
				case "Observation":
					aParts.push(this._valueX(oResource));
					children(oResource, "component").forEach((oComponent) => {
						aParts.push(conceptText(FhirXml.child(oComponent, "code")) + ": " + this._valueX(oComponent));
					});
					children(oResource, "interpretation").forEach((o) => aParts.push(conceptText(o)));
					break;
				case "DiagnosticReport":
					children(oResource, "result").forEach((oResult) => {
						const sResult = FhirXml.value(oResult, "reference");
						aParts.push([this._title(oDoc, sResult), this._value(oDoc, sResult)].filter(Boolean).join(": "));
					});
					children(oResource, "conclusionCode").forEach((o) => aParts.push(conceptText(o)));
					aParts.push(FhirXml.value(oResource, "conclusion"));
					break;
				case "Procedure":
					aParts.push(FhirXml.value(oResource, "status") === "not-done" ? this._text("procedureNotDone") : "");
					aParts.push(conceptText(FhirXml.child(oResource, "outcome")));
					break;
				case "MedicationStatement":
					aParts.push(FhirXml.value(oResource, "status") === "not-taken" ? this._text("valueNo") : this._text("valueYes"));
					aParts.push(FhirXml.value(oResource, "dosage/text"));
					break;
				case "Appointment":
					aParts.push(this.fmtDate(FhirXml.value(oResource, "requestedPeriod/start") || FhirXml.value(oResource, "start")));
					aParts.push(FhirXml.value(oResource, "description"));
					break;
				case "CarePlan":
					aParts.push(FhirXml.value(oResource, "description"));
					children(oResource, "activity").forEach((oActivity) => {
						aParts.push(FhirXml.value(oActivity, "detail/description"));
					});
					break;
				case "ServiceRequest":
					aParts.push(FhirXml.value(oResource, "status") === "active" ? this._text("requested") : "");
					break;
				default:
					break;
			}
			children(oResource, "note").forEach((oNote) => aParts.push(FhirXml.value(oNote, "text")));
			return aParts.filter(Boolean).join("\n");
		},

		/** value[x] of an Observation or a component */
		_valueX: function (oElement) {
			const oValue = Array.prototype.find.call(oElement.children, (c) => c.localName.indexOf("value") === 0);
			if (!oValue) {
				return "";
			}
			switch (oValue.localName) {
				case "valueBoolean":
					return oValue.getAttribute("value") === "true" ? this._text("valueYes") : this._text("valueNo");
				case "valueQuantity":
					return [String(FhirXml.value(oValue, "value")).replace(".", ","), FhirXml.value(oValue, "unit") ||
						FhirXml.value(oValue, "code")].filter(Boolean).join(" ");
				case "valueCodeableConcept":
					return conceptText(oValue);
				case "valueDateTime":
					return this.fmtDate(oValue.getAttribute("value"));
				case "valuePeriod":
					return [this.fmtDate(FhirXml.value(oValue, "start")), this.fmtDate(FhirXml.value(oValue, "end"))].filter(Boolean).join(" – ");
				default:
					return oValue.getAttribute("value") || "";
			}
		}
	});
});
