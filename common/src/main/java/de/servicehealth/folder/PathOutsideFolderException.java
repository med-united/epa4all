package de.servicehealth.folder;

/**
 * A requested path or name does not stay within the folder it belongs to.
 */
public class PathOutsideFolderException extends RuntimeException {

    public PathOutsideFolderException(String message) {
        super(message);
    }
}
