/**
 * Registry of the MIO libraries (Maven modules mio/mio-*, UI5 libraries medunited.mio.*).
 * See mio/SPECIFICATION.md, chapter 5.4. A new MIO module adds its descriptor module to LIBRARIES.
 */
sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/base/Log"
], function (XMLView, Log) {
	"use strict";

	const LIBRARIES = [
		"medunited/mio/vaccination/MioDescriptor",
		"medunited/mio/childsrecord/MioDescriptor",
		"medunited/mio/mothersrecord/MioDescriptor",
		"medunited/mio/dentalrecord/MioDescriptor",
		"medunited/mio/epka/MioDescriptor",
		"medunited/mio/diga/MioDescriptor",
		"medunited/mio/eau/MioDescriptor",
		"medunited/mio/eab/MioDescriptor",
		"medunited/mio/nfd/MioDescriptor",
		"medunited/mio/dpe/MioDescriptor",
		"medunited/mio/emp/MioDescriptor",
		"medunited/mio/medicalimage/MioDescriptor",
		"medunited/mio/dmpdm2/MioDescriptor",
		"medunited/mio/dmpasthma/MioDescriptor",
		"medunited/mio/dmpbrk/MioDescriptor",
		"medunited/mio/dmpcopd/MioDescriptor",
		"medunited/mio/dmpcr/MioDescriptor",
		"medunited/mio/dmpdepression/MioDescriptor",
		"medunited/mio/dmpdm1/MioDescriptor",
		"medunited/mio/dmphi/MioDescriptor",
		"medunited/mio/dmpkhk/MioDescriptor",
		"medunited/mio/dmpost/MioDescriptor",
		"medunited/mio/dmprheuma/MioDescriptor",
		"medunited/mio/laborbefund/MioDescriptor"
	];

	/** Text of an XML document in the encoding its declaration names (NFD, DPE, eMP and CDA are often ISO-8859-15). */
	function decodeText(oBuffer) {
		const aHead = new Uint8Array(oBuffer, 0, Math.min(oBuffer.byteLength, 200));
		const oMatch = /^\s*<\?xml[^>]*encoding\s*=\s*["']([A-Za-z0-9._-]+)["']/.exec(String.fromCharCode.apply(null, aHead));
		try {
			return new TextDecoder(oMatch ? oMatch[1] : "utf-8").decode(oBuffer);
		} catch (e) {
			return new TextDecoder("utf-8").decode(oBuffer);
		}
	}

	let oDescriptorsPromise;

	function loadDescriptors() {
		if (!oDescriptorsPromise) {
			oDescriptorsPromise = Promise.all(LIBRARIES.map(function (sModule) {
				return new Promise(function (resolve) {
					sap.ui.require([sModule], resolve, function (oError) {
						// a module that is not deployed must not break the document viewer
						Log.warning("MIO library not available: " + sModule, oError && oError.message);
						resolve(null);
					});
				});
			})).then(function (aDescriptors) {
				return aDescriptors.filter(Boolean);
			});
		}
		return oDescriptorsPromise;
	}

	function loadView(oDescriptor) {
		const sLibraryModule = oDescriptor.library.replace(/\./g, "/") + "/library";
		return new Promise(function (resolve, reject) {
			sap.ui.require([sLibraryModule], resolve, reject);
		}).then(function () {
			return XMLView.create({ viewName: oDescriptor.viewName });
		});
	}

	function parseXml(sXml) {
		const oXml = new DOMParser().parseFromString(sXml, "application/xml");
		return oXml.getElementsByTagName("parsererror").length ? null : oXml;
	}

	return {

		/** @returns {Promise<object[]>} descriptors of all deployed MIO libraries */
		getDescriptors: loadDescriptors,

		/**
		 * @param {string} sText document content
		 * @param {string} [sFileName] document name
		 * @returns {Promise<object|null>} descriptor of the library that displays this document
		 */
		detect: function (sText, sFileName) {
			const oXml = parseXml(sText);
			if (!oXml) {
				return Promise.resolve(null);
			}
			return loadDescriptors().then(function (aDescriptors) {
				return aDescriptors.find(function (oDescriptor) {
					try {
						return oDescriptor.matches(oXml, sFileName);
					} catch (oError) {
						Log.error("MIO descriptor " + oDescriptor.id + " failed", oError);
						return false;
					}
				}) || null;
			});
		},

		decodeText: decodeText,

		/**
		 * Detects the library of a document given as bytes (mio/SPECIFICATION.md 5.4). Binary libraries
		 * (descriptor.binary, e.g. medical images) get the bytes, all others the decoded text.
		 * @param {ArrayBuffer} oBuffer document content
		 * @param {string} [sFileName] document name
		 * @param {object} [mDocumentEntry] XDS metadata if known ({ classCode, ... })
		 * @returns {Promise<{descriptor: object, content: ArrayBuffer|string}|null>}
		 */
		detectContent: function (oBuffer, sFileName, mDocumentEntry) {
			return loadDescriptors().then((aDescriptors) => {
				const oBinary = aDescriptors.find(function (oDescriptor) {
					try {
						return oDescriptor.binary && oDescriptor.matchesContent(oBuffer, sFileName, mDocumentEntry);
					} catch (oError) {
						Log.error("MIO descriptor " + oDescriptor.id + " failed", oError);
						return false;
					}
				});
				if (oBinary) {
					return { descriptor: oBinary, content: oBuffer };
				}
				const sText = decodeText(oBuffer);
				return this.detect(sText, sFileName).then((oDescriptor) => oDescriptor ? { descriptor: oDescriptor, content: sText } : null);
			});
		},

		/**
		 * IG a created document is uploaded with: descriptor.igFor(oXml) where a library has several versions,
		 * otherwise its first IG.
		 */
		igFor: function (oDescriptor, vContent) {
			if (typeof oDescriptor.igFor === "function" && typeof vContent === "string") {
				const oXml = parseXml(vContent);
				const sIg = oXml && oDescriptor.igFor(oXml);
				if (sIg) {
					return sIg;
				}
			}
			return oDescriptor.igs[0];
		},

		/**
		 * Loads the library of a descriptor and creates its Object Page view showing sText.
		 * @returns {Promise<sap.ui.core.mvc.View>}
		 */
		createView: function (oDescriptor, sText, mContext) {
			return loadView(oDescriptor).then(function (oView) {
				oView.getController().setDocument(sText, mContext);
				return oView;
			});
		},

		/**
		 * Loads the library of a descriptor and opens its Object Page in the create mode.
		 * @param {object} mContext { patient, practitioner, organization (loadContext()),
		 *                            submit: function(sText) → Promise, cancel: function() }
		 * @returns {Promise<sap.ui.core.mvc.View>}
		 */
		createNewView: function (oDescriptor, mContext) {
			return loadView(oDescriptor).then(function (oView) {
				return oView.getController().startCreate(mContext).then(function () {
					return oView;
				});
			});
		},

		/**
		 * Loads the context of the create mode (mio/SPECIFICATION.md 5.6): practitioner from the eHBA and organization
		 * from the SMC-B via the Konnektor operations EventService#GetCards and CertificateService#ReadCardCertificate.
		 * The MIO libraries get the result injected; only the host (patient page, preview) knows the URLs.
		 * @param {object} mSource { patient, coverage, cardsUrl: function(sCardType), certificateUrl: function(sCardHandle),
		 *                           hbaIccsn, smcbIccsn }
		 * @returns {Promise<object>} { patient, coverage, practitioner, organization }
		 */
		loadContext: function (mSource) {
			return new Promise(function (resolve, reject) {
				sap.ui.require(["medunited/mio/common/MioContext"], resolve, reject);
			}).then((MioContext) => this._loadContext(mSource, MioContext));
		},

		_loadContext: function (mSource, MioContext) {
			const getXml = (sUrl) => fetch(sUrl).then((oResponse) => oResponse.ok
				? oResponse.text() : oResponse.text().then((sText) => Promise.reject(new Error(sText || String(oResponse.status)))));
			const loadCard = (sCardType, sIccsn, sMissing) => getXml(mSource.cardsUrl(sCardType)).then((sCards) => {
				const aCards = MioContext.cards(sCards);
				const oCard = aCards.find((c) => c.Iccsn === sIccsn) || aCards[0];
				if (!oCard) {
					throw new Error(sMissing);
				}
				return getXml(mSource.certificateUrl(oCard.CardHandle)).then((sCertificate) => ({
					card: oCard, certificate: MioContext.certificate(sCertificate)
				}));
			});
			return Promise.all([
				loadCard("HBA", mSource.hbaIccsn, "Kein eHBA gesteckt."),
				loadCard("SMC-B", mSource.smcbIccsn, "Keine SMC-B verfügbar.")
			]).then(([oHba, oSmcb]) => {
				const mContext = {
					patient: mSource.patient,
					coverage: mSource.coverage,
					practitioner: MioContext.practitioner(oHba.card, oHba.certificate),
					organization: MioContext.organization(oSmcb.card, oSmcb.certificate)
				};
				if (!mContext.practitioner.identifier || !mContext.practitioner.name) {
					throw new Error("Telematik-ID oder Name im eHBA-Zertifikat nicht lesbar.");
				}
				if (!mContext.organization.identifier || !mContext.organization.name) {
					throw new Error("Telematik-ID oder Name im SMC-B-Zertifikat nicht lesbar.");
				}
				return mContext;
			});
		},

		/** @returns {Promise<object[]>} descriptors of libraries that can create new documents */
		getCreatableDescriptors: function () {
			return loadDescriptors().then(function (aDescriptors) {
				return aDescriptors.filter(function (d) {
					return d.canCreate;
				});
			});
		},

		/**
		 * @param {string} sIg value of the ig query parameter
		 * @returns {Promise<object|null>} descriptor that handles this IG
		 */
		findByIg: function (sIg) {
			return loadDescriptors().then(function (aDescriptors) {
				return aDescriptors.find(function (d) {
					return d.igs.indexOf(sIg) !== -1;
				}) || null;
			});
		}
	};
});
