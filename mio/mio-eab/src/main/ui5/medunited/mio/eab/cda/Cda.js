/**
 * Helpers for the eArztbrief: unwrapping the gematik DischargeLetterContainer (PHR_Common.xsd) and rendering the CDA
 * narrative block (section/text) as HTML. No mapping of the document: the view binds to the CDA itself (XMLModel),
 * these functions only decode what the container carries as base64 and turn narrative markup into HTML.
 * Candidate for medunited.mio.common.cda (mio/SPECIFICATION.md, chapter 3).
 */
sap.ui.define([], function () {
	"use strict";

	const V3 = "urn:hl7-org:v3";
	const PHR_PREFIX = "http://ws.gematik.de/fa/phr/v";

	/** CDA narrative element → HTML element */
	const TAGS = {
		paragraph: "p", content: "span", list: "ul", item: "li", table: "table", caption: "caption", thead: "thead",
		tbody: "tbody", tfoot: "tfoot", tr: "tr", th: "th", td: "td", sub: "sub", sup: "sup", footnote: "small",
		footnoteRef: "sup", linkHtml: "a", renderMultiMedia: "span", br: "br", col: "col", colgroup: "colgroup"
	};

	function escape(s) {
		return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
	}

	function child(oElement, sName) {
		return oElement && Array.prototype.find.call(oElement.children, function (e) {
			return e.localName === sName;
		});
	}

	function toHtml(oNode) {
		let sHtml = "";
		Array.prototype.forEach.call(oNode.childNodes, function (oChild) {
			if (oChild.nodeType === 3 || oChild.nodeType === 4) {
				sHtml += escape(oChild.nodeValue);
				return;
			}
			if (oChild.nodeType !== 1) {
				return;
			}
			const sName = oChild.localName;
			let sTag = TAGS[sName] || "span";
			if (sName === "list" && oChild.getAttribute("listType") === "ordered") {
				sTag = "ol";
			}
			if (sTag === "br") {
				sHtml += "<br/>";
				return;
			}
			let sAttributes = "";
			if (sTag === "table") {
				sAttributes = " border=\"1\" cellpadding=\"4\"";
			} else if (sTag === "a" && /^(https?:|#)/.test(oChild.getAttribute("href") || "")) {
				sAttributes = " href=\"" + escape(oChild.getAttribute("href")) + "\" target=\"_blank\" rel=\"noopener\"";
			} else if ((sTag === "td" || sTag === "th") && oChild.getAttribute("colspan")) {
				sAttributes = " colspan=\"" + escape(oChild.getAttribute("colspan")) + "\"";
			}
			let sInner = sName === "renderMultiMedia" ? "[" + escape(oChild.getAttribute("referencedObject") || "") + "]" : toHtml(oChild);
			const sStyle = oChild.getAttribute("styleCode") || "";
			if (sStyle.indexOf("Bold") >= 0) {
				sInner = "<strong>" + sInner + "</strong>";
			}
			if (sStyle.indexOf("Italics") >= 0) {
				sInner = "<em>" + sInner + "</em>";
			}
			if (sStyle.indexOf("Underline") >= 0) {
				sInner = "<u>" + sInner + "</u>";
			}
			sHtml += "<" + sTag + sAttributes + ">" + sInner + "</" + sTag + ">";
		});
		return sHtml;
	}

	/** base64 (whitespace allowed, xs:base64Binary) → bytes */
	function bytes(sBase64) {
		const sBinary = atob((sBase64 || "").replace(/\s+/g, ""));
		const aBytes = new Uint8Array(sBinary.length);
		for (let i = 0; i < sBinary.length; i++) {
			aBytes[i] = sBinary.charCodeAt(i);
		}
		return aBytes;
	}

	/** XML bytes → string in the encoding of the XML declaration (default UTF-8) */
	function decodeXml(aBytes) {
		const sHead = new TextDecoder("latin1").decode(aBytes.subarray(0, 200));
		const m = /^\s*<\?xml[^>]*encoding\s*=\s*["']([\w.:-]+)["']/.exec(sHead);
		let sEncoding = m ? m[1] : "utf-8";
		try {
			return new TextDecoder(sEncoding).decode(aBytes);
		} catch (oError) {
			sEncoding = "utf-8";
			return new TextDecoder(sEncoding).decode(aBytes);
		}
	}

	const Cda = {

		V3: V3,

		/** @returns {boolean} root element is the gematik DischargeLetterContainer */
		isContainer: function (oDoc) {
			const oRoot = oDoc && oDoc.documentElement;
			return !!oRoot && oRoot.localName === "DischargeLetterContainer" && (oRoot.namespaceURI || "").indexOf(PHR_PREFIX) === 0;
		},

		/**
		 * Unwraps a DischargeLetterContainer.
		 * @returns {{cda: string, pdf: Uint8Array|null, level: string}} CDA as text, PDF bytes, CDA level (1-3 or "")
		 */
		unwrap: function (oContainer) {
			const oRoot = oContainer.documentElement;
			const oCda = child(oRoot, "CDA");
			const oPdf = child(oRoot, "PDF");
			if (!oCda) {
				throw new Error("DischargeLetterContainer without CDA");
			}
			return {
				cda: decodeXml(bytes(oCda.textContent)),
				pdf: oPdf && oPdf.textContent.trim() ? bytes(oPdf.textContent) : null,
				// PHR_Common.xsd declares level as a global attribute (namespace-qualified); unqualified is accepted too
				level: oCda.getAttributeNS(oRoot.namespaceURI, "level") || oCda.getAttribute("level") || ""
			};
		},

		/** @returns {Uint8Array|null} PDF of a CDA Level 1 body (nonXMLBody/text, application/pdf, base64) */
		nonXmlBodyPdf: function (oCdaDoc) {
			const oText = child(child(child(oCdaDoc.documentElement, "component"), "nonXMLBody"), "text");
			if (!oText || oText.getAttribute("mediaType") !== "application/pdf" || oText.getAttribute("representation") !== "B64") {
				return null;
			}
			return bytes(oText.textContent);
		},

		/** @returns {string} level derived from the body: 1 nonXMLBody, 2 structuredBody, 3 with entries */
		level: function (oCdaDoc) {
			const oBody = child(child(oCdaDoc.documentElement, "component"), "structuredBody");
			if (!oBody) {
				return "1";
			}
			return oBody.getElementsByTagNameNS(V3, "entry").length ? "3" : "2";
		},

		/** @returns {string} HTML of a narrative block element */
		toHtml: function (oElement) {
			return oElement ? toHtml(oElement) : "";
		},

		/** @returns {Element|undefined} element with the ID (narrative content referenced by originalText/reference) */
		byId: function (oDoc, sId) {
			if (!oDoc || !oDoc.documentElement || !sId) {
				return undefined;
			}
			return Array.prototype.find.call(oDoc.getElementsByTagNameNS(V3, "*"), function (e) {
				return e.getAttribute("ID") === sId;
			});
		}
	};
	return Cda;
});
