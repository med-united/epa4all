sap.ui.define([
	"medunited/mio/fulltextsearch/DocumentSearch"
], function (DocumentSearch) {
	"use strict";

	function fixture(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/fulltextsearch/test/data/" + sName)).then(function (oResponse) {
			return oResponse.json();
		});
	}

	QUnit.module("DocumentSearch.normalizeQuery");

	QUnit.test("terms without operator are joined with AND (the ePA rejects them otherwise)", function (assert) {
		assert.strictEqual(DocumentSearch.normalizeQuery("Diabetes"), "Diabetes");
		assert.strictEqual(DocumentSearch.normalizeQuery("  Diabetes   Insulin "), "Diabetes AND Insulin");
		assert.strictEqual(DocumentSearch.normalizeQuery("Diabetes OR FSME"), "Diabetes OR FSME");
		assert.strictEqual(DocumentSearch.normalizeQuery("Diabetes AND Insulin"), "Diabetes AND Insulin");
	});

	QUnit.test("phrases stay together", function (assert) {
		assert.strictEqual(DocumentSearch.normalizeQuery("\"Diabetes mellitus\" Insulin"), "\"Diabetes mellitus\" AND Insulin");
		assert.strictEqual(DocumentSearch.normalizeQuery("\"Diabetes mellitus"), "\"Diabetes mellitus\"", "open phrase is closed");
		assert.strictEqual(DocumentSearch.normalizeQuery("\"\""), "", "empty phrase");
	});

	QUnit.test("NOT is only accepted after AND", function (assert) {
		assert.strictEqual(DocumentSearch.normalizeQuery("Diabetes NOT Insulin"), "Diabetes AND NOT Insulin");
		assert.strictEqual(DocumentSearch.normalizeQuery("Diabetes AND NOT Insulin"), "Diabetes AND NOT Insulin");
		assert.strictEqual(DocumentSearch.normalizeQuery("NOT Insulin"), "NOT Insulin");
	});

	QUnit.test("dangling and repeated operators are dropped, lower case is a term", function (assert) {
		assert.strictEqual(DocumentSearch.normalizeQuery("AND Diabetes OR"), "Diabetes");
		assert.strictEqual(DocumentSearch.normalizeQuery("Diabetes AND OR Insulin"), "Diabetes AND Insulin");
		assert.strictEqual(DocumentSearch.normalizeQuery("Herz and Lunge"), "Herz AND and AND Lunge");
		assert.strictEqual(DocumentSearch.normalizeQuery(""), "");
		assert.strictEqual(DocumentSearch.normalizeQuery(undefined), "");
	});

	QUnit.module("DocumentSearch.buildRequestParameters");

	QUnit.test("patient.identifier and status are always sent, _content only with a query", function (assert) {
		assert.deepEqual(DocumentSearch.buildRequestParameters({ kvnr: "X110485291", query: "Diabetes Insulin", offset: 0 }), {
			"patient.identifier": "http://fhir.de/sid/gkv/kvid-10|X110485291",
			"status": "current",
			"x-insurantid": "X110485291",
			"_content": "Diabetes AND Insulin"
		});
		assert.deepEqual(DocumentSearch.buildRequestParameters({ kvnr: "X110485291", query: " ", offset: 20 }), {
			"patient.identifier": "http://fhir.de/sid/gkv/kvid-10|X110485291",
			"status": "current",
			"x-insurantid": "X110485291",
			"_offset": "20"
		}, "no query: all documents, page 3");
	});

	QUnit.module("DocumentSearch result mapping");

	QUnit.test("score, number of matches and snippets from Bundle.entry.search", function (assert) {
		return fixture("search-page1.json").then(function (oBundle) {
			const mMatches = DocumentSearch.extractMatches(oBundle);
			assert.deepEqual(Object.keys(mMatches), ["0b7d33fa-95e1-4f04-b638-f8088849aacd", "d62b23fc-a99d-4fab-8458-903b4440692a"]);
			const oFirst = mMatches["0b7d33fa-95e1-4f04-b638-f8088849aacd"];
			assert.strictEqual(oFirst.score, 6.35);
			assert.strictEqual(oFirst.totalHits, 2);
			assert.strictEqual(oFirst.snippets.length, 2);
			assert.strictEqual(oFirst.snippets[0], "Erstmalige Dokumentation <mark>Diabetes</mark> Typ 2");
		});
	});

	QUnit.test("entries without search data and empty bundles", function (assert) {
		const mMatches = DocumentSearch.extractMatches({ entry: [{ resource: { resourceType: "DocumentReference", id: "a" } },
			{ resource: { resourceType: "OperationOutcome", id: "b" } }] });
		assert.deepEqual(mMatches, { a: { score: null, totalHits: null, snippets: [] } });
		assert.deepEqual(DocumentSearch.extractMatches({}), {});
		assert.deepEqual(DocumentSearch.extractMatches(undefined), {});
	});

	QUnit.test("snippets are escaped, only <mark> becomes <strong>", function (assert) {
		assert.strictEqual(
			DocumentSearch.snippetsToHtml(["<mark>Insulin</mark> & <script>alert(1)</script>", "b"]),
			"<p>… <strong>Insulin</strong> &amp; &lt;script&gt;alert(1)&lt;/script&gt; …</p><p>… b …</p>");
		assert.strictEqual(DocumentSearch.snippetsToHtml([]), "");
	});

	QUnit.test("uniqueId, title, type, format, date and authors of a DocumentReference", function (assert) {
		return fixture("search-page1.json").then(function (oBundle) {
			const oDoc = oBundle.entry[0].resource;
			assert.strictEqual(DocumentSearch.uniqueId(oDoc), "2.25123456789012345678901.1111111111111111111");
			assert.strictEqual(DocumentSearch.uniqueId({ masterIdentifier: { value: "urn:oid:1.2.3" } }), "1.2.3");
			assert.strictEqual(DocumentSearch.title(oDoc), "dmp-dm2-ee-full.xml");
			assert.strictEqual(DocumentSearch.title({ description: "Arztbrief", content: [] }), "Arztbrief");
			assert.strictEqual(DocumentSearch.typeText(oDoc), "Therapiedokumentation");
			assert.strictEqual(DocumentSearch.formatText(oDoc), "eDMP Diabetes mellitus Typ 2 (gematik)");
			assert.strictEqual(DocumentSearch.date(oDoc), "2026-12-10T11:50:46Z");
			assert.strictEqual(DocumentSearch.authors(oDoc.author), "Topp-Glücklich, Hans", "the ePA's \"null\" is not shown");
		});
	});
});
