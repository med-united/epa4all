/**
 * Helpers for KBV eDMP documents (HL7 CDA Release 1 "levelone" with SCIPHOX observations), held in a
 * sap.ui.model.xml.XMLModel (mio/SPECIFICATION.md 5, mio/mio-dmp-dm2/SPEC.md "Vorlage für weitere eDMP-Module").
 * Pure functions without UI dependencies: the MioDescriptors of the eDMP libraries use them for matches().
 *
 * Document structure (KBV Schnittstellenbeschreibung eDMP, identical header for all indications):
 *   levelone/clinical_document_header   id, set_id, version_nbr, document_type_cd, service_tmr, origination_dttm,
 *                                       provider/person (BSNR, LANR, name, addr, telecom),
 *                                       patient (DMP-Fallnummer, name, addr, birth_dttm, administrative_gender_cd,
 *                                       local_header: sciphox insurance), local_header (sciphox software)
 *   levelone/body/section/paragraph     caption/caption_cd/@DN and content/local_markup/sciphox:sciphox-ssu/
 *                                       sciphox:Beobachtungen/sciphox:Beobachtung (Parameter/@DN, Ergebnistext/@V*,
 *                                       Ergebniswert/@V+@U*, Zeitpunkt_dttm/@V, nested Beobachtungen)
 */
sap.ui.define([], function () {
	"use strict";

	const NS = {
		cda: "urn::hl7-org/cda",
		sciphox: "urn::sciphox-org/sciphox"
	};

	/** model path of the observations of a paragraph, relative to the paragraph */
	const OBSERVATIONS = "content/local_markup/sciphox:sciphox-ssu/sciphox:Beobachtungen/sciphox:Beobachtung";

	/** HL7 v3 AdministrativeGender as used by KBV (P2-52) ↔ FHIR administrative-gender */
	const GENDER_TO_FHIR = { F: "female", M: "male", UN: "other", X: "unknown" };

	/** elements of an observation that carry a value; a Beobachtung without one of them is not allowed */
	const RESULTS = ["Ergebnistext", "Ergebniswert", "Zeitpunkt_dttm", "Beobachtungen"];

	function children(oElement, sName) {
		return oElement ? Array.prototype.filter.call(oElement.children, function (c) {
			return c.localName === sName;
		}) : [];
	}

	function child(oElement, sName) {
		return children(oElement, sName)[0];
	}

	/** element at a path of local names, e.g. "clinical_document_header/patient/person" */
	function element(oElement, sPath) {
		return sPath.split("/").reduce(function (e, sName) {
			return e && child(e, sName);
		}, oElement);
	}

	function root(oDoc) {
		const oRoot = oDoc && oDoc.documentElement;
		return oRoot && oRoot.localName === "levelone" && oRoot.namespaceURI === NS.cda ? oRoot : undefined;
	}

	function ancestor(oElement, sName) {
		let o = oElement && oElement.parentNode;
		while (o && o.nodeType === 1 && o.localName !== sName) {
			o = o.parentNode;
		}
		return o && o.nodeType === 1 ? o : undefined;
	}

	/** Removes an element together with the indentation before it (keeps the serialised document tidy). */
	function remove(oElement) {
		const oBefore = oElement.previousSibling;
		if (oBefore && oBefore.nodeType === 3 && !oBefore.nodeValue.trim()) {
			oElement.parentNode.removeChild(oBefore);
		}
		oElement.parentNode.removeChild(oElement);
	}

	/** Removes elements whose V/EX attribute is empty and containers left without attributes and children. */
	function pruneElement(oElement) {
		Array.prototype.slice.call(oElement.children).forEach(pruneElement);
		const sName = oElement.localName;
		let bRemove = ["V", "EX"].some(function (sAttribute) {
			return oElement.hasAttribute(sAttribute) && !oElement.getAttribute(sAttribute).trim();
		});
		if (!bRemove && sName === "Beobachtung") {
			bRemove = !Array.prototype.some.call(oElement.children, function (c) {
				return RESULTS.indexOf(c.localName) >= 0;
			});
		}
		if (!bRemove) {
			bRemove = !oElement.attributes.length && !oElement.children.length && !oElement.textContent.trim();
		}
		if (bRemove && oElement.parentNode && oElement.parentNode.nodeType === 1) {
			remove(oElement);
		}
	}

	/** Display form of a KBV number: decimal comma, without the leading zeros of the fixed-width format ("082" → "82") */
	function numberText(sValue) {
		return String(sValue || "").replace(/^(-?)0+(?=\d)/, "$1").replace(".", ",");
	}

	const CdaXml = {

		NS: NS,
		OBSERVATIONS: OBSERVATIONS,

		children: children,
		child: child,
		element: element,

		/** @returns {string} attribute of the element at the path, e.g. attribute(oDoc.documentElement, "clinical_document_header/document_type_cd", "V") */
		attribute: function (oElement, sPath, sAttribute) {
			const o = sPath ? element(oElement, sPath) : oElement;
			return o ? o.getAttribute(sAttribute) || "" : "";
		},

		/** @returns {boolean} true for a KBV eDMP document (levelone in the namespace urn::hl7-org/cda) */
		isEdmp: function (oDoc) {
			return !!root(oDoc);
		},

		/** @returns {string} document_type_cd/@V of an eDMP document, e.g. EDMP_DIABETES2_EE, otherwise "" */
		documentType: function (oDoc) {
			const oRoot = root(oDoc);
			return oRoot ? CdaXml.attribute(oRoot, "clinical_document_header/document_type_cd", "V") : "";
		},

		/**
		 * @returns {string} "EE" (erstmalige Dokumentation) or "EV" (Verlaufsdokumentation) of a KBV document type code
		 * such as EDMP_DIABETES2_EE, EDMP_KHK_EV_A or DMP_BRK_EE_4A; "" if the code has neither
		 */
		documentKind: function (sDocumentType) {
			const m = /_(E[EV])(?:_|$)/.exec(sDocumentType || "");
			return m ? m[1] : "";
		},

		/** @returns {Element[]} paragraph elements of body/section */
		paragraphs: function (oDoc) {
			return children(element(root(oDoc), "body/section"), "paragraph");
		},

		/** @returns {string} caption_cd/@DN of a paragraph */
		caption: function (oParagraph) {
			return CdaXml.attribute(oParagraph, "caption/caption_cd", "DN");
		},

		/** @returns {string|undefined} model path of the paragraph with the caption, e.g. /body/section/paragraph/1 */
		paragraphPath: function (oDoc, sCaption) {
			const i = CdaXml.paragraphs(oDoc).findIndex(function (p) {
				return CdaXml.caption(p) === sCaption;
			});
			return i < 0 ? undefined : "/body/section/paragraph/" + i;
		},

		/** @returns {Element[]} top-level observations (sciphox:Beobachtung) of a paragraph */
		observations: function (oParagraph) {
			return children(element(oParagraph, "content/local_markup/sciphox-ssu/Beobachtungen"), "Beobachtung");
		},

		/** @returns {Element|undefined} observation with the parameter in the paragraph with the caption */
		observation: function (oDoc, sCaption, sParameter) {
			const oParagraph = CdaXml.paragraphs(oDoc).find(function (p) {
				return CdaXml.caption(p) === sCaption;
			});
			return CdaXml.observations(oParagraph).find(function (o) {
				return CdaXml.parameter(o) === sParameter;
			});
		},

		/** @returns {string} sciphox:Parameter/@DN of an observation */
		parameter: function (oObservation) {
			return CdaXml.attribute(oObservation, "Parameter", "DN");
		},

		/** @returns {string} caption of the paragraph an observation belongs to */
		paragraphOf: function (oObservation) {
			return CdaXml.caption(ancestor(oObservation, "paragraph"));
		},

		/** @returns {string[]} Ergebnistext/@V of an observation */
		texts: function (oObservation) {
			return children(oObservation, "Ergebnistext").map(function (e) {
				return e.getAttribute("V") || "";
			}).filter(Boolean);
		},

		/** Value with unit for display: "1.80", "m" → "1,80 m"; the unit "Anzahl" (count) is not shown. */
		formatValue: function (sValue, sUnit) {
			if (!sValue) {
				return "";
			}
			return numberText(sValue) + (sUnit && sUnit !== "Anzahl" ? " " + sUnit : "");
		},

		/**
		 * Display text of an observation: its texts, values with units and dates, nested observations as
		 * "Parameter: Wert", joined with "; ".
		 */
		observationText: function (oObservation) {
			if (!oObservation) {
				return "";
			}
			const aParts = CdaXml.texts(oObservation);
			children(oObservation, "Ergebniswert").forEach(function (e) {
				aParts.push(CdaXml.formatValue(e.getAttribute("V"), e.getAttribute("U")));
			});
			children(oObservation, "Zeitpunkt_dttm").forEach(function (e) {
				aParts.push(CdaXml.formatDate(e.getAttribute("V")));
			});
			children(child(oObservation, "Beobachtungen"), "Beobachtung").forEach(function (o) {
				aParts.push(CdaXml.parameter(o) + ": " + CdaXml.observationText(o));
			});
			return aParts.filter(Boolean).join("; ");
		},

		/** HL7 date (YYYY-MM-DD, YYYYMMDD) → DD.MM.YYYY */
		formatDate: function (sValue) {
			const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(sValue || "");
			return m ? m[3] + "." + m[2] + "." + m[1] : sValue || "";
		},

		/** @returns {string} FHIR gender for administrative_gender_cd/@V */
		toFhirGender: function (sCode) {
			return GENDER_TO_FHIR[sCode] || "";
		},

		/** @returns {string} administrative_gender_cd/@V for a FHIR gender */
		fromFhirGender: function (sGender) {
			return Object.keys(GENDER_TO_FHIR).find(function (k) {
				return GENDER_TO_FHIR[k] === sGender;
			}) || "";
		},

		/** "Musterstr. 1a" → { streetName: "Musterstr.", houseNumber: "1a" } (ISO 21090 address parts, 5.7) */
		splitLine: function (sLine) {
			const m = /^(.*?)\s+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)$/.exec((sLine || "").trim());
			return m ? { streetName: m[1], houseNumber: m[2].replace(/\s+/g, "") } : { streetName: (sLine || "").trim(), houseNumber: "" };
		},

		/**
		 * Copy of the create context (5.6/5.7) with the address parts the eDMP header needs (STR, HNR):
		 * address.streetName and address.houseNumber of patient and organization, derived from address.line.
		 */
		createContext: function (mContext) {
			const mCopy = Object.assign({}, mContext);
			["patient", "organization"].forEach(function (sKey) {
				const oAddress = mCopy[sKey] && mCopy[sKey].address;
				if (oAddress && oAddress.line && !oAddress.streetName) {
					mCopy[sKey] = Object.assign({}, mCopy[sKey], { address: Object.assign(CdaXml.splitLine(oAddress.line), oAddress) });
				}
			});
			return mCopy;
		},

		/**
		 * Replaces the Ergebnistext elements of an observation by one per value (in the order of aOrder, if given);
		 * they are inserted after the Parameter as the schema requires.
		 */
		setTexts: function (oObservation, aValues, aOrder) {
			const oDoc = oObservation.ownerDocument;
			const sPrefix = (child(oObservation, "Parameter") || oObservation).prefix;
			children(oObservation, "Ergebnistext").forEach(remove);
			const aSorted = aOrder ? aOrder.filter(function (v) {
				return aValues.indexOf(v) >= 0;
			}) : aValues.slice();
			let oAfter = child(oObservation, "Parameter");
			const oIndent = oAfter && oAfter.previousSibling && oAfter.previousSibling.nodeType === 3 ? oAfter.previousSibling : null;
			aSorted.forEach(function (sValue) {
				const oText = oDoc.createElementNS(NS.sciphox, (sPrefix ? sPrefix + ":" : "") + "Ergebnistext");
				oText.setAttribute("V", sValue);
				const oNext = oAfter ? oAfter.nextSibling : oObservation.firstChild;
				if (oIndent && !oIndent.nodeValue.trim()) {
					oObservation.insertBefore(oDoc.createTextNode(oIndent.nodeValue), oNext);
				}
				oObservation.insertBefore(oText, oNext);
				oAfter = oText;
			});
		},

		/**
		 * Removes what a filled template left empty (in place): elements with an empty V or EX attribute
		 * (Ergebnistext, Ergebniswert, PFX, HNR, telecom, id, ...), observations without a result and containers
		 * left empty (Beobachtungen, addr, ...). Following the KBV rule "keine Angabe = Beobachtung weglassen".
		 * @returns {Document} oDoc
		 */
		prune: function (oDoc) {
			pruneElement(oDoc.documentElement);
			return oDoc;
		},

		/**
		 * Applies the field definitions of a terminology (model/terminology.json of the eDMP library) to a copy of a
		 * document before upload: removes observations of the other document kind (EE/EV), normalises values
		 * ("1,8" → "1.80" with the decimals of the unit, zero padding), prunes and checks required fields and ranges.
		 * @param {Document} oDoc copy of the edited document (changed in place)
		 * @param {object} oTerminology { paragraphs: [{ caption, parameters: [{ parameter, kind, required,
		 *        documentKinds, units: [{ unit, decimals, min, max, pad }], children }] }] }
		 * @returns {object[]} problems { type: "required"|"range"|"number"|"paragraph", paragraph, parameter, unit, min, max }
		 */
		finalize: function (oDoc, oTerminology) {
			const aProblems = [];
			const sKind = CdaXml.documentKind(CdaXml.documentType(oDoc));
			const aParagraphs = (oTerminology && oTerminology.paragraphs) || [];
			const isApplicable = function (oDefinition) {
				return !oDefinition.documentKinds || !sKind || oDefinition.documentKinds.indexOf(sKind) >= 0;
			};
			aParagraphs.forEach(function (oParagraph) {
				oParagraph.parameters.forEach(function (oDefinition) {
					const oObservation = CdaXml.observation(oDoc, oParagraph.caption, oDefinition.parameter);
					if (!oObservation) {
						return;
					}
					if (!isApplicable(oDefinition)) {
						remove(oObservation);
						return;
					}
					children(oObservation, "Ergebniswert").forEach(function (oValue) {
						const sRaw = (oValue.getAttribute("V") || "").trim().replace(",", ".");
						if (!sRaw) {
							return;
						}
						const oUnit = (oDefinition.units || []).find(function (u) {
							return u.unit === oValue.getAttribute("U");
						}) || {};
						if (!/^\d+(\.\d+)?$/.test(sRaw)) {
							aProblems.push({ type: "number", paragraph: oParagraph.caption, parameter: oDefinition.parameter });
							return;
						}
						const fValue = Number(sRaw);
						if ((oUnit.min !== undefined && fValue < oUnit.min) || (oUnit.max !== undefined && fValue > oUnit.max)) {
							aProblems.push({ type: "range", paragraph: oParagraph.caption, parameter: oDefinition.parameter,
								unit: oUnit.unit, min: oUnit.min, max: oUnit.max, decimals: oUnit.decimals });
						}
						let sValue = oUnit.decimals !== undefined ? fValue.toFixed(oUnit.decimals) : sRaw;
						while (oUnit.pad && sValue.split(".")[0].length < oUnit.pad) {
							sValue = "0" + sValue;
						}
						oValue.setAttribute("V", sValue);
					});
				});
			});
			CdaXml.prune(oDoc);
			aParagraphs.forEach(function (oParagraph) {
				const oElement = CdaXml.paragraphs(oDoc).find(function (p) {
					return CdaXml.caption(p) === oParagraph.caption;
				});
				oParagraph.parameters.filter(isApplicable).forEach(function (oDefinition) {
					const oObservation = CdaXml.observation(oDoc, oParagraph.caption, oDefinition.parameter);
					const aChildren = children(child(oObservation, "Beobachtungen"), "Beobachtung");
					// a group (nested observations) is complete or missing; a required field must be there
					if ((!oObservation && oDefinition.required) ||
						(oObservation && oDefinition.children && aChildren.length < oDefinition.children.length)) {
						aProblems.push({ type: "required", paragraph: oParagraph.caption, parameter: oDefinition.parameter });
					}
				});
				if (oElement && !CdaXml.observations(oElement).length && !aProblems.some(function (p) {
					return p.paragraph === oParagraph.caption;
				})) {
					aProblems.push({ type: "paragraph", paragraph: oParagraph.caption });
				}
			});
			return aProblems;
		},

		/** @returns {string} KBV file name BSNR_Fallnummer_JJJJMMTT.E<kind><suffix>, e.g. 278012389_123_20261012.EED2 */
		fileName: function (oDoc, sSuffix) {
			const oHeader = element(root(oDoc), "clinical_document_header");
			const oBsnr = children(element(oHeader, "provider/person"), "id").find(function (e) {
				return e.getAttribute("RT") === "BSNR";
			});
			return [oBsnr ? oBsnr.getAttribute("EX") : "", CdaXml.attribute(oHeader, "patient/person/id", "EX"),
				CdaXml.attribute(oHeader, "origination_dttm", "V").replace(/-/g, "")].join("_") + "." +
				CdaXml.documentKind(CdaXml.attribute(oHeader, "document_type_cd", "V")) + (sSuffix || "");
		}
	};
	return CdaXml;
});
