sap.ui.define([
	"medunited/mio/laborbefund/pdf/ReportPdf"
], function (ReportPdf) {
	"use strict";

	QUnit.module("ReportPdf");

	QUnit.test("Windows-1252 text, escaped parentheses", function (assert) {
		assert.strictEqual(ReportPdf.escape("Größe (cm) \\"), "Größe \\(cm\\) \\\\");
		assert.strictEqual(ReportPdf.escape("€ – µ"), "\u0080 \u0096 µ", "€ and en dash from Windows-1252, µ from Latin-1");
		assert.strictEqual(ReportPdf.escape("≥ 5 ≤ 7"), ">= 5 <= 7", "comparison signs of the reference range");
		assert.strictEqual(ReportPdf.escape("→"), "?", "outside Windows-1252");
	});

	QUnit.test("valid structure: header, xref offsets, trailer, pages", function (assert) {
		const aLines = [];
		for (let i = 0; i < 80; i++) {
			aLines.push({ text: "Zeile " + i, bold: i === 0, size: 9 });
		}
		const sPdf = ReportPdf.create("Laborbefund Test", aLines);
		assert.ok(sPdf.startsWith("%PDF-1.4\n"), "header");
		assert.ok(sPdf.endsWith("%%EOF\n"), "trailer");
		assert.ok(sPdf.indexOf("/Count 2") > 0, "80 lines need two pages");
		const iXref = Number(/startxref\n(\d+)/.exec(sPdf)[1]);
		assert.strictEqual(sPdf.substring(iXref, iXref + 4), "xref", "startxref points to the xref table");
		const aOffsets = sPdf.substring(iXref).match(/(\d{10}) 00000 n/g).map((s) => Number(s.substring(0, 10)));
		aOffsets.forEach(function (iOffset, i) {
			assert.strictEqual(sPdf.substring(iOffset, iOffset + String(i + 1).length + 6), (i + 1) + " 0 obj", "object " + (i + 1));
		});
		assert.ok(window.atob(ReportPdf.base64("T", [{ text: "x" }])).startsWith("%PDF-"), "base64");
	});
});
