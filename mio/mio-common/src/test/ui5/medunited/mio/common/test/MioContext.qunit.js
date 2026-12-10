sap.ui.define([
	"medunited/mio/common/MioContext"
], function (MioContext) {
	"use strict";

	function load(sName) {
		return fetch(sap.ui.require.toUrl("medunited/mio/common/test/data/" + sName)).then((r) => r.text());
	}

	QUnit.module("MioContext.cards");

	QUnit.test("reads the cards of a GetCardsResponse", function (assert) {
		return load("hba-getcards.xml").then(function (sXml) {
			assert.deepEqual(MioContext.cards(sXml), [{
				CardHandle: "HBA-TEST-1",
				CardType: "HBA",
				Iccsn: "80276001011699900001",
				CardHolderName: "Dr. med. Hans Topp-Glücklich"
			}]);
		});
	});

	QUnit.test("accepts a parsed document and an empty response", function (assert) {
		return load("smcb-getcards.xml").then(function (sXml) {
			const oDoc = new DOMParser().parseFromString(sXml, "application/xml");
			assert.strictEqual(MioContext.cards(oDoc)[0].CardType, "SMC-B");
			assert.deepEqual(MioContext.cards("<GetCardsResponse xmlns=\"http://ws.gematik.de/conn/EventService/v7.2\"/>"), []);
		});
	});

	QUnit.module("MioContext from cards and certificates");

	QUnit.test("practitioner from the eHBA certificate (subject and admission extension)", function (assert) {
		return Promise.all([load("hba-getcards.xml"), load("hba-readcardcertificate.xml")]).then(function (a) {
			const oCertificate = MioContext.certificate(a[1]);
			assert.strictEqual(oCertificate.admission.registrationNumber, "1-20014600000000000000-TEST");
			assert.deepEqual(MioContext.practitioner(MioContext.cards(a[0])[0], oCertificate), {
				identifier: { telematikId: "1-20014600000000000000-TEST" },
				name: { prefix: "Dr. med.", given: "Hans", family: "Topp-Glücklich" },
				professionOID: "1.2.276.0.76.4.30"
			});
		});
	});

	QUnit.test("organization from the SMC-B certificate", function (assert) {
		return Promise.all([load("smcb-getcards.xml"), load("smcb-readcardcertificate.xml")]).then(function (a) {
			assert.deepEqual(MioContext.organization(MioContext.cards(a[0])[0], MioContext.certificate(a[1])), {
				identifier: { telematikId: "1-2-ARZTPRAXIS-TEST01" },
				name: "Praxis Dr. med. Hans Topp-Glücklich TEST-ONLY",
				address: { line: "Musterstr. 1", postalCode: "64283", city: "Darmstadt", country: "D" }
			});
		});
	});

	QUnit.test("without certificate the CardHolderName is the name, empty values are dropped", function (assert) {
		const oCard = { CardHandle: "H", CardType: "HBA", Iccsn: "1", CardHolderName: "Erika Ärztin" };
		assert.deepEqual(MioContext.practitioner(oCard, undefined), { name: { family: "Erika Ärztin" } });
		assert.deepEqual(MioContext.organization({ CardHolderName: "Praxis" }, undefined), { name: "Praxis" });
		assert.strictEqual(MioContext.certificate("<ReadCardCertificateResponse/>"), undefined);
	});

	QUnit.test("a Namenszusatz at the end of the certificate's givenName goes to name.namenszusatz", function (assert) {
		const oCertificate = { subject: { givenName: "Tanja Freifrau", surname: "Dåvid" }, admission: { registrationNumber: "1-HBA-T" } };
		assert.deepEqual(MioContext.practitioner({}, oCertificate).name, { given: "Tanja", namenszusatz: "Freifrau", family: "Dåvid" });
		oCertificate.subject.givenName = "Lukas Freiherr von";
		assert.deepEqual(MioContext.practitioner({}, oCertificate).name, { given: "Lukas", namenszusatz: "Freiherr von", family: "Dåvid" });
		oCertificate.subject.givenName = "Graf";
		assert.strictEqual(MioContext.practitioner({}, oCertificate).name.given, "Graf", "a single word stays the given name");
	});
});
