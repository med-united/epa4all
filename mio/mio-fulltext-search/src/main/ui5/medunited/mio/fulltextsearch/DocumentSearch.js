/**
 * UI-free helpers of the full-text search (mio/mio-fulltext-search/SPEC.md, chapter 3):
 * request parameters of the MHD DocumentReference search, query normalization, and the mapping of a
 * search result Bundle entry to the data a hit shows.
 */
sap.ui.define([], function () {
	"use strict";

	const KVID_SYSTEM = "http://fhir.de/sid/gkv/kvid-10";
	const EXT_SNIPPET = "https://profiles.ihe.net/ITI/MHD/StructureDefinition/ihe-full-text-search-match-snippet";
	const EXT_TOTAL_HITS = "https://profiles.ihe.net/ITI/MHD/StructureDefinition/ihe-full-text-search-match-total-hits";
	const OPERATORS = ["AND", "OR", "NOT"];

	function tokenize(sQuery) {
		const aTokens = [];
		const oRegex = /"[^"]*"?|[^\s"]+/g;
		let oMatch;
		while ((oMatch = oRegex.exec(sQuery)) !== null) {
			let sToken = oMatch[0];
			if (sToken.startsWith("\"") && (sToken.length === 1 || !sToken.endsWith("\""))) {
				sToken += "\""; // close an open phrase
			}
			if (sToken !== "\"\"") {
				aTokens.push(sToken);
			}
		}
		return aTokens;
	}

	function escapeHtml(s) {
		return String(s).replace(/[&<>"']/g, function (c) {
			return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
		});
	}

	function firstCoding(oCodeableConcept) {
		const oCoding = oCodeableConcept && oCodeableConcept.coding && oCodeableConcept.coding[0];
		return oCoding ? (oCoding.display || oCoding.code || "") : (oCodeableConcept && oCodeableConcept.text) || "";
	}

	const DocumentSearch = {

		KVID_SYSTEM: KVID_SYSTEM,
		EXT_SNIPPET: EXT_SNIPPET,
		EXT_TOTAL_HITS: EXT_TOTAL_HITS,

		/**
		 * Brings a user query into the syntax of the ePA full-text search: terms and "phrases" have to be joined by
		 * AND or OR (the ePA answers "Diabetes Insulin" with 400 MSG_BAD_SYNTAX), NOT only works after AND
		 * ("Diabetes AND NOT Insulin"). Operators are recognized in upper case only, as in the IG.
		 * @param {string} sQuery user input
		 * @returns {string} query for _content, "" if there is nothing to search for
		 */
		normalizeQuery: function (sQuery) {
			const aTokens = tokenize((sQuery || "").trim());
			const aResult = [];
			aTokens.forEach(function (sToken) {
				const bOperator = OPERATORS.indexOf(sToken) >= 0;
				const sPrevious = aResult[aResult.length - 1];
				const bPreviousOperator = sPrevious === undefined || OPERATORS.indexOf(sPrevious) >= 0;
				if (bOperator) {
					if (sToken === "NOT") {
						if (sPrevious !== undefined && !bPreviousOperator) {
							aResult.push("AND");
						}
						if (sPrevious !== "NOT") {
							aResult.push("NOT");
						}
					} else if (!bPreviousOperator) {
						aResult.push(sToken);
					}
					return;
				}
				if (!bPreviousOperator) {
					aResult.push("AND");
				}
				aResult.push(sToken);
			});
			while (aResult.length && OPERATORS.indexOf(aResult[aResult.length - 1]) >= 0) {
				aResult.pop();
			}
			return aResult.join(" ");
		},

		/**
		 * Query parameters of GET [base]/DocumentReference (MHD IG 1.1.2, "Find Document References"):
		 * patient.identifier and status are mandatory for the client, _content is the full-text search.
		 * x-insurantid is consumed by epa4all (header of the ePA request), not forwarded as parameter.
		 * @param {object} mSearch { kvnr, query, offset, count }
		 * @returns {object} map of query parameters
		 */
		buildRequestParameters: function (mSearch) {
			const mParameters = {
				"patient.identifier": KVID_SYSTEM + "|" + mSearch.kvnr,
				"status": "current",
				"x-insurantid": mSearch.kvnr
			};
			const sQuery = DocumentSearch.normalizeQuery(mSearch.query);
			if (sQuery) {
				mParameters._content = sQuery;
			}
			if (mSearch.offset) {
				mParameters._offset = String(mSearch.offset);
			}
			return mParameters;
		},

		/**
		 * @param {object} oBundle searchset Bundle of the ePA
		 * @returns {object} map DocumentReference id -> { score, totalHits, snippets[] } from Bundle.entry.search
		 */
		extractMatches: function (oBundle) {
			const mMatches = {};
			((oBundle && oBundle.entry) || []).forEach(function (oEntry) {
				const oResource = oEntry.resource;
				if (!oResource || oResource.resourceType !== "DocumentReference") {
					return;
				}
				const oSearch = oEntry.search || {};
				const aExtensions = oSearch.extension || [];
				const oTotal = aExtensions.find(function (oExt) {
					return oExt.url === EXT_TOTAL_HITS;
				});
				const aSnippets = [];
				aExtensions.filter(function (oExt) {
					return oExt.url === EXT_SNIPPET;
				}).forEach(function (oExt) {
					(oExt.extension || []).forEach(function (oPart) {
						if (oPart.url === "snippet" && oPart.valueString) {
							aSnippets.push(oPart.valueString);
						}
					});
				});
				mMatches[oResource.id] = {
					score: typeof oSearch.score === "number" ? oSearch.score : null,
					totalHits: oTotal ? oTotal.valueInteger : null,
					snippets: aSnippets
				};
			});
			return mMatches;
		},

		/**
		 * HTML for sap.m.FormattedText: everything is escaped, the <mark> of the ePA becomes <strong>
		 * (FormattedText does not allow mark).
		 * @param {string[]} aSnippets snippets of one hit
		 * @returns {string} HTML
		 */
		snippetsToHtml: function (aSnippets) {
			return (aSnippets || []).map(function (sSnippet) {
				return "<p>… " + escapeHtml(sSnippet)
					.replace(/&lt;mark&gt;/g, "<strong>")
					.replace(/&lt;\/mark&gt;/g, "</strong>") + " …</p>";
			}).join("");
		},

		/** @returns {string} XDS uniqueId of the document (masterIdentifier, without urn:oid:) */
		uniqueId: function (oDocumentReference) {
			const sValue = oDocumentReference && oDocumentReference.masterIdentifier && oDocumentReference.masterIdentifier.value;
			return sValue ? sValue.replace(/^urn:oid:/, "") : "";
		},

		title: function (oDocumentReference) {
			const oAttachment = DocumentSearch.attachment(oDocumentReference);
			return (oAttachment && oAttachment.title) || (oDocumentReference && oDocumentReference.description) || "";
		},

		attachment: function (oDocumentReference) {
			const aContent = (oDocumentReference && oDocumentReference.content) || [];
			return aContent[0] && aContent[0].attachment;
		},

		typeText: function (oDocumentReference) {
			return firstCoding(oDocumentReference && oDocumentReference.type);
		},

		formatText: function (oDocumentReference) {
			const aContent = (oDocumentReference && oDocumentReference.content) || [];
			return aContent[0] && aContent[0].format ? (aContent[0].format.display || aContent[0].format.code || "") : "";
		},

		/** @returns {string} date of the document: DocumentReference.date, else attachment.creation */
		date: function (oDocumentReference) {
			const oAttachment = DocumentSearch.attachment(oDocumentReference);
			return (oDocumentReference && oDocumentReference.date) || (oAttachment && oAttachment.creation) || "";
		},

		/** @returns {string} author names; the ePA writes the text "null" for authors without name */
		authors: function (aAuthors) {
			return (aAuthors || []).map(function (oAuthor) {
				return oAuthor && oAuthor.display;
			}).filter(function (sName) {
				return sName && sName !== "null";
			}).join("; ");
		}
	};

	return DocumentSearch;
});
