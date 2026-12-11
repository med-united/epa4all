/**
 * Helpers for FHIR XML documents held in a sap.ui.model.xml.XMLModel (mio/SPECIFICATION.md, 5.3).
 * There is no mapping layer: views bind to the document, new documents are filled templates.
 */
sap.ui.define([], function () {
	"use strict";

	const FHIR_NS = "http://hl7.org/fhir";
	/** element → child that must exist, otherwise the element is removed by prune() */
	const KEY_CHILD = { identifier: "value", coding: "code", telecom: "value" };

	function escape(vValue) {
		return String(vValue).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
	}

	function lookup(oData, sPath) {
		return sPath.split(".").reduce(function (v, sKey) {
			return v === undefined || v === null ? undefined : v[sKey];
		}, oData);
	}

	function isEmpty(v) {
		return v === undefined || v === null || v === "" || v === false || (Array.isArray(v) && !v.length);
	}

	function child(oElement, sName) {
		return Array.prototype.find.call(oElement.children, function (c) {
			return c.localName === sName;
		});
	}

	function pad(i) {
		return ("0" + i).slice(-2);
	}

	/** extensions that only decorate the value of their element; without the value they are dropped with it */
	const DECORATING = ["http://hl7.org/fhir/StructureDefinition/humanname-own-name",
		"http://hl7.org/fhir/StructureDefinition/iso21090-EN-qualifier"];

	function isDecoration(oElement) {
		return oElement.localName === "extension" && DECORATING.indexOf(oElement.getAttribute("url")) >= 0;
	}

	function prune(oElement) {
		Array.prototype.slice.call(oElement.children).forEach(prune);
		if (oElement.namespaceURI !== FHIR_NS) {
			return; // narrative XHTML stays as is
		}
		if (oElement.getAttribute("value") === "") {
			oElement.removeAttribute("value");
		}
		const sName = oElement.localName;
		let bRemove = !oElement.hasAttribute("value") &&
			Array.prototype.every.call(oElement.children, isDecoration);
		if (!bRemove && KEY_CHILD[sName]) {
			bRemove = !child(oElement, KEY_CHILD[sName]);
		}
		if (!bRemove && (sName === "extension" || sName === "modifierExtension")) {
			bRemove = !Array.prototype.some.call(oElement.children, function (c) {
				return c.localName.indexOf("value") === 0 || c.localName === "extension";
			});
		}
		if (bRemove && oElement.parentNode && oElement.parentNode.nodeType === 1) {
			oElement.parentNode.removeChild(oElement);
		}
	}

	const FhirXml = {

		uuid: function () {
			if (window.crypto && window.crypto.randomUUID) {
				return window.crypto.randomUUID();
			}
			const a = window.crypto.getRandomValues(new Uint8Array(16));
			a[6] = (a[6] & 0x0f) | 0x40;
			a[8] = (a[8] & 0x3f) | 0x80;
			const h = Array.prototype.map.call(a, function (b) {
				return ("0" + b.toString(16)).slice(-2);
			}).join("");
			return h.substring(0, 8) + "-" + h.substring(8, 12) + "-" + h.substring(12, 16) + "-" + h.substring(16, 20) + "-" + h.substring(20);
		},

		/** @returns {string} FHIR dateTime with offset, e.g. 2026-12-10T14:12:29+01:00 */
		dateTime: function (oDate) {
			const d = oDate || new Date();
			const iOffset = -d.getTimezoneOffset();
			return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" +
				pad(d.getMinutes()) + ":" + pad(d.getSeconds()) + (iOffset >= 0 ? "+" : "-") +
				pad(Math.floor(Math.abs(iOffset) / 60)) + ":" + pad(Math.abs(iOffset) % 60);
		},

		/**
		 * Fills a template: {{a.b}} (XML-escaped value of oData.a.b), {{#a.b}}…{{/a.b}} (only if a.b is set),
		 * {{^a.b}}…{{/a.b}} (only if not set), {{uuid:name}} (new UUID, the same for one name within one call),
		 * {{now}} and {{today}}.
		 */
		fill: function (sTemplate, oData) {
			const oValues = Object.assign({ now: FhirXml.dateTime(), today: FhirXml.dateTime().substring(0, 10) }, oData);
			const rSection = /\{\{([#^])([\w.]+)\}\}([\s\S]*?)\{\{\/\2\}\}/g;
			const mUuids = {};
			let sResult = sTemplate;
			let sBefore;
			do {
				sBefore = sResult;
				sResult = sResult.replace(rSection, function (s, sOperator, sKey, sBody) {
					return (sOperator === "#") === !isEmpty(lookup(oValues, sKey)) ? sBody : "";
				});
			} while (sResult !== sBefore);
			return sResult.replace(/\{\{([\w.:]+)\}\}/g, function (s, sKey) {
				if (sKey.indexOf("uuid:") === 0) {
					return mUuids[sKey] || (mUuids[sKey] = FhirXml.uuid());
				}
				const v = lookup(oValues, sKey);
				return v === undefined || v === null ? "" : escape(v);
			});
		},

		parse: function (sXml) {
			const oDoc = new DOMParser().parseFromString(sXml, "application/xml");
			const oError = oDoc.getElementsByTagName("parsererror")[0];
			if (oError) {
				throw new Error(oError.textContent);
			}
			return oDoc;
		},

		/** @returns {Element} parsed single element (e.g. an <entry> template) for import into oDoc */
		parseElement: function (oDoc, sXml) {
			const oElement = oDoc.importNode(FhirXml.parse(sXml).documentElement, true);
			oElement.removeAttribute("xmlns"); // same namespace as the document
			return oElement;
		},

		/**
		 * Removes what a filled template left empty: value="" attributes, elements without value and children,
		 * identifier/coding/telecom without value/code, extensions without value, a family/prefix without value
		 * together with its own-name/qualifier extension; sets the own-name extension to the edited family.
		 * Works on a copy of oDoc.
		 */
		prune: function (oDoc) {
			const oCopy = oDoc.cloneNode(true);
			// HumanName.family is edited as a whole: the own-name extension (de-basis) follows it
			Array.prototype.forEach.call(oCopy.getElementsByTagNameNS(FHIR_NS, "family"), function (oFamily) {
				Array.prototype.filter.call(oFamily.children, isDecoration).forEach(function (oExtension) {
					const oValue = child(oExtension, "valueString");
					if (oValue) {
						oValue.setAttribute("value", oFamily.getAttribute("value") || "");
					}
				});
			});
			prune(oCopy.documentElement);
			return oCopy;
		},

		serialize: function (oDoc) {
			return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" + new XMLSerializer().serializeToString(oDoc.documentElement);
		},

		/** @returns {string} model path of the first resource of the type, e.g. /entry/3/resource/Patient */
		resourcePath: function (oDoc, sType) {
			const aEntries = Array.prototype.filter.call(oDoc.documentElement.children, function (e) {
				return e.localName === "entry";
			});
			const i = aEntries.findIndex(function (e) {
				const oResource = child(e, "resource");
				return oResource && oResource.firstElementChild && oResource.firstElementChild.localName === sType;
			});
			return i < 0 ? undefined : "/entry/" + i + "/resource/" + sType;
		},

		/** @returns {Element|undefined} resource element for a reference (fullUrl or Type/id) */
		resolve: function (oDoc, sReference) {
			if (!oDoc || !oDoc.documentElement || !sReference) {
				return undefined;
			}
			const aEntries = Array.prototype.filter.call(oDoc.documentElement.children, function (e) {
				return e.localName === "entry";
			});
			for (const oEntry of aEntries) {
				const oResource = child(oEntry, "resource");
				const oElement = oResource && oResource.firstElementChild;
				const oFullUrl = child(oEntry, "fullUrl");
				const oId = oElement && child(oElement, "id");
				if (oElement && ((oFullUrl && oFullUrl.getAttribute("value") === sReference) ||
					(oId && sReference === oElement.localName + "/" + oId.getAttribute("value")))) {
					return oElement;
				}
			}
			return undefined;
		},

		/** @returns {string} fullUrl of the first resource of the type */
		fullUrl: function (oDoc, sType) {
			const oEntry = Array.prototype.find.call(oDoc.documentElement.children, function (e) {
				const oResource = e.localName === "entry" && child(e, "resource");
				return oResource && oResource.firstElementChild && oResource.firstElementChild.localName === sType;
			});
			return oEntry ? FhirXml.value(oEntry, "fullUrl") : "";
		},

		/**
		 * Appends an <entry> to the Bundle and, if given, a reference to it to a Composition section
		 * (oSection: element, e.g. from XMLModel#getObject("/entry/0/resource/Composition/section")).
		 */
		addEntry: function (oDoc, oEntry, oSection) {
			oDoc.documentElement.appendChild(oEntry);
			if (oSection) {
				const oSectionEntry = oDoc.createElementNS(FHIR_NS, "entry");
				const oReference = oDoc.createElementNS(FHIR_NS, "reference");
				oReference.setAttribute("value", FhirXml.value(oEntry, "fullUrl"));
				oSectionEntry.appendChild(oReference);
				oSection.appendChild(oSectionEntry);
			}
		},

		/** Removes the entry with the fullUrl and every Composition section entry that references it. */
		removeEntry: function (oDoc, sFullUrl) {
			Array.prototype.slice.call(oDoc.getElementsByTagNameNS(FHIR_NS, "entry")).forEach(function (oEntry) {
				const sOwn = FhirXml.value(oEntry, "fullUrl") || FhirXml.value(oEntry, "reference");
				if (sOwn === sFullUrl && oEntry.parentNode) {
					oEntry.parentNode.removeChild(oEntry);
				}
			});
		},

		/** @returns {string} value attribute at a relative element path, e.g. value(oPatient, "name/family") */
		value: function (oElement, sPath) {
			const oTarget = sPath.split("/").reduce(function (e, sName) {
				return e && child(e, sName);
			}, oElement);
			return oTarget ? oTarget.getAttribute("value") || "" : "";
		},

		child: child
	};
	return FhirXml;
});
