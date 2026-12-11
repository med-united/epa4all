sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/fhir/model/r4/FHIRModel",
	"sap/ui/thirdparty/sinon-4"
], function (XMLView, FHIRModel, sinon) {
	"use strict";

	const KVNR = "X110485291";
	const mFixtures = {};

	function loadFixtures() {
		return Promise.all(["search-page1.json", "search-page2.json", "search-empty.json", "bad-syntax.json"].map(function (sName) {
			return fetch(sap.ui.require.toUrl("medunited/mio/fulltextsearch/test/data/" + sName))
				.then(function (oResponse) {
					return oResponse.text();
				})
				.then(function (sText) {
					mFixtures[sName] = sText;
				});
		}));
	}

	function waitFor(fnCondition, sWhat) {
		return new Promise(function (resolve, reject) {
			const iStart = Date.now();
			(function check() {
				let vResult;
				try {
					vResult = fnCondition();
				} catch (e) {
					vResult = false;
				}
				if (vResult) {
					resolve(vResult);
				} else if (Date.now() - iStart > 10000) {
					reject(new Error("timeout waiting for " + sWhat));
				} else {
					setTimeout(check, 50);
				}
			}());
		});
	}

	function query(sUrl) {
		const oUrl = new URL(sUrl, window.location.href);
		const mQuery = {};
		oUrl.searchParams.forEach(function (sValue, sKey) {
			mQuery[sKey] = sValue;
		});
		return { path: oUrl.pathname, query: mQuery };
	}

	QUnit.module("FulltextSearch view", {
		before: loadFixtures,
		beforeEach: function () {
			this.aRequests = [];
			this.fnRespond = null;
			sinon.FakeXMLHttpRequest.useFilters = true;
			// only the MHD API is faked, i18n and modules are loaded for real
			this.fnFilter = function (sMethod, sUrl) {
				return sUrl.indexOf("/mhd/") < 0;
			};
			sinon.FakeXMLHttpRequest.addFilter(this.fnFilter);
			this.oServer = sinon.fakeServer.create();
			this.oServer.autoRespond = true;
			this.oServer.autoRespondAfter = 10;
			this.oServer.respondWith(/\/mhd\/.*/, (oXhr) => {
				this.aRequests.push(query(oXhr.url));
				const oAnswer = this.fnRespond(query(oXhr.url).query);
				oXhr.respond(oAnswer[0], { "Content-Type": "application/fhir+json" }, oAnswer[1]);
			});
			this.oModel = new FHIRModel("/mhd/", { defaultQueryParameters: { _total: "accurate" } });
			return XMLView.create({ viewName: "medunited.mio.fulltextsearch.view.FulltextSearch" }).then((oView) => {
				this.oView = oView;
				oView.setModel(this.oModel, "mhd");
				oView.placeAt("content");
				this.oController = oView.getController();
				this.oList = oView.byId("resultList");
			});
		},
		afterEach: function () {
			this.oView.destroy();
			this.oModel.destroy();
			this.oServer.restore();
			sinon.FakeXMLHttpRequest.filters = sinon.FakeXMLHttpRequest.filters.filter((f) => f !== this.fnFilter);
		}
	});

	QUnit.test("search sends the MHD parameters and shows the hits with snippets", function (assert) {
		this.fnRespond = () => [200, mFixtures["search-page1.json"]];
		this.oController.setPatient(KVNR);
		this.oController.search("Diabetes Insulin");
		return waitFor(() => this.oList.getItems().length === 2, "2 hits").then(() => {
			const oRequest = this.aRequests[0];
			assert.strictEqual(oRequest.path, "/mhd/DocumentReference");
			assert.strictEqual(oRequest.query["patient.identifier"], "http://fhir.de/sid/gkv/kvid-10|" + KVNR);
			assert.strictEqual(oRequest.query.status, "current");
			assert.strictEqual(oRequest.query._content, "Diabetes AND Insulin", "query normalized");
			assert.strictEqual(oRequest.query._count, "10");
			assert.strictEqual(oRequest.query._total, "accurate");
			assert.strictEqual(oRequest.query["x-insurantid"], KVNR);
			assert.notOk("_offset" in oRequest.query, "first page");
			return waitFor(() => this.oList.getDomRef() && this.oList.getDomRef().innerText.indexOf("Relevanz 6.35") >= 0, "rendered");
		}).then(() => {
			const sText = this.oList.getDomRef().innerText;
			assert.ok(sText.indexOf("12 Treffer, angezeigt 1–2") >= 0, "header");
			assert.ok(sText.indexOf("dmp-dm2-ee-full.xml") >= 0, "title");
			assert.ok(sText.indexOf("eDMP Diabetes mellitus Typ 2 (gematik)") >= 0, "format");
			assert.ok(sText.indexOf("Autor: Topp-Glücklich, Hans") >= 0, "author without \"null\"");
			assert.ok(sText.indexOf("Relevanz 6.35 · 2 Fundstellen") >= 0, "score and matches");
			assert.ok(sText.indexOf("Relevanz 5.16 · 1 Fundstelle") >= 0, "singular");
			const aStrong = this.oList.getDomRef().querySelectorAll(".mioFulltextSnippet strong");
			assert.strictEqual(aStrong[0].textContent, "Diabetes", "match highlighted");
			assert.ok(sText.indexOf("& <Tabletten>") >= 0, "snippet text escaped, not interpreted");
			assert.strictEqual(this.oView.byId("queryInfo").getVisible(), true, "normalized query shown");
			assert.strictEqual(this.oView.byId("nextPage").getEnabled(), true);
			assert.strictEqual(this.oView.byId("previousPage").getEnabled(), false);
		});
	});

	QUnit.test("paging requests _offset and shows the second page", function (assert) {
		this.fnRespond = (mQuery) => [200, mQuery._offset === "10" ? mFixtures["search-page2.json"] : mFixtures["search-page1.json"]];
		this.oController.setPatient(KVNR);
		this.oController.search("Diabetes");
		return waitFor(() => this.oList.getItems().length === 2, "page 1").then(() => {
			this.oController.onNextPage();
			return waitFor(() => this.oList.getItems().length === 1, "page 2");
		}).then(() => {
			assert.strictEqual(this.aRequests[1].query._offset, "10");
			assert.strictEqual(this.aRequests[1].query._content, "Diabetes");
			return waitFor(() => this.oList.getDomRef().innerText.indexOf("nfd-full.xml") >= 0, "rendered page 2");
		}).then(() => {
			assert.ok(this.oList.getDomRef().innerText.indexOf("12 Treffer, angezeigt 11–11") >= 0, "header page 2");
			assert.strictEqual(this.oView.getModel("search").getProperty("/offset"), 10);
			assert.strictEqual(this.oView.byId("nextPage").getEnabled(), false);
			assert.strictEqual(this.oView.byId("previousPage").getEnabled(), true);
			this.oController.onPreviousPage();
			return waitFor(() => this.aRequests.length === 3, "back to page 1");
		}).then(() => {
			assert.notOk("_offset" in this.aRequests[2].query, "first page again");
		});
	});

	QUnit.test("an OperationOutcome of the ePA is shown as error", function (assert) {
		this.fnRespond = () => [400, mFixtures["bad-syntax.json"]];
		this.oController.setPatient(KVNR);
		this.oController.search("(Diabetes");
		const oStrip = this.oView.byId("errorStrip");
		return waitFor(() => oStrip.getVisible(), "error").then(() => {
			assert.strictEqual(oStrip.getText(),
				"Suche fehlgeschlagen (HTTP 400): MSG_BAD_SYNTAX – Bad Syntax in _content – full-text search query is invalid: Invalid query syntax");
			assert.strictEqual(this.oList.getBusy(), false);
			assert.strictEqual(this.oList.getVisible(), false, "no empty hit list below the error");
		});
	});

	QUnit.test("no hits", function (assert) {
		this.fnRespond = () => [200, mFixtures["search-empty.json"]];
		this.oController.setPatient(KVNR);
		this.oController.search("Impfng");
		return waitFor(() => this.aRequests.length === 1 && !this.oList.getBusy(), "answer").then(() => {
			return waitFor(() => this.oList.getDomRef() && this.oList.getDomRef().innerText.indexOf("Keine Treffer") >= 0, "no data text");
		}).then(() => {
			assert.ok(this.oList.getDomRef().innerText.indexOf("0 Treffer") >= 0);
			assert.strictEqual(this.oView.byId("pagingToolbar").getVisible(), false);
		});
	});

	QUnit.test("empty query lists all documents (MHD search without _content)", function (assert) {
		this.fnRespond = () => [200, mFixtures["search-page1.json"]];
		this.oController.setPatient(KVNR);
		this.oController.search("");
		return waitFor(() => this.oList.getItems().length === 2, "hits").then(() => {
			assert.notOk("_content" in this.aRequests[0].query);
			assert.strictEqual(this.oView.byId("queryInfo").getVisible(), false);
		});
	});

	QUnit.test("opening a hit passes the XDS uniqueId to the host page", function (assert) {
		this.fnRespond = () => [200, mFixtures["search-page1.json"]];
		const aOpened = [];
		this.oController.setOpenHandler((oHit) => aOpened.push(oHit));
		this.oController.setPatient(KVNR);
		this.oController.search("Diabetes");
		return waitFor(() => this.oList.getItems().length === 2, "hits").then(() => {
			this.oList.getItems()[1].firePress();
			assert.deepEqual(aOpened, [{
				id: "d62b23fc-a99d-4fab-8458-903b4440692a",
				uniqueId: "2.25987654321098765432109.2222222222222222222",
				title: "dmp-dm1-ee-full.xml",
				contentType: "application/hl7-v3",
				url: "http://epa4all/epa/mhd/retrieve/v1/content/d62b23fc-a99d-4fab-8458-903b4440692a.xml"
			}]);
		});
	});

	QUnit.test("another patient clears the hits, no search without patient", function (assert) {
		this.fnRespond = () => [200, mFixtures["search-page1.json"]];
		this.oController.setPatient(KVNR);
		this.oController.search("Diabetes");
		return waitFor(() => this.oList.getItems().length === 2, "hits").then(() => {
			this.oController.setPatient("X110486750");
			assert.strictEqual(this.oList.getItems().length, 0);
			assert.strictEqual(this.oView.getModel("search").getProperty("/query"), "");
			this.oController.setPatient("");
			this.oController.search("Diabetes");
			assert.strictEqual(this.oView.byId("errorStrip").getText(), "Kein Patient ausgewählt");
			assert.strictEqual(this.aRequests.length, 1);
		});
	});
});
