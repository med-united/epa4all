package de.servicehealth.epa4all.server.rest.fileserver.prop;

import java.text.SimpleDateFormat;
import java.time.format.DateTimeFormatter;

/**
 * WebDAV properties that the file server can deliver in a PROPFIND response.
 * The names correspond to the values of the webdav.prop.* configuration.
 */
public enum WebdavPropName {

    firstname,
    lastname,
    birthday,
    displayname,
    validto,
    getlastmodified,
    smcb,
    entryuuid,
    resourcetype,
    entries,
    creationdate,
    getcontenttype,
    getcontentlength;

    public static final DateTimeFormatter LOCALDATE_YYYYMMDD = DateTimeFormatter.ofPattern("yyyyMMdd");
    public static final DateTimeFormatter LOCALDATE_YYYY_MM_DD = DateTimeFormatter.ofPattern("yyyy-MM-dd");
    public static final SimpleDateFormat DATE_YYYY_MM_DD = new SimpleDateFormat("yyyy-MM-dd");
}
