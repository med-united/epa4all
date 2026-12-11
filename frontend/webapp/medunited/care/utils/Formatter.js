sap.ui.define(["sap/ui/core/format/DateFormat"], function(DateFormat) {
    "use strict";

    return {
        formatGivenNames: function(aGivenNames){
            return aGivenNames ? aGivenNames.slice(1).join(", ") : "";
        },

        formatPatientTelecomUse: function(sUse){
            return sUse ? (sUse.charAt(0).toUpperCase() + sUse.slice(1)+ ":") : "";
        },

        formatBirthDateAndAge: function(sDate) {
            if (sDate) {

                // 19961009
                let dd = sDate.substring(6,8);
                let mm = sDate.substring(4,6);
                let yyyy = sDate.substring(0,4);

                let currentDate = new Date();
                let currentYear = currentDate.getFullYear();
                let currentMonth = currentDate.getMonth();
                let currentDay = currentDate.getDate();
                let calculatedAge = currentYear - yyyy;

                if (currentMonth < mm - 1) {
                    calculatedAge--;
                }
                if (mm - 1 == currentMonth && currentDay < dd) {
                    calculatedAge--;
                }
                if (calculatedAge < 0) {
                    return "Falsches geburtsdatum eingestellt! " + birthDate;
                }
                if (calculatedAge == 1) {
                    return dd + "."+mm+"."+yyyy + " - " + calculatedAge + " Jahr";
                }
                return dd + "."+mm+"."+yyyy + " - " + calculatedAge + " Jahre";
            }
            return "";
        },

        formatFullTime: function(sDate){
            if (sDate) {
                const dateFormat = DateFormat.getDateTimeInstance({
                    pattern: "dd.MM.yyyy hh:mm:ss"
                });
                return dateFormat.format(new Date(sDate));
            }

            return "";
        },

        formatPatientPhoto: function(oFHIRAttachment){
            if(oFHIRAttachment && oFHIRAttachment.url){
                return oFHIRAttachment.url;
            } else {
                return "images/patient_avatar.jpg"
            }
        },

        formatSimpleBirthDate: function(sDate) {
            if (!sDate || sDate.length !== 8) {
                return "";
            }
            return sDate.substring(6, 8) + "-" + sDate.substring(4, 6) + "-" + sDate.substring(0, 4);
        },

        formatGender: function(sGender) {
            if (!sGender) {
                return "";
            }
            switch (sGender.toUpperCase()) {
                case "W":
                    return "Weiblich";
                case "M":
                    return "Männlich";
                default:
                    return sGender;
            }
        },

        formatDocumentDate: function(iTimestamp) {
            if (!iTimestamp) {
                return "";
            }
            const oDate = new Date(iTimestamp);
            if (isNaN(oDate.getTime())) {
                return "";
            }
            return oDate.toLocaleString("de-DE", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Europe/Berlin"
            });
        },

        formatFileSize: function(iBytes) {
            if (iBytes === null || iBytes === undefined || isNaN(iBytes)) {
                return "";
            }
            if (iBytes < 1024) {
                return iBytes + " B";
            }
            const aUnits = ["KB", "MB", "GB"];
            let fSize = iBytes / 1024;
            let i = 0;
            while (fSize >= 1024 && i < aUnits.length - 1) {
                fSize = fSize / 1024;
                i++;
            }
            return fSize.toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " " + aUnits[i];
        },

        formatDocumentCount: function(sText, aItems) {
            return (sText || "").replace("{0}", aItems ? aItems.length : 0);
        },

        formatDocumentsNoData: function(sNoData, sLoadError, sError) {
            return sError ? (sLoadError || "").replace("{0}", sError) : sNoData;
        }
    };
});
