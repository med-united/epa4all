/**
 * Turns the Konnektor responses the host loaded (mio/SPECIFICATION.md 5.6) into the context of the create mode,
 * with FHIR names (5.7). Pure functions: no requests.
 *
 *   EventService#GetCards                    GET event/cards?cardType=HBA|SMC-B               → cards()
 *   CertificateService#ReadCardCertificate   GET certificate/readcardcertificate?cardHandle=…  → certificate()
 *
 *   practitioner(oHbaCard, oHbaCertificate)   → { identifier: { telematikId }, name: { prefix, given, family, namenszusatz } }
 *   organization(oSmcbCard, oSmcbCertificate) → { identifier: { telematikId }, name, address: { … } }
 */
sap.ui.define([], function () {
	"use strict";

	const SUBJECT = {
		"2.5.4.3": "commonName", "2.5.4.4": "surname", "2.5.4.42": "givenName", "2.5.4.12": "title",
		"2.5.4.10": "organizationName", "2.5.4.9": "street", "2.5.4.17": "postalCode", "2.5.4.7": "localityName",
		"2.5.4.6": "countryName"
	};
	const ADMISSION = "1.3.36.8.3.3";
	// Namenszusätze (DEÜV Anlage 7) that card certificates carry at the end of givenName, e.g. "Tanja Freifrau"
	const NAMENSZUSATZ = /\s+((?:Freifrau|Freiherr|Freiin|Baronin|Baron|Gräfin|Graf|Fürstin|Fürst|Prinzessin|Prinz|Herzogin|Herzog|Edle|Edler|Ritter|Landgräfin|Landgraf|Markgräfin|Markgraf|Erbprinzessin|Erbprinz)(?:\s+(?:von|zu|vom|zum|zur|von und zu))?)$/;

	/** Splits a trailing Namenszusatz off a given name: "Tanja Freifrau" → ["Tanja", "Freifrau"] */
	function splitNamenszusatz(sGiven) {
		const aMatch = sGiven ? NAMENSZUSATZ.exec(sGiven) : null;
		return aMatch ? [sGiven.slice(0, aMatch.index), aMatch[1]] : [sGiven, undefined];
	}
	const STRING_TAGS = [0x0c, 0x13, 0x14, 0x16, 0x1e];

	function toDocument(vXml) {
		return typeof vXml === "string" ? new DOMParser().parseFromString(vXml, "application/xml") : vXml;
	}

	function text(oElement, sLocalName) {
		const oChild = oElement && oElement.getElementsByTagNameNS("*", sLocalName)[0];
		return oChild ? oChild.textContent.trim() : "";
	}

	// ---- minimal DER reader: enough for the subject and the admission extension of X.509 ----

	function read(a, i) {
		const iTag = a[i];
		let iLength = a[i + 1];
		let iStart = i + 2;
		if (iLength & 0x80) {
			const n = iLength & 0x7f;
			iLength = 0;
			for (let k = 0; k < n; k++) {
				iLength = iLength * 256 + a[iStart + k];
			}
			iStart += n;
		}
		return { tag: iTag, start: iStart, end: iStart + iLength };
	}

	function children(a, oNode) {
		const aChildren = [];
		for (let i = oNode.start; i < oNode.end;) {
			const oChild = read(a, i);
			aChildren.push(oChild);
			i = oChild.end;
		}
		return aChildren;
	}

	function oid(a, oNode) {
		const aParts = [Math.floor(a[oNode.start] / 40), a[oNode.start] % 40];
		let v = 0;
		for (let i = oNode.start + 1; i < oNode.end; i++) {
			v = v * 128 + (a[i] & 0x7f);
			if (!(a[i] & 0x80)) {
				aParts.push(v);
				v = 0;
			}
		}
		return aParts.join(".");
	}

	function string(a, oNode) {
		const aBytes = a.subarray(oNode.start, oNode.end);
		if (oNode.tag === 0x1e) {
			return new TextDecoder("utf-16be").decode(aBytes);
		}
		return new TextDecoder(oNode.tag === 0x0c ? "utf-8" : "latin1").decode(aBytes);
	}

	function subject(a, oName) {
		const mSubject = {};
		children(a, oName).forEach(function (oSet) {
			children(a, oSet).forEach(function (oPair) {
				const aPair = children(a, oPair);
				const sKey = SUBJECT[oid(a, aPair[0])];
				if (sKey && aPair[1]) {
					mSubject[sKey] = string(a, aPair[1]);
				}
			});
		});
		return mSubject;
	}

	/** ProfessionInfo: [namingAuthority], professionItems (SEQ OF string), [professionOIDs (SEQ OF OID)], [registrationNumber] */
	function admission(a, oNode, oResult) {
		if (oNode.tag !== 0x30 && oNode.tag !== 0x04) {
			return oResult;
		}
		const aChildren = children(a, oNode);
		const iOids = aChildren.findIndex(function (c) {
			return c.tag === 0x30 && children(a, c).every(function (o) {
				return o.tag === 0x06;
			}) && c.end > c.start;
		});
		if (iOids > 0 && !oResult.professionOID) {
			oResult.professionOID = oid(a, children(a, aChildren[iOids])[0]);
			const oItems = aChildren[iOids - 1];
			oResult.professionItem = oItems.tag === 0x30 && children(a, oItems).length ? string(a, children(a, oItems)[0]) : "";
			const oNumber = aChildren[iOids + 1];
			oResult.registrationNumber = oNumber && STRING_TAGS.indexOf(oNumber.tag) >= 0 ? string(a, oNumber) : "";
			return oResult;
		}
		aChildren.forEach(function (c) {
			admission(a, c, oResult);
		});
		return oResult;
	}

	/** @returns {{subject: object, admission: object}} parsed X.509 certificate (Base64 DER) */
	function x509(sBase64) {
		const a = Uint8Array.from(atob(sBase64.replace(/\s+/g, "")), function (c) {
			return c.charCodeAt(0);
		});
		const aTbs = children(a, children(a, read(a, 0))[0]);
		const iOffset = aTbs[0].tag === 0xa0 ? 1 : 0; // [0] version
		const oResult = { subject: subject(a, aTbs[iOffset + 4]), admission: {} };
		const oExtensions = aTbs.find(function (c) {
			return c.tag === 0xa3;
		});
		if (oExtensions) {
			children(a, children(a, oExtensions)[0]).forEach(function (oExtension) {
				const aParts = children(a, oExtension);
				if (oid(a, aParts[0]) === ADMISSION) {
					admission(a, read(a, aParts[aParts.length - 1].start), oResult.admission);
				}
			});
		}
		return oResult;
	}

	function compact(o) {
		Object.keys(o).forEach(function (k) {
			if (o[k] && typeof o[k] === "object") {
				compact(o[k]);
			}
			if (o[k] === "" || o[k] === undefined || (o[k] && typeof o[k] === "object" && !Object.keys(o[k]).length)) {
				delete o[k];
			}
		});
		return o;
	}

	return {
		/** @returns {object[]} Card elements of a GetCardsResponse: { CardHandle, CardType, Iccsn, CardHolderName } */
		cards: function (vGetCardsResponse) {
			const aCards = toDocument(vGetCardsResponse).getElementsByTagNameNS("*", "Card");
			return Array.prototype.map.call(aCards, function (oCard) {
				return {
					CardHandle: text(oCard, "CardHandle"),
					CardType: text(oCard, "CardType"),
					Iccsn: text(oCard, "Iccsn"),
					CardHolderName: text(oCard, "CardHolderName")
				};
			});
		},

		/** @returns {object|undefined} first certificate of a ReadCardCertificateResponse: { subject, admission } */
		certificate: function (vReadCardCertificateResponse) {
			const sBase64 = text(toDocument(vReadCardCertificateResponse), "X509Certificate");
			return sBase64 ? x509(sBase64) : undefined;
		},

		practitioner: function (oCard, oCertificate) {
			const mSubject = (oCertificate && oCertificate.subject) || {};
			const mAdmission = (oCertificate && oCertificate.admission) || {};
			const [sGiven, sNamenszusatz] = splitNamenszusatz(mSubject.givenName);
			return compact({
				identifier: { telematikId: mAdmission.registrationNumber },
				name: {
					prefix: mSubject.title,
					given: sGiven,
					namenszusatz: sNamenszusatz,
					family: mSubject.surname || (!mSubject.givenName ? mSubject.commonName || (oCard && oCard.CardHolderName) : "")
				},
				professionOID: mAdmission.professionOID
			});
		},

		organization: function (oCard, oCertificate) {
			const mSubject = (oCertificate && oCertificate.subject) || {};
			const mAdmission = (oCertificate && oCertificate.admission) || {};
			return compact({
				identifier: { telematikId: mAdmission.registrationNumber },
				name: mSubject.organizationName || mSubject.commonName || (oCard && oCard.CardHolderName),
				address: {
					line: mSubject.street,
					postalCode: mSubject.postalCode,
					city: mSubject.localityName,
					country: mSubject.countryName === "DE" ? "D" : mSubject.countryName
				}
			});
		},

		/** exported for tests */
		x509: x509
	};
});
