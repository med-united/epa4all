/**
 * Entry module of mio-preview.html: a Select with all example documents of all MIO libraries
 * and the Object Page of the selected document below it.
 */
sap.ui.define([
	"sap/m/App",
	"sap/m/Page",
	"sap/m/Select",
	"sap/m/MessagePage",
	"sap/m/MenuButton",
	"sap/m/Menu",
	"sap/m/MenuItem",
	"sap/ui/core/Item",
	"./MioRegistry"
], function (App, Page, Select, MessagePage, MenuButton, Menu, MenuItem, Item, MioRegistry) {
	"use strict";

	const oPage = new Page({ title: "MIO-Vorschau", enableScrolling: false });
	new App({ pages: [oPage] }).placeAt("content");

	function show(sPath) {
		oPage.setBusy(true);
		fetch(sPath)
			.then((oResponse) => {
				if (!oResponse.ok) {
					throw new Error(sPath + ": HTTP " + oResponse.status);
				}
				return oResponse.arrayBuffer();
			})
			// examples of binary libraries are image data of their IG: the XDS classCode BIL is what the ePA would deliver
			.then((oBuffer) => MioRegistry.detectContent(oBuffer, sPath, mBinaryExamples[sPath] ? { classCode: "BIL" } : undefined).then((oMio) => {
				if (!oMio) {
					throw new Error("Keine MIO-Library erkennt " + sPath);
				}
				return MioRegistry.createView(oMio.descriptor, oMio.content, { fileName: sPath });
			}))
			.then(showView)
			.catch((oError) => {
				oPage.removeAllContent().forEach((o) => o.destroy());
				oPage.addContent(new MessagePage({ text: oError.message, showHeader: false, icon: "sap-icon://document" }));
			})
			.finally(() => oPage.setBusy(false));
	}

	function showView(oView) {
		oPage.removeAllContent().forEach((o) => o.destroy());
		oPage.addContent(oView);
	}

	/** Create mode without ePA: "upload" keeps the document in window.mioPreviewCreated. */
	function create(oDescriptor) {
		// fictitious Konnektor answers (medunited/care/mio/test) instead of event/cards and certificate/readcardcertificate
		MioRegistry.loadContext({
			patient: {
				identifier: { kvid10: "X110485291" },
				name: { given: "Erika", family: "Musterfrau-Test" },
				birthDate: "1987-11-23",
				gender: "female",
				address: { line: "Teststraße 1", postalCode: "10117", city: "Berlin", country: "D" }
			},
			coverage: {
				type: "GKV",
				payor: { identifier: { iknr: "109500969" }, display: "Test GKV-SV" },
				period: { start: "2020-01-23", end: "" },
				versichertenart: "1",
				wop: "38",
				besonderePersonengruppe: "",
				dmpKennzeichen: ""
			},
			cardsUrl: (sCardType) => "medunited/care/mio/test/" + (sCardType === "HBA" ? "hba" : "smcb") + "-getcards.xml",
			certificateUrl: (sCardHandle) => "medunited/care/mio/test/" + (sCardHandle.indexOf("HBA") === 0 ? "hba" : "smcb") + "-readcardcertificate.xml"
		}).then((mContext) => MioRegistry.createNewView(oDescriptor, Object.assign(mContext, {
			submit: (vContent, mOptions) => {
				window.mioPreviewCreated = vContent;
				window.mioPreviewCreatedOptions = mOptions;
				return Promise.resolve();
			},
			cancel: () => show(aItemsByDescriptor[0])
		}))).then(showView).catch((oError) => {
			oPage.removeAllContent().forEach((o) => o.destroy());
			oPage.addContent(new MessagePage({ text: oError.message, showHeader: false, icon: "sap-icon://document" }));
		});
	}

	const aItemsByDescriptor = [];
	const mBinaryExamples = {};
	const sDoc = new URLSearchParams(window.location.search).get("doc");
	MioRegistry.getDescriptors().then((aDescriptors) => {
		const aItems = [];
		aDescriptors.forEach((oDescriptor) => {
			const sBase = "medunited/" + oDescriptor.library.split(".").slice(1).join("/") + "/";
			(oDescriptor.examples || []).forEach((sExample) => {
				aItems.push(new Item({ key: sBase + sExample, text: oDescriptor.title + " – " + sExample.split("/").pop() }));
				mBinaryExamples[sBase + sExample] = !!oDescriptor.binary;
			});
		});
		const oSelect = new Select({
			items: aItems,
			width: "30rem",
			change: (oEvent) => show(oEvent.getParameter("selectedItem").getKey())
		});
		oPage.addHeaderContent(oSelect);
		aItemsByDescriptor.push(aItems[0] && aItems[0].getKey());
		const aCreatable = aDescriptors.filter((d) => d.canCreate);
		oPage.addHeaderContent(new MenuButton({
			text: "Neues Dokument",
			icon: "sap-icon://add-document",
			menu: new Menu({
				items: aCreatable.map((oDescriptor) => new MenuItem({
					text: oDescriptor.createTitle || oDescriptor.title,
					press: () => create(oDescriptor)
				}))
			})
		}));
		const sInitial = sDoc || (aItems[0] && aItems[0].getKey());
		if (new URLSearchParams(window.location.search).has("create")) {
			const sCreate = new URLSearchParams(window.location.search).get("create");
			const oCreatable = aCreatable.find((d) => d.id === sCreate) || aCreatable[0];
			if (oCreatable) {
				create(oCreatable);
			}
		} else if (sInitial) {
			oSelect.setSelectedKey(sInitial);
			show(sInitial);
		}
	});
});
