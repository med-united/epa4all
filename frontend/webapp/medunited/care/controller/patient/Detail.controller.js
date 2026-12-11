sap.ui.define([
	"medunited/base/controller/AbstractDetailController",
	"../../utils/Formatter",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/core/Fragment",
	"sap/base/security/URLListValidator",
	"sap/ui/core/mvc/XMLView",
	'medunited/care/utils/PropertyExtractor',
	"medunited/care/mio/MioRegistry",
	"sap/ui/model/json/JSONModel"
], function (AbstractDetailController, Formatter, MessageBox, MessageToast, Fragment, URLListValidator, XMLView, PropertyExtractor, MioRegistry, JSONModel) {
	"use strict";

	return AbstractDetailController.extend("medunited.care.controller.patient.Detail", {
		formatter: Formatter,
		getEntityName: function () {
			return "Patient";
		},
		getBindElementParams: function () {
			return {
				groupId: "patientDetails"
			};
		},
		onInit: function () {
			AbstractDetailController.prototype.onInit.apply(this, arguments);
			// Documents of the patient that is shown right now. The document block views inherit this model.
			this.getView().setModel(new JSONModel(this._emptyDocuments("")), "documents");
			this._iDocumentsRequest = 0;
			this._iPatientMatch = 0;
			this._createFulltextSearch();
		},
		/**
		 * Places the full-text search (UI5 library medunited.mio.fulltextsearch, mio/mio-fulltext-search/SPEC.md)
		 * in its section. Without the library (module not deployed) the section stays hidden.
		 */
		_createFulltextSearch: function () {
			this._pFulltextSearch = new Promise((resolve, reject) => {
				sap.ui.require(["medunited/mio/fulltextsearch/library"], resolve, reject);
			}).then(() => this.getOwnerComponent().runAsOwner(() => XMLView.create({
				id: this.createId("fulltextSearch"),
				viewName: "medunited.mio.fulltextsearch.view.FulltextSearch"
			}))).then((oView) => {
				this.byId("fulltextSearchContainer").addItem(oView);
				this.byId("fulltextSearchSection").setVisible(true);
				const oController = oView.getController();
				oController.setOpenHandler(this._openFulltextHit.bind(this));
				return oController;
			}).catch((oError) => {
				console.warn("Full-text search not available", oError);
				return null;
			});
		},
		/**
		 * Opens a hit of the full-text search like a document of the document list. The hit carries the
		 * XDS uniqueId (DocumentReference.masterIdentifier); documents are stored as <uniqueId>.<ext> in the
		 * patient's WebDAV folder. A document that is not there yet is downloaded first
		 * (GET /xds-document/download/{uniqueId}, which stores it in the WebDAV folder).
		 */
		_openFulltextHit: function (oHit) {
			const oDocumentsModel = this.getView().getModel("documents");
			const sKvnr = oDocumentsModel.getProperty("/kvnr");
			if (!oHit.uniqueId || !sKvnr) {
				return Promise.reject(new Error("Dokument ohne uniqueId"));
			}
			const findLocal = (aItems) => (aItems || []).find((oItem) => oItem.name === oHit.uniqueId
				|| (oItem.name || "").startsWith(oHit.uniqueId + "."));
			const showDocument = (oItem) => {
				this.oRouter.navTo("patient-detail", {
					"patient": this.getView().getBindingContext().getPath().split("/").pop(),
					"layout": "ThreeColumnsEndExpanded",
					"document": encodeURIComponent(oItem.href)
				});
			};
			const oLocal = findLocal(oDocumentsModel.getProperty("/items"));
			if (oLocal) {
				showDocument(oLocal);
				return Promise.resolve();
			}
			this.getView().setBusy(true);
			return fetch(`../xds-document/download/${encodeURIComponent(oHit.uniqueId)}?kvnr=${encodeURIComponent(sKvnr)}`)
				.then((oResponse) => {
					if (!oResponse.ok) {
						throw new Error("Download HTTP " + oResponse.status);
					}
					return this.getView().getModel().loadPatientDocuments(sKvnr);
				})
				.then((aItems) => {
					if (oDocumentsModel.getProperty("/kvnr") === sKvnr) {
						oDocumentsModel.setData({ kvnr: sKvnr, items: aItems, busy: false, error: "" });
					}
					const oItem = findLocal(aItems);
					if (!oItem) {
						throw new Error("Dokument " + oHit.uniqueId + " nach dem Download nicht gefunden");
					}
					showDocument(oItem);
				})
				.finally(() => this.getView().setBusy(false));
		},
		_emptyDocuments: function (sKvnr) {
			return { kvnr: sKvnr, items: [], busy: false, error: "" };
		},
		_onMatched: function (oEvent) {
			AbstractDetailController.prototype._onMatched.apply(this, arguments);
			
			const oWebdavModel = this.getView().getModel();
			const iPatientModelOffest = parseInt(oEvent.getParameter("arguments").patient);
			const sDocument = oEvent.getParameter("arguments").document;
			const sModelPath = "/response/"+iPatientModelOffest;
			
			this.getView().bindElement(sModelPath);
			this._whenPatientIdAvailable(sModelPath, (sPatientId) => {
				this.sWebDavPath = "/"+sPatientId;
				this._loadPatientDocuments(sPatientId);
				this._pFulltextSearch.then((oFulltextSearch) => oFulltextSearch && oFulltextSearch.setPatient(sPatientId));
				oWebdavModel.loadFileForContext(sModelPath, this.sWebDavPath+"/local/PersoenlicheVersichertendaten.xml");
				oWebdavModel.loadFileForContext(sModelPath, this.sWebDavPath+"/local/AllgemeineVersicherungsdaten.xml");
				oWebdavModel.loadFileForContext(sModelPath, this.sWebDavPath+"/local/GeschuetzteVersichertendaten.xml");
			});
			if(sDocument) {
				this._showDocument(decodeURIComponent(sDocument));
			}
		},
		/**
		 * Shows a document in the end column. Structured documents (MIO, eDMP, ...) are shown by
		 * their library from mio/mio-* (see mio/SPECIFICATION.md, 5.4), everything else by the
		 * generic PDF, XML and HTML viewers.
		 */
		_showDocument: function (sDecodedDocument) {
			const oFlexibleColumnLayout = this.getOwnerComponent().getRootControl().byId("fcl");
			const showInEndColumn = (oView) => {
				oFlexibleColumnLayout.removeAllEndColumnPages();
				oFlexibleColumnLayout.addEndColumnPage(oView);
			};
			const bPdf = sDecodedDocument.indexOf("pdf") != -1 && !sDecodedDocument.endsWith(".xml");
			oFlexibleColumnLayout.getEndColumnPages()[0]?.setBusy(true);

			const pMio = fetch(sDecodedDocument)
				.then((oResponse) => oResponse.ok ? oResponse.arrayBuffer() : null)
				.then((oBuffer) => oBuffer ? MioRegistry.detectContent(oBuffer, sDecodedDocument) : null)
				.catch(() => null);

			pMio.then((oMio) => this.getOwnerComponent().runAsOwner(() => {
				if (oMio) {
					MioRegistry.createView(oMio.descriptor, oMio.content, { fileName: sDecodedDocument })
						.then(showInEndColumn)
						.catch((oError) => MessageBox.error("Dokument kann nicht angezeigt werden: " + oError.message));
					return;
				}
				let sViewer;
				if (bPdf) {
					sViewer = "PdfViewer";
				} else if (sDecodedDocument.endsWith(".xml")) {
					sViewer = "CodeViewer";
				} else {
					sViewer = "HtmlViewer";
				}
				XMLView.create({
					viewName: "medunited.care.view.patient.viewer." + sViewer
				}).then((oView) => {
					if (sViewer == "PdfViewer") {
						oView.byId("pdf").setSource(sDecodedDocument);
					} else if (sViewer == "CodeViewer") {
						this.fetchDocument(sDecodedDocument).then((text) => {
							oView.byId("code").setValue(text);
						});
					} else {
						fetch(sDecodedDocument)
							.then(o => o.text())
							.then((text) => oView.byId("html").setContent(text));
					}
					showInEndColumn(oView);
				});
			}));
		},
		fetchDocument: function(sDecodedDocument) {
			const decoderIso = new TextDecoder('iso-8859-15');
			const decoderUtf8 = new TextDecoder('utf-8');

			return fetch(sDecodedDocument)
				.then(o => o.arrayBuffer())
				.then(buf => {
					let text = decoderUtf8.decode(buf);
					if(text.indexOf("ISO-8859-15") != -1) {
						text = decoderIso.decode(buf);
					}
					return text;
				});
		},
		formatPatientDataMatrix: function (sId, optionSelected) {
			const oPatient = this.getView().getModel().getProperty("/Patient/" + sId);
			const oMedicationStatement = this.getView().getModel().getProperty("/MedicationStatement");
			if (!oMedicationStatement) {
				return "";
			}
			const aMedicationStatementForPatient = Object.values(oMedicationStatement)
				.filter(aMS => aMS.subject && aMS.subject.reference === "Patient/" + sId)
				.sort(function compareFn(a, b) {
					let aValueDecimal = 0;
					if(a && a.extension && a.extension[2]) {
						aValueDecimal = a.extension[2].valueDecimal
					}
					let bValueDecimal = 0;
					if(b && b.extension && b.extension[2]) {
						bValueDecimal = b.extension[2].valueDecimal
					}
					return bValueDecimal - aValueDecimal;
				});
			return this.getMedicationPlanXml(oPatient, aMedicationStatementForPatient, optionSelected);
		},
		/**
		 * Calls fnCallback with the KVNR of the patient at sModelPath. If the patient list is not
		 * loaded yet (e.g. when the detail page is opened directly), waits for the next model update.
		 * A callback of an earlier route match is dropped as soon as another patient is selected.
		 */
		_whenPatientIdAvailable: function (sModelPath, fnCallback) {
			const oWebdavModel = this.getView().getModel();
			const iMatch = ++this._iPatientMatch;
			const fnGetPatientId = () => {
				try {
					return oWebdavModel.getProperty(sModelPath+"/propstat/prop/displayname");
				} catch (e) {
					return undefined;
				}
			};
			const fnTry = () => {
				if (iMatch !== this._iPatientMatch) {
					return;
				}
				const sPatientId = fnGetPatientId();
				if (sPatientId) {
					fnCallback(sPatientId);
				} else {
					oWebdavModel.callAfterUpdate(fnTry);
				}
			};
			// until the patient is known, show no documents instead of those of the previous patient
			const oDocumentsModel = this.getView().getModel("documents");
			if (!fnGetPatientId() || oDocumentsModel.getProperty("/kvnr") !== fnGetPatientId()) {
				this._iDocumentsRequest++;
				oDocumentsModel.setData(this._emptyDocuments(""));
			}
			fnTry();
		},
		/**
		 * Loads the document list of exactly this patient into the "documents" model.
		 * Responses that arrive after another patient was selected are ignored.
		 */
		_loadPatientDocuments: function (sPatientId) {
			const oDocumentsModel = this.getView().getModel("documents");
			const iRequest = ++this._iDocumentsRequest;
			if (oDocumentsModel.getProperty("/kvnr") === sPatientId) {
				// same patient again (e.g. document opened or uploaded): keep the list while refreshing
				oDocumentsModel.setProperty("/busy", true);
			} else {
				const oData = this._emptyDocuments(sPatientId);
				oData.busy = true;
				oDocumentsModel.setData(oData);
			}
			this.getView().getModel().loadPatientDocuments(sPatientId)
				.then((aItems) => {
					if (iRequest !== this._iDocumentsRequest) {
						return;
					}
					oDocumentsModel.setData({ kvnr: sPatientId, items: aItems, busy: false, error: "" });
				})
				.catch((oError) => {
					if (iRequest !== this._iDocumentsRequest) {
						return;
					}
					console.error("Loading documents of patient " + sPatientId + " failed", oError);
					oDocumentsModel.setData({ kvnr: sPatientId, items: [], busy: false, error: oError.message || String(oError) });
				});
		},
		getMedicationPlanXml: function (oPatient, aMedicationStatementForPatient, optionSelected) {
			//https://update.kbv.de/ita-update/Verordnungen/Arzneimittel/BMP/EXT_ITA_VGEX_BMP_Anlage3_mitAend.pdf
			if (optionSelected == "optionJustTheMedications" || optionSelected == undefined) {
				this.byId("groupMedicationsInXML").getSelectedItem().setKey("optionJustTheMedications");
				let sXML = "<MP xmlns=\"http://ws.gematik.de/fa/amtss/AMTS_Document/v1.6\" v=\"025\" U=\"" + [...Array(32)].map(() => 'ABCDEF0123456789'.charAt(Math.floor(Math.random() * 16))).join('') + "\" l=\"de-DE\">\n";
				if (oPatient && oPatient.name && oPatient.name.length > 0 && oPatient.name[0].given) {
					sXML += "  <P g=\"" + oPatient.name[0].given[0] + "\" f=\"" + oPatient.name[0].family + "\" b=\"" + (oPatient.birthDate ? oPatient.birthDate.replaceAll("-", "") : "") + "\" />\n";
				}
				if (this.getNameFromLoggedPerson()) {
					sXML += "  <A n=\"med.united " + this.getNameFromLoggedPerson();
				}
				if (this.getStreetFromLoggedPerson()) {
					sXML += "\" s=\"" + this.getStreetFromLoggedPerson();
				}
				if (this.getPostalCodeFromLoggedPerson()) {
					sXML += "\" z=\"" + this.getPostalCodeFromLoggedPerson();
				}
				if (this.getCityFromLoggedPerson()) {
					sXML += "\" c=\"" + this.getCityFromLoggedPerson();
				}
				if (this.getPhoneNumberFromLoggedPerson()) {
					sXML += "\" p=\"" + this.getPhoneNumberFromLoggedPerson();
				}
				if (this.getEmailFromLoggedPerson()) {
					sXML += "\" e=\"" + this.getEmailFromLoggedPerson();
				}
				sXML += "\" t=\"" + new Date().toISOString().substring(0, 19) + "\" />\n";
				sXML += "  <S>\n";
				for (let oMedicationStatement of aMedicationStatementForPatient) {
					try {
						if(!oMedicationStatement) {
							continue;
						}
						const pzn = (oMedicationStatement.identifier && oMedicationStatement.identifier.length > 0) ? oMedicationStatement.identifier[0].value : "";
						sXML += "    <M"+ (pzn ? " p=\""+pzn+"\"" : "") + " ";
						if(oMedicationStatement && oMedicationStatement.medicationCodeableConcept) {
							const medicationName = oMedicationStatement.medicationCodeableConcept.text;
							if (medicationName) {
								sXML += "a=\"" + this.escapeXml(medicationName) + "\" ";
							} else {
								sXML += "a=\"\" ";
							}
						} else {
							sXML += "a=\"\" ";
						}
						const oDosage = oMedicationStatement.dosage;
						if (oDosage && oDosage.length > 0 && oDosage[0].text) {
							const aDosage = oDosage[0].text.split(/-/);
							const mDosage = {
								0: "m",
								1: "d",
								2: "v",
								3: "h"
							};
							for (let i = 0; i < aDosage.length; i++) {
								if(parseFloat(aDosage[i].replaceAll(/,/g, ".")) > 0) {
									sXML += mDosage[i] + "=\"" + aDosage[i] + "\" ";
								}
							}
						}
						const vNote = oMedicationStatement.note;
						if (typeof vNote === "string") {
							sXML = this.extractReasonInfo(vNote, sXML);
						} else if(typeof vNote === "object") {
							for(let oItem in vNote) {
								if("text" in vNote[oItem]) {
									sXML = this.extractReasonInfo(vNote[oItem].text, sXML);
									break;
								}
							}
						}
						sXML += "/>\n";
					} catch (e) {
						console.error(e);
					}
				}
				sXML += "   </S>\n";
				sXML += "</MP>";
				this.byId("medicationPlanDataMatrixCode").setMsg(sXML);
				return sXML;

			} else if (optionSelected == "optionMedicationsSortedByDoctors") {
				let newXML = "<MP xmlns=\"http://ws.gematik.de/fa/amtss/AMTS_Document/v1.6\" v=\"025\" U=\"" + [...Array(32)].map(() => 'ABCDEF0123456789'.charAt(Math.floor(Math.random() * 16))).join('') + "\" l=\"de-DE\">\n";
				if (oPatient && oPatient.name && oPatient.name.length > 0 && oPatient.name[0].given) {
					newXML += "  <P g=\"" + oPatient.name[0].given[0] + "\" f=\"" + oPatient.name[0].family + "\" b=\"" + (oPatient.birthDate ? oPatient.birthDate.replaceAll("-", "") : "") + "\" />\n";
				}
				if (this.getNameFromLoggedPerson()) {
					newXML += "  <A n=\"med.united " + this.getNameFromLoggedPerson();
				}
				if (this.getStreetFromLoggedPerson()) {
					newXML += "\" s=\"" + this.getStreetFromLoggedPerson();
				}
				if (this.getPostalCodeFromLoggedPerson()) {
					newXML += "\" z=\"" + this.getPostalCodeFromLoggedPerson();
				}
				if (this.getCityFromLoggedPerson()) {
					newXML += "\" c=\"" + this.getCityFromLoggedPerson();
				}
				if (this.getPhoneNumberFromLoggedPerson()) {
					newXML += "\" p=\"" + this.getPhoneNumberFromLoggedPerson();
				}
				if (this.getEmailFromLoggedPerson()) {
					newXML += "\" e=\"" + this.getEmailFromLoggedPerson();
				}
				newXML += "\" t=\"" + new Date().toISOString().substring(0, 19) + "\" />\n";
				const structureWithMedicationsSortedByPractitioner = this.sortMedicationsByPractitioner(aMedicationStatementForPatient);
				for (const aPractitioner of Object.entries(structureWithMedicationsSortedByPractitioner)) {
					const oView = this.getView();
					let practitionerFullName = "Dr. " + PropertyExtractor.extractFullNameFromPractitioner(oView, aPractitioner[0]);
					if (practitionerFullName == "Dr. undefined undefined" || practitionerFullName == "Dr. undefined") {
						practitionerFullName = this.translate("practitionerNameNotDefined");
					}
					newXML += "  <S t=\"" + practitionerFullName + "\">\n";
					const medStatsOfPractitioner = aPractitioner[1];
					for (const medStatOfPractitioner of Object.entries(medStatsOfPractitioner)) {
						const medStat = medStatOfPractitioner[1];
						const pzn = (medStat.identifier && medStat.identifier.length > 0) ? medStat.identifier[0].value : "";
						newXML += "    <M"+ (pzn ? " p=\""+pzn+"\"" : "") + " ";
						if(medStat && medStat.medicationCodeableConcept) {
							const medicationName = medStat.medicationCodeableConcept.text;
							if (medicationName) {
								newXML += "a=\"" + this.escapeXml(medicationName) + "\" ";
							} else {
								newXML += "a=\"\" ";
							}
						} else {
							newXML += "a=\"\" ";
						}
						const oDosage = medStat.dosage;
						if (oDosage && oDosage.length > 0 && oDosage[0].text) {
							const aDosage = oDosage[0].text.split(/-/);
							const mDosage = {
								0: "m",
								1: "d",
								2: "v",
								3: "h"
							};
							for (let i = 0; i < aDosage.length; i++) {
								if(parseFloat(aDosage[i].replaceAll(/,/g, ".")) > 0) {
									newXML += mDosage[i] + "=\"" + aDosage[i] + "\" ";
								}
							}
						}
						const vNote = medStat.note;
						if (typeof vNote === "string") {
							newXML = this.extractReasonInfo(vNote, newXML);
						} else if(typeof vNote === "object") {
							for(let oItem in vNote) {
								if("text" in vNote[oItem]) {
									newXML = this.extractReasonInfo(vNote[oItem].text, newXML);
									break;
								}
							}
						}
						newXML += "/>\n";
					}
					newXML += "   </S>\n";
				}
				newXML += "</MP>";
				this.byId("medicationPlanDataMatrixCode").setMsg(newXML);
				return newXML;
			}
		},
		sortMedicationsByPractitioner: function(medicationStatements) {

			// structure = { Practitioner : [ MedicationStatements ]}
			const structure = {};

			for (const aMedicationStatement of medicationStatements) {
				const practitionerReference = aMedicationStatement.informationSource.reference;

				const aPractitioner = this.getView().getModel().getProperty("/" + practitionerReference);

				if (practitionerReference in structure) {
					structure[practitionerReference].push(aMedicationStatement);
				}
				else {
					structure[practitionerReference] = [];
					structure[practitionerReference].push(aMedicationStatement);
				}
			}
			return structure;
		},
		extractReasonInfo: function(sNote, sXML) {
			if(!sNote) {
				return sXML;
			}
			const m = sNote.match("Grund: (.*) Hinweis: (.*)");
			if (m) {
				sXML += "r=\"" + this.escapeXml(m.group(1)) + "\" i=\"" + this.escapeXml(m.group(2)) + "\" ";
			} else {
				sXML += "i=\"" + this.escapeXml(sNote) + "\" ";
			}
			return sXML;
		},

		escapeXml: function(unsafe) {
			if(!unsafe) {
				return unsafe;
			}
			return unsafe.replace(/[<>&'"]/g, function (c) {
				switch (c) {
					case '<': return '&lt;';
					case '>': return '&gt;';
					case '&': return '&amp;';
					case '\'': return '&apos;';
					case '"': return '&quot;';
				}
			});
		},

		validateUserCustomAttributes() {
			const phone = this.getPhoneNumberFromLoggedPerson();
			const city = this.getCityFromLoggedPerson();
			const street = this.getStreetFromLoggedPerson();
			const postalCode = this.getPostalCodeFromLoggedPerson();
		},

		getPhoneNumberFromLoggedPerson() {
			return "Unknown";
		},

		getNameFromLoggedPerson() {
			return "Unknown";
		},

		getEmailFromLoggedPerson() {
			return "Unknown";
		},

		getStreetFromLoggedPerson() {
			return "Unknown";
		},

		getPostalCodeFromLoggedPerson() {
			return "Unknown";
		},

		getCityFromLoggedPerson() {
			return "Unknown";
		},

		onCreateMedicationPlan: function () {
			this.validateUserCustomAttributes()
			const sPatientId = this._entity
			fetch("https://medicationplan.med-united.health/medicationPlanPdf", {
				method: "POST",
				mode: "cors",
				body: this.formatPatientDataMatrix(sPatientId, "optionJustTheMedications"),
				headers: {
					"Accept": "application/pdf",
					"Content-Type": "application/xml"
				}
			})
				.then((oResponse) => {
					if (!oResponse.ok) {
						throw Error(oResponse.statusText);
					}
					return oResponse;
				})
				.then(oResponse => oResponse.blob())
				.then((oBlob) => {
					const sObjectURL = URL.createObjectURL(oBlob);
					if (!this.byId("medicationPlanDialog")) {
						URLListValidator.add("blob");
						// load asynchronous XML fragment
						Fragment.load({
							id: this.getView().getId(),
							name: "medunited.care.view." + this.getEntityName().toLowerCase() + ".MedicationPlanDialog",
							controller: this
						}).then((oDialog) => {
							// connect dialog to the root view of this component (models, lifecycle)
							this.getView().addDependent(oDialog);
							this._openMedicationPlanDialog(oDialog, sObjectURL);
						});
					} else {
						this._openMedicationPlanDialog(this.byId("medicationPlanDialog"), sObjectURL);
					}
				}).catch((oError) => MessageBox.show(this.translate("msgError", [oError])));
		},
		_openMedicationPlanDialog: function (oDialog, sObjectURL) {
			oDialog.open();
			this.byId("medicationPlanPdfViewer").setSource(sObjectURL);
		},
		onCloseMedicationPlan: function () {
			this.byId("medicationPlanDialog").close();
		},
		copyXMLOfDataMatrixCodeToClipboard: async function (oEvent) {
			let XMLOfDataMatrixCode = this.byId("medicationPlanDataMatrixCode").getMsg();
			let text;
			while(text != XMLOfDataMatrixCode) {
				navigator.clipboard.writeText(XMLOfDataMatrixCode);
				text = await navigator.clipboard.readText();
			}
			alert("Das folgende XML wurde in die Zwischenablage kopiert:\n\n" + XMLOfDataMatrixCode)
		},
		onChangeInfoOnDatamatrixCode: function (oEvent) {
			const sPatientId = this._entity;
			let optionSelected = this.byId("groupMedicationsInXML").getSelectedItem().getKey();
			return this.formatPatientDataMatrix(sPatientId, optionSelected);
		},
		cleanFraction: function (fraction) {
			const myArray = fraction.split("/");
			let numerator = myArray[0];
			let denominator = myArray[1];
			if ((/^0+$/.test(numerator) && !(/^0+$/.test(denominator))) || /^0*1$/.test(denominator)) {
				return numerator;
			}
			return numerator.replace(/^0+(?!$)/, "") + "/" + denominator.replace(/^0+(?!$)/, ""); // remove leading zeros
		},
		validateResource: function () {
			const oModel = this.getView().getModel();
			let medicationStatementsOfPatient = this.getMedicationStatementsOfPatient(this._entity);
            for (let i of medicationStatementsOfPatient) {
				// Validate PZNs
				let pznValue = oModel.getProperty("/MedicationStatement/" + i + "/identifier/0/value");
				oModel.setProperty("/MedicationStatement/" + i + "/identifier/0/value", parseInt(pznValue, 10));
				// Validate Dosages
				let dosageValue = oModel.getProperty("/MedicationStatement/" + i + "/dosage/0/text");
				if (dosageValue === "" || dosageValue == null || dosageValue.trim().length === 0) {
					MessageBox.error(this.translate("msgAtLeastOneOfTheDosagesWasNotSpecified"), {
						title: this.translate("msgErrorTitle"),
						onClose: null,
						styleClass: "",
						actions: MessageBox.Action.OK,
						emphasizedAction: MessageBox.Action.OK,
						initialFocus: null,
						textDirection: sap.ui.core.TextDirection.Inherit
					});
					return false;
				}
				else if (dosageValue !== "" && dosageValue.trim().length > 0 && dosageValue.includes("-") && dosageValue.match(/-/g).length == 3) {
					let morgensDosage = dosageValue.split("-")[0].replace(/\s/g, "");
					let mittagsDosage = dosageValue.split("-")[1].replace(/\s/g, "");
					let abendsDosage = dosageValue.split("-")[2].replace(/\s/g, "");
					let nachtsDosage = dosageValue.split("-")[3].replace(/\s/g, "");

					if (morgensDosage == "") {
						morgensDosage = "0";
					} else if (/^\d+\/\d+$/.test(morgensDosage.trim())) {
						morgensDosage = this.cleanFraction(morgensDosage.trim());
					}
					if (mittagsDosage == "") {
						mittagsDosage = "0";
					} else if (/^\d+\/\d+$/.test(mittagsDosage.trim())) {
						mittagsDosage = this.cleanFraction(mittagsDosage.trim());
					}
					if (abendsDosage == "") {
						abendsDosage = "0";
					} else if (/^\d+\/\d+$/.test(abendsDosage.trim())) {
						abendsDosage = this.cleanFraction(abendsDosage.trim());
					}
					if (nachtsDosage == "") {
						nachtsDosage = "0";
					} else if (/^\d+\/\d+$/.test(nachtsDosage.trim())) {
						nachtsDosage = this.cleanFraction(nachtsDosage.trim());
					}

					if (((/^\d+(,\d+)?$/.test(morgensDosage.trim())) || (/^\d+\/\d+$/.test(morgensDosage.trim()))) && !(/^\d+\/0+$/.test(morgensDosage.trim())) &&
						((/^\d+(,\d+)?$/.test(mittagsDosage.trim())) || (/^\d+\/\d+$/.test(mittagsDosage.trim()))) && !(/^\d+\/0+$/.test(mittagsDosage.trim())) &&
						((/^\d+(,\d+)?$/.test(abendsDosage.trim())) || (/^\d+\/\d+$/.test(abendsDosage.trim()))) && !(/^\d+\/0+$/.test(abendsDosage.trim())) &&
						((/^\d+(,\d+)?$/.test(nachtsDosage.trim())) || (/^\d+\/\d+$/.test(nachtsDosage.trim()))) && !(/^\d+\/0+$/.test(nachtsDosage.trim()))) {
						let newDosageValue = morgensDosage.trim() + "-" + mittagsDosage.trim() + "-" + abendsDosage.trim() + "-" + nachtsDosage.trim();
						oModel.setProperty("/MedicationStatement/" + i + "/dosage/0/text", newDosageValue);
					}
					else {
						MessageBox.error(this.translate("msgAtLeastOneOfTheDosagesContainsCharactersThatAreNotAllowed"), {
							title: this.translate("msgErrorTitle"),
							onClose: null,
							styleClass: "",
							actions: MessageBox.Action.OK,
							emphasizedAction: MessageBox.Action.OK,
							initialFocus: null,
							textDirection: sap.ui.core.TextDirection.Inherit
						});
						return false;
					}
				}
				else {
					MessageBox.error(this.translate("msgAtLeastOneOfTheDosagesDoesNotHaveTheRightFormat"), {
						title: this.translate("msgErrorTitle"),
						onClose: null,
						styleClass: "",
						actions: MessageBox.Action.OK,
						emphasizedAction: MessageBox.Action.OK,
						initialFocus: null,
						textDirection: sap.ui.core.TextDirection.Inherit
					});
					return false;
				}
			}
			return true;
		},
		getMedicationStatementsOfPatient: function (patientId) {
			let oModel = this.getView().getModel();
			let medicationStatements = oModel.getProperty("/MedicationStatement");
			let medicationStatementsOfPatient = [];
			for (let medStat in medicationStatements) {
				if (oModel.getProperty("/MedicationStatement/" + medStat + "/subject/reference") == "Patient/" + patientId) {
					medicationStatementsOfPatient.push(medStat);
				}
			}
			return medicationStatementsOfPatient;
		},
		onSeeMedicationPlan: function(oEvent) {
			const sPatientId = this.getView().getBindingContext().getProperty("propstat/prop/displayname");
			this.oRouter.navTo(this.getEntityName().toLowerCase() + "-detail", {
				"patient" : this._entity,
				"layout": "ThreeColumnsEndExpanded",
				"document": encodeURIComponent("/render/v1/eml/pdf?x-insurantid="+sPatientId)
			});
		},
		onSeeMedicationPlanEmp: function(oEvent) {
			const sPatientId = this.getView().getBindingContext().getProperty("propstat/prop/displayname");
			this.oRouter.navTo(this.getEntityName().toLowerCase() + "-detail", {
				"patient" : this._entity,
				"layout": "ThreeColumnsEndExpanded",
				"document": encodeURIComponent("/render/v1/emp/pdf?x-insurantid="+sPatientId)
			});
		},
		/**
		 * Medikationsplan (dgMP, EPA-578): library medunited.mio.dgmp (mio/mio-dgmp/SPEC.md) in the end column.
		 * It reads and writes through the "fhir" FHIRModel (/fhir/ proxy to the ePA medication service); the
		 * organization of the SMC-B (X-Requesting-Organization) is only read from the cards on the first write.
		 */
		onOpenDgmp: function () {
			const oFlexibleColumnLayout = this.getOwnerComponent().getRootControl().byId("fcl");
			const oLayoutModel = this.getOwnerComponent().getModel("Layout");
			const oView = this.getView();
			const close = () => {
				oFlexibleColumnLayout.removeAllEndColumnPages();
				oLayoutModel.setProperty("/layout", "TwoColumnsMidExpanded");
			};
			oView.setBusy(true);
			new Promise((resolve, reject) => sap.ui.require(["medunited/mio/dgmp/library"], resolve, reject))
				.then(() => this.getOwnerComponent().runAsOwner(() => XMLView.create({ viewName: "medunited.mio.dgmp.view.Dgmp" })))
				.then((oDgmpView) => {
					oFlexibleColumnLayout.removeAllEndColumnPages();
					oFlexibleColumnLayout.addEndColumnPage(oDgmpView);
					oLayoutModel.setProperty("/layout", "ThreeColumnsEndExpanded");
					return oDgmpView.getController().start({
						patient: this._getPatientContext(),
						fhirModel: this.getOwnerComponent().getModel("fhir"),
						loadOrganization: () => this._loadMioContext().then((mContext) => mContext.organization),
						onClose: close
					});
				})
				.catch((oError) => MessageBox.error("Medikationsplan kann nicht geöffnet werden: " + oError.message))
				.finally(() => oView.setBusy(false));
		},
		onSeeMedicationListXhtml: function(oEvent) {
			const sPatientId = this.getView().getBindingContext().getProperty("propstat/prop/displayname");
			window.open("/render/v1/eml/xhtml?x-insurantid=" + encodeURIComponent(sPatientId), "_blank", "noopener");
		},
		onUploadDocuments: function () {
        	const oView = this.getView();

        	const resetUploadDialogState = () => {
        		this._selectedUploadFile = null;
        		this._selectedIGValue = null;

        		const oFileNameText = this.byId("selectedFileName");
        		if (oFileNameText) {
        			oFileNameText.setText("Keine Datei ausgewählt");
        		}

        		const oUploadButton = this.byId("uploadConfirmButton");
        		if (oUploadButton) {
        			oUploadButton.setEnabled(false);
        		}

        		const oIGSelect = this.byId("igSelect");
                const oIGLabel = this.byId("igSelectLabel");
                const oIGInfoIcon = this.byId("igInfoIcon");

                if (oIGSelect) oIGSelect.setVisible(false);
                if (oIGLabel) oIGLabel.setVisible(false);
                if (oIGInfoIcon) oIGInfoIcon.setVisible(false);
        	};

        	if (!this.byId("uploadDialog")) {
        		Fragment.load({
        			id: oView.getId(),
        			name: "medunited.base.control.fragments.uploadDialog",
        			controller: this
        		}).then((oDialog) => {
        			oView.addDependent(oDialog);
        			resetUploadDialogState();
        			oDialog.open();
        		});
        	} else {
        		resetUploadDialogState();
        		this.byId("uploadDialog").open();
        	}
        },
        onCloseUploadDialog: function () {
        	this.byId("uploadDialog")?.close();
        },
        /**
         * "Neues Dokument": opens the Object Page of a MIO library in the create mode for this patient
         * (mio/SPECIFICATION.md, chapter 5.5). With several creatable MIOs an ActionSheet offers them.
         */
        onCreateMioDocument: function (oEvent) {
            const oSource = oEvent.getSource();
            MioRegistry.getCreatableDescriptors().then((aDescriptors) => {
                if (!aDescriptors.length) {
                    MessageToast.show("Keine MIO-Library zum Anlegen verfügbar.");
                } else if (aDescriptors.length === 1) {
                    this._createMioDocument(aDescriptors[0]);
                } else {
                    sap.ui.require(["sap/m/ActionSheet", "sap/m/Button"], (ActionSheet, Button) => {
                        const oSheet = new ActionSheet({
                            buttons: aDescriptors.map((oDescriptor) => new Button({
                                text: oDescriptor.createTitle || oDescriptor.title,
                                press: () => this._createMioDocument(oDescriptor)
                            })),
                            afterClose: () => oSheet.destroy()
                        });
                        this.getView().addDependent(oSheet);
                        oSheet.openBy(oSource);
                    });
                }
            });
        },
        _createMioDocument: function (oDescriptor) {
            const oFlexibleColumnLayout = this.getOwnerComponent().getRootControl().byId("fcl");
            const oLayoutModel = this.getOwnerComponent().getModel("Layout");
            const oView = this.getView();
            oView.setBusy(true);
            this._loadMioContext()
                .then((mContext) => new Promise((resolve, reject) => this.getOwnerComponent().runAsOwner(() => {
                    MioRegistry.createNewView(oDescriptor, Object.assign(mContext, {
                        submit: (vContent, mOptions) => this._uploadMioDocument(vContent, oDescriptor, mContext.patient.identifier.kvid10, mOptions),
                        cancel: () => {
                            oFlexibleColumnLayout.removeAllEndColumnPages();
                            oLayoutModel.setProperty("/layout", "TwoColumnsMidExpanded");
                        }
                    })).then(resolve, reject);
                })))
                .then((oMioView) => {
                    oFlexibleColumnLayout.removeAllEndColumnPages();
                    oFlexibleColumnLayout.addEndColumnPage(oMioView);
                    oLayoutModel.setProperty("/layout", "ThreeColumnsEndExpanded");
                })
                .catch((oError) => MessageBox.error("Dokument kann nicht angelegt werden: " + oError.message))
                .finally(() => oView.setBusy(false));
        },
        /**
         * Context of the create mode (mio/SPECIFICATION.md 5.6, FHIR names 5.7): patient from the VSD,
         * practitioner from the eHBA, organization from the SMC-B, both via event/cards and
         * certificate/readcardcertificate (Konnektor operations 1:1). The MIO libraries do not call the server.
         */
        _loadMioContext: function () {
            return MioRegistry.loadContext({
                patient: this._getPatientContext(),
                coverage: this._getCoverageContext(),
                cardsUrl: (sCardType) => "../event/cards?cardType=" + encodeURIComponent(sCardType),
                certificateUrl: (sCardHandle) => "../certificate/readcardcertificate?certRef=C.AUT&cardHandle=" + encodeURIComponent(sCardHandle),
                hbaIccsn: localStorage.getItem("hbaIccsn"),
                smcbIccsn: localStorage.getItem("iccsn")
            });
        },
        /** Patient from the VSD (PersoenlicheVersichertendaten), FHIR names. */
        _getPatientContext: function () {
            const oContext = this.getView().getBindingContext();
            const sBase = "vsdm:UC_PersoenlicheVersichertendatenXML/vsdm:Versicherter/";
            const get = (sPath) => {
                try {
                    const vValue = oContext && oContext.getProperty(sBase + sPath);
                    return typeof vValue === "string" ? vValue.trim() : "";
                } catch (e) {
                    return "";
                }
            };
            const sBirthDate = get("vsdm:Person/vsdm:Geburtsdatum"); // YYYYMMDD
            const sAddress = "vsdm:Person/vsdm:StrassenAdresse/";
            return {
                identifier: { kvid10: oContext?.getProperty("propstat/prop/displayname") || get("vsdm:Versicherten_ID") },
                name: {
                    given: get("vsdm:Person/vsdm:Vorname"),
                    family: get("vsdm:Person/vsdm:Nachname"),
                    prefix: get("vsdm:Person/vsdm:Titel")
                },
                birthDate: /^\d{8}$/.test(sBirthDate)
                    ? sBirthDate.slice(0, 4) + "-" + sBirthDate.slice(4, 6) + "-" + sBirthDate.slice(6, 8) : "",
                gender: { M: "male", W: "female", D: "other", X: "unknown" }[get("vsdm:Person/vsdm:Geschlecht")] || "",
                address: {
                    line: [get(sAddress + "vsdm:Strasse"), get(sAddress + "vsdm:Hausnummer")].filter(Boolean).join(" "),
                    postalCode: get(sAddress + "vsdm:Postleitzahl"),
                    city: get(sAddress + "vsdm:Ort"),
                    country: get(sAddress + "vsdm:Land/vsdm:Wohnsitzlaendercode")
                }
            };
        },
        /**
         * Payor from the VSD (AllgemeineVersicherungsdaten, GeschuetzteVersichertendaten), FHIR Coverage names;
         * the German KVK/VSD fields the eDMP need (versichertenart, wop, besonderePersonengruppe, dmpKennzeichen)
         * keep the VSD element names.
         */
        _getCoverageContext: function () {
            const oContext = this.getView().getBindingContext();
            const get = (sPath) => {
                try {
                    const vValue = oContext && oContext.getProperty(sPath);
                    return typeof vValue === "string" ? vValue.trim() : "";
                } catch (e) {
                    return "";
                }
            };
            const toDate = (s) => /^\d{8}$/.test(s) ? s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8) : "";
            const sInsured = "vsdm:UC_AllgemeineVersicherungsdatenXML/vsdm:Versicherter/";
            const sProtected = "vsdm:UC_GeschuetzteVersichertendatenXML/";
            const sPayor = sInsured + "vsdm:Versicherungsschutz/vsdm:Kostentraeger/";
            const sGkv = sInsured + "vsdm:Zusatzinfos/vsdm:ZusatzinfosGKV/";
            const sIknr = get(sPayor + "vsdm:Kostentraegerkennung");
            const sVersichertenart = get(sGkv + "vsdm:Versichertenart");
            return {
                type: sIknr ? (sVersichertenart ? "GKV" : "PKV") : "",
                payor: { identifier: { iknr: sIknr }, display: get(sPayor + "vsdm:Name") },
                period: {
                    start: toDate(get(sInsured + "vsdm:Versicherungsschutz/vsdm:Beginn")),
                    end: toDate(get(sInsured + "vsdm:Versicherungsschutz/vsdm:Ende"))
                },
                versichertenart: sVersichertenart,
                wop: get(sGkv + "vsdm:Zusatzinfos_Abrechnung_GKV/vsdm:WOP"),
                besonderePersonengruppe: get(sProtected + "vsdm:Besondere_Personengruppe"),
                dmpKennzeichen: get(sProtected + "vsdm:DMP_Kennzeichnung")
            };
        },
        /**
         * Uploads a created MIO document like the upload dialog does (POST /xds-document/upload, then
         * polling the task). Resolves on success; rejects without message on failure, because
         * _pollUploadTask has already shown it.
         */
        _uploadMioDocument: function (vContent, oDescriptor, sKvnr, mOptions) {
            mOptions = mOptions || {};
            return new Promise((resolve, reject) => {
                const sFileName = mOptions.fileName
                    || oDescriptor.id + "_" + new Date().toISOString().replace(/[:.]/g, "-") + ".xml";
                const sMimeType = mOptions.mimeType || (vContent instanceof Blob && vContent.type) || oDescriptor.mimeType;
                const oBusyDialog = new sap.m.BusyDialog({ text: "Dokument wird hochgeladen..." });
                let bSucceeded = false;
                const oBusy = {
                    close: () => {
                        oBusyDialog.close();
                        setTimeout(() => bSucceeded ? resolve() : reject(new Error("")), 0);
                    }
                };
                oBusyDialog.open();
                const sIg = MioRegistry.igFor(oDescriptor, vContent);
                const oSignature = oDescriptor.signature;
                const bSign = !!oSignature && oSignature.required && oSignature.igs.includes(sIg) && sMimeType !== oSignature.mimeType;
                if (bSign) {
                    oBusyDialog.setText("Dokument wird mit der SMC-B signiert...");
                }
                (bSign ? this._signWithSmcb(vContent, sMimeType, oSignature.mimeType) : Promise.resolve({ body: vContent, mimeType: sMimeType }))
                    .then((oSigned) => {
                        oBusyDialog.setText("Dokument wird hochgeladen...");
                        const mHeaders = { "Content-Type": oSigned.mimeType, "Lang-Code": "de-DE", "File-Name": sFileName };
                        if (oDescriptor.typeCode) {
                            // IGs without typeCode (medizinische Bilder): the library chooses it
                            mHeaders.TypeCodeClassification = `nodeRepresentation=${oDescriptor.typeCode.code}; name=${oDescriptor.typeCode.displayName}`;
                        }
                        return fetch(`../xds-document/upload?kvnr=${encodeURIComponent(sKvnr)}&ig=${encodeURIComponent(sIg)}`, {
                            method: "POST",
                            headers: mHeaders,
                            body: oSigned.body
                        });
                    })
                    .then((response) => {
                        if (!response.ok) throw new Error(`Fehler beim Hochladen (${response.status})`);
                        return response.text();
                    })
                    .then((taskId) => this._pollUploadTask(taskId, sFileName, oBusy, 0, () => { bSucceeded = true; }))
                    .catch((error) => {
                        oBusyDialog.close();
                        reject(new Error(`Fehler beim Hochladen: ${error.message}`));
                    });
            });
        },
        /**
         * Signature of the SMC-B (CMS, document embedded; no QES needed for the eAU in the ePA) via
         * SignatureService#SignDocument -> signature/signdocument. The SMC-B comes from EventService#GetCards
         * (event/cards?cardType=SMC-B), chosen by localStorage "iccsn" like everywhere else.
         * @returns {Promise<{body: Blob, mimeType: string}>}
         */
        _signWithSmcb: function (vContent, sMimeType, sSignedMimeType) {
            const text = (oNode, sName) => {
                const oElement = oNode.getElementsByTagNameNS("*", sName)[0];
                return oElement ? oElement.textContent.trim() : "";
            };
            return fetch("../event/cards?cardType=SMC-B")
                .then((response) => {
                    if (!response.ok) throw new Error(`SMC-B nicht lesbar (${response.status})`);
                    return response.text();
                })
                .then((sXml) => {
                    const aCards = Array.from(new DOMParser().parseFromString(sXml, "application/xml").getElementsByTagNameNS("*", "Card"));
                    const sIccsn = localStorage.getItem("iccsn");
                    const oCard = aCards.find((c) => sIccsn && text(c, "Iccsn") === sIccsn) || aCards[0];
                    if (!oCard) throw new Error("Keine SMC-B gesteckt");
                    return fetch(`../signature/signdocument?cardHandle=${encodeURIComponent(text(oCard, "CardHandle"))}`, {
                        method: "POST",
                        // the Konnektor recognizes the document format by the MIME type: application/fhir+xml and
                        // text/xml count as binary ("Ungültiges Dokumentformat (Binär)"), text/plain is accepted.
                        // Without charset the Konnektor checks text/plain as ASCII and fails on umlauts.
                        headers: { "Content-Type": /xml$/i.test(sMimeType) ? "text/plain; charset=UTF-8" : sMimeType },
                        body: vContent
                    });
                })
                .then((response) => {
                    if (!response.ok) throw new Error(`Signatur fehlgeschlagen (${response.status})`);
                    return response.text();
                })
                .then((sXml) => {
                    const oResponse = new DOMParser().parseFromString(sXml, "application/xml");
                    const sResult = text(oResponse, "Result");
                    const sSignature = text(oResponse, "Base64Signature").replace(/\s+/g, "");
                    if (sResult !== "OK" || !sSignature) {
                        throw new Error("Signatur fehlgeschlagen: " + (text(oResponse, "ErrorText") || text(oResponse, "ResultMessage") || sResult));
                    }
                    const aBytes = Uint8Array.from(atob(sSignature), (c) => c.charCodeAt(0));
                    return { body: new Blob([aBytes], { type: sSignedMimeType }), mimeType: sSignedMimeType };
                });
        },
        onSelectIGValue: function (oEvent) {
            const sSelectedKey = oEvent.getSource().getSelectedKey();
            this._selectedIGValue = sSelectedKey;
        },
        onConfirmUpload: function () {
        	const file = this._selectedUploadFile;
        	let igValue = this._selectedIGValue;
            if (!igValue && this.byId("igSelect")) {
                igValue = this.byId("igSelect").getSelectedKey();
            }
        	const sPatientId = this.getView().getBindingContext()?.getProperty("propstat/prop/displayname");

        	if (!file || !sPatientId) {
        		MessageBox.error("Keine Datei oder Patienten-ID vorhanden.");
        		return;
        	}

            const oBusyDialog = new sap.m.BusyDialog({ text: "Datei wird hochgeladen..." });
            oBusyDialog.open();

            const headers = new Headers();
            headers.append("Lang-Code", "de-DE");
            headers.append("File-Name", file.name);

            const reader = new FileReader();
            reader.onload = () => {
              // Browsers send text/xml for .xml files; the IG of a MIO requires its own MIME type
              // (e.g. application/fhir+xml), which the MIO library declares.
              MioRegistry.findByIg(igValue).catch(() => null).then((oDescriptor) => {
                const bXml = /xml$/i.test(file.type) || /\.xml$/i.test(file.name);
                headers.set("Content-Type", oDescriptor && bXml ? oDescriptor.mimeType : (file.type || "application/octet-stream"));
                fetch(`../xds-document/upload?kvnr=${encodeURIComponent(sPatientId)}&ig=${encodeURIComponent(igValue)}`, {
                    method: "POST",
                    headers: headers,
                    body: reader.result
                })
                    .then(response => {
                        if (!response.ok) throw new Error(`Fehler beim Hochladen (${response.status})`);
                        return response.text();
                    })
                    .then(taskId => this._pollUploadTask(taskId, file.name, oBusyDialog))
                    .catch(error => {
                        oBusyDialog.close();
                        MessageBox.error(`Fehler beim Hochladen: ${error.message}`);
                    });
              });
            };

            reader.onerror = () => {
                oBusyDialog.close();
                MessageBox.error("Fehler beim Lesen der Datei.");
            };

            reader.readAsArrayBuffer(file);
        },
        onSelectUploadFile: function () {
            const fileInput = document.createElement("input");
            fileInput.type = "file";
            fileInput.accept = "*/*";

            fileInput.onchange = (event) => {
                const file = event.target.files[0];
                if (!file) return;

                this._selectedUploadFile = file;

                const oFileNameText = this.byId("selectedFileName");
                if (oFileNameText) {
                    oFileNameText.setText(`Ausgewählt: ${file.name}`);
                }

                const oUploadButton = this.byId("uploadConfirmButton");
                if (oUploadButton) {
                    oUploadButton.setEnabled(true);
                }

                const isXML = file.name.toLowerCase().endsWith(".xml");
                ["igSelect", "igLabel", "igInfoIcon"].forEach(id => {
                    const ctrl = this.byId(id);
                    if (ctrl) {
                        ctrl.setVisible(isXML);
                    }
                });
            };

            fileInput.click();
        },
        _pollUploadTask: function (taskId, fileName, oBusyDialog, retry = 0, fnOnSuccess) {
            const maxRetries = 60;
            const delay = 1000;

            const finalizeSuccessFlow = () => {
                if (fnOnSuccess) {
                    fnOnSuccess();
                }
                oBusyDialog.close();

                MessageToast.show(`Datei erfolgreich hochgeladen: ${fileName}`, {
                    duration: 5000,
                });

                this.onCloseUploadDialog();

                const oRouter = sap.ui.core.UIComponent.getRouterFor(this);
                const oRoute = oRouter.getRoute("patient-detail");

                const oArgs = {
                    patient: this._entity,
                    layout: "TwoColumnsMidExpanded"
                };

                const oEvent = {
                    getParameter: (s) => s === "arguments" ? oArgs : undefined
                };

                this._onMatched(oEvent);
            };

            fetch(`../xds-document/task/${taskId}`)
                .then(response => response.text())
                .then(xmlText => {
                    const parser = new DOMParser();
                    const xml = parser.parseFromString(xmlText, "application/xml");

                    const statusAttr = xml.documentElement.getAttribute("status") || "";

                    let normalizedStatus = "";
                    if (statusAttr.includes("InProgress")) {
                        normalizedStatus = "InProgress";
                    } else if (statusAttr.includes("Success")) {
                        normalizedStatus = "Success";
                    } else if (statusAttr.includes("Failure")) {
                        normalizedStatus = "Failure";
                    }

                    if (normalizedStatus === "InProgress") {
                        if (retry < maxRetries) {
                            setTimeout(() => {
                                this._pollUploadTask(taskId, fileName, oBusyDialog, retry + 1, fnOnSuccess);
                            }, delay);
                        } else {
                            oBusyDialog.close();
                            MessageBox.error("Der Upload dauert zu lange oder ist fehlgeschlagen.");
                        }
                    } else if (normalizedStatus === "Success") {
                        finalizeSuccessFlow();
                    } else if (normalizedStatus === "Failure") {
                        const nsResolver = (prefix) => {
                            const ns = {
                                "rs": "urn:oasis:names:tc:ebxml-regrep:xsd:rs:3.0"
                            };
                            return ns[prefix] || null;
                        };

                        // A Failure is never a success: the ePA did not store the document. Show every
                        // RegistryError (errorCode and codeContext) so the user sees why.
                        const oErrors = xml.evaluate("//rs:RegistryError", xml, nsResolver, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
                        const aMessages = [];
                        for (let i = 0; i < oErrors.snapshotLength; i++) {
                            const oError = oErrors.snapshotItem(i);
                            const sCode = oError.getAttribute("errorCode") || "";
                            const sContext = oError.getAttribute("codeContext") || "";
                            // codeContext: errorText='…' errorDetail='…', apostrophes inside escaped as \'
                            const field = (sName) => ((new RegExp(sName + "='((?:\\\\'|[^'])*)'").exec(sContext) || [])[1] || "")
                                .replace(/\\'/g, "'");
                            const sText = [field("errorText"), field("errorDetail")].filter(Boolean).join(" – ") || sContext;
                            aMessages.push(sCode ? `${sCode}: ${sText}` : sText);
                        }
                        oBusyDialog.close();
                        const sMessage = `Die ePA hat das Dokument ${fileName} abgelehnt.\n\n`
                            + (aMessages.length ? aMessages.join("\n") : "Keine RegistryError-Details gefunden.");
                        if (aMessages.length && aMessages.every(m => m.startsWith("XDSDuplicateDocument"))) {
                            MessageBox.warning(sMessage);
                        } else {
                            MessageBox.error(sMessage);
                        }
                    } else {
                        oBusyDialog.close();
                        MessageBox.error(`Unbekannter Status: ${statusAttr}`);
                    }
                })
                .catch(error => {
                    oBusyDialog.close();
                    MessageBox.error(`Fehler beim Prüfen des Upload-Status: ${error.message}`);
                });
        },
        onCancelUpload: function () {
            const oDialog = this.byId("uploadDialog");
            if (oDialog) {
                oDialog.close();
            }
        },
		onDownloadDocuments: function(oEvent) {
			const sPatientId = this.getView().getBindingContext().getProperty("propstat/prop/displayname");
			fetch("../xds-document/downloadAll/?kvnr="+sPatientId)
				.then(o => o.text())
				.then((text) => {
					MessageToast.show(text);
				});
		},
		onIgInfoPressed: function () {
        	MessageBox.information(
        		"Wählen Sie die medizinische Struktur dieses Dokuments aus (IG = Implementation Guide). " +
        		"Dies hilft dem System, die Datei korrekt einzuordnen und zu validieren."
        	);
        }
	});
}, true);