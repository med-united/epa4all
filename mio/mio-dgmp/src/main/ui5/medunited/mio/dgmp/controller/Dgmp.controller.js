/**
 * dgMP view: medication plan (eMP), medication list (eML) and eMP entries of the ePA Medication Service.
 * Specification: mio/mio-dgmp/SPEC.md.
 *
 * The host calls start(mContext) with
 *   patient          { identifier: { kvid10 }, name: { given, family } } insured person as in MioContext
 *                                                       (KVNR = x-insurantid of every request)
 *   fhirModel        sap.fhir.model.r4.FHIRModel       on /fhir/ (rest-server proxy to the medication service)
 *   loadOrganization function -> Promise<organization> organization of the SMC-B (MioContext); only called on the
 *                                                       first write, reading needs no card access
 *   onClose          optional function                  shows a close button
 *
 * Reads go through the FHIRModel (list bindings, sendGetRequest), writes are the operations of the IG sent with
 * FHIRModel.sendPostRequest, each with the current eMP chronology id and the X-Requesting-Organization header.
 */
sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/model/json/JSONModel",
	"sap/ui/model/resource/ResourceModel",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"medunited/mio/dgmp/DgmpFhir"
], function (Controller, JSONModel, ResourceModel, MessageBox, MessageToast, DgmpFhir) {
	"use strict";

	var FHIR_JSON = "application/fhir+json";
	var LOCALES = { supportedLocales: ["", "de", "en"], fallbackLocale: "" };
	var EMP_SEARCH = { context: "EMP", _include: "MedicationRequest:medication", _total: "accurate", _sort: "-authoredon" };
	var STATE = { active: "Success", "on-hold": "Warning", completed: "None", stopped: "Error", "entered-in-error": "Error" };
	var iTemporaryId = 0;
	var PAGE_SIZE = 100;

	/** response text of a failed request (sap.ui.core.message.Message of the FHIRModel) */
	function errorDescription(oError) {
		if (!oError) {
			return "";
		}
		return typeof oError.getDescription === "function" ? oError.getDescription() : oError.description;
	}

	function errorCode(oError) {
		if (!oError) {
			return undefined;
		}
		return typeof oError.getCode === "function" ? oError.getCode() : oError.code;
	}

	return Controller.extend("medunited.mio.dgmp.controller.Dgmp", {

		onInit: function () {
			var oView = this.getView();
			oView.setModel(new ResourceModel(Object.assign({ bundleName: "medunited.mio.dgmp.i18n.i18n" }, LOCALES)), "dgmpI18n");
			oView.setModel(new JSONModel({ busy: false, mode: "display", showHistory: false, closable: false, count: {}, entry: {}, patient: {} }), "view");
			oView.setModel(new JSONModel({}), "edit");
			this._terminologyLoaded = new Promise(function (resolve) {
				var oTerm = new JSONModel();
				oTerm.setSizeLimit(1000);
				oTerm.attachRequestCompleted(resolve);
				oTerm.attachRequestFailed(resolve);
				oTerm.loadData(sap.ui.require.toUrl("medunited/mio/dgmp/model/terminology.json"));
				oView.setModel(oTerm, "term");
			});
		},

		/** Entry point of the host, see the header comment. @returns {Promise} resolves when the terminology is there */
		start: function (mContext) {
			this._context = mContext;
			this._organization = undefined;
			var oViewModel = this._view();
			var oPatient = mContext.patient || {};
			var oName = oPatient.name || {};
			oViewModel.setProperty("/patient", {
				kvid10: oPatient.identifier && oPatient.identifier.kvid10,
				name: [oName.prefix, oName.given, oName.family].filter(Boolean).join(" ")
			});
			oViewModel.setProperty("/closable", typeof mContext.onClose === "function");
			this.getView().setModel(mContext.fhirModel, "fhir");
			// the formatters need the display texts of the code systems
			return this._terminologyLoaded.then(this._bindLists.bind(this));
		},

		/* =================== reading =================== */

		_kvid10: function () {
			return this._context.patient.identifier.kvid10;
		},

		_fhir: function () {
			return this._context.fhirModel;
		},

		_view: function () {
			return this.getView().getModel("view");
		},

		_edit: function () {
			return this.getView().getModel("edit");
		},

		_text: function (sKey, aArgs) {
			return this.getView().getModel("dgmpI18n").getResourceBundle().getText(sKey, aArgs);
		},

		_bindTable: function (sTableId, sTemplateId, sPath, mRequest, fnCount) {
			var oTable = this.byId(sTableId);
			oTable.bindItems({
				path: "fhir>" + sPath,
				// one page of up to PAGE_SIZE matches: the host FHIRModel cannot follow the relative next links of the
				// medication service, so the lists do not grow (SPEC.md 9)
				parameters: { request: Object.assign({ "x-insurantid": this._kvid10(), _count: PAGE_SIZE }, mRequest) },
				template: this.byId(sTemplateId),
				templateShareable: true,
				events: fnCount ? {
					dataReceived: function () {
						fnCount(oTable.getBinding("items").getLength());
					}
				} : undefined
			});
		},

		_bindLists: function () {
			var oViewModel = this._view();
			this._bindTable("empActiveTable", "empTemplate", "/MedicationRequest", Object.assign({ status: "active" }, EMP_SEARCH), function (n) {
				oViewModel.setProperty("/count/active", n);
			});
			this._bindTable("empOnHoldTable", "empTemplate", "/MedicationRequest", Object.assign({ status: "on-hold" }, EMP_SEARCH), function (n) {
				oViewModel.setProperty("/count/onHold", n);
			});
			if (oViewModel.getProperty("/showHistory")) {
				this._bindHistory();
			}
			this._bindTable("emlTable", "emlTemplate", "/MedicationStatement", {
				status: "intended,unknown", _include: "MedicationStatement:medication", _total: "accurate", _sort: "-effective"
			}, function (n) {
				oViewModel.setProperty("/count/eml", n);
			});
			var that = this;
			this._bindTable("versionTable", "versionTemplate", "/Provenance", { "is-emp-chronology": "true", _total: "accurate", _sort: "-recorded" }, function () {
				var aContexts = that.byId("versionTable").getBinding("items").getContexts(0, 1);
				var oLatest = aContexts[0] && aContexts[0].getObject();
				oViewModel.setProperty("/lastChange", oLatest ? DgmpFhir.date(oLatest.recorded) + " · " + ((oLatest.agent || [])[0] || {}).who.display : "");
			});
		},

		_bindHistory: function () {
			this._bindTable("empHistoryTable", "empTemplate", "/MedicationRequest", Object.assign({ status: "completed,stopped,entered-in-error" }, EMP_SEARCH));
		},

		onShowHistory: function () {
			if (this._view().getProperty("/showHistory")) {
				this._bindHistory();
			}
		},

		onRefresh: function () {
			this._bindLists();
			if (this._view().getProperty("/entryId")) {
				this._bindEntryLists(this._view().getProperty("/entryId"));
			}
		},

		onClose: function () {
			this._context.onClose();
		},

		/* =================== formatters =================== */

		_resource: function (sType, sId) {
			return sId ? this._fhir().getProperty("/" + sType + "/" + sId) : undefined;
		},

		_medicationOf: function (oResource) {
			var sReference = oResource && oResource.medicationReference && oResource.medicationReference.reference;
			return sReference ? this._resource("Medication", DgmpFhir.referenceId(sReference)) : undefined;
		},

		_medicationDetails: function (oMedication) {
			var oTerminology = this.getView().getModel("term").getData();
			var sIngredient = [DgmpFhir.ingredientText(oMedication), DgmpFhir.strengthText(oMedication)].filter(Boolean).join(" ");
			return [sIngredient, DgmpFhir.formText(oMedication, oTerminology)].filter(Boolean).join(" · ");
		},

		fmtMedicationName: function (sId) {
			var oMedicationRequest = this._resource("MedicationRequest", sId);
			return DgmpFhir.medicationName(this._medicationOf(oMedicationRequest)) ||
				(oMedicationRequest && oMedicationRequest.medicationReference && oMedicationRequest.medicationReference.display) || "";
		},

		fmtMedicationDetails: function (sId) {
			return this._medicationDetails(this._medicationOf(this._resource("MedicationRequest", sId)));
		},

		fmtDosage: function (sId) {
			return DgmpFhir.dosageText(this._resource("MedicationRequest", sId));
		},

		fmtReason: function (sId) {
			return DgmpFhir.reasonText(this._resource("MedicationRequest", sId));
		},

		fmtReasonCode: function (sId) {
			return DgmpFhir.reasonCodeText(this._resource("MedicationRequest", sId));
		},

		fmtNotes: function (sId) {
			var oMedicationRequest = this._resource("MedicationRequest", sId);
			var sPatient = DgmpFhir.patientNoteText(oMedicationRequest);
			var sNote = DgmpFhir.noteText(oMedicationRequest);
			return [sPatient && this._text("patientNoteShort", [sPatient]), sNote && this._text("noteShort", [sNote])].filter(Boolean).join("\n");
		},

		_period: function (oPeriod) {
			if (!oPeriod || (!oPeriod.start && !oPeriod.end)) {
				return "";
			}
			return oPeriod.end ? DgmpFhir.date(oPeriod.start) + " – " + DgmpFhir.date(oPeriod.end) : this._text("since", [DgmpFhir.date(oPeriod.start)]);
		},

		fmtPeriod: function (sId) {
			return this._period(DgmpFhir.effectiveDosePeriod(this._resource("MedicationRequest", sId)));
		},

		_statusText: function (oMedicationRequest) {
			if (!oMedicationRequest) {
				return "";
			}
			return DgmpFhir.isPlanned(oMedicationRequest) ? this._text("status_planned") : this._text("status_" + oMedicationRequest.status);
		},

		fmtStatusText: function (sId) {
			return this._statusText(this._resource("MedicationRequest", sId));
		},

		fmtStatusState: function (sId) {
			var oMedicationRequest = this._resource("MedicationRequest", sId);
			return oMedicationRequest ? (DgmpFhir.isPlanned(oMedicationRequest) ? "Information" : STATE[oMedicationRequest.status] || "None") : "None";
		},

		fmtStatementDate: function (sStart, sAsserted) {
			return DgmpFhir.date(sStart || sAsserted);
		},

		fmtStatementMedicationName: function (sReference) {
			return DgmpFhir.medicationName(sReference && this._resource("Medication", DgmpFhir.referenceId(sReference)));
		},

		fmtStatementMedicationDetails: function (sReference) {
			return this._medicationDetails(sReference && this._resource("Medication", DgmpFhir.referenceId(sReference)));
		},

		fmtStatementDosage: function (sId) {
			return DgmpFhir.dosageText(this._resource("MedicationStatement", sId));
		},

		fmtStatementOrigin: function (sId) {
			var sContext = DgmpFhir.context(this._resource("MedicationStatement", sId));
			return sContext ? this._text("context_" + sContext) : "";
		},

		fmtStatementOriginState: function (sId) {
			return DgmpFhir.context(this._resource("MedicationStatement", sId)) === "MANUAL" ? "Warning" : "None";
		},

		fmtStatementOnEmp: function (sId) {
			return DgmpFhir.empReference(this._resource("MedicationStatement", sId)) ? this._text("yes") : "–";
		},

		fmtCanTakeOver: function (sId) {
			return !DgmpFhir.empReference(this._resource("MedicationStatement", sId));
		},

		fmtCanUnlink: function (sId) {
			return !!DgmpFhir.empReference(this._resource("MedicationStatement", sId));
		},

		fmtCanCancel: function (sId) {
			return DgmpFhir.context(this._resource("MedicationStatement", sId)) === "MANUAL";
		},

		fmtDate: function (s) {
			return DgmpFhir.date(s);
		},

		fmtCount: function (a) {
			return a ? String(a.length) : "0";
		},

		fmtVersion: function (sReference) {
			var m = /_history\/(\w+)/.exec(sReference || "");
			return m ? m[1] : "";
		},

		/* =================== eMP entry page =================== */

		/**
		 * Shows an eMP entry; without resources it is taken from the FHIRModel (loaded by the lists), after a write
		 * the output of the operation is passed (the FHIRModel does not map resources inside Parameters).
		 */
		_showEntry: function (sId, oWrittenEntry, oWrittenMedication) {
			var oMedicationRequest = oWrittenEntry || this._resource("MedicationRequest", sId);
			var oMedication = oWrittenMedication || this._medicationOf(oMedicationRequest) || {};
			this._entry = oMedicationRequest;
			var oTerminology = this.getView().getModel("term").getData();
			var oIdentifier = DgmpFhir.empIdentifier(oMedicationRequest);
			var oViewModel = this._view();
			oViewModel.setProperty("/entryId", sId);
			oViewModel.setProperty("/entry", {
				id: sId,
				name: DgmpFhir.medicationName(oMedication) || (oMedicationRequest.medicationReference && oMedicationRequest.medicationReference.display) || "",
				pzn: DgmpFhir.pzn(oMedication),
				ingredient: DgmpFhir.ingredientText(oMedication),
				strength: DgmpFhir.strengthText(oMedication),
				form: DgmpFhir.formText(oMedication, oTerminology),
				dosage: DgmpFhir.dosageText(oMedicationRequest),
				period: this._period(DgmpFhir.effectiveDosePeriod(oMedicationRequest)),
				status: oMedicationRequest.status,
				statusText: this._statusText(oMedicationRequest),
				statusState: DgmpFhir.isPlanned(oMedicationRequest) ? "Information" : STATE[oMedicationRequest.status] || "None",
				editable: ["active", "on-hold"].indexOf(oMedicationRequest.status) >= 0,
				reason: DgmpFhir.reasonText(oMedicationRequest),
				reasonCode: DgmpFhir.reasonCodeText(oMedicationRequest),
				patientNote: DgmpFhir.patientNoteText(oMedicationRequest),
				note: DgmpFhir.noteText(oMedicationRequest),
				authoredOn: DgmpFhir.date(oMedicationRequest.authoredOn),
				identifier: oIdentifier ? oIdentifier.value : "",
				lastUpdated: DgmpFhir.date(oMedicationRequest.meta && oMedicationRequest.meta.lastUpdated) +
					(oMedicationRequest.meta && oMedicationRequest.meta.versionId ? " · " + this._text("versionShort", [oMedicationRequest.meta.versionId]) : "")
			});
			oViewModel.setProperty("/mode", "display");
			this._bindEntryLists(sId);
			this.byId("nav").to(this.byId("entryPage"));
		},

		_bindEntryLists: function (sId) {
			this._bindTable("linkedTable", "linkedTemplate", "/MedicationStatement", {
				"based-on-emp": "MedicationRequest/" + sId, _include: "MedicationStatement:medication", _total: "accurate"
			});
			this._bindTable("provenanceTable", "provenanceTemplate", "/Provenance", {
				target: "MedicationRequest/" + sId, "is-emp-chronology": "false", _total: "accurate", _sort: "-recorded"
			});
		},

		onOpenEntry: function (oEvent) {
			this._showEntry(oEvent.getSource().getBindingContext("fhir").getProperty("id"));
		},

		onNavBack: function () {
			this._view().setProperty("/mode", "display");
			this._view().setProperty("/entryId", undefined);
			this.byId("nav").back();
		},

		_startEdit: function (mEdit) {
			var oDosage = mEdit.dosage;
			this._edit().setData(Object.assign({ showErrors: false, dosageOriginal: oDosage.mode }, mEdit));
			this.onDosageChange();
		},

		/** Neuer eMP-Eintrag (ohne Rezept): new EMPMedication + EMPMedicationRequest */
		onCreateEmp: function () {
			this._view().setProperty("/mode", "create");
			this._view().setProperty("/entryId", undefined);
			this._view().setProperty("/entry", {});
			this._startEdit({
				mode: "create",
				medicationMode: "new",
				medication: DgmpFhir.newMedication("EMP"),
				medicationRequest: DgmpFhir.newEmpEntry(this._kvid10()),
				dosage: DgmpFhir.readDosage([])
			});
			this.byId("nav").to(this.byId("entryPage"));
		},

		/** In eMP übernehmen: new eMP entry referencing the Medication of the eML entry, then $link-emp */
		onTakeOverToEmp: function (oEvent) {
			var oStatement = oEvent.getSource().getBindingContext("fhir").getObject();
			var oMedication = this._medicationOf(oStatement) || {};
			var oMedicationRequest = DgmpFhir.newEmpEntry(this._kvid10());
			oMedicationRequest.extension[3].valuePeriod = DgmpFhir.clone(oStatement.effectivePeriod) || { start: "", end: "" };
			var oDosage = DgmpFhir.readDosage(oStatement.dosage);
			if (oDosage.mode === "other") {
				oDosage = { mode: "text", text: DgmpFhir.dosageText(oStatement), morning: "", noon: "", evening: "", night: "", unitCode: "1" };
			}
			this._view().setProperty("/mode", "create");
			this._view().setProperty("/entryId", undefined);
			this._view().setProperty("/entry", {
				name: DgmpFhir.medicationName(oMedication),
				pzn: DgmpFhir.pzn(oMedication),
				ingredient: DgmpFhir.ingredientText(oMedication),
				strength: DgmpFhir.strengthText(oMedication),
				form: DgmpFhir.formText(oMedication, this.getView().getModel("term").getData())
			});
			this._startEdit({
				mode: "create",
				medicationMode: "reference",
				medicationReference: "Medication/" + oMedication.id,
				statementId: oStatement.id,
				medicationRequest: oMedicationRequest,
				dosage: oDosage
			});
			this.byId("nav").to(this.byId("entryPage"));
		},

		onEdit: function () {
			var oMedicationRequest = this._entry;
			this._view().setProperty("/mode", "edit");
			this._startEdit({
				mode: "edit",
				medicationMode: "existing",
				medicationRequest: DgmpFhir.normalizeEmpEntry(oMedicationRequest),
				dosage: DgmpFhir.readDosage(oMedicationRequest.dosageInstruction)
			});
		},

		onCancelEdit: function () {
			if (this._view().getProperty("/mode") === "create") {
				this.onNavBack();
			} else {
				this._view().setProperty("/mode", "display");
			}
		},

		onDosageChange: function () {
			var oEdit = this._edit();
			var oDosage = oEdit.getProperty("/dosage");
			if (!oDosage) {
				return;
			}
			var sError = DgmpFhir.validateDosage(oDosage);
			var oBuilt = !sError && DgmpFhir.buildDosage(oDosage, this.getView().getModel("term").getData());
			oEdit.setProperty("/dosageError", sError ? this._text(sError) : "");
			oEdit.setProperty("/dosageRendered", sError ? this._text(sError) :
				(oBuilt ? oBuilt.rendered : this._text("dosageKept", [DgmpFhir.dosageText(oEdit.getProperty("/medicationRequest") || oEdit.getProperty("/medicationStatement"))])));
		},

		/** @returns error text of the edit model or undefined */
		_validate: function () {
			var oData = this._edit().getData();
			this._edit().setProperty("/showErrors", true);
			if (oData.medicationMode === "new" && !(oData.medication.code.text || "").trim()) {
				return this._text("medicationMissing");
			}
			var sDosageError = DgmpFhir.validateDosage(oData.dosage);
			return sDosageError ? this._text(sDosageError) : undefined;
		},

		/** In ePA speichern: $add-emp-entry (create) or $update-emp-entry (edit) */
		onSave: function () {
			var sError = this._validate();
			if (sError) {
				MessageBox.error(sError);
				return Promise.resolve();
			}
			var oData = this._edit().getData();
			var oTerminology = this.getView().getModel("term").getData();
			var oEmpEntry = DgmpFhir.finishEmpEntry(oData.medicationRequest, oData.dosage, oTerminology);
			var that = this;
			var pWrite;
			if (oData.mode === "edit") {
				pWrite = this._withChronology(function (sChronologyId) {
					return that._operation("/$update-emp-entry", DgmpFhir.updateEmpEntryParameters(oEmpEntry, sChronologyId));
				});
			} else if (oData.medicationMode === "reference") {
				pWrite = this._withChronology(function (sChronologyId) {
					return that._operation("/$add-emp-entry", DgmpFhir.addEmpEntryWithReferenceParameters(oData.medicationReference, oEmpEntry, sChronologyId));
				}).then(function (oResult) {
					return that._link(oData.statementId, oResult).then(function () {
						return oResult;
					});
				});
			} else {
				var oMedication = DgmpFhir.finishMedication(oData.medication);
				pWrite = this._withChronology(function (sChronologyId) {
					return that._operation("/$add-emp-entry", DgmpFhir.addEmpEntryParameters(oMedication, oEmpEntry, sChronologyId, that._temporaryId()));
				});
			}
			return pWrite.then(function (oResult) {
				var oSaved = DgmpFhir.outputResource(oResult, "empEntry");
				MessageToast.show(that._text(oData.mode === "edit" ? "savedUpdate" : "savedCreate"));
				that._bindLists();
				if (oSaved) {
					that._showEntry(oSaved.id, oSaved, DgmpFhir.outputResource(oResult, "medication"));
				} else {
					that.onNavBack();
				}
				return oResult;
			}, this._showError.bind(this));
		},

		/** Pausieren / Aktivieren */
		onSetStatus: function (oEvent) {
			return this._changeStatus(oEvent.getSource().data("status"));
		},

		/** Beenden: "Konnte die Therapie planmäßig abgeschlossen werden?" Ja -> completed, Nein -> stopped */
		onFinish: function () {
			var that = this;
			return new Promise(function (resolve) {
				MessageBox.confirm(that._text("finishQuestion"), {
					title: that._text("finish"),
					actions: [MessageBox.Action.YES, MessageBox.Action.NO, MessageBox.Action.CANCEL],
					emphasizedAction: MessageBox.Action.YES,
					onClose: function (sAction) {
						if (sAction === MessageBox.Action.YES) {
							resolve(that._changeStatus("completed"));
						} else if (sAction === MessageBox.Action.NO) {
							resolve(that._changeStatus("stopped"));
						} else {
							resolve();
						}
					}
				});
			});
		},

		onEnteredInError: function () {
			var that = this;
			return new Promise(function (resolve) {
				MessageBox.warning(that._text("enteredInErrorQuestion"), {
					actions: [MessageBox.Action.OK, MessageBox.Action.CANCEL],
					emphasizedAction: MessageBox.Action.CANCEL,
					onClose: function (sAction) {
						resolve(sAction === MessageBox.Action.OK ? that._changeStatus("entered-in-error") : undefined);
					}
				});
			});
		},

		_changeStatus: function (sStatus) {
			var sId = this._view().getProperty("/entryId");
			var oEmpEntry = DgmpFhir.clone(this._entry);
			oEmpEntry.status = sStatus;
			var that = this;
			return this._withChronology(function (sChronologyId) {
				return that._operation("/$update-emp-entry", DgmpFhir.updateEmpEntryParameters(oEmpEntry, sChronologyId));
			}).then(function (oResult) {
				MessageToast.show(that._text("savedStatus", [that._text("status_" + sStatus)]));
				that._bindLists();
				that._showEntry(sId, DgmpFhir.outputResource(oResult, "empEntry"), DgmpFhir.outputResource(oResult, "medication"));
				return oResult;
			}, this._showError.bind(this));
		},

		/* =================== eML =================== */

		onOpenAddEml: function () {
			this._startEdit({
				mode: "eml",
				medicationMode: "new",
				medication: DgmpFhir.newMedication("EML"),
				medicationStatement: DgmpFhir.newManualStatement(this._kvid10()),
				dosage: DgmpFhir.readDosage([]),
				addToEmp: false,
				reason: ""
			});
			this.byId("addEmlDialog").open();
		},

		onCloseAddEml: function () {
			this.byId("addEmlDialog").close();
		},

		/** Medikation nachtragen: $add-eml-entry, optionally $add-emp-entry (reference to the new Medication) + $link-emp */
		onAddEml: function () {
			var sError = this._validate();
			if (sError) {
				MessageBox.error(sError);
				return Promise.resolve();
			}
			var oData = this._edit().getData();
			var oTerminology = this.getView().getModel("term").getData();
			var oStatement = DgmpFhir.clone(oData.medicationStatement);
			if (!oStatement.effectivePeriod.end) {
				delete oStatement.effectivePeriod.end;
			}
			var oParameters = DgmpFhir.addEmlEntryParameters(oStatement, DgmpFhir.finishMedication(oData.medication), oData.dosage, oTerminology, this._temporaryId());
			var that = this;
			return this._operation("/MedicationStatement/$add-eml-entry", oParameters).then(function (oResult) {
				var oSavedStatement = DgmpFhir.outputResource(oResult, "medicationStatement");
				var oSavedMedication = DgmpFhir.outputResource(oResult, "medication");
				if (!oData.addToEmp || !oSavedStatement || !oSavedMedication) {
					return oResult;
				}
				var oEmpEntry = DgmpFhir.newEmpEntry(that._kvid10());
				oEmpEntry.extension[1].valueString = oData.reason;
				oEmpEntry.extension[3].valuePeriod = DgmpFhir.clone(oStatement.effectivePeriod);
				oEmpEntry = DgmpFhir.finishEmpEntry(oEmpEntry, oData.dosage, oTerminology);
				return that._withChronology(function (sChronologyId) {
					return that._operation("/$add-emp-entry", DgmpFhir.addEmpEntryWithReferenceParameters("Medication/" + oSavedMedication.id, oEmpEntry, sChronologyId));
				}).then(function (oEmpResult) {
					return that._link(oSavedStatement.id, oEmpResult);
				});
			}).then(function (oResult) {
				MessageToast.show(that._text("savedEml"));
				that.byId("addEmlDialog").close();
				that._bindLists();
				return oResult;
			}, this._showError.bind(this));
		},

		/** Fehlerhafter Eintrag: $cancel-eml-entry (only Nachträge) */
		onCancelEml: function (oEvent) {
			var sId = oEvent.getSource().getBindingContext("fhir").getProperty("id");
			var that = this;
			return new Promise(function (resolve) {
				MessageBox.warning(that._text("cancelEmlQuestion"), {
					actions: [MessageBox.Action.OK, MessageBox.Action.CANCEL],
					emphasizedAction: MessageBox.Action.CANCEL,
					onClose: function (sAction) {
						if (sAction !== MessageBox.Action.OK) {
							resolve();
							return;
						}
						resolve(that._operation("/MedicationStatement/" + sId + "/$cancel-eml-entry", undefined).then(function (oResult) {
							MessageToast.show(that._text("savedCancelEml"));
							that._bindLists();
							return oResult;
						}, that._showError.bind(that)));
					}
				});
			});
		},

		/** Verknüpfung aufheben: $unlink-emp with the eMP identifier of the linked entry */
		onUnlinkEmp: function (oEvent) {
			var oStatement = oEvent.getSource().getBindingContext("fhir").getObject();
			var sReference = DgmpFhir.empReference(oStatement);
			var that = this;
			return this._loadResource("MedicationRequest", DgmpFhir.referenceId(sReference)).then(function (oMedicationRequest) {
				return that._withChronology(function (sChronologyId) {
					return that._operation("/MedicationStatement/" + oStatement.id + "/$unlink-emp",
						DgmpFhir.linkEmpParameters(DgmpFhir.empIdentifier(oMedicationRequest), sChronologyId));
				});
			}).then(function (oResult) {
				MessageToast.show(that._text("savedUnlink"));
				that._bindLists();
				return oResult;
			}, this._showError.bind(this));
		},

		_link: function (sStatementId, oEmpResult) {
			var oEmpEntry = DgmpFhir.outputResource(oEmpResult, "empEntry");
			if (!sStatementId || !oEmpEntry) {
				return Promise.resolve(oEmpResult);
			}
			var that = this;
			return this._withChronology(function (sChronologyId) {
				return that._operation("/MedicationStatement/" + sStatementId + "/$link-emp", DgmpFhir.linkEmpParameters(DgmpFhir.empIdentifier(oEmpEntry), sChronologyId));
			});
		},

		/* =================== requests =================== */

		_temporaryId: function () {
			iTemporaryId += 1;
			return "dgmp-new-" + Date.now().toString(36) + "-" + iTemporaryId;
		},

		_loadResource: function (sType, sId) {
			var oCached = this._resource(sType, sId);
			if (oCached) {
				return Promise.resolve(oCached);
			}
			var that = this;
			return new Promise(function (resolve, reject) {
				that._fhir().sendGetRequest("/" + sType + "/" + sId, {
					urlParameters: { "x-insurantid": that._kvid10() },
					success: resolve,
					error: reject
				});
			});
		},

		/**
		 * id of the latest EMPChronologyProvenance (optimistic lock of $add-emp-entry / $update-emp-entry);
		 * undefined if the patient has no eMP yet
		 */
		_chronologyId: function () {
			var that = this;
			return new Promise(function (resolve, reject) {
				that._fhir().sendGetRequest("/Provenance", {
					urlParameters: { "x-insurantid": that._kvid10(), "is-emp-chronology": "true", _sort: "-recorded", _count: 1 },
					success: function (oBundle) {
						var oEntry = ((oBundle && oBundle.entry) || [])[0];
						resolve(oEntry ? oEntry.resource.id : undefined);
					},
					error: reject
				});
			});
		},

		/** Runs fnWrite(chronologyId); on a chronology conflict (another system changed the eMP) once more */
		_withChronology: function (fnWrite) {
			var that = this;
			var fnTry = function (bRetry) {
				return that._chronologyId().then(fnWrite).catch(function (oError) {
					if (bRetry && DgmpFhir.operationOutcomeCode(errorDescription(oError)) === "MEDSVC_EMP_CHRONOLOGY_ID_MISMATCH") {
						return fnTry(false);
					}
					throw oError;
				});
			};
			this._view().setProperty("/busy", true);
			return fnTry(true).finally(function () {
				that._view().setProperty("/busy", false);
			});
		},

		_requestingOrganization: function () {
			var that = this;
			if (!this._organization) {
				this._organization = Promise.resolve(this._context.loadOrganization()).then(function (oOrganization) {
					if (!oOrganization || !oOrganization.identifier || !oOrganization.identifier.telematikId) {
						throw { message: that._text("noOrganization") };
					}
					return DgmpFhir.requestingOrganization(oOrganization);
				});
				this._organization.catch(function () {
					that._organization = undefined;
				});
			}
			return this._organization;
		},

		/** POST of an operation with the FHIRModel; resolves with the output Parameters, rejects with the model message */
		_operation: function (sPath, oParameters) {
			var that = this;
			this._view().setProperty("/busy", true);
			return this._requestingOrganization().then(function (sOrganization) {
				return new Promise(function (resolve, reject) {
					that._fhir().sendPostRequest(sPath, oParameters, {
						urlParameters: { "x-insurantid": that._kvid10() },
						headers: { "Content-Type": FHIR_JSON, "Accept": FHIR_JSON, "X-Requesting-Organization": sOrganization },
						success: resolve,
						error: reject
					});
				});
			}).finally(function () {
				that._view().setProperty("/busy", false);
			});
		},

		_showError: function (oError) {
			var sDetails = DgmpFhir.operationOutcomeText(errorDescription(oError)) ||
				(oError && (typeof oError.getMessage === "function" ? oError.getMessage() : oError.message)) || String(oError);
			var sCode = errorCode(oError) ? "HTTP " + errorCode(oError) + "\n" : "";
			this._view().setProperty("/lastError", sCode + sDetails);
			MessageBox.error(this._text("writeFailed") + "\n\n" + sCode + sDetails);
		}
	});
});
