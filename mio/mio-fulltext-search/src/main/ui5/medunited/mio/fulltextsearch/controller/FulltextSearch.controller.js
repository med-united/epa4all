/**
 * Full-text search over the ePA documents of one patient (mio/mio-fulltext-search/SPEC.md, chapter 4).
 * The hits come from the MHD FHIR API of the ePA document service through epa4all's /mhd proxy and are bound
 * with sap.fhir.model.r4.FHIRModel ("mhd" model: the app's model if it has one, else an own one for /mhd/).
 * Bundle.entry.search (score, snippets) is not part of the resources, so it is kept in the JSON model "search".
 *
 * API for the host page: setPatient(sKvnr), setOpenHandler(fnOpen(oHit)), search(sQuery).
 */
sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/model/json/JSONModel",
	"sap/ui/model/resource/ResourceModel",
	"sap/base/strings/formatMessage",
	"sap/ui/core/format/DateFormat",
	"sap/m/MessageBox",
	"sap/fhir/model/r4/FHIRModel",
	"medunited/mio/fulltextsearch/DocumentSearch"
], function (Controller, JSONModel, ResourceModel, formatMessage, DateFormat, MessageBox, FHIRModel, DocumentSearch) {
	"use strict";

	const PAGE_SIZE = 10;
	const DEFAULT_SERVICE_URL = "/mhd/";

	return Controller.extend("medunited.mio.fulltextsearch.controller.FulltextSearch", {

		formatMessage: formatMessage,

		onInit: function () {
			const oView = this.getView();
			this._oBundleModel = new ResourceModel({ bundleName: "medunited.mio.fulltextsearch.i18n.i18n" });
			oView.setModel(this._oBundleModel, "fulltextI18n");
			oView.setModel(new JSONModel(this._initialState("")), "search");
			this._oDateFormat = DateFormat.getDateTimeInstance({ style: "medium" });
			this._iRequest = 0;
			this._fnOpen = null;
			this._fnOnRequestFailed = this._onRequestFailed.bind(this);
		},

		onExit: function () {
			if (this._oMhdModel) {
				this._oMhdModel.detachRequestFailed(this._fnOnRequestFailed);
			}
			if (this._oOwnModel) {
				this._oOwnModel.destroy();
			}
		},

		_initialState: function (sKvnr) {
			return {
				kvnr: sKvnr,
				query: "",
				sentQuery: "",
				searched: false,
				offset: 0,
				pageSize: PAGE_SIZE,
				count: 0,
				total: 0,
				matches: {},
				error: ""
			};
		},

		_text: function (sKey, aArgs) {
			return this._oBundleModel.getResourceBundle().getText(sKey, aArgs);
		},

		/** FHIRModel of the MHD API: the app's "mhd" model (manifest) or an own one for /mhd/ */
		getMhdModel: function () {
			if (!this._oMhdModel) {
				let oModel = this.getView().getModel("mhd");
				if (!oModel) {
					this._oOwnModel = new FHIRModel(DEFAULT_SERVICE_URL, { defaultQueryParameters: { _total: "accurate" } });
					this.getView().setModel(this._oOwnModel, "mhd");
					oModel = this._oOwnModel;
				}
				this._oMhdModel = oModel;
				oModel.attachRequestFailed(this._fnOnRequestFailed);
			}
			return this._oMhdModel;
		},

		/**
		 * Sets the patient (KVNR) whose ePA is searched. A new patient clears query and hits.
		 * @param {string} sKvnr KVNR
		 */
		setPatient: function (sKvnr) {
			const oSearch = this.getView().getModel("search");
			if (oSearch.getProperty("/kvnr") === sKvnr) {
				return;
			}
			this._iRequest++;
			this.byId("resultList").unbindItems();
			oSearch.setData(this._initialState(sKvnr || ""));
		},

		/** @param {function(object)} fnOpen called with the hit (see onOpenHit) when the user opens a hit */
		setOpenHandler: function (fnOpen) {
			this._fnOpen = fnOpen;
		},

		onSearch: function (oEvent) {
			if (oEvent.getParameter("clearButtonPressed")) {
				return;
			}
			this.search(oEvent.getParameter("query"));
		},

		/**
		 * Starts a search at the first page.
		 * @param {string} sQuery user query; empty lists all documents
		 */
		search: function (sQuery) {
			const oSearch = this.getView().getModel("search");
			oSearch.setProperty("/query", sQuery || "");
			this._loadPage(0);
		},

		onPreviousPage: function () {
			const oSearch = this.getView().getModel("search");
			this._loadPage(Math.max(0, oSearch.getProperty("/offset") - PAGE_SIZE));
		},

		onNextPage: function () {
			const oSearch = this.getView().getModel("search");
			this._loadPage(oSearch.getProperty("/offset") + PAGE_SIZE);
		},

		_loadPage: function (iOffset) {
			const oSearch = this.getView().getModel("search");
			const sKvnr = oSearch.getProperty("/kvnr");
			if (!sKvnr) {
				oSearch.setProperty("/error", this._text("noPatient"));
				return;
			}
			const sQuery = oSearch.getProperty("/query");
			const mParameters = DocumentSearch.buildRequestParameters({ kvnr: sKvnr, query: sQuery, offset: iOffset });
			// FHIRListBinding needs Bundle.total, the ePA only sends it with _total=accurate
			mParameters._total = "accurate";
			const iRequest = ++this._iRequest;
			oSearch.setProperty("/offset", iOffset);
			oSearch.setProperty("/sentQuery", mParameters._content || "");
			oSearch.setProperty("/error", "");
			oSearch.setProperty("/searched", true);

			const oList = this.byId("resultList");
			this.getMhdModel();
			oList.setBusy(true);
			oList.bindItems({
				path: "mhd>/DocumentReference",
				length: PAGE_SIZE,
				parameters: { request: mParameters },
				template: this.byId("resultItem"),
				templateShareable: true,
				events: {
					dataReceived: (oEvent) => {
						if (iRequest !== this._iRequest) {
							return;
						}
						const oBundle = oEvent.getParameter("data") || {};
						oSearch.setProperty("/matches", DocumentSearch.extractMatches(oBundle));
						oSearch.setProperty("/total", oBundle.total || 0);
						oSearch.setProperty("/count", (oBundle.entry || []).length);
						oList.setBusy(false);
					}
				}
			});
		},

		_onRequestFailed: function (oEvent) {
			const oHandle = oEvent.getParameter("requestHandle");
			const oRequest = oHandle && oHandle.getRequest && oHandle.getRequest();
			const sUrl = oHandle && oHandle.getUrl ? oHandle.getUrl() : "";
			if (sUrl && sUrl.indexOf("DocumentReference") < 0) {
				return;
			}
			this.byId("resultList").setBusy(false);
			const oSearch = this.getView().getModel("search");
			oSearch.setProperty("/error", this.describeError(oRequest && oRequest.status, oRequest && oRequest.responseText));
			oSearch.setProperty("/total", 0);
			oSearch.setProperty("/count", 0);
		},

		/**
		 * @param {number} iStatus HTTP status
		 * @param {string} sResponseText body, usually an OperationOutcome of the ePA
		 * @returns {string} message for the user, e.g. "Suche fehlgeschlagen (HTTP 400): MSG_BAD_SYNTAX – ..."
		 */
		describeError: function (iStatus, sResponseText) {
			let sDetails = "";
			try {
				const oOutcome = JSON.parse(sResponseText);
				const oIssue = oOutcome && oOutcome.issue && oOutcome.issue[0];
				if (oIssue) {
					const oCoding = oIssue.details && oIssue.details.coding && oIssue.details.coding[0];
					sDetails = [oCoding && oCoding.code, oCoding && oCoding.display, oIssue.diagnostics]
						.filter(Boolean).join(" – ");
				} else if (oOutcome && (oOutcome.errorCode || oOutcome.message)) {
					sDetails = [oOutcome.errorCode, oOutcome.errorDetail || oOutcome.message].filter(Boolean).join(" – ");
				}
			} catch (e) {
				sDetails = "";
			}
			const sPrefix = iStatus ? this._text("errorStatus", [iStatus]) : this._text("errorPrefix");
			return sDetails ? sPrefix + ": " + sDetails : sPrefix;
		},

		/**
		 * Hands the hit to the host page, which shows the document (XDS uniqueId = masterIdentifier).
		 * @param {sap.ui.base.Event} oEvent press of a result item
		 */
		onOpenHit: function (oEvent) {
			const oContext = oEvent.getSource().getBindingContext("mhd");
			const oResource = oContext && oContext.getObject();
			if (!oResource) {
				return;
			}
			const oHit = this.toHit(oResource);
			if (this._fnOpen) {
				Promise.resolve(this._fnOpen(oHit)).catch((oError) => {
					MessageBox.error(this._text("openFailed", [oError && oError.message || String(oError)]));
				});
			}
		},

		/** @returns {object} { id, uniqueId, title, contentType, url } of a DocumentReference */
		toHit: function (oResource) {
			const oAttachment = DocumentSearch.attachment(oResource) || {};
			return {
				id: oResource.id,
				uniqueId: DocumentSearch.uniqueId(oResource),
				title: DocumentSearch.title(oResource),
				contentType: oAttachment.contentType || "",
				url: oAttachment.url || ""
			};
		},

		onShowSyntaxHelp: function () {
			MessageBox.information(this._text("syntaxHelpText"), { title: this._text("syntaxHelpTitle") });
		},

		formatTitle: function (sAttachmentTitle, sDescription) {
			return sAttachmentTitle || sDescription || "";
		},

		formatMeta: function (sType, sFormat, sDate, sCreation) {
			const sWhen = sDate || sCreation;
			let sDateText = "";
			if (sWhen) {
				const oDate = new Date(sWhen);
				sDateText = isNaN(oDate.getTime()) ? sWhen : this._oDateFormat.format(oDate);
			}
			return [sType, sFormat, sDateText].filter(Boolean).join(" · ");
		},

		formatAuthors: function (vAuthors) {
			const aAuthors = Array.isArray(vAuthors) ? vAuthors : (vAuthors ? Object.values(vAuthors) : []);
			const sAuthors = DocumentSearch.authors(aAuthors);
			return sAuthors ? this._text("authorPrefix", [sAuthors]) : "";
		},

		formatSnippets: function (sId, mMatches) {
			const oMatch = mMatches && mMatches[sId];
			return oMatch ? DocumentSearch.snippetsToHtml(oMatch.snippets) : "";
		},

		formatScore: function (sId, mMatches) {
			const oMatch = mMatches && mMatches[sId];
			const oSearch = this.getView().getModel("search");
			if (!oMatch || !oSearch.getProperty("/sentQuery")) {
				return "";
			}
			const aParts = [];
			if (oMatch.score !== null) {
				aParts.push(this._text("score", [oMatch.score.toFixed(2)]));
			}
			if (oMatch.totalHits) {
				aParts.push(oMatch.totalHits === 1 ? this._text("hitOne") : this._text("hits", [oMatch.totalHits]));
			}
			return aParts.join(" · ");
		},

		formatHitCount: function (iTotal, iOffset, iCount) {
			if (!iTotal) {
				return this._text("hitCount", [0]);
			}
			if (iTotal <= iCount) {
				return this._text("hitCount", [iTotal]);
			}
			return this._text("hitCountRange", [iTotal, iOffset + 1, iOffset + iCount]);
		},

		formatPage: function (iOffset, iPageSize, iTotal) {
			return this._text("pageOf", [Math.floor(iOffset / iPageSize) + 1, Math.max(1, Math.ceil(iTotal / iPageSize))]);
		}
	});
});
