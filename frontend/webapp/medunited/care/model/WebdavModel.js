sap.ui.define([
   "sap/ui/model/xml/XMLModel",
   "medunited/care/model/WebdavListBinding"
], function(XMLModel, WebdavListBinding) {

	"use strict";

	var WebdavModel = XMLModel.extend("medunited.care.model.WebdavModel", {
        constructor : function(sServiceUrl, mParameters) {
			XMLModel.apply(this);
			if (!sServiceUrl) {
				throw new Error("Missing service root URL");
			}
			sServiceUrl = sServiceUrl.slice(-1) === "/" ?  sServiceUrl.slice(0, -1) : sServiceUrl;
			this.oServiceUrl = new URI(sServiceUrl);
			this.sServiceUrl = this.oServiceUrl.query("").toString();
			this.aCallAfterUpdate = [];
			this.oDomParser = new DOMParser();
			// Set default namespace
			// Relative bindings: {D:propstat/D:prop/D:displayname} cause an issue with the XML parser
			// Absolute ones work {/D:response}
			this.setNameSpace("DAV:");
			this.setNameSpace("http://ws.gematik.de/fa/vsdm/vsd/v5.2", "vsdm");
			this.bFirstSetOfTelematikId = true;
			

			sap.ui.getCore().getEventBus().subscribe("WebdavModel", "TelematikIdUpdated", this._onTelematikIdUpdated, this);
        },
        _setupData: function() {
			let me = this;
            fetch(this.sServiceUrl, {
                "method": "PROPFIND",
                "headers": {
                    "Depth": "1"
                }
            })
			.then(o => o.text())
			.then(xml => me.setXML(xml) );
        },
		/**
		 * Lists all documents (files, no folders) below the folder of exactly one patient.
		 *
		 * The folder is requested with PROPFIND Depth: infinity and read page by page
		 * (X-Offset/X-Limit) until X-Total-Count is reached. Every entry whose href does not lie
		 * below /webdav/{telematikId}/{kvnr}/ is dropped, so the result can never contain
		 * documents of another patient.
		 *
		 * @param {string} sKvnr KVNR of the patient, i.e. the name of the patient folder
		 * @returns {Promise<object[]>} documents sorted by last modification, newest first
		 */
		loadPatientDocuments: function(sKvnr) {
			if (!sKvnr) {
				return Promise.resolve([]);
			}
			const sFolderUrl = this.sServiceUrl + "/" + encodeURIComponent(sKvnr);
			const sFolderPath = this._decodePath(new URL(sFolderUrl + "/", window.location.href).pathname);
			const iPageSize = 500;
			const aDocuments = [];
			const loadPage = (iOffset) => fetch(sFolderUrl, {
					"method": "PROPFIND",
					"headers": {
						"Depth": "infinity",
						"X-Offset": String(iOffset),
						"X-Limit": String(iPageSize),
						"X-Sort-By": "Latest"
					}
				})
				.then(oResponse => {
					// 204: folder is empty, 404: there is no folder for this patient (yet)
					if (oResponse.status === 204 || oResponse.status === 404) {
						return { xml: "", total: 0 };
					}
					if (!oResponse.ok) {
						throw new Error("PROPFIND " + sFolderUrl + " lieferte HTTP " + oResponse.status);
					}
					const iTotal = parseInt(oResponse.headers.get("X-Total-Count"), 10) || 0;
					return oResponse.text().then(sXml => ({ xml: sXml, total: iTotal }));
				})
				.then(({ xml, total }) => {
					const iResponses = xml ? this._collectPatientDocuments(xml, sFolderPath, aDocuments) : 0;
					if (iResponses > 0 && iOffset + iResponses < total) {
						return loadPage(iOffset + iResponses);
					}
					return aDocuments;
				});
			return loadPage(0).then(aResult => aResult.sort((a, b) => b.lastModified - a.lastModified));
		},
		_collectPatientDocuments: function(sXml, sFolderPath, aDocuments) {
			const oDocument = this.oDomParser.parseFromString(sXml, "application/xml");
			const aResponses = oDocument.getElementsByTagNameNS("DAV:", "response");
			const getText = (oParent, sName) => {
				const oNode = oParent && oParent.getElementsByTagNameNS("DAV:", sName)[0];
				return oNode ? oNode.textContent : "";
			};
			for (const oResponse of aResponses) {
				const sHref = getText(oResponse, "href");
				if (!sHref) {
					continue;
				}
				const oUrl = new URL(sHref, window.location.href);
				const sPath = this._decodePath(oUrl.pathname);
				// only accept entries that lie strictly below the folder of the requested patient
				if (!sPath.startsWith(sFolderPath) || sPath.length === sFolderPath.length) {
					continue;
				}
				const oOkProp = Array.from(oResponse.getElementsByTagNameNS("DAV:", "propstat"))
					.filter(oPropStat => / 200 /.test(getText(oPropStat, "status") + " "))
					.map(oPropStat => oPropStat.getElementsByTagNameNS("DAV:", "prop")[0])[0];
				if (!oOkProp || oOkProp.getElementsByTagNameNS("DAV:", "collection").length > 0) {
					// folders are not documents
					continue;
				}
				const sRelativePath = sPath.substring(sFolderPath.length);
				const aParts = sRelativePath.split("/");
				const sLastModified = getText(oResponse, "responsedescription");
				const iContentLength = parseInt(getText(oOkProp, "getcontentlength"), 10);
				aDocuments.push({
					name: getText(oOkProp, "displayname") || aParts[aParts.length - 1],
					folder: aParts.slice(0, -1).join("/"),
					path: sRelativePath,
					href: oUrl.pathname,
					contentType: getText(oOkProp, "getcontenttype"),
					contentLength: isNaN(iContentLength) ? null : iContentLength,
					creationDate: Date.parse(getText(oOkProp, "creationdate")) || null,
					lastModified: parseInt(sLastModified, 10) || Date.parse(getText(oOkProp, "getlastmodified")) || 0
				});
			}
			return aResponses.length;
		},
		_decodePath: function(sPath) {
			try {
				return decodeURIComponent(sPath);
			} catch (e) {
				return sPath;
			}
		},
		loadFileForContext: function(sPath, sFileWithPath) {
			const me = this;
			const decoder = new TextDecoder('iso-8859-1');
            fetch(this.sServiceUrl+sFileWithPath)
			.then(o => o.arrayBuffer())
			.then(buf => decoder.decode(buf))
			.then(str => new window.DOMParser().parseFromString(str, "text/xml"))
			.then(xml => {
				if(xml) {					
					me._addImportNode(sPath, xml);
				}
			});
		},
		_addImportNode: function(sPath, xml) {
			const oNodeForImport = this.getData().importNode(xml.documentElement,true);
			const oNode = this._getObject(sPath)[0];
			const oOldNode = oNode.getElementsByTagName(oNodeForImport.tagName);
			if(oOldNode.length > 0) {
				oNode.removeChild(oOldNode[0]);
			}
			oNode.appendChild(oNodeForImport);
			this.updateBindings();
		},
		_onTelematikIdUpdated: function(sChannelId, sEventId, oData) {
            if (oData && oData.telematikId && this.bFirstSetOfTelematikId) {
                this.bFirstSetOfTelematikId = false;
				this.sServiceUrl = `/webdav/${oData.telematikId}`;
				this.oData = undefined;
            } else {
				window.location.reload();
			}
        },
        readWebdavFolder: function(sPath = "", sModelPath = "", iStartIndex, iPageSize, aSorters, aFilters) {

            var sUrl = this.sServiceUrl;
            if (sPath && sPath !== "/" && sPath !== "") {
                sUrl += sPath.startsWith("/") ? sPath : "/" + sPath;
            }
			
			if(!iStartIndex) {
				iStartIndex = 0;
			}
			
			if(!iPageSize) {
				iPageSize = this.iSizeLimit;
			}

            console.log("Url:", sUrl);

            var headers = {
                "Depth": "1",
                "X-Offset": String(iStartIndex),
                "X-Limit": String(iPageSize),
                "X-Sort-By": "Latest"
            };

            return fetch(sUrl, { method: "PROPFIND", headers: headers })
                .then(response => {
					this.fireRequestCompleted({});
                    if (!response.ok) {
						this.checkUpdate();
						return;
                    }
                    return response.text().then(xml => {
						if(!this.oData && xml) {
							this.setXML(xml);
						} else if(xml) {							
							this.addFoldersToWebDavModel(sModelPath, xml);
						}
						this.checkUpdate();
                        return {
                            xml: xml,
                            headers: {
                                total: parseInt(response.headers.get("X-Total-Count"), 10) || 0
                            }
                        };
                    });
                }).catch(error => {
                    console.error("PROPFIND Request Error:", error);
                });
        },
		
		_getObject: function() {
			if(this.oData) {
				return XMLModel.prototype._getObject.apply(this, arguments);
			} else {
				return undefined;
			}
		},
		
		addFoldersToWebDavModel: function(sModelPath, xml) {
			let oResponseDocument = this.oDomParser.parseFromString(xml, "application/xml");
			let oResponseNodes = oResponseDocument.querySelectorAll("response");
			let oOriginalDocumentNode = sModelPath ? this.oData.querySelector(sModelPath) : this.oData.documentElement;
			for(let oldNode of oResponseNodes) {
				const newNode = this.oData.importNode(oldNode, true);
				oOriginalDocumentNode.appendChild(newNode);
			}
			
		},
		
        bindList: function(sPath, oContext, aSorters, aFilters, mParameters) {
            console.log("bindList called with path:", sPath);

            const binding = new WebdavListBinding(this, sPath, oContext, aSorters, aFilters, mParameters);

            console.log("WebdavListBinding:", binding);

            return binding;
        }
    });
	
	/**
	 * Register function calls that should be called after an update (e.g. calling <code>dataReceived</code> event of a binding)
	 * @param {function} oFunction The callback function
	 * @private
	 */
	WebdavModel.prototype.callAfterUpdate = function(oFunction) {
		this.aCallAfterUpdate.push(oFunction);
	};
	
	/**
	 * Process handlers registered for execution after update.
	 *
	 * @private
	 */
	WebdavModel.prototype._processAfterUpdate = function() {
		var aCallAfterUpdate = this.aCallAfterUpdate;
		this.aCallAfterUpdate = [];
		for (var i = 0; i < aCallAfterUpdate.length; i++) {
			aCallAfterUpdate[i]();
		}
	};
	
	/**
	 * Calls {@link sap.ui.model.Binding#checkUpdate} on all active bindings of this model like
	 * {@link sap.ui.model.Model#checkUpdate}. Additionally, multiple asynchronous calls to this
	 * function lead to a single synchronous call where <code>mChangedEntities</code> is the union
	 * of all <code>mChangedEntities</Code> from the asynchronous calls.
	 *
	 * @param {boolean} [bForceUpdate]
	 *   The parameter <code>bForceUpdate</code> for the <code>checkUpdate</code> call on the
	 *   bindings
	 * @param {boolean} bAsync
	 *   Whether this function is called in a new task via <code>setTimeout</code>
	 * @param {map} mChangedEntities
	 *   Map of changed entities
	 * @param {boolean} bMetaModelOnly
	 *   Whether to only update metamodel bindings
	 * @private
	 */
	WebdavModel.prototype.checkUpdate = function(bForceUpdate) {
		var aBindings = this.getBindings();
		aBindings.forEach(function(oBinding) {
			oBinding.checkUpdate(bForceUpdate);
		}.bind(this));
		this._processAfterUpdate();
	};

    return WebdavModel;
});