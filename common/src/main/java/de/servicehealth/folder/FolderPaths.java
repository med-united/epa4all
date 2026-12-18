package de.servicehealth.folder;

import java.io.File;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;

/**
 * Keeps file paths that are built from request values within their folder.
 */
public final class FolderPaths {

    private FolderPaths() {
    }

    /**
     * @return the normalized file. Use it instead of the given one, so that the path that was checked is the path
     * that is opened
     * @throws PathOutsideFolderException if the file is neither the folder itself nor located below it
     */
    public static File requireInside(File folder, File file) {
        try {
            Path folderPath = folder.toPath().toAbsolutePath().normalize();
            Path filePath = file.toPath().toAbsolutePath().normalize();
            if (filePath.startsWith(folderPath)) {
                return filePath.toFile();
            }
        } catch (InvalidPathException e) {
            // e.g. NUL character, rejected below
        }
        throw new PathOutsideFolderException("Path is outside of the allowed folder");
    }

    /**
     * @return the given name
     * @throws PathOutsideFolderException if the value is more than the name of a single file or folder
     */
    public static String requireSingleName(String name) {
        if (name != null && (name.equals(".") || name.equals("..")
            || name.indexOf('/') >= 0 || name.indexOf('\\') >= 0 || name.indexOf('\0') >= 0)) {
            throw new PathOutsideFolderException("Invalid file or folder name");
        }
        return name;
    }
}
