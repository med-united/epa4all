/**
 * Reads medical images (ePA IG "medical-image": JPEG, PNG, TIFF, PDF) directly from their bytes.
 * Pure functions without UI and without server calls (mio/mio-medical-image/SPEC.md, chapter 4):
 *   sniff(bytes)           MIME type from the magic bytes ("" if none of the four formats)
 *   read(bytes)            what the file itself says: dimensions, pages, EXIF/PNG text/TIFF tags/PDF info
 *   removeLocation(bytes)  copy without the EXIF GPS IFD (JPEG APP1, TIFF, PNG eXIf), other bytes unchanged
 *   decodeTiff(bytes)      first TIFF page as RGBA pixels (browsers other than Safari do not render TIFF)
 *   sha1(bytes)            hex SHA-1 (the hash of XDS documentEntry.hash), "" without WebCrypto
 *   hexDump(bytes, n)      first n bytes for the source section
 */
sap.ui.define([], function () {
	"use strict";

	const JPEG = "image/jpeg";
	const PNG = "image/png";
	const TIFF = "image/tiff";
	const PDF = "application/pdf";
	const FORMATS = { "image/jpeg": "JPEG", "image/png": "PNG", "image/tiff": "TIFF", "application/pdf": "PDF" };
	const TIFF_COMPRESSION = { 1: "none", 2: "CCITT RLE", 3: "CCITT G3", 4: "CCITT G4", 5: "LZW", 6: "JPEG (old)", 7: "JPEG",
		8: "Deflate", 32773: "PackBits", 32946: "Deflate" };
	const GPS_IFD = 0x8825;
	const EXIF_IFD = 0x8769;
	const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };

	/** @returns {Uint8Array} view on ArrayBuffer / typed array content */
	function toBytes(vContent) {
		if (vContent instanceof Uint8Array) {
			return vContent;
		}
		if (vContent instanceof ArrayBuffer) {
			return new Uint8Array(vContent);
		}
		if (ArrayBuffer.isView(vContent)) {
			return new Uint8Array(vContent.buffer, vContent.byteOffset, vContent.byteLength);
		}
		throw new TypeError("Binary content expected (ArrayBuffer or Uint8Array)");
	}

	function startsWith(a, aPrefix, iAt) {
		const iStart = iAt || 0;
		if (a.length < iStart + aPrefix.length) {
			return false;
		}
		return aPrefix.every(function (b, i) {
			return a[iStart + i] === b;
		});
	}

	function ascii(a, iStart, iEnd) {
		let s = "";
		for (let i = iStart; i < iEnd && i < a.length; i++) {
			s += String.fromCharCode(a[i]);
		}
		return s;
	}

	function u16be(a, i) {
		return (a[i] << 8) | a[i + 1];
	}

	function u32be(a, i) {
		return ((a[i] << 24) >>> 0) + ((a[i + 1] << 16) | (a[i + 2] << 8) | a[i + 3]);
	}

	/** text of a metadata value: UTF-8 if valid, otherwise Latin-1; without trailing NULs */
	function text(a) {
		let iEnd = a.length;
		while (iEnd > 0 && a[iEnd - 1] === 0) {
			iEnd--;
		}
		const aText = a.subarray(0, iEnd);
		try {
			return new TextDecoder("utf-8", { fatal: true }).decode(aText).trim();
		} catch (e) {
			return new TextDecoder("latin1").decode(aText).trim();
		}
	}

	/** "2026:11:28 10:42:00" (EXIF/TIFF) → "2026-11-28T10:42:00" */
	function exifDate(s) {
		const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(s || "");
		return m ? m[1] + "-" + m[2] + "-" + m[3] + "T" + m[4] + ":" + m[5] + ":" + m[6] : (s || "");
	}

	// ---- TIFF structure (TIFF files, EXIF in JPEG APP1 and PNG eXIf) ----

	/**
	 * @param {Uint8Array} a bytes
	 * @param {number} iBase position of the TIFF header ("II*\0" or "MM\0*")
	 */
	function TiffReader(a, iBase) {
		this.a = a;
		this.base = iBase;
		this.le = a[iBase] === 0x49;
		this.view = new DataView(a.buffer, a.byteOffset, a.byteLength);
	}

	TiffReader.prototype.u16 = function (iPos) {
		return this.view.getUint16(iPos, this.le);
	};

	TiffReader.prototype.u32 = function (iPos) {
		return this.view.getUint32(iPos, this.le);
	};

	TiffReader.prototype.valid = function () {
		return this.base + 8 <= this.a.length && (startsWith(this.a, [0x49, 0x49, 0x2A, 0x00], this.base) ||
			startsWith(this.a, [0x4D, 0x4D, 0x00, 0x2A], this.base));
	};

	/** @returns {object|null} { pos, count, entries: [{ tag, type, count, pos, valuePos }], next } (absolute positions) */
	TiffReader.prototype.ifd = function (iOffset) {
		const iPos = this.base + iOffset;
		if (!iOffset || iPos + 2 > this.a.length) {
			return null;
		}
		const iCount = this.u16(iPos);
		if (iPos + 2 + iCount * 12 + 4 > this.a.length) {
			return null;
		}
		const aEntries = [];
		for (let i = 0; i < iCount; i++) {
			const iEntry = iPos + 2 + i * 12;
			const iType = this.u16(iEntry + 2);
			const iValues = this.u32(iEntry + 4);
			const iBytes = (TYPE_SIZE[iType] || 1) * iValues;
			aEntries.push({
				tag: this.u16(iEntry), type: iType, count: iValues, pos: iEntry,
				size: iBytes, valuePos: iBytes <= 4 ? iEntry + 8 : this.base + this.u32(iEntry + 8)
			});
		}
		return { pos: iPos, count: iCount, entries: aEntries, next: this.u32(iPos + 2 + iCount * 12) };
	};

	TiffReader.prototype.ifds = function () {
		const aIfds = [];
		const mSeen = {};
		let iOffset = this.u32(this.base + 4);
		while (iOffset && !mSeen[iOffset] && aIfds.length < 1000) {
			mSeen[iOffset] = true;
			const oIfd = this.ifd(iOffset);
			if (!oIfd) {
				break;
			}
			aIfds.push(oIfd);
			iOffset = oIfd.next;
		}
		return aIfds;
	};

	/** @returns {number[]|string|undefined} values of an entry (numbers; ASCII as string) */
	TiffReader.prototype.values = function (oEntry) {
		if (!oEntry || oEntry.valuePos + oEntry.size > this.a.length) {
			return undefined;
		}
		if (oEntry.type === 2) {
			return text(this.a.subarray(oEntry.valuePos, oEntry.valuePos + oEntry.size));
		}
		const aValues = [];
		for (let i = 0; i < oEntry.count && i < 65536; i++) {
			const iPos = oEntry.valuePos + i * (TYPE_SIZE[oEntry.type] || 1);
			switch (oEntry.type) {
				case 3: aValues.push(this.u16(iPos)); break;
				case 4: aValues.push(this.u32(iPos)); break;
				case 5: aValues.push(this.u32(iPos) / (this.u32(iPos + 4) || 1)); break;
				default: aValues.push(this.a[iPos]);
			}
		}
		return aValues;
	};

	function entry(oIfd, iTag) {
		return oIfd && oIfd.entries.find(function (e) {
			return e.tag === iTag;
		});
	}

	function tagValue(oReader, oIfd, iTag) {
		const v = oReader.values(entry(oIfd, iTag));
		return Array.isArray(v) ? v[0] : v;
	}

	/** EXIF/TIFF tags of IFD0, its Exif IFD and GPS IFD */
	function readTiffTags(oReader, oInfo) {
		const aIfds = oReader.ifds();
		const oIfd0 = aIfds[0];
		if (!oIfd0) {
			return aIfds;
		}
		oInfo.description = oInfo.description || tagValue(oReader, oIfd0, 0x010E) || "";
		oInfo.make = tagValue(oReader, oIfd0, 0x010F) || "";
		oInfo.model = tagValue(oReader, oIfd0, 0x0110) || "";
		oInfo.orientation = tagValue(oReader, oIfd0, 0x0112) || 0;
		oInfo.software = oInfo.software || tagValue(oReader, oIfd0, 0x0131) || "";
		oInfo.author = oInfo.author || tagValue(oReader, oIfd0, 0x013B) || "";
		const sDateTime = tagValue(oReader, oIfd0, 0x0132);
		const oExif = oReader.ifd(tagValue(oReader, oIfd0, EXIF_IFD));
		const sOriginal = oExif && tagValue(oReader, oExif, 0x9003);
		oInfo.created = exifDate(sOriginal || sDateTime) || oInfo.created || "";
		oInfo.hasLocation = aIfds.some(function (oIfd) {
			const oGps = oReader.ifd(tagValue(oReader, oIfd, GPS_IFD));
			return !!oGps && oGps.entries.some(function (e) {
				return e.tag >= 1 && e.tag <= 4; // latitude/longitude and their refs
			});
		});
		return aIfds;
	}

	// ---- formats ----

	function readJpeg(a, oInfo) {
		let i = 2;
		while (i + 4 <= a.length) {
			if (a[i] !== 0xFF) {
				break;
			}
			const iMarker = a[i + 1];
			if (iMarker === 0xFF) {
				i++;
				continue;
			}
			if (iMarker === 0xD9 || iMarker === 0xDA) {
				break; // end of image / start of scan: no more header segments
			}
			if ((iMarker >= 0xD0 && iMarker <= 0xD7) || iMarker === 0x01) {
				i += 2;
				continue;
			}
			const iLength = u16be(a, i + 2);
			if (iMarker === 0xE1 && ascii(a, i + 4, i + 10) === "Exif\u0000\u0000") {
				const oReader = new TiffReader(a, i + 10);
				if (oReader.valid()) {
					readTiffTags(oReader, oInfo);
				}
			} else if (iMarker >= 0xC0 && iMarker <= 0xCF && iMarker !== 0xC4 && iMarker !== 0xC8 && iMarker !== 0xCC) {
				oInfo.bitDepth = a[i + 4];
				oInfo.height = u16be(a, i + 5);
				oInfo.width = u16be(a, i + 7);
			} else if (iMarker === 0xFE && !oInfo.description) {
				oInfo.description = text(a.subarray(i + 4, i + 2 + iLength));
			}
			i += 2 + iLength;
		}
	}

	function readPng(a, oInfo) {
		const mText = {};
		let i = 8;
		while (i + 12 <= a.length) {
			const iLength = u32be(a, i);
			const sType = ascii(a, i + 4, i + 8);
			const aData = a.subarray(i + 8, Math.min(a.length, i + 8 + iLength));
			if (sType === "IHDR") {
				oInfo.width = u32be(aData, 0);
				oInfo.height = u32be(aData, 4);
				oInfo.bitDepth = aData[8];
			} else if (sType === "tEXt") {
				const iNul = aData.indexOf(0);
				if (iNul > 0) {
					mText[ascii(aData, 0, iNul)] = new TextDecoder("latin1").decode(aData.subarray(iNul + 1)).trim();
				}
			} else if (sType === "iTXt") {
				// keyword \0 compression-flag method language \0 translated-keyword \0 text (UTF-8)
				const iNul = aData.indexOf(0);
				const iLanguageEnd = aData.indexOf(0, iNul + 3);
				const iKeywordEnd = aData.indexOf(0, iLanguageEnd + 1);
				if (iNul > 0 && aData[iNul + 1] === 0 && iKeywordEnd > 0) {
					mText[ascii(aData, 0, iNul)] = new TextDecoder("utf-8").decode(aData.subarray(iKeywordEnd + 1)).trim();
				}
			} else if (sType === "eXIf") {
				const oReader = new TiffReader(a, i + 8);
				if (oReader.valid()) {
					readTiffTags(oReader, oInfo);
				}
			} else if (sType === "IEND") {
				break;
			}
			i += 12 + iLength;
		}
		oInfo.title = mText.Title || "";
		oInfo.description = mText.Description || mText.Comment || oInfo.description || "";
		oInfo.author = mText.Author || oInfo.author || "";
		oInfo.software = mText.Software || oInfo.software || "";
		oInfo.created = oInfo.created || mText["Creation Time"] || "";
	}

	function readTiff(a, oInfo) {
		const oReader = new TiffReader(a, 0);
		const aIfds = readTiffTags(oReader, oInfo);
		const oIfd0 = aIfds[0];
		oInfo.pages = aIfds.length;
		if (oIfd0) {
			oInfo.width = tagValue(oReader, oIfd0, 256) || 0;
			oInfo.height = tagValue(oReader, oIfd0, 257) || 0;
			oInfo.bitDepth = tagValue(oReader, oIfd0, 258) || 1;
			const iCompression = tagValue(oReader, oIfd0, 259) || 1;
			oInfo.compression = TIFF_COMPRESSION[iCompression] || String(iCompression);
		}
	}

	/** PDF literal string "(...)" with escapes or hex string "<...>"; UTF-16BE with BOM, otherwise PDFDocEncoding ≈ Latin-1 */
	function pdfString(s, iStart) {
		const aBytes = [];
		if (s[iStart] === "<") {
			const sHex = s.substring(iStart + 1, s.indexOf(">", iStart)).replace(/\s+/g, "");
			for (let i = 0; i + 1 < sHex.length; i += 2) {
				aBytes.push(parseInt(sHex.substr(i, 2), 16));
			}
		} else {
			const mEscapes = { n: 10, r: 13, t: 9, b: 8, f: 12 };
			let iDepth = 0;
			for (let i = iStart; i < s.length; i++) {
				const c = s[i];
				if (c === "\\") {
					const n = s[++i];
					if (mEscapes[n] !== undefined) {
						aBytes.push(mEscapes[n]);
					} else if (/[0-7]/.test(n)) {
						let sOctal = n;
						while (sOctal.length < 3 && /[0-7]/.test(s[i + 1])) {
							sOctal += s[++i];
						}
						aBytes.push(parseInt(sOctal, 8) & 0xFF);
					} else if (n !== "\n" && n !== "\r") {
						aBytes.push(n.charCodeAt(0) & 0xFF);
					}
					continue;
				}
				if (c === "(") {
					if (iDepth++ === 0) {
						continue;
					}
				} else if (c === ")") {
					if (--iDepth === 0) {
						break;
					}
				}
				aBytes.push(c.charCodeAt(0) & 0xFF);
			}
		}
		const a = Uint8Array.from(aBytes);
		if (a[0] === 0xFE && a[1] === 0xFF) {
			return new TextDecoder("utf-16be").decode(a.subarray(2)).trim();
		}
		return new TextDecoder("latin1").decode(a).trim();
	}

	/** "D:20261202083000" → "2026-12-02T08:30:00" */
	function pdfDate(s) {
		const m = /^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?/.exec(s || "");
		if (!m) {
			return s || "";
		}
		return m[1] + "-" + (m[2] || "01") + "-" + (m[3] || "01") + (m[4] ? "T" + m[4] + ":" + (m[5] || "00") + ":" + (m[6] || "00") : "");
	}

	function readPdf(a, oInfo) {
		const s = new TextDecoder("latin1").decode(a);
		const mVersion = /%PDF-(\d\.\d)/.exec(s.substring(0, 1024));
		oInfo.pdfVersion = mVersion ? mVersion[1] : "";
		// page count: /Count of the page tree root (the largest one); without /Pages (object streams) count /Type /Page
		let iPages = 0;
		const rPages = /\/Type\s*\/Pages\b/g;
		let m;
		while ((m = rPages.exec(s))) {
			const sDict = s.substring(Math.max(0, s.lastIndexOf("<<", m.index)), s.indexOf(">>", m.index) + 2 || m.index + 200);
			const mCount = /\/Count\s+(\d+)/.exec(sDict);
			iPages = Math.max(iPages, mCount ? Number(mCount[1]) : 0);
		}
		oInfo.pages = iPages || (s.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
		const read = function (sKey) {
			const r = new RegExp("/" + sKey + "\\s*([(<])", "g");
			const mKey = r.exec(s);
			return mKey ? pdfString(s, mKey.index + mKey[0].length - 1) : "";
		};
		oInfo.title = read("Title");
		oInfo.author = read("Author");
		oInfo.description = read("Subject");
		oInfo.software = read("Creator");
		oInfo.created = pdfDate(read("CreationDate"));
	}

	// ---- GPS removal ----

	/** Zeroes the GPS IFDs of a TIFF structure and removes their pointer entries. @returns {boolean} changed */
	function stripGps(a, iBase) {
		const oReader = new TiffReader(a, iBase);
		if (!oReader.valid()) {
			return false;
		}
		let bChanged = false;
		oReader.ifds().forEach(function (oIfd) {
			const oPointer = entry(oIfd, GPS_IFD);
			if (!oPointer) {
				return;
			}
			const oGps = oReader.ifd(oReader.u32(oPointer.pos + 8));
			if (oGps) {
				oGps.entries.forEach(function (e) {
					if (e.size > 4 && e.valuePos + e.size <= a.length) {
						a.fill(0, e.valuePos, e.valuePos + e.size);
					}
				});
				a.fill(0, oGps.pos, oGps.pos + 2 + oGps.count * 12 + 4);
			}
			// drop the entry: shift the following entries and the next-IFD offset by 12 bytes, keep the IFD sorted
			const iEnd = oIfd.pos + 2 + oIfd.count * 12 + 4;
			a.copyWithin(oPointer.pos, oPointer.pos + 12, iEnd);
			a.fill(0, iEnd - 12, iEnd);
			oReader.view.setUint16(oIfd.pos, oIfd.count - 1, oReader.le);
			bChanged = true;
		});
		return bChanged;
	}

	const CRC_TABLE = (function () {
		const aTable = new Uint32Array(256);
		for (let n = 0; n < 256; n++) {
			let c = n;
			for (let k = 0; k < 8; k++) {
				c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
			}
			aTable[n] = c >>> 0;
		}
		return aTable;
	}());

	function crc32(a, iStart, iEnd) {
		let c = 0xFFFFFFFF;
		for (let i = iStart; i < iEnd; i++) {
			c = CRC_TABLE[(c ^ a[i]) & 0xFF] ^ (c >>> 8);
		}
		return (c ^ 0xFFFFFFFF) >>> 0;
	}

	// ---- TIFF decoding ----

	function packBits(aInput, iExpected) {
		const aOut = new Uint8Array(iExpected);
		let i = 0;
		let o = 0;
		while (i < aInput.length && o < iExpected) {
			const n = (aInput[i++] << 24) >> 24;
			if (n >= 0) {
				aOut.set(aInput.subarray(i, i + n + 1).subarray(0, iExpected - o), o);
				o += n + 1;
				i += n + 1;
			} else if (n !== -128) {
				aOut.fill(aInput[i++], o, Math.min(iExpected, o + 1 - n));
				o += 1 - n;
			}
		}
		return aOut;
	}

	/** TIFF LZW (MSB first, 9-12 bit codes, early change) */
	function lzw(aInput, iExpected) {
		const aOut = new Uint8Array(iExpected);
		let aDict;
		let iNext;
		let iWidth;
		const reset = function () {
			aDict = new Array(4096);
			for (let i = 0; i < 256; i++) {
				aDict[i] = Uint8Array.of(i);
			}
			iNext = 258;
			iWidth = 9;
		};
		reset();
		let iBit = 0;
		let o = 0;
		let aPrevious = null;
		const iBits = aInput.length * 8;
		while (iBit + iWidth <= iBits && o < iExpected) {
			const p = iBit >> 3;
			const iWord = (aInput[p] << 16) | ((aInput[p + 1] || 0) << 8) | (aInput[p + 2] || 0);
			const iCode = (iWord >> (24 - (iBit & 7) - iWidth)) & ((1 << iWidth) - 1);
			iBit += iWidth;
			if (iCode === 256) {
				reset();
				aPrevious = null;
				continue;
			}
			if (iCode === 257) {
				break;
			}
			let aEntry;
			if (iCode < iNext && aDict[iCode]) {
				aEntry = aDict[iCode];
			} else if (iCode === iNext && aPrevious) {
				aEntry = new Uint8Array(aPrevious.length + 1);
				aEntry.set(aPrevious);
				aEntry[aPrevious.length] = aPrevious[0];
			} else {
				throw new Error("Corrupt LZW data");
			}
			aOut.set(aEntry.subarray(0, iExpected - o), o);
			o += aEntry.length;
			if (aPrevious && iNext < 4096) {
				const aNew = new Uint8Array(aPrevious.length + 1);
				aNew.set(aPrevious);
				aNew[aPrevious.length] = aEntry[0];
				aDict[iNext++] = aNew;
			}
			aPrevious = aEntry;
			if (iNext + 1 >= (1 << iWidth) && iWidth < 12) {
				iWidth++;
			}
		}
		return aOut;
	}

	function inflate(aInput) {
		if (typeof DecompressionStream === "undefined") {
			return Promise.reject(new Error("Deflate is not supported by this browser"));
		}
		const oStream = new Blob([aInput]).stream().pipeThrough(new DecompressionStream("deflate"));
		return new Response(oStream).arrayBuffer().then(function (oBuffer) {
			return new Uint8Array(oBuffer);
		});
	}

	return {

		JPEG: JPEG,
		PNG: PNG,
		TIFF: TIFF,
		PDF: PDF,

		toBytes: toBytes,

		/** @returns {string} MIME type of the content or "" */
		sniff: function (vContent) {
			const a = vContent && toBytes(vContent);
			if (!a || a.length < 8) {
				return "";
			}
			if (startsWith(a, [0xFF, 0xD8, 0xFF])) {
				return JPEG;
			}
			if (startsWith(a, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) {
				return PNG;
			}
			if (startsWith(a, [0x49, 0x49, 0x2A, 0x00]) || startsWith(a, [0x4D, 0x4D, 0x00, 0x2A])) {
				return TIFF;
			}
			// the header may follow up to 1024 bytes of garbage (ISO 32000-1, 7.5.2 note / Annex H)
			return ascii(a, 0, 1024).indexOf("%PDF-") >= 0 ? PDF : "";
		},

		/**
		 * @param {ArrayBuffer|Uint8Array} vContent the document
		 * @returns {object} { mimeType, format, size, width, height, pages, bitDepth, compression, pdfVersion, title,
		 *   description, author, created, make, model, software, orientation, hasLocation }; never throws on
		 *   damaged metadata (fields stay empty)
		 */
		read: function (vContent) {
			const a = toBytes(vContent);
			const sMimeType = this.sniff(a);
			const oInfo = {
				mimeType: sMimeType, format: FORMATS[sMimeType] || "", size: a.length, width: 0, height: 0, pages: 1,
				bitDepth: 0, compression: "", pdfVersion: "", title: "", description: "", author: "", created: "",
				make: "", model: "", software: "", orientation: 0, hasLocation: false
			};
			try {
				switch (sMimeType) {
					case JPEG: readJpeg(a, oInfo); break;
					case PNG: readPng(a, oInfo); break;
					case TIFF: readTiff(a, oInfo); break;
					case PDF: readPdf(a, oInfo); break;
					default: oInfo.pages = 0;
				}
			} catch (oError) {
				oInfo.readError = oError.message; // metadata of a damaged file: show what was read
			}
			return oInfo;
		},

		/**
		 * @returns {Uint8Array} copy of the document without EXIF GPS data (same length, same image data);
		 *   the content itself if there is nothing to remove or the format has no EXIF
		 */
		removeLocation: function (vContent) {
			const aSource = toBytes(vContent);
			const a = aSource.slice();
			let bChanged = false;
			const sMimeType = this.sniff(a);
			if (sMimeType === TIFF) {
				bChanged = stripGps(a, 0);
			} else if (sMimeType === JPEG) {
				let i = 2;
				while (i + 4 <= a.length && a[i] === 0xFF && a[i + 1] !== 0xDA && a[i + 1] !== 0xD9) {
					const iLength = u16be(a, i + 2);
					if (a[i + 1] === 0xE1 && ascii(a, i + 4, i + 10) === "Exif\u0000\u0000") {
						bChanged = stripGps(a.subarray(0, i + 2 + iLength), i + 10) || bChanged;
					}
					i += 2 + iLength;
				}
			} else if (sMimeType === PNG) {
				let i = 8;
				while (i + 12 <= a.length) {
					const iLength = u32be(a, i);
					if (ascii(a, i + 4, i + 8) === "eXIf" && stripGps(a.subarray(0, i + 8 + iLength), i + 8)) {
						new DataView(a.buffer).setUint32(i + 8 + iLength, crc32(a, i + 4, i + 8 + iLength));
						bChanged = true;
					}
					i += 12 + iLength;
				}
			}
			return bChanged ? a : aSource;
		},

		/** @returns {boolean} removeLocation can remove the location data of this format */
		canRemoveLocation: function (sMimeType) {
			return sMimeType === JPEG || sMimeType === TIFF || sMimeType === PNG;
		},

		/**
		 * Decodes the first page of a baseline TIFF: 8 bit grey, RGB(A) or palette, strips, compression none,
		 * LZW, PackBits or Deflate, horizontal predictor.
		 * @returns {Promise<{width: number, height: number, data: Uint8ClampedArray}>} RGBA pixels
		 */
		decodeTiff: function (vContent) {
			const a = toBytes(vContent);
			return Promise.resolve().then(function () {
				const oReader = new TiffReader(a, 0);
				const oIfd = oReader.valid() && oReader.ifds()[0];
				if (!oIfd) {
					throw new Error("No TIFF image");
				}
				const get = function (iTag, vDefault) {
					const v = oReader.values(entry(oIfd, iTag));
					return v === undefined ? vDefault : v;
				};
				const iWidth = get(256, [0])[0];
				const iHeight = get(257, [0])[0];
				const iCompression = get(259, [1])[0];
				const iPhotometric = get(262, [1])[0];
				const iSamples = get(277, [1])[0];
				const aBits = get(258, [1]);
				if (entry(oIfd, 322)) {
					throw new Error("Tiled TIFF is not supported");
				}
				if (aBits.some(function (b) { return b !== 8; }) || get(284, [1])[0] !== 1) {
					throw new Error("Only 8 bit, chunky TIFF is supported");
				}
				if ([1, 5, 8, 32773, 32946].indexOf(iCompression) < 0) {
					throw new Error("TIFF compression " + (TIFF_COMPRESSION[iCompression] || iCompression) + " is not supported");
				}
				const iRowsPerStrip = Math.min(get(278, [iHeight])[0] || iHeight, iHeight);
				const aOffsets = get(273, []);
				const aCounts = get(279, []);
				const iRowBytes = iWidth * iSamples;
				return Promise.all(aOffsets.map(function (iOffset, i) {
					const aStrip = a.subarray(iOffset, iOffset + (aCounts[i] || 0));
					const iExpected = iRowBytes * Math.min(iRowsPerStrip, iHeight - i * iRowsPerStrip);
					switch (iCompression) {
						case 5: return lzw(aStrip, iExpected);
						case 32773: return packBits(aStrip, iExpected);
						case 8:
						case 32946: return inflate(aStrip);
						default: return aStrip;
					}
				})).then(function (aStrips) {
					const aRaw = new Uint8Array(iRowBytes * iHeight);
					let o = 0;
					aStrips.forEach(function (aStrip) {
						aRaw.set(aStrip.subarray(0, aRaw.length - o), o);
						o += Math.min(aStrip.length, aRaw.length - o);
					});
					if (get(317, [1])[0] === 2) { // horizontal differencing
						for (let y = 0; y < iHeight; y++) {
							for (let x = iSamples; x < iRowBytes; x++) {
								aRaw[y * iRowBytes + x] = (aRaw[y * iRowBytes + x] + aRaw[y * iRowBytes + x - iSamples]) & 0xFF;
							}
						}
					}
					const aMap = iPhotometric === 3 ? get(320, []) : null;
					const aRgba = new Uint8ClampedArray(iWidth * iHeight * 4);
					for (let p = 0; p < iWidth * iHeight; p++) {
						const s = p * iSamples;
						let r;
						let g;
						let b;
						if (iPhotometric === 2 && iSamples >= 3) {
							r = aRaw[s]; g = aRaw[s + 1]; b = aRaw[s + 2];
						} else if (aMap) {
							r = aMap[aRaw[s]] >> 8; g = aMap[256 + aRaw[s]] >> 8; b = aMap[512 + aRaw[s]] >> 8;
						} else {
							r = g = b = iPhotometric === 0 ? 255 - aRaw[s] : aRaw[s];
						}
						aRgba[p * 4] = r;
						aRgba[p * 4 + 1] = g;
						aRgba[p * 4 + 2] = b;
						aRgba[p * 4 + 3] = (iPhotometric === 2 && iSamples === 4) || (iPhotometric !== 2 && iSamples === 2) ? aRaw[s + iSamples - 1] : 255;
					}
					return { width: iWidth, height: iHeight, data: aRgba };
				});
			});
		},

		/** @returns {Promise<string>} hex SHA-1 (needs WebCrypto, i.e. a secure context), "" otherwise */
		sha1: function (vContent) {
			const oSubtle = window.crypto && window.crypto.subtle;
			if (!oSubtle) {
				return Promise.resolve("");
			}
			return oSubtle.digest("SHA-1", toBytes(vContent)).then(function (oDigest) {
				return Array.prototype.map.call(new Uint8Array(oDigest), function (b) {
					return (b < 16 ? "0" : "") + b.toString(16);
				}).join("");
			}, function () {
				return "";
			});
		},

		/** @returns {string} offset, hex and ASCII of the first iBytes bytes, 16 per line */
		hexDump: function (vContent, iBytes) {
			const a = toBytes(vContent).subarray(0, iBytes || 64);
			const aLines = [];
			for (let i = 0; i < a.length; i += 16) {
				const aRow = Array.prototype.slice.call(a.subarray(i, i + 16));
				aLines.push(("0000" + i.toString(16)).slice(-4) + "  " +
					aRow.map(function (b) { return (b < 16 ? "0" : "") + b.toString(16).toUpperCase(); }).join(" ").padEnd(48) + "  " +
					aRow.map(function (b) { return b >= 32 && b < 127 ? String.fromCharCode(b) : "."; }).join(""));
			}
			return aLines.join("\n");
		},

		/** @returns {string} file extension for a MIME type */
		extension: function (sMimeType) {
			return { "image/jpeg": "jpg", "image/png": "png", "image/tiff": "tif", "application/pdf": "pdf" }[sMimeType] || "bin";
		}
	};
});
