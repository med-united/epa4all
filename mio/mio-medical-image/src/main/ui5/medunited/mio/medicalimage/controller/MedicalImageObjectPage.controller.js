/**
 * Object Page of medical images (ePA IG "medical-image"; mio/mio-medical-image/SPEC.md).
 *
 * The document is binary, so instead of the XMLModel of the base controller the model "mio" is a JSONModel
 * with what ImageInfo reads from the bytes plus object URLs of the bytes for display and download. The bytes
 * themselves stay unchanged (getDocument()); only the optional removal of GPS location data in the create
 * mode (beforeSave) touches them.
 *
 * Contract extensions for binary content (SPEC.md, chapter 2):
 *   setDocument(vContent, mOptions)  vContent: ArrayBuffer, Uint8Array, Blob, or a data: URL / binary string;
 *                                    mOptions: { fileName, documentEntry }
 *   startCreate(mContext)            mContext.submit(oBlob, { mimeType, fileName }) instead of submit(sXml)
 */
sap.ui.define([
	"medunited/mio/common/controller/MioObjectPageController",
	"sap/ui/model/json/JSONModel",
	"sap/ui/core/format/FileSizeFormat",
	"sap/base/security/encodeXML",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"../ImageInfo",
	"../MioDescriptor"
], function (MioObjectPageController, JSONModel, FileSizeFormat, encodeXML, MessageBox, MessageToast, ImageInfo, MioDescriptor) {
	"use strict";

	function emptyDocument() {
		return {
			fileName: "", mimeType: "", format: "", size: 0, width: 0, height: 0, pages: 0, bitDepth: 0, compression: "",
			pdfVersion: "", title: "", description: "", author: "", created: "", make: "", model: "", software: "",
			orientation: 0, hasLocation: false, sha1: "", hexDump: "", imageUrl: "", pdfUrl: "", downloadUrl: "",
			documentEntry: null
		};
	}

	function emptyView(bEditMode) {
		return {
			editMode: !!bEditMode, source: "", error: "", fileError: "", previewError: "",
			removeLocation: true, locationRemovable: false, patientText: "", practitionerText: "", organizationText: ""
		};
	}

	function humanName(oName) {
		return oName ? ["prefix", "given", "family"].map(function (s) {
			return oName[s];
		}).filter(Boolean).join(" ") : "";
	}

	/** binary string (char codes 0-255) or data: URL → bytes; null for text that was decoded from binary */
	function stringToBytes(s) {
		const m = /^data:[^,]*;base64,(.*)$/s.exec(s);
		const sBinary = m ? atob(m[1]) : s;
		const a = new Uint8Array(sBinary.length);
		for (let i = 0; i < sBinary.length; i++) {
			const c = sBinary.charCodeAt(i);
			if (c > 255) {
				return null;
			}
			a[i] = c;
		}
		return a;
	}

	return MioObjectPageController.extend("medunited.mio.medicalimage.controller.MedicalImageObjectPage", {

		onInit: function () {
			MioObjectPageController.prototype.onInit.apply(this, arguments);
			const oView = this.getView();
			// classCode and modalities (eventCodeList) of ig-medical-image.json (tools/generate_terminology.py)
			oView.setModel(new JSONModel(sap.ui.require.toUrl("medunited/mio/medicalimage/model/terminology.json")), "terminology");
			oView.setModel(new JSONModel(emptyDocument()), "mio");
			oView.setModel(new JSONModel(emptyView(false)), "view");
			this._aUrls = [];
		},

		onExit: function () {
			this._revokeUrls();
		},

		getI18nBundleName: function () {
			return "medunited.mio.medicalimage.i18n.i18n";
		},

		/** @returns {Uint8Array|undefined} the bytes of the document (unchanged) */
		getDocument: function () {
			return this._aBytes;
		},

		/**
		 * Shows a document.
		 * @param {ArrayBuffer|Uint8Array|Blob|string} vContent the bytes; a string only as data: URL or binary string
		 * @param {object} [mOptions] { fileName, documentEntry: { title, classCode, eventCodeList, creationTime, author } }
		 * @returns {Promise} resolves when preview and hash are ready
		 */
		setDocument: function (vContent, mOptions) {
			const oViewModel = this.getView().getModel("view");
			oViewModel.setData(emptyView(false));
			const pBytes = vContent instanceof Blob ? vContent.arrayBuffer() : Promise.resolve(vContent);
			return pBytes.then((vBytes) => {
				let aBytes;
				if (typeof vBytes === "string") {
					aBytes = stringToBytes(vBytes);
					if (!aBytes) {
						throw new Error(this._text("errBinaryAsText"));
					}
				} else {
					aBytes = ImageInfo.toBytes(vBytes);
				}
				const pLoaded = this._load(aBytes, mOptions || {});
				if (!ImageInfo.sniff(aBytes)) {
					throw new Error(this._text("errUnknownFormat"));
				}
				return pLoaded;
			}).catch((oError) => {
				oViewModel.setProperty("/error", oError.message);
			});
		},

		/**
		 * Create mode: choose a file, check it, upload it as it is.
		 * @param {object} mContext { patient, practitioner, organization (FHIR names, 5.7), submit(oBlob, { mimeType, fileName }), cancel() }
		 */
		startCreate: function (mContext) {
			this._mCreateContext = mContext || {};
			this._revokeUrls();
			this._aBytes = undefined;
			this.getView().getModel("mio").setData(emptyDocument());
			const oPatient = this._mCreateContext.patient || {};
			const oPractitioner = this._mCreateContext.practitioner || {};
			const oOrganization = this._mCreateContext.organization || {};
			this.getView().getModel("view").setData(Object.assign(emptyView(true), {
				patientText: [humanName(oPatient.name), this.fmtDate(oPatient.birthDate), oPatient.identifier && oPatient.identifier.kvid10]
					.filter(Boolean).join(" · "),
				practitionerText: [humanName(oPractitioner.name), oPractitioner.identifier && oPractitioner.identifier.telematikId]
					.filter(Boolean).join(" · "),
				organizationText: [oOrganization.name, oOrganization.identifier && oOrganization.identifier.telematikId]
					.filter(Boolean).join(" · ")
			}));
			const oUploader = this.byId("fileUploader");
			if (oUploader) {
				oUploader.clear();
			}
			return Promise.resolve(this.onCreated());
		},

		/** FileUploader change: read the chosen file, check it and show it. */
		onFileChange: function (oEvent) {
			const aFiles = oEvent.getParameter("files");
			const oFile = aFiles && aFiles[0];
			if (!oFile) {
				return Promise.resolve();
			}
			return oFile.arrayBuffer().then((oBuffer) => this.loadFile(new Uint8Array(oBuffer), oFile.name));
		},

		/**
		 * Create mode: takes the bytes of a chosen file.
		 * @returns {Promise} resolves when the preview is ready
		 */
		loadFile: function (aBytes, sFileName) {
			const oViewModel = this.getView().getModel("view");
			const sMimeType = ImageInfo.sniff(aBytes);
			let sError = "";
			if (!aBytes.length) {
				sError = this._text("errEmpty");
			} else if (aBytes.length > MioDescriptor.maxSize) {
				sError = this._text("errTooLarge", [this.fmtSize(aBytes.length), this.fmtSize(MioDescriptor.maxSize)]);
			} else if (!sMimeType) {
				sError = this._text("errFormat");
			} else if (MioDescriptor.mimeTypes.indexOf(sMimeType) < 0) {
				sError = this._text("errFormatNotAllowed", [sMimeType]);
			}
			oViewModel.setProperty("/fileError", sError);
			oViewModel.setProperty("/previewError", "");
			oViewModel.setProperty("/removeLocation", true);
			oViewModel.setProperty("/locationRemovable", ImageInfo.canRemoveLocation(sMimeType));
			return this._load(aBytes, { fileName: sFileName });
		},

		/** Optional hook: the bytes to upload (a copy without GPS data if chosen). Throw an Error to stop. */
		beforeSave: function (aBytes) {
			const oViewModel = this.getView().getModel("view");
			const bRemove = this.getView().getModel("mio").getProperty("/hasLocation") && oViewModel.getProperty("/removeLocation") &&
				oViewModel.getProperty("/locationRemovable");
			return bRemove ? ImageInfo.removeLocation(aBytes) : aBytes;
		},

		/** Footer button "In ePA hochladen". */
		onMioSave: function () {
			const oViewModel = this.getView().getModel("view");
			const oModel = this.getView().getModel("mio");
			const sTitle = this._commonText("validationTitle");
			if (!this._aBytes) {
				MessageBox.error(this._text("errNoFile"), { title: sTitle });
				return;
			}
			if (oViewModel.getProperty("/fileError")) {
				MessageBox.error(oViewModel.getProperty("/fileError"), { title: sTitle });
				return;
			}
			if (this._markRequired()) {
				MessageBox.error(this._commonText("requiredMissing"), { title: sTitle });
				return;
			}
			let aBytes;
			try {
				aBytes = this.beforeSave(this._aBytes) || this._aBytes;
			} catch (oError) {
				MessageBox.error(oError.message, { title: sTitle });
				return;
			}
			const sMimeType = oModel.getProperty("/mimeType");
			const sFileName = this._fileName(oModel.getProperty("/fileName"), sMimeType);
			const oBlob = new Blob([aBytes], { type: sMimeType });
			const oView = this.getView();
			oView.setBusy(true);
			Promise.resolve(this._mCreateContext.submit ? this._mCreateContext.submit(oBlob, { mimeType: sMimeType, fileName: sFileName }) : undefined)
				.then(() => this.setDocument(aBytes, { fileName: sFileName }))
				.then(() => MessageToast.show(this._commonText("uploaded")))
				.catch((oError) => {
					if (oError && oError.message) {
						MessageBox.error(oError.message);
					}
				})
				.finally(() => oView.setBusy(false));
		},

		/** Downloads the document under its file name (object URL of the unchanged bytes). */
		onDownload: function () {
			const oModel = this.getView().getModel("mio");
			const sUrl = oModel.getProperty("/downloadUrl");
			if (!sUrl) {
				return;
			}
			const oLink = document.createElement("a");
			oLink.href = sUrl;
			oLink.download = this._fileName(oModel.getProperty("/fileName"), oModel.getProperty("/mimeType"));
			document.body.appendChild(oLink);
			oLink.click();
			oLink.remove();
		},

		// ---- formatters ----

		fmtSubtitle: function (sFileName, sFormat, sPatient) {
			return [sPatient, sFileName, sFormat].filter(Boolean).join(" · ");
		},

		fmtDimensions: function (iWidth, iHeight) {
			return iWidth && iHeight ? this._text("dimensions", [String(iWidth), String(iHeight)]) : "";
		},

		fmtSize: function (iBytes) {
			if (!iBytes) {
				return "";
			}
			this._oSizeFormat = this._oSizeFormat || FileSizeFormat.getInstance({ maxFractionDigits: 1 });
			return this._oSizeFormat.format(iBytes);
		},

		/** "2026-11-28T10:42:00" → "28.11.2026, 10:42"; dates without time as fmtDate */
		fmtDateTime: function (sValue) {
			const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(sValue || "");
			return m ? m[3] + "." + m[2] + "." + m[1] + ", " + m[4] + ":" + m[5] : this.fmtDate(sValue);
		},

		/** natural size, at most 960 px wide */
		fmtImageWidth: function (iWidth) {
			return iWidth ? Math.min(iWidth, 960) + "px" : "";
		},

		/** iframe for the browser's PDF viewer; the URL is an object URL created by this controller */
		fmtPdfFrame: function (sUrl, sTitle, sFileName) {
			if (!sUrl || sUrl.indexOf("blob:") !== 0) {
				return "<div></div>";
			}
			return "<iframe class=\"medunitedMioPdfFrame\" src=\"" + encodeXML(sUrl) + "\" title=\"" + encodeXML(sTitle || sFileName || "PDF") +
				"\" style=\"width: 100%; height: 40rem; border: 0;\"></iframe>";
		},

		fmtTiffPages: function (iPages) {
			return iPages > 1 ? this._text("tiffFirstPage", [String(iPages)]) : "";
		},

		/** the section "Bildinformationen" is hidden without descriptive metadata (SPECIFICATION.md 5.3) */
		fmtHasImageInfo: function (sError) {
			return !sError && Array.prototype.slice.call(arguments, 1).some(Boolean);
		},

		/** "CT" or { code: "CT" } → "CT – Computed Tomography" (DICOM CID 29 from the IG) */
		fmtModality: function (vCode) {
			const sCode = vCode && (vCode.code || vCode);
			if (!sCode || typeof sCode !== "string") {
				return "";
			}
			const oTerminology = this.getView().getModel("terminology");
			const oModality = ((oTerminology && oTerminology.getProperty("/modalities")) || [])
				.find((m) => m.code === sCode);
			const sDisplay = (vCode && vCode.display) || (oModality && oModality.display);
			return sDisplay ? sCode + " – " + sDisplay : sCode;
		},

		fmtModalities: function (aCodes) {
			return (aCodes || []).map(this.fmtModality, this).filter(Boolean).join(", ");
		},

		fmtClassCode: function (vCode) {
			const sCode = vCode && (vCode.code || vCode);
			const oTerminology = this.getView().getModel("terminology");
			const oClass = oTerminology && oTerminology.getProperty("/classCode");
			if (!sCode) {
				return "";
			}
			return oClass && oClass.code === sCode ? sCode + " – " + oClass.display : String(sCode);
		},

		// ---- internals ----

		/** Puts the facts of the bytes into the model "mio" and creates the object URLs for display and download. */
		_load: function (aBytes, mOptions) {
			this._revokeUrls();
			this._aBytes = aBytes;
			const oInfo = ImageInfo.read(aBytes);
			const oModel = this.getView().getModel("mio");
			const sDownloadUrl = this._url(new Blob([aBytes], { type: oInfo.mimeType || "application/octet-stream" }));
			const sFileName = (mOptions.fileName || "").split(/[\\/]/).pop().split("?")[0];
			oModel.setData(Object.assign(emptyDocument(), oInfo, {
				fileName: sFileName ? decodeURIComponent(sFileName) : "",
				hexDump: ImageInfo.hexDump(aBytes, 64),
				downloadUrl: sDownloadUrl,
				pdfUrl: oInfo.mimeType === ImageInfo.PDF ? sDownloadUrl : "",
				imageUrl: oInfo.mimeType === ImageInfo.JPEG || oInfo.mimeType === ImageInfo.PNG ? sDownloadUrl : "",
				documentEntry: this._documentEntry(mOptions.documentEntry)
			}));
			const pPreview = oInfo.mimeType === ImageInfo.TIFF ? this._tiffPreview(aBytes) : Promise.resolve();
			const pHash = ImageInfo.sha1(aBytes).then((sHash) => {
				if (this._aBytes === aBytes) {
					oModel.setProperty("/sha1", sHash);
				}
			});
			return Promise.all([pPreview, pHash]);
		},

		/** TIFF: first page decoded to a PNG object URL (Chrome, Firefox and Edge do not render TIFF) */
		_tiffPreview: function (aBytes) {
			return ImageInfo.decodeTiff(aBytes).then((oImage) => {
				const oCanvas = document.createElement("canvas");
				oCanvas.width = oImage.width;
				oCanvas.height = oImage.height;
				oCanvas.getContext("2d").putImageData(new ImageData(oImage.data, oImage.width, oImage.height), 0, 0);
				return new Promise((resolve) => oCanvas.toBlob(resolve, "image/png"));
			}).then((oPng) => {
				if (this._aBytes === aBytes) {
					this.getView().getModel("mio").setProperty("/imageUrl", this._url(oPng));
				}
			}).catch((oError) => {
				this.getView().getModel("view").setProperty("/previewError", this._text("previewNotPossible", [oError.message]));
			});
		},

		/** XDS metadata passed by the host, normalized: eventCodeList as list of { code, display } */
		_documentEntry: function (mEntry) {
			if (!mEntry) {
				return null;
			}
			return Object.assign({}, mEntry, {
				eventCodeList: (mEntry.eventCodeList || []).map(function (v) {
					return typeof v === "string" ? { code: v } : v;
				})
			});
		},

		/** file name with the extension of the detected format (the ePA derives nothing from the name) */
		_fileName: function (sName, sMimeType) {
			const sExtension = ImageInfo.extension(sMimeType);
			const sBase = (sName || "medical-image").trim();
			const aAliases = { jpg: ["jpg", "jpeg"], tif: ["tif", "tiff"] }[sExtension] || [sExtension];
			const sCurrent = (/\.([^.]+)$/.exec(sBase) || [])[1];
			return sCurrent && aAliases.indexOf(sCurrent.toLowerCase()) >= 0 ? sBase : sBase + "." + sExtension;
		},

		_url: function (oBlob) {
			const sUrl = URL.createObjectURL(oBlob);
			this._aUrls.push(sUrl);
			return sUrl;
		},

		_revokeUrls: function () {
			(this._aUrls || []).forEach(function (sUrl) {
				URL.revokeObjectURL(sUrl);
			});
			this._aUrls = [];
		},

		_text: function (sKey, aArgs) {
			return this.getView().getModel("mioI18n").getResourceBundle().getText(sKey, aArgs);
		}
	});
});
