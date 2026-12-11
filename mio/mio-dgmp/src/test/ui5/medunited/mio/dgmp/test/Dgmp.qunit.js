/*
 * View medunited.mio.dgmp.view.Dgmp with a real sap.fhir.model.r4.FHIRModel against a sinon fake FHIR server
 * that answers like the ePA Medication Service of the reference environment (examples/ hold its real answers).
 */
sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"sap/fhir/model/r4/FHIRModel",
	"medunited/mio/dgmp/DgmpFhir"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, FHIRModel, DgmpFhir) {
	"use strict";

	var KVNR = "X110624006";
	var ORGANIZATION = { identifier: { telematikId: "1-SMC-B-Testkarte-883110000141773" }, name: "Praxis Lukas Freiherr HünschTEST-ONLY" };

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/dgmp/examples/" + sName)).then(function (r) {
			return r.json();
		});
	}

	function wait(iMs) {
		return new Promise(function (resolve) {
			setTimeout(resolve, iMs || 50);
		});
	}

	/** waits until fnCondition() is truthy (requests of the FHIRModel are asynchronous) */
	function until(fnCondition, sWhat) {
		var iStart = Date.now();
		return new Promise(function (resolve, reject) {
			(function check() {
				var v = fnCondition();
				if (v) {
					resolve(v);
				} else if (Date.now() - iStart > 5000) {
					reject(new Error("timeout waiting for " + sWhat));
				} else {
					setTimeout(check, 20);
				}
			}());
		});
	}

	function bundle(aResources, aIncluded) {
		return {
			resourceType: "Bundle", type: "searchset", total: aResources.length,
			link: [{ relation: "self", url: "x" }],
			entry: aResources.map(function (r) {
				return { fullUrl: "http://epa4all/fhir/" + r.resourceType + "/" + r.id, resource: r, search: { mode: "match" } };
			}).concat((aIncluded || []).map(function (r) {
				return { fullUrl: "http://epa4all/fhir/" + r.resourceType + "/" + r.id, resource: r, search: { mode: "include" } };
			}))
		};
	}

	/** Fake medication service: state = the eMP entries, medications and statements; records every POST */
	function FakeService(oAddOutput, oStatements) {
		var oEntry = DgmpFhir.outputResource(oAddOutput, "empEntry");
		var oMedication = DgmpFhir.outputResource(oAddOutput, "medication");
		this.entries = [oEntry];
		this.medications = [oMedication].concat(oStatements.entry.filter(function (e) {
			return e.resource.resourceType === "Medication";
		}).map(function (e) {
			return e.resource;
		}));
		this.statements = oStatements.entry.filter(function (e) {
			return e.resource.resourceType === "MedicationStatement";
		}).map(function (e) {
			return e.resource;
		});
		this.chronologyId = "chrono-1";
		this.posts = [];
		this.gets = [];
		this.failNext = undefined;
	}

	FakeService.prototype.medication = function (sReference) {
		return this.medications.find(function (m) {
			return "Medication/" + m.id === sReference;
		});
	};

	FakeService.prototype.respond = function (xhr) {
		var oUrl = new URL(xhr.url, "http://localhost");
		var mQuery = oUrl.searchParams;
		var sPath = decodeURIComponent(oUrl.pathname);
		var that = this;
		var fnJson = function (iStatus, oBody) {
			xhr.respond(iStatus, { "Content-Type": "application/fhir+json" }, JSON.stringify(oBody));
		};
		if (xhr.method === "GET") {
			this.gets.push(sPath + oUrl.search);
			if (mQuery.get("x-insurantid") !== KVNR) {
				fnJson(400, { resourceType: "OperationOutcome", issue: [{ diagnostics: "x-insurantid missing" }] });
			} else if (sPath === "/fhir/MedicationRequest") {
				var aStatus = (mQuery.get("status") || "").split(",");
				var aEntries = this.entries.filter(function (e) {
					return aStatus.indexOf(e.status) >= 0;
				});
				fnJson(200, bundle(aEntries, aEntries.map(function (e) {
					return that.medication(e.medicationReference.reference);
				})));
			} else if (sPath === "/fhir/MedicationStatement") {
				var aStatements = mQuery.get("based-on-emp") ? [] : this.statements;
				fnJson(200, bundle(aStatements, aStatements.map(function (s) {
					return that.medication(s.medicationReference.reference);
				}).filter(Boolean)));
			} else if (sPath === "/fhir/Provenance" && mQuery.get("is-emp-chronology")) {
				fnJson(200, bundle(this.chronologyId ? [{
					resourceType: "Provenance", id: this.chronologyId, recorded: "2026-12-10T10:00:00Z",
					target: [{ reference: "MedicationRequest/x/_history/1" }],
					agent: [{ who: { display: ORGANIZATION.name } }]
				}] : []));
			} else if (sPath === "/fhir/Provenance") {
				fnJson(200, bundle([]));
			} else {
				fnJson(404, { resourceType: "OperationOutcome", issue: [{ diagnostics: "unknown " + sPath }] });
			}
			return;
		}
		var oBody = xhr.requestBody ? JSON.parse(xhr.requestBody) : undefined;
		this.posts.push({ path: sPath, query: oUrl.search, headers: xhr.requestHeaders, body: oBody });
		if (this.failNext) {
			var oFail = this.failNext;
			this.failNext = undefined;
			fnJson(oFail.status, oFail.body);
			return;
		}
		var fnParam = function (sName) {
			return oBody.parameter.find(function (p) {
				return p.name === sName;
			});
		};
		var iVersion = 0;
		if (sPath === "/fhir/$add-emp-entry" || sPath === "/fhir/$update-emp-entry") {
			var oEmp = DgmpFhir.clone(fnParam("empEntry").resource);
			var oMedPart = fnParam("medication");
			var oMed;
			if (sPath === "/fhir/$add-emp-entry") {
				oEmp.id = "emp-" + (this.entries.length + 1);
				oEmp.identifier = [{ system: DgmpFhir.SYSTEM.empIdentifier, value: oEmp.id }];
				oMed = oMedPart.part[0].resource ? DgmpFhir.clone(oMedPart.part[0].resource) : this.medication(oMedPart.part[0].valueReference.reference);
				if (oMedPart.part[0].resource) {
					oMed.id = "med-" + oEmp.id;
					this.medications.push(oMed);
				}
				oEmp.medicationReference = { reference: "Medication/" + oMed.id };
				oEmp.meta = { versionId: "1" };
				this.entries.push(oEmp);
			} else {
				var iIndex = this.entries.findIndex(function (e) {
					return e.id === oEmp.id;
				});
				iVersion = Number(this.entries[iIndex].meta.versionId) + 1;
				oEmp.meta = { versionId: String(iVersion) };
				this.entries[iIndex] = oEmp;
				oMed = this.medication(oEmp.medicationReference.reference);
			}
			this.chronologyId = "chrono-" + (this.posts.length + 1);
			fnJson(200, { resourceType: "Parameters", id: "out-" + this.posts.length, parameter: [
				{ name: "empEntry", resource: oEmp }, { name: "medication", resource: oMed }
			] });
		} else if (sPath === "/fhir/MedicationStatement/$add-eml-entry") {
			var oSt = DgmpFhir.clone(fnParam("medicationStatement").resource);
			var oNewMed = DgmpFhir.clone(fnParam("medication").resource);
			oNewMed.id = "eml-med-" + this.posts.length;
			oSt.id = "eml-" + this.posts.length;
			oSt.meta = { versionId: "1" };
			oSt.medicationReference = { reference: "Medication/" + oNewMed.id };
			this.medications.push(oNewMed);
			this.statements.push(oSt);
			fnJson(200, { resourceType: "Parameters", id: "out-" + this.posts.length, parameter: [
				{ name: "medicationStatement", resource: oSt }, { name: "medication", resource: oNewMed }
			] });
		} else if (/\$link-emp$|\$cancel-eml-entry$|\$unlink-emp$/.test(sPath)) {
			fnJson(200, { resourceType: "Parameters", id: "out-" + this.posts.length, parameter: [] });
		} else {
			fnJson(404, { resourceType: "OperationOutcome", issue: [{ diagnostics: "unknown operation " + sPath }] });
		}
	};

	QUnit.module("Dgmp view with FHIRModel", {
		beforeEach: function () {
			var that = this;
			this.oMessageBoxError = sinon.stub(MessageBox, "error");
			this.oToast = sinon.stub(MessageToast, "show");
			this.aStubs = [this.oMessageBoxError, this.oToast];
			this.oLoadOrganization = sinon.spy(function () {
				return Promise.resolve(ORGANIZATION);
			});
			return Promise.all([example("add-emp-entry-output.json"), example("medication-statement-searchset.json")]).then(function (a) {
				that.oService = new FakeService(a[0], a[1]);
				that.oServer = sinon.fakeServer.create();
				that.oServer.autoRespond = true;
				that.oServer.autoRespondAfter = 1;
				that.oServer.respondWith(function (xhr) {
					that.oService.respond(xhr);
				});
				// only the FHIR requests go to the fake server
				that.oServer.xhr.useFilters = true;
				that.oServer.xhr.addFilter(function (sMethod, sUrl) {
					return sUrl.indexOf("/fhir/") < 0;
				});
				that.oModel = new FHIRModel("/fhir/");
				return XMLView.create({ viewName: "medunited.mio.dgmp.view.Dgmp" });
			}).then(function (oView) {
				that.oView = oView;
				that.oController = oView.getController();
				oView.placeAt("content");
				return that.oController.start({
					patient: { identifier: { kvid10: KVNR }, name: { given: "Lukas", family: "Dåmmer-Ørsted" } },
					fhirModel: that.oModel,
					loadOrganization: that.oLoadOrganization
				});
			}).then(function () {
				return until(function () {
					return that.oView.byId("emlTable").getItems().length === 4 && that.oView.byId("empActiveTable").getItems().length === 1;
				}, "tables");
			});
		},
		afterEach: function () {
			this.oView.destroy();
			this.oServer.restore();
			this.aStubs.forEach(function (oStub) {
				oStub.restore();
			});
		}
	});

	QUnit.test("lists: eMP groups and eML with the display rules, every request carries the KVNR", function (assert) {
		var oView = this.oView;
		var aCells = oView.byId("empActiveTable").getItems()[0].getCells();
		assert.strictEqual(aCells[0].getTitle(), "Probe Ramipril 5 mg", "medication of the _include");
		assert.strictEqual(aCells[0].getText(), "Ramipril 5 mg / 1 Tbl. · Tabletten");
		assert.strictEqual(aCells[1].getText(), "1-0-0-0 Stück");
		assert.strictEqual(aCells[2].getTitle(), "Bluthochdruck");
		assert.strictEqual(aCells[5].getText(), "aktiv");
		assert.strictEqual(oView.byId("empOnHoldTable").getItems().length, 0);
		assert.strictEqual(oView.getModel("view").getProperty("/count/eml"), 4);
		var aEml = oView.byId("emlTable").getItems()[0].getCells();
		assert.strictEqual(aEml[0].getText(), "07.12.2026");
		assert.strictEqual(aEml[1].getTitle(), "Ibuprofen Atid 600mg 10 ST");
		assert.strictEqual(aEml[3].getText(), "Verordnung");
		assert.notOk(aEml[5].getItems()[2].getVisible(), "prescriptions cannot be cancelled here");
		assert.ok(this.oService.gets.every(function (s) {
			return s.indexOf("x-insurantid=" + KVNR) > 0;
		}), "x-insurantid on every GET");
		assert.ok(this.oService.gets.some(function (s) {
			return /MedicationRequest\?.*context=EMP/.test(s) && /_include=MedicationRequest(%3A|:)medication/.test(s);
		}), "eMP search with context=EMP and _include");
		assert.strictEqual(this.oLoadOrganization.callCount, 0, "reading needs no card access");
	});

	QUnit.test("create an eMP entry: $add-emp-entry with chronology id and X-Requesting-Organization", function (assert) {
		var that = this;
		var oController = this.oController;
		var oEdit = this.oView.getModel("edit");
		oController.onCreateEmp();
		assert.strictEqual(this.oView.getModel("view").getProperty("/mode"), "create");
		oEdit.setProperty("/medication/code/text", "Metoprolol 47,5 mg Retardtabletten");
		oEdit.setProperty("/medication/ingredient/0/itemCodeableConcept/text", "Metoprololsuccinat");
		oEdit.setProperty("/medication/ingredient/0/strength/numerator/value", "47.5");
		oEdit.setProperty("/medication/ingredient/0/strength/numerator/unit", "mg");
		oEdit.setProperty("/medication/form/coding/0/code", "RET");
		oEdit.setProperty("/dosage/morning", "1");
		oEdit.setProperty("/dosage/evening", "0,5");
		oController.onDosageChange();
		assert.strictEqual(oEdit.getProperty("/dosageRendered"), "1-0-0,5-0 Stück");
		oEdit.setProperty("/medicationRequest/extension/1/valueString", "Herzschutz");
		oEdit.setProperty("/medicationRequest/reasonCode/0/coding/0/code", "I25.9");
		oEdit.setProperty("/medicationRequest/reasonCode/0/coding/0/display", "Chronische ischämische Herzkrankheit");
		oEdit.setProperty("/medicationRequest/note/0/text", "Puls kontrollieren");
		return oController.onSave().then(function () {
			var oPost = that.oService.posts[0];
			assert.strictEqual(oPost.path, "/fhir/$add-emp-entry");
			assert.ok(oPost.query.indexOf("x-insurantid=" + KVNR) >= 0);
			assert.ok(oPost.headers["Content-Type"].indexOf("application/fhir+json") === 0);
			var oOrganization = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(oPost.headers["X-Requesting-Organization"]), function (c) {
				return c.charCodeAt(0);
			})));
			assert.strictEqual(oOrganization.identifier[0].value, ORGANIZATION.identifier.telematikId);
			assert.strictEqual(oPost.body.parameter[0].valueId, "chrono-1", "acknowledgedChronologyId");
			var oMed = oPost.body.parameter[1].part[0].resource;
			assert.strictEqual(oMed.ingredient[0].strength.numerator.value, 47.5);
			assert.strictEqual(oMed.form.coding[0].code, "RET");
			var oMr = oPost.body.parameter[2].resource;
			assert.strictEqual(oMr.medicationReference.reference, "Medication/" + oMed.id);
			assert.strictEqual(oMr.dosageInstruction.length, 2);
			assert.strictEqual(DgmpFhir.dosageText(oMr), "1-0-0,5-0 Stück");
			assert.strictEqual(DgmpFhir.reasonCodeText(oMr), "I25.9 Chronische ischämische Herzkrankheit");
			assert.strictEqual(oMr.reasonCode[0].coding[0].version, String(new Date().getFullYear()), "CodingICD10GM.version is mandatory");
			assert.strictEqual(DgmpFhir.noteText(oMr), "Puls kontrollieren");
			assert.strictEqual(that.oView.getModel("view").getProperty("/mode"), "display", "entry page shows the saved entry");
			assert.strictEqual(that.oView.getModel("view").getProperty("/entry/name"), "Metoprolol 47,5 mg Retardtabletten");
			assert.strictEqual(that.oLoadOrganization.callCount, 1);
			return until(function () {
				return that.oView.byId("empActiveTable").getItems().length === 2;
			}, "reloaded eMP");
		}).then(function () {
			assert.ok(true, "list reloaded with the new entry");
		});
	});

	QUnit.test("validation: no write without medication name and dosage", function (assert) {
		this.oController.onCreateEmp();
		var that = this;
		return this.oController.onSave().then(function () {
			assert.strictEqual(that.oService.posts.length, 0);
			assert.ok(that.oMessageBoxError.calledOnce);
		});
	});

	QUnit.test("change an entry: $update-emp-entry with the full resource and the eMP identifier", function (assert) {
		var that = this;
		var oController = this.oController;
		oController._showEntry("01a262b0-2e64-7140-80ee-5f2459c996a4");
		assert.strictEqual(this.oView.getModel("view").getProperty("/entry/dosage"), "1-0-0-0 Stück");
		oController.onEdit();
		var oEdit = this.oView.getModel("edit");
		assert.strictEqual(oEdit.getProperty("/dosage/morning"), "1");
		oEdit.setProperty("/dosage/morning", "2");
		oEdit.setProperty("/medicationRequest/extension/2/valueAnnotation/text", "Nach dem Frühstück");
		return oController.onSave().then(function () {
			var oPost = that.oService.posts[0];
			assert.strictEqual(oPost.path, "/fhir/$update-emp-entry");
			assert.deepEqual(oPost.body.parameter.map(function (p) {
				return p.name;
			}), ["acknowledgedChronologyId", "medicationPlanIdentifier", "empEntry"]);
			assert.strictEqual(oPost.body.parameter[1].valueIdentifier.value, "01a262b0-2e64-7140-80ee-5f2459c996a4");
			var oMr = oPost.body.parameter[2].resource;
			assert.strictEqual(oMr.id, "01a262b0-2e64-7140-80ee-5f2459c996a4");
			assert.strictEqual(DgmpFhir.dosageText(oMr), "2-0-0-0 Stück");
			assert.strictEqual(DgmpFhir.patientNoteText(oMr), "Nach dem Frühstück");
			assert.strictEqual(that.oView.getModel("view").getProperty("/entry/dosage"), "2-0-0-0 Stück", "detail shows the new version");
		});
	});

	QUnit.test("pause, finish (Nein = abgebrochen) via $update-emp-entry status", function (assert) {
		var that = this;
		var oController = this.oController;
		var sId = "01a262b0-2e64-7140-80ee-5f2459c996a4";
		oController._showEntry(sId);
		this.aStubs.push(sinon.stub(MessageBox, "confirm", function (sText, mOptions) {
			mOptions.onClose(MessageBox.Action.NO);
		}));
		return oController._changeStatus("on-hold").then(function () {
			assert.strictEqual(that.oService.posts[0].body.parameter[2].resource.status, "on-hold");
			assert.strictEqual(that.oView.getModel("view").getProperty("/entry/statusText"), "pausiert");
			return until(function () {
				return that.oView.byId("empOnHoldTable").getItems().length === 1;
			}, "paused group");
		}).then(function () {
			return oController.onFinish();
		}).then(function () {
			var oLast = that.oService.posts[1];
			assert.strictEqual(oLast.body.parameter[2].resource.status, "stopped", "Nein -> abgebrochen");
			assert.strictEqual(oLast.body.parameter[0].valueId, "chrono-2", "current chronology id read before each write");
		});
	});

	QUnit.test("chronology conflict: read the chronology again and retry once", function (assert) {
		var that = this;
		var oController = this.oController;
		oController._showEntry("01a262b0-2e64-7140-80ee-5f2459c996a4");
		return example("chronology-conflict-operation-outcome.json").then(function (oOutcome) {
			that.oService.failNext = { status: 409, body: oOutcome };
			return oController._changeStatus("on-hold");
		}).then(function () {
			assert.strictEqual(that.oService.posts.length, 2, "second attempt");
			assert.strictEqual(that.oMessageBoxError.callCount, 0);
		});
	});

	QUnit.test("error of the ePA is shown with its OperationOutcome", function (assert) {
		var that = this;
		var oController = this.oController;
		oController._showEntry("01a262b0-2e64-7140-80ee-5f2459c996a4");
		return example("missing-organization-operation-outcome.json").then(function (oOutcome) {
			that.oService.failNext = { status: 422, body: oOutcome };
			return oController._changeStatus("on-hold");
		}).then(function () {
			assert.ok(that.oMessageBoxError.calledOnce);
			assert.ok(that.oMessageBoxError.firstCall.args[0].indexOf("SVC_ORG_HEADER_PROFILE_MISMATCH") > 0, that.oMessageBoxError.firstCall.args[0]);
			assert.ok(that.oView.getModel("view").getProperty("/lastError").indexOf("HTTP 422") === 0);
		});
	});

	QUnit.test("Nachtrag with eMP entry: $add-eml-entry, $add-emp-entry with reference, $link-emp", function (assert) {
		var that = this;
		var oController = this.oController;
		var oEdit = this.oView.getModel("edit");
		oController.onOpenAddEml();
		oEdit.setProperty("/medication/code/text", "Ibuprofen 400 mg");
		oEdit.setProperty("/dosage/mode", "text");
		oEdit.setProperty("/dosage/text", "bei Bedarf 1 Tablette");
		oEdit.setProperty("/addToEmp", true);
		oEdit.setProperty("/reason", "Kopfschmerzen");
		return oController.onAddEml().then(function () {
			var aPaths = that.oService.posts.map(function (p) {
				return p.path;
			});
			assert.deepEqual(aPaths, ["/fhir/MedicationStatement/$add-eml-entry", "/fhir/$add-emp-entry", "/fhir/MedicationStatement/eml-1/$link-emp"]);
			var oStatement = that.oService.posts[0].body.parameter[0].resource;
			assert.strictEqual(DgmpFhir.context(oStatement), "MANUAL");
			assert.deepEqual(oStatement.dosage, [{ text: "bei Bedarf 1 Tablette" }]);
			var oAdd = that.oService.posts[1].body;
			assert.deepEqual(oAdd.parameter[1].part[0].valueReference, { reference: "Medication/eml-med-1" }, "reference to the new Medication");
			assert.strictEqual(DgmpFhir.reasonText(oAdd.parameter[2].resource), "Kopfschmerzen");
			var oLink = that.oService.posts[2].body;
			assert.strictEqual(oLink.parameter[0].name, "acknowledgedChronologyId", "the link changes the eMP: chronology id required");
			assert.strictEqual(oLink.parameter[1].valueIdentifier.value, "emp-2");
			return until(function () {
				return !that.oView.byId("addEmlDialog").isOpen();
			}, "dialog closed");
		}).then(function () {
			assert.ok(true, "dialog closed after the write");
		});
	});

	QUnit.test("Fehlerhafter Eintrag: $cancel-eml-entry on a Nachtrag", function (assert) {
		var that = this;
		var oController = this.oController;
		var oItem = this.oView.byId("emlTable").getItems()[0];
		this.aStubs.push(sinon.stub(MessageBox, "warning", function (sText, mOptions) {
			mOptions.onClose(MessageBox.Action.OK);
		}));
		return oController.onCancelEml({ getSource: function () {
			return oItem;
		} }).then(function () {
			var sId = oItem.getBindingContext("fhir").getProperty("id");
			assert.strictEqual(that.oService.posts[0].path, "/fhir/MedicationStatement/" + sId + "/$cancel-eml-entry");
			assert.strictEqual(that.oService.posts[0].body, undefined, "no body");
		});
	});

	QUnit.test("In eMP übernehmen: $add-emp-entry referencing the eML medication, then $link-emp", function (assert) {
		var that = this;
		var oController = this.oController;
		var oItem = this.oView.byId("emlTable").getItems()[0];
		var oStatement = oItem.getBindingContext("fhir").getObject();
		oController.onTakeOverToEmp({ getSource: function () {
			return oItem;
		} });
		var oEdit = this.oView.getModel("edit");
		assert.strictEqual(oEdit.getProperty("/medicationMode"), "reference");
		assert.strictEqual(oEdit.getProperty("/dosage/mode"), "text", "statement dosage 1-1-1 as free text");
		assert.strictEqual(this.oView.getModel("view").getProperty("/entry/name"), "Ibuprofen Atid 600mg 10 ST");
		return nextUIUpdate().then(function () {
			return oController.onSave();
		}).then(function () {
			assert.strictEqual(that.oService.posts[0].path, "/fhir/$add-emp-entry");
			assert.deepEqual(that.oService.posts[0].body.parameter[1].part[0].valueReference, oStatement.medicationReference);
			assert.strictEqual(that.oService.posts[1].path, "/fhir/MedicationStatement/" + oStatement.id + "/$link-emp");
			return wait(50);
		});
	});
});
