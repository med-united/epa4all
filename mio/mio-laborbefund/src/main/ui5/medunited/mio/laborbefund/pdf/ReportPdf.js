/**
 * Minimal PDF writer for the human-readable report of the MIO Laborbefund (DiagnosticReport.presentedForm, 1..1
 * application/pdf). A4, Courier/Courier-Bold with WinAnsiEncoding (≥ and ≤ become >= and <=, other characters outside Windows-1252 "?"),
 * one text line per entry, page break at the bottom margin. No server, no third-party library.
 * The same layout is written by tools/build_examples.py for the examples.
 * Not PDF/A: the standard fonts are not embedded and there is no XMP metadata (SPEC.md, open points).
 */
sap.ui.define([], function () {
	"use strict";

	/** Unicode code points of Windows-1252 0x80-0x9F */
	const CP1252 = {
		0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88,
		0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93,
		0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B,
		0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F
	};

	/** @returns {string} PDF string literal content: one char (0-255) per byte, \ ( ) escaped */
	function escape(sText) {
		let s = "";
		for (const sChar of String(sText).replace(/≥/g, ">=").replace(/≤/g, "<=")) {
			const i = sChar.codePointAt(0);
			let iByte = i < 0x80 || (i >= 0xA0 && i <= 0xFF) ? i : CP1252[i];
			if (iByte === undefined) {
				iByte = 0x3F; // ?
			}
			const c = String.fromCharCode(iByte);
			s += c === "\\" || c === "(" || c === ")" ? "\\" + c : c;
		}
		return s;
	}

	const ReportPdf = {

		/**
		 * @param {string} sTitle document title (PDF info dictionary)
		 * @param {Array<{text: string, bold: boolean, size: number}>} aLines lines from top to bottom
		 * @returns {string} binary string of the PDF (char codes 0-255)
		 */
		create: function (sTitle, aLines) {
			const aPages = [];
			let aCurrent = [];
			let y = 800;
			aLines.forEach(function (oLine) {
				const iSize = oLine.size || 9;
				if (y - (iSize + 3) < 50) {
					aPages.push(aCurrent);
					aCurrent = [];
					y = 800;
				}
				y -= iSize + 3;
				aCurrent.push("BT /" + (oLine.bold ? "F2" : "F1") + " " + iSize + " Tf 50 " + y + " Td (" + escape(oLine.text || "") + ") Tj ET");
			});
			aPages.push(aCurrent);

			const aObjects = [
				"<< /Type /Catalog /Pages 2 0 R >>",
				"<< /Type /Pages /Kids [" + aPages.map(function (a, i) {
					return (6 + 2 * i) + " 0 R";
				}).join(" ") + "] /Count " + aPages.length + " >>",
				"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>",
				"<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>",
				"<< /Title (" + escape(sTitle) + ") /Producer (epa4all medunited.mio.laborbefund) >>"
			];
			aPages.forEach(function (aPage, i) {
				const sStream = aPage.join("\n");
				aObjects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> " +
					"/Contents " + (7 + 2 * i) + " 0 R >>");
				aObjects.push("<< /Length " + sStream.length + " >>\nstream\n" + sStream + "\nendstream");
			});
			let sPdf = "%PDF-1.4\n";
			const aOffsets = aObjects.map(function (sObject, i) {
				const iOffset = sPdf.length;
				sPdf += (i + 1) + " 0 obj\n" + sObject + "\nendobj\n";
				return iOffset;
			});
			const iXref = sPdf.length;
			sPdf += "xref\n0 " + (aObjects.length + 1) + "\n0000000000 65535 f \n" + aOffsets.map(function (i) {
				return ("000000000" + i).slice(-10) + " 00000 n \n";
			}).join("");
			sPdf += "trailer\n<< /Size " + (aObjects.length + 1) + " /Root 1 0 R /Info 5 0 R >>\nstartxref\n" + iXref + "\n%%EOF\n";
			return sPdf;
		},

		/** @returns {string} Base64 of the PDF, for Attachment.data */
		base64: function (sTitle, aLines) {
			return window.btoa(ReportPdf.create(sTitle, aLines));
		},

		escape: escape
	};
	return ReportPdf;
});
