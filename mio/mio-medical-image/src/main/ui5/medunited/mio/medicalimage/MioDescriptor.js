/**
 * Contract between this library and the frontend's MioRegistry (mio/SPECIFICATION.md, 5.2).
 * Kept free of UI dependencies so the registry can load all descriptors cheaply.
 *
 * Medical images are binary documents, so this descriptor extends the contract (mio-medical-image/SPEC.md, 2):
 *   binary: true                  the host passes the bytes (ArrayBuffer/Uint8Array/Blob), not text
 *   mimeTypes                     all MIME types of the IG; the actual Content-Type is the one of the file
 *   matchesContent(bytes, name, documentEntry)  detection by magic bytes instead of matches(oXml)
 *   maxSize                       largest document the ePA accepts
 */
sap.ui.define([
	"./ImageInfo"
], function (ImageInfo) {
	"use strict";

	/** documentEntry.mimeType of ig-medical-image.json as shipped with api-xds (igVersion 3.0.0) */
	const MIME_TYPES = ["image/jpeg", "image/png", "image/tiff", "application/pdf"];

	return {
		id: "medical-image",
		title: "Medizinisches Bild",
		library: "medunited.mio.medicalimage",
		igs: ["medical-image"],
		/**
		 * Default Content-Type only: a created document is submitted as a Blob of its own type
		 * (submit(oBlob, { mimeType, fileName })). application/pdf is allowed by every version of the IG.
		 */
		mimeType: "application/pdf",
		mimeTypes: MIME_TYPES,
		binary: true,
		/**
		 * The IG deliberately prescribes no typeCode, the ePA registry requires one: the uploading system chooses it
		 * (TypeCodeClassification header). BILD = Ergebnisse bildgebender Diagnostik.
		 */
		typeCode: { code: "BILD", displayName: "Ergebnisse bildgebender Diagnostik" },
		/** 25 MB: the size limit of documents in the ePA für alle (gematik information for practices) */
		maxSize: 25 * 1024 * 1024,
		viewName: "medunited.mio.medicalimage.view.MedicalImageObjectPage",
		/** the Object Page supports startCreate (upload of an existing image file for the current patient) */
		canCreate: true,
		createTitle: "Bild hochladen",
		/** example documents (Maven module src/main/resources/mio/medicalimage/examples), relative to the library */
		examples: [
			"examples/medical-image-wound-photo.jpg",
			"examples/medical-image-xray-hand.png",
			"examples/medical-image-ultrasound.tif",
			"examples/medical-image-mri-knee.pdf",
			"examples/medical-image-minimal.png",
			"examples/medical-image-created-by-ui.jpg"
		],

		/** XML documents are never medical images of this IG. */
		matches: function () {
			return false;
		},

		/**
		 * @param {ArrayBuffer|Uint8Array} vContent document bytes
		 * @param {string} [sFileName] document name (not used for the decision)
		 * @param {object} [mDocumentEntry] XDS metadata if the host knows them ({ classCode, ... })
		 * @returns {boolean} true for JPEG, PNG and TIFF; for PDF only with classCode BIL (Bilddaten), because
		 *   most PDFs in the ePA are letters and reports that the host shows in its PDF viewer
		 */
		matchesContent: function (vContent, sFileName, mDocumentEntry) {
			let sMimeType;
			try {
				sMimeType = vContent ? ImageInfo.sniff(vContent) : "";
			} catch (oError) {
				return false;
			}
			if (sMimeType === ImageInfo.PDF) {
				const vClassCode = mDocumentEntry && mDocumentEntry.classCode;
				return (vClassCode && (vClassCode.code || vClassCode)) === "BIL";
			}
			return MIME_TYPES.indexOf(sMimeType) >= 0;
		}
	};
});
