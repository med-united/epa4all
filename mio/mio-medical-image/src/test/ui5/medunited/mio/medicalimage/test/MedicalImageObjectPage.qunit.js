sap.ui.define([
	"sap/ui/core/mvc/XMLView",
	"sap/ui/test/utils/nextUIUpdate",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ui/thirdparty/sinon",
	"medunited/mio/medicalimage/ImageInfo",
	"medunited/mio/medicalimage/MioDescriptor",
	"medunited/mio/medicalimage/library"
], function (XMLView, nextUIUpdate, MessageBox, MessageToast, sinon, ImageInfo, MioDescriptor) {
	"use strict";

	const VIEW = "medunited.mio.medicalimage.view.MedicalImageObjectPage";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/medicalimage/examples/" + sName)).then((r) => r.arrayBuffer());
	}

	function wait(iMs) {
		return new Promise((resolve) => setTimeout(resolve, iMs || 50));
	}

	function context(oSubmitted) {
		return {
			patient: {
				identifier: { kvid10: "X110485291" },
				name: { given: "Erika", family: "Musterfrau-Test" },
				birthDate: "1987-11-23",
				gender: "female"
			},
			practitioner: {
				identifier: { telematikId: "1-QUNIT-PRACTITIONER" },
				name: { prefix: "Dr. med.", given: "Hans", family: "Topp-Glücklich" }
			},
			organization: {
				identifier: { telematikId: "1-QUNIT-ORGANIZATION" },
				name: "Praxis QUnit"
			},
			submit: function (oBlob, mOptions) {
				oSubmitted.blob = oBlob;
				oSubmitted.options = mOptions;
				return Promise.resolve();
			},
			cancel: function () {
				oSubmitted.cancelled = true;
			}
		};
	}

	/** a file chosen in the FileUploader of the view, as the browser reports it */
	function choose(oView, oBuffer, sName, sType) {
		const oFile = new File([oBuffer], sName, { type: sType || "" });
		oView.byId("fileUploader").fireChange({ files: [oFile], newValue: sName });
		return wait(150).then(nextUIUpdate);
	}

	function sections(oView) {
		return oView.byId("medicalImageObjectPage").getSections().filter((s) => s.getVisible()).map((s) => s.getTitle());
	}

	function blobBytes(oBlob) {
		return oBlob.arrayBuffer().then((b) => Array.from(new Uint8Array(b)));
	}

	const hooks = {
		beforeEach: function () {
			window.localStorage.clear();
			this.oMessageBox = sinon.stub(MessageBox, "error");
			this.oToast = sinon.stub(MessageToast, "show");
			return XMLView.create({ viewName: VIEW }).then((oView) => {
				this.oView = oView;
				this.oController = oView.getController();
				this.oMio = oView.getModel("mio");
				this.oViewModel = oView.getModel("view");
				oView.placeAt("content");
				return Promise.all([oView.getModel("terminology").dataLoaded(), nextUIUpdate()]);
			});
		},
		afterEach: function () {
			this.oMessageBox.restore();
			this.oToast.restore();
			this.oView.destroy();
			window.localStorage.clear();
		}
	};

	QUnit.module("Display", hooks);

	QUnit.test("JPEG photo: header facts, image, information, location warning, source", function (assert) {
		return example("medical-image-wound-photo.jpg").then((oBuffer) => {
			return this.oController.setDocument(oBuffer, { fileName: "/webdav/X110485291/medical-image-wound-photo.jpg" }).then(nextUIUpdate).then(() => {
				const c = this.oController;
				assert.strictEqual(this.oViewModel.getProperty("/editMode"), false);
				assert.strictEqual(this.oViewModel.getProperty("/error"), "");
				assert.strictEqual(this.oMio.getProperty("/fileName"), "medical-image-wound-photo.jpg", "base name of the path");
				assert.strictEqual(c.fmtDimensions(320, 240), "320 × 240 px");
				assert.strictEqual(c.fmtDateTime(this.oMio.getProperty("/created")), "28.11.2026, 10:42");
				assert.ok(/KB|kB/.test(c.fmtSize(this.oMio.getProperty("/size"))), c.fmtSize(this.oMio.getProperty("/size")));
				assert.deepEqual(sections(this.oView), ["Bild", "Bildinformationen", "Quelldokument"]);
				const oImage = this.oView.byId("image");
				assert.ok(oImage.getDomRef(), "image rendered");
				assert.ok(oImage.getSrc().indexOf("blob:") === 0, "object URL of the bytes");
				assert.strictEqual(oImage.getWidth(), "320px");
				assert.strictEqual(this.oMio.getProperty("/hasLocation"), true);
				assert.ok(this.oView.findAggregatedObjects(true, (o) => o.isA("sap.m.ObjectStatus") && o.getDomRef() &&
					o.getText() === "Enthält Ortsdaten").length, "location status in the header");
				assert.strictEqual(this.oMio.getProperty("/sha1").length, 40, "SHA-1");
				assert.ok(this.oMio.getProperty("/hexDump").indexOf("0000  FF D8 FF") === 0, this.oMio.getProperty("/hexDump"));
				return fetch(oImage.getSrc()).then((r) => r.arrayBuffer()).then((b) => {
					assert.deepEqual(Array.from(new Uint8Array(b)), Array.from(new Uint8Array(oBuffer)), "shown bytes are the document");
				});
			});
		});
	});

	QUnit.test("PNG radiograph: title from iTXt in the heading", function (assert) {
		return example("medical-image-xray-hand.png").then((oBuffer) => this.oController.setDocument(oBuffer, { fileName: "xray.png" })).then(nextUIUpdate).then(() => {
			assert.strictEqual(this.oMio.getProperty("/title"), "Röntgen Hand links, d.p. (fiktiv)");
			const oHeading = this.oView.byId("medicalImageObjectPage").getHeaderTitle().getHeading();
			assert.strictEqual(oHeading.getText(), "Röntgen Hand links, d.p. (fiktiv)");
			assert.strictEqual(this.oMio.getProperty("/hasLocation"), false);
			assert.ok(this.oView.byId("image").getDomRef(), "image rendered");
		});
	});

	QUnit.test("TIFF ultrasound: first page decoded to PNG, page count", function (assert) {
		return example("medical-image-ultrasound.tif").then((oBuffer) => this.oController.setDocument(oBuffer, { fileName: "us.tif" })).then(nextUIUpdate).then(() => {
			assert.strictEqual(this.oViewModel.getProperty("/previewError"), "");
			const sUrl = this.oMio.getProperty("/imageUrl");
			assert.ok(sUrl.indexOf("blob:") === 0, "preview URL");
			assert.notStrictEqual(sUrl, this.oMio.getProperty("/downloadUrl"), "preview is not the document");
			assert.strictEqual(this.oMio.getProperty("/pages"), 2);
			assert.strictEqual(this.oController.fmtTiffPages(2), "Angezeigt wird Seite 1 von 2.");
			return fetch(sUrl).then((r) => r.arrayBuffer()).then((b) => {
				const o = ImageInfo.read(b);
				assert.strictEqual(o.format, "PNG");
				assert.deepEqual([o.width, o.height], [240, 180]);
			});
		});
	});

	QUnit.test("TIFF that cannot be decoded: warning, document still available", function (assert) {
		const aTiff = Uint8Array.from([0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
		return this.oController.setDocument(aTiff, { fileName: "broken.tif" }).then(() => {
			assert.strictEqual(this.oViewModel.getProperty("/error"), "");
			assert.ok(this.oViewModel.getProperty("/previewError").indexOf("Keine Vorschau möglich") === 0, this.oViewModel.getProperty("/previewError"));
			assert.ok(this.oMio.getProperty("/downloadUrl"), "download possible");
		});
	});

	QUnit.test("PDF: own iframe on the bytes, pages, document entry of the host", function (assert) {
		return example("medical-image-mri-knee.pdf").then((oBuffer) => this.oController.setDocument(oBuffer, {
			fileName: "mri.pdf",
			documentEntry: { title: "MRT Knie", classCode: "BIL", eventCodeList: ["MR", { code: "XX", display: "Other" }], creationTime: "2026-12-02T08:30:00" }
		})).then(nextUIUpdate).then(() => {
			const oFrame = document.querySelector("iframe.medunitedMioPdfFrame");
			assert.ok(oFrame, "iframe rendered");
			assert.strictEqual(oFrame.getAttribute("src"), this.oMio.getProperty("/pdfUrl"));
			assert.strictEqual(oFrame.getAttribute("title"), "MRT Knie rechts (fiktiv)");
			assert.notOk(this.oView.byId("image").getVisible(), "no image control for PDF");
			assert.strictEqual(this.oMio.getProperty("/pages"), 2);
			assert.deepEqual(sections(this.oView), ["Bild", "Bildinformationen", "Dokumentdaten", "Quelldokument"]);
			assert.strictEqual(this.oController.fmtClassCode("BIL"), "BIL – Bilddaten");
			assert.strictEqual(this.oController.fmtModalities(this.oMio.getProperty("/documentEntry/eventCodeList")), "MR – Magnetic Resonance, XX – Other");
			assert.strictEqual(this.oController.fmtPdfFrame("javascript:alert(1)"), "<div></div>", "only object URLs");
		});
	});

	QUnit.test("minimal PNG hides the empty information section", function (assert) {
		return example("medical-image-minimal.png").then((oBuffer) => this.oController.setDocument(new Blob([oBuffer]), { fileName: "m.png" })).then(nextUIUpdate).then(() => {
			assert.strictEqual(this.oMio.getProperty("/format"), "PNG", "Blob accepted");
			assert.deepEqual(sections(this.oView), ["Bild", "Quelldokument"]);
			assert.notOk(this.oController.fmtHasImageInfo("", "", "", "", "", "", "", "", false));
		});
	});

	QUnit.test("strings: data URL and binary string are read, text decoded from binary is refused", function (assert) {
		return example("medical-image-minimal.png").then((oBuffer) => {
			const aBytes = new Uint8Array(oBuffer);
			const sBinary = String.fromCharCode.apply(null, aBytes);
			return this.oController.setDocument("data:image/png;base64," + btoa(sBinary)).then(() => {
				assert.strictEqual(this.oMio.getProperty("/format"), "PNG", "data URL");
				return this.oController.setDocument(sBinary);
			}).then(() => {
				assert.strictEqual(this.oMio.getProperty("/width"), 32, "binary string");
				return this.oController.setDocument(new TextDecoder("utf-8").decode(aBytes));
			}).then(() => {
				assert.ok(this.oViewModel.getProperty("/error").indexOf("als Text übergeben") > 0, this.oViewModel.getProperty("/error"));
			});
		});
	});

	QUnit.test("unknown content shows the error and keeps the source section", function (assert) {
		return this.oController.setDocument(new TextEncoder().encode("GIF89a......")).then(nextUIUpdate).then(() => {
			assert.ok(this.oViewModel.getProperty("/error"), "error message");
			assert.deepEqual(sections(this.oView), ["Quelldokument"]);
		});
	});

	QUnit.module("Create", hooks);

	QUnit.test("context of the upload is shown, read-only", function (assert) {
		return this.oController.startCreate(context({})).then(nextUIUpdate).then(() => {
			assert.strictEqual(this.oViewModel.getProperty("/editMode"), true);
			assert.strictEqual(this.oViewModel.getProperty("/patientText"), "Erika Musterfrau-Test · 23.11.1987 · X110485291");
			assert.strictEqual(this.oViewModel.getProperty("/practitionerText"), "Dr. med. Hans Topp-Glücklich · 1-QUNIT-PRACTITIONER");
			assert.strictEqual(this.oViewModel.getProperty("/organizationText"), "Praxis QUnit · 1-QUNIT-ORGANIZATION");
			assert.deepEqual(sections(this.oView), ["Bild", "Hochladen"]);
			assert.ok(this.oView.byId("fileUploader").getDomRef(), "file chooser rendered");
		});
	});

	QUnit.test("upload without file is refused", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(() => {
			this.oController.onMioSave();
			assert.notOk(oSubmitted.blob, "nothing uploaded");
			assert.ok(this.oMessageBox.calledOnce);
			assert.strictEqual(this.oMessageBox.firstCall.args[0], "Bitte wählen Sie eine Datei aus.");
		});
	});

	QUnit.test("format is checked by content, not by extension", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted))
			.then(() => choose(this.oView, new TextEncoder().encode("GIF89a......"), "photo.jpg", "image/jpeg"))
			.then(() => {
				assert.ok(this.oViewModel.getProperty("/fileError").indexOf("kein JPEG, PNG, TIFF oder PDF") > 0, this.oViewModel.getProperty("/fileError"));
				this.oController.onMioSave();
				assert.notOk(oSubmitted.blob, "nothing uploaded");
				assert.ok(this.oMessageBox.calledOnce, "message shown");
				return example("medical-image-xray-hand.png");
			})
			.then((oBuffer) => choose(this.oView, oBuffer, "scan.jpg", "image/jpeg"))
			.then(() => {
				assert.strictEqual(this.oViewModel.getProperty("/fileError"), "", "a PNG named .jpg is fine");
				assert.strictEqual(this.oMio.getProperty("/mimeType"), "image/png");
			});
	});

	QUnit.test("files above 25 MB are refused", function (assert) {
		const aBig = new Uint8Array(MioDescriptor.maxSize + 1);
		aBig.set([0xFF, 0xD8, 0xFF, 0xE0]);
		return this.oController.startCreate(context({})).then(() => {
			this.oController.loadFile(aBig, "big.jpg");
			assert.ok(/höchstens/.test(this.oViewModel.getProperty("/fileError")), this.oViewModel.getProperty("/fileError"));
		});
	});

	QUnit.test("photo with GPS: location removed before the upload (output = created-by-ui example)", function (assert) {
		const oSubmitted = {};
		return Promise.all([example("medical-image-wound-photo.jpg"), example("medical-image-created-by-ui.jpg")]).then(([oPhoto, oCreated]) => {
			return this.oController.startCreate(context(oSubmitted))
				.then(() => choose(this.oView, oPhoto, "IMG_0815.JPEG", "image/jpeg"))
				.then(() => {
					assert.strictEqual(this.oViewModel.getProperty("/fileError"), "");
					assert.strictEqual(this.oMio.getProperty("/hasLocation"), true);
					const oCheckBox = this.oView.byId("removeLocation");
					assert.ok(oCheckBox.getDomRef() && oCheckBox.getSelected() && oCheckBox.getEnabled(), "remove location: rendered, chosen");
					assert.strictEqual(this.oView.byId("fileName").getValue(), "IMG_0815.JPEG", "file name prefilled");
					assert.ok(this.oView.byId("image").getDomRef(), "preview");
					this.oView.findAggregatedObjects(true, (c) => c.isA("sap.m.Button") && c.getType() === "Emphasized")[0].firePress();
					return wait(150);
				})
				.then(() => {
					assert.notOk(this.oMessageBox.called, "no message: " + (this.oMessageBox.args[0] || []).join());
					assert.ok(oSubmitted.blob instanceof Blob, "submitted a Blob");
					assert.strictEqual(oSubmitted.blob.type, "image/jpeg");
					assert.deepEqual(oSubmitted.options, { mimeType: "image/jpeg", fileName: "IMG_0815.JPEG" }, "extension kept (JPEG alias)");
					assert.strictEqual(this.oViewModel.getProperty("/editMode"), false, "shows the uploaded document");
					assert.strictEqual(this.oMio.getProperty("/hasLocation"), false, "without location");
					assert.ok(this.oToast.calledOnce, "toast");
					assert.strictEqual(Object.keys(window.localStorage).length, 0, "nothing stored in the browser");
					return blobBytes(oSubmitted.blob);
				})
				.then((aUploaded) => {
					assert.deepEqual(aUploaded, Array.from(new Uint8Array(oCreated)), "uploaded bytes = medical-image-created-by-ui.jpg");
				});
		});
	});

	QUnit.test("keeping the location uploads the file unchanged; file name gets the extension of the format", function (assert) {
		const oSubmitted = {};
		return example("medical-image-wound-photo.jpg").then((oPhoto) => {
			return this.oController.startCreate(context(oSubmitted))
				.then(() => choose(this.oView, oPhoto, "photo.jpg", "image/jpeg"))
				.then(() => {
					this.oView.byId("removeLocation").setSelected(false);
					this.oView.byId("fileName").setValue("Wunde links");
					this.oController.onMioSave();
					return wait(150);
				})
				.then(() => {
					assert.strictEqual(oSubmitted.options.fileName, "Wunde links.jpg");
					return blobBytes(oSubmitted.blob);
				})
				.then((aUploaded) => assert.deepEqual(aUploaded, Array.from(new Uint8Array(oPhoto)), "unchanged"));
		});
	});

	QUnit.test("PDF upload: bytes unchanged, Content-Type application/pdf; file name required", function (assert) {
		const oSubmitted = {};
		return example("medical-image-mri-knee.pdf").then((oPdf) => {
			return this.oController.startCreate(context(oSubmitted))
				.then(() => choose(this.oView, oPdf, "befund.pdf", ""))
				.then(() => {
					assert.notOk(this.oView.byId("removeLocation").getVisible(), "no location option");
					this.oView.byId("fileName").setValue("");
					this.oController.onMioSave();
					assert.notOk(oSubmitted.blob, "file name missing: nothing uploaded");
					assert.strictEqual(this.oView.byId("fileName").getValueState(), "Error", "marked");
					this.oView.byId("fileName").setValue("MRT Knie");
					this.oController.onMioSave();
					return wait(150);
				})
				.then(() => {
					assert.deepEqual(oSubmitted.options, { mimeType: "application/pdf", fileName: "MRT Knie.pdf" });
					return blobBytes(oSubmitted.blob);
				})
				.then((aUploaded) => assert.deepEqual(aUploaded, Array.from(new Uint8Array(oPdf)), "unchanged"));
		});
	});

	QUnit.test("failed upload stays in the create mode", function (assert) {
		const mContext = context({});
		mContext.submit = () => Promise.reject(new Error("Fehler beim Hochladen (500)"));
		return example("medical-image-minimal.png").then((oPng) => {
			return this.oController.startCreate(mContext)
				.then(() => choose(this.oView, oPng, "m.png", "image/png"))
				.then(() => {
					this.oController.onMioSave();
					return wait(100);
				})
				.then(() => {
					assert.strictEqual(this.oViewModel.getProperty("/editMode"), true);
					assert.strictEqual(this.oMessageBox.firstCall.args[0], "Fehler beim Hochladen (500)");
				});
		});
	});

	QUnit.test("cancel calls the host", function (assert) {
		const oSubmitted = {};
		return this.oController.startCreate(context(oSubmitted)).then(() => {
			this.oController.onMioCancel();
			assert.ok(oSubmitted.cancelled);
		});
	});
});
