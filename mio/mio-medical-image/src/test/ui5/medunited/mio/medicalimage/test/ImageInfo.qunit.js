sap.ui.define([
	"medunited/mio/medicalimage/ImageInfo"
], function (ImageInfo) {
	"use strict";

	function example(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/medicalimage/examples/" + sName))
			.then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b));
	}

	/** little endian baseline TIFF with one strip; mTags: tag → number or number[] (SHORT, LONG for 273/279) */
	function buildTiff(mTags, aStrip) {
		const aTagIds = Object.keys(mTags).map(Number).concat([273, 279]).sort((a, b) => a - b);
		const iIfdSize = 2 + aTagIds.length * 12 + 4;
		const mValues = Object.assign({}, mTags, { 273: [0], 279: [aStrip.length] });
		let iExtra = 8 + iIfdSize;
		const aLayout = aTagIds.map((iTag) => {
			const aValues = [].concat(mValues[iTag]);
			const iType = iTag === 273 || iTag === 279 ? 4 : 3;
			const iSize = aValues.length * (iType === 4 ? 4 : 2);
			const oEntry = { tag: iTag, type: iType, values: aValues, size: iSize, offset: iSize > 4 ? iExtra : 0 };
			iExtra += iSize > 4 ? iSize : 0;
			return oEntry;
		});
		const iStrip = iExtra;
		const a = new Uint8Array(iStrip + aStrip.length);
		const v = new DataView(a.buffer);
		a.set([0x49, 0x49, 0x2A, 0x00]);
		v.setUint32(4, 8, true);
		v.setUint16(8, aTagIds.length, true);
		aLayout.forEach((e, i) => {
			const p = 10 + i * 12;
			if (e.tag === 273) {
				e.values = [iStrip];
			}
			v.setUint16(p, e.tag, true);
			v.setUint16(p + 2, e.type, true);
			v.setUint32(p + 4, e.values.length, true);
			const iTarget = e.size > 4 ? e.offset : p + 8;
			if (e.size > 4) {
				v.setUint32(p + 8, e.offset, true);
			}
			e.values.forEach((n, k) => e.type === 4 ? v.setUint32(iTarget + k * 4, n, true) : v.setUint16(iTarget + k * 2, n, true));
		});
		a.set(aStrip, iStrip);
		return a;
	}

	/** PackBits with one repeat run and literals */
	function packBits(aRaw) {
		const aOut = [];
		let i = 0;
		while (i < aRaw.length) {
			let n = 1;
			while (i + n < aRaw.length && aRaw[i + n] === aRaw[i] && n < 128) {
				n++;
			}
			if (n >= 3) {
				aOut.push((257 - n) & 0xFF, aRaw[i]);
				i += n;
			} else {
				aOut.push(0, aRaw[i]);
				i++;
			}
		}
		return Uint8Array.from(aOut);
	}

	function deflate(aRaw) {
		const oStream = new Blob([aRaw]).stream().pipeThrough(new CompressionStream("deflate"));
		return new Response(oStream).arrayBuffer().then((b) => new Uint8Array(b));
	}

	function pixel(oImage, x, y) {
		const i = (y * oImage.width + x) * 4;
		return Array.prototype.slice.call(oImage.data, i, i + 4);
	}

	function pngChunk(sType, aData) {
		const a = new Uint8Array(12 + aData.length);
		const v = new DataView(a.buffer);
		v.setUint32(0, aData.length);
		a.set(new TextEncoder().encode(sType), 4);
		a.set(aData, 8);
		v.setUint32(8 + aData.length, crc32(a.subarray(4, 8 + aData.length)));
		return a;
	}

	function crc32(a) {
		let c = 0xFFFFFFFF;
		for (let i = 0; i < a.length; i++) {
			c ^= a[i];
			for (let k = 0; k < 8; k++) {
				c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
			}
		}
		return (c ^ 0xFFFFFFFF) >>> 0;
	}

	/** TIFF structure of the EXIF APP1 segment of a JPEG */
	function exifOf(aJpeg) {
		let i = 2;
		while (aJpeg[i] === 0xFF) {
			const iLength = (aJpeg[i + 2] << 8) | aJpeg[i + 3];
			if (aJpeg[i + 1] === 0xE1) {
				return aJpeg.slice(i + 10, i + 2 + iLength);
			}
			i += 2 + iLength;
		}
		return null;
	}

	QUnit.module("ImageInfo");

	QUnit.test("sniff: format from the content", function (assert) {
		return Promise.all(["medical-image-wound-photo.jpg", "medical-image-xray-hand.png", "medical-image-ultrasound.tif",
			"medical-image-mri-knee.pdf"].map(example)).then(function (aExamples) {
			assert.deepEqual(aExamples.map((a) => ImageInfo.sniff(a)), ["image/jpeg", "image/png", "image/tiff", "application/pdf"]);
			assert.strictEqual(ImageInfo.sniff(aExamples[0].buffer), "image/jpeg", "ArrayBuffer");
			const oEncoder = new TextEncoder();
			assert.strictEqual(ImageInfo.sniff(oEncoder.encode("MM\u0000*\u0000\u0000\u0000\u0008")), "image/tiff", "big endian TIFF");
			assert.strictEqual(ImageInfo.sniff(oEncoder.encode("garbage\n%PDF-1.7\n")), "application/pdf", "PDF header after garbage");
			assert.strictEqual(ImageInfo.sniff(oEncoder.encode("GIF89a......")), "");
			assert.strictEqual(ImageInfo.sniff(new Uint8Array(3)), "", "too short");
		});
	});

	QUnit.test("read: JPEG with EXIF and GPS", function (assert) {
		return example("medical-image-wound-photo.jpg").then(function (a) {
			const o = ImageInfo.read(a);
			assert.strictEqual(o.format, "JPEG");
			assert.strictEqual(o.width, 320);
			assert.strictEqual(o.height, 240);
			assert.strictEqual(o.size, a.length);
			assert.strictEqual(o.make, "medunited");
			assert.strictEqual(o.model, "Testkamera 1");
			assert.strictEqual(o.orientation, 1);
			assert.strictEqual(o.created, "2026-11-28T10:42:00", "DateTimeOriginal of the Exif IFD");
			assert.ok(o.description.indexOf("X110485291") > 0, o.description);
			assert.strictEqual(o.hasLocation, true);
		});
	});

	QUnit.test("read: PNG with iTXt (UTF-8) and tEXt (Latin-1)", function (assert) {
		return example("medical-image-xray-hand.png").then(function (a) {
			const o = ImageInfo.read(a);
			assert.strictEqual(o.format, "PNG");
			assert.strictEqual(o.width, 256);
			assert.strictEqual(o.height, 320);
			assert.strictEqual(o.bitDepth, 8);
			assert.strictEqual(o.title, "Röntgen Hand links, d.p. (fiktiv)");
			assert.strictEqual(o.author, "Praxis Dr. med. Hans Topp-Glücklich");
			assert.strictEqual(o.created, "2026-11-30T09:15:00+01:00");
			assert.strictEqual(o.hasLocation, false);
		});
	});

	QUnit.test("read: multi-page LZW TIFF", function (assert) {
		return example("medical-image-ultrasound.tif").then(function (a) {
			const o = ImageInfo.read(a);
			assert.strictEqual(o.format, "TIFF");
			assert.strictEqual(o.width, 240);
			assert.strictEqual(o.height, 180);
			assert.strictEqual(o.pages, 2);
			assert.strictEqual(o.compression, "LZW");
			assert.strictEqual(o.model, "Testsonograph 1");
			assert.strictEqual(o.created, "2026-12-01T14:05:00");
		});
	});

	QUnit.test("read: PDF version, pages and document information", function (assert) {
		return example("medical-image-mri-knee.pdf").then(function (a) {
			const o = ImageInfo.read(a);
			assert.strictEqual(o.format, "PDF");
			assert.strictEqual(o.pdfVersion, "1.4");
			assert.strictEqual(o.pages, 2);
			assert.strictEqual(o.title, "MRT Knie rechts (fiktiv)");
			assert.strictEqual(o.author, "Praxis Dr. med. Hans Topp-Gluecklich");
			assert.strictEqual(o.created, "2026-12-02T08:30:00");
		});
	});

	QUnit.test("read: PDF strings (escapes, UTF-16 hex) and page count without /Pages", function (assert) {
		const sPdf = "%PDF-1.7\n1 0 obj << /Type /Page >> endobj 2 0 obj << /Type /Page >> endobj 3 0 obj << /Type /Page >> endobj\n" +
			"4 0 obj << /Title (A \\(1\\) \\344 B\\\nC) /Author <FEFF00DC0062006500720020> >> endobj\n%%EOF";
		const o = ImageInfo.read(new TextEncoder().encode(sPdf));
		assert.strictEqual(o.pages, 3);
		assert.strictEqual(o.title, "A (1) ä BC");
		assert.strictEqual(o.author, "Über");
	});

	QUnit.test("read: damaged file keeps what it can read", function (assert) {
		const o = ImageInfo.read(Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE1, 0xFF, 0xFF, 0x45, 0x78]));
		assert.strictEqual(o.format, "JPEG");
		assert.strictEqual(o.width, 0);
		assert.strictEqual(ImageInfo.read(new TextEncoder().encode("no image at all")).format, "");
	});

	QUnit.test("removeLocation: JPEG without GPS, same length, other EXIF kept; equals the created-by-ui example", function (assert) {
		return Promise.all([example("medical-image-wound-photo.jpg"), example("medical-image-created-by-ui.jpg")]).then(function ([a, aCreated]) {
			const aStripped = ImageInfo.removeLocation(a);
			assert.notStrictEqual(aStripped, a, "a copy");
			assert.strictEqual(aStripped.length, a.length);
			const o = ImageInfo.read(aStripped);
			assert.strictEqual(o.hasLocation, false);
			assert.strictEqual(o.created, "2026-11-28T10:42:00");
			assert.strictEqual(o.orientation, 1);
			assert.strictEqual(o.make, "medunited");
			assert.strictEqual(ImageInfo.read(a).hasLocation, true, "source unchanged");
			const iScan = a.indexOf(0xDA, 2);
			assert.deepEqual(Array.from(aStripped.subarray(a.length - 100)), Array.from(a.subarray(a.length - 100)), "image data unchanged");
			assert.ok(iScan > 0);
			assert.deepEqual(Array.from(aStripped), Array.from(aCreated), "byte-identical with the output of the create mode");
			assert.strictEqual(ImageInfo.removeLocation(aStripped), aStripped, "nothing to remove: same content");
		});
	});

	QUnit.test("removeLocation: PNG eXIf chunk with recomputed CRC", function (assert) {
		return Promise.all([example("medical-image-wound-photo.jpg"), example("medical-image-minimal.png")]).then(function ([aJpeg, aPng]) {
			const aExif = pngChunk("eXIf", exifOf(aJpeg));
			const iIend = aPng.length - 12;
			const a = new Uint8Array(aPng.length + aExif.length);
			a.set(aPng.subarray(0, iIend));
			a.set(aExif, iIend);
			a.set(aPng.subarray(iIend), iIend + aExif.length);
			assert.strictEqual(ImageInfo.read(a).hasLocation, true, "PNG with GPS");
			const aStripped = ImageInfo.removeLocation(a);
			assert.strictEqual(ImageInfo.read(aStripped).hasLocation, false);
			assert.strictEqual(ImageInfo.read(aStripped).created, "2026-11-28T10:42:00");
			const v = new DataView(aStripped.buffer);
			const iLength = v.getUint32(iIend);
			assert.strictEqual(v.getUint32(iIend + 8 + iLength), crc32(aStripped.subarray(iIend + 4, iIend + 8 + iLength)), "valid CRC");
		});
	});

	QUnit.test("decodeTiff: LZW example", function (assert) {
		return example("medical-image-ultrasound.tif").then((a) => ImageInfo.decodeTiff(a)).then(function (oImage) {
			assert.strictEqual(oImage.width, 240);
			assert.strictEqual(oImage.height, 180);
			assert.strictEqual(oImage.data.length, 240 * 180 * 4);
			assert.deepEqual(pixel(oImage, 239, 179), [0, 0, 0, 255], "black corner");
			assert.deepEqual(pixel(oImage, 120, 110), [8, 8, 8, 255], "the cyst");
		});
	});

	QUnit.test("decodeTiff: uncompressed RGB, PackBits WhiteIsZero, Deflate with predictor", function (assert) {
		const aRgb = Uint8Array.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30]); // 2 x 2
		const aGray = Uint8Array.from([0, 0, 0, 0, 0, 255, 255, 255]); // 4 x 2
		const aDiff = Uint8Array.from([10, 1, 1, 1, 50, 0, 0, 0]); // predictor 2: 10 11 12 13 / 50 50 50 50
		const mGray = { 256: 4, 257: 2, 258: 8, 277: 1, 278: 2, 284: 1 };
		return Promise.all([
			ImageInfo.decodeTiff(buildTiff({ 256: 2, 257: 2, 258: [8, 8, 8], 259: 1, 262: 2, 277: 3, 278: 2, 284: 1 }, aRgb)),
			ImageInfo.decodeTiff(buildTiff(Object.assign({ 259: 32773, 262: 0 }, mGray), packBits(aGray))),
			deflate(aDiff).then((aZ) => ImageInfo.decodeTiff(buildTiff(Object.assign({ 259: 8, 262: 1, 317: 2 }, mGray), aZ)))
		]).then(function ([oRgb, oPackBits, oDeflate]) {
			assert.deepEqual(pixel(oRgb, 0, 0), [255, 0, 0, 255]);
			assert.deepEqual(pixel(oRgb, 1, 1), [10, 20, 30, 255]);
			assert.deepEqual(pixel(oPackBits, 0, 0), [255, 255, 255, 255], "WhiteIsZero: 0 is white");
			assert.deepEqual(pixel(oPackBits, 3, 1), [0, 0, 0, 255]);
			assert.deepEqual([pixel(oDeflate, 3, 0)[0], pixel(oDeflate, 3, 1)[0]], [13, 50], "horizontal predictor");
		});
	});

	QUnit.test("decodeTiff: unsupported variants are rejected with a reason", function (assert) {
		const aTiff = buildTiff({ 256: 1, 257: 1, 258: 1, 259: 4, 262: 0, 277: 1, 278: 1, 284: 1 }, Uint8Array.of(0));
		return ImageInfo.decodeTiff(aTiff).then(() => assert.ok(false, "should fail"), (oError) => {
			assert.ok(/8 bit/.test(oError.message), oError.message);
		});
	});

	QUnit.test("sha1 and hexDump", function (assert) {
		const a = new TextEncoder().encode("abc");
		assert.strictEqual(ImageInfo.hexDump(a), "0000  61 62 63" + " ".repeat(40) + "  abc");
		assert.strictEqual(ImageInfo.extension("image/tiff"), "tif");
		return ImageInfo.sha1(a).then(function (sHash) {
			assert.strictEqual(sHash, "a9993e364706816aba3e25717850c26c9cd0d89d");
		});
	});
});
