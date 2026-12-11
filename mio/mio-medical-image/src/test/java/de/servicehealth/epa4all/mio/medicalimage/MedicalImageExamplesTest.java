package de.servicehealth.epa4all.mio.medicalimage;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Iterator;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Example images of mio-medical-image (IG "medical-image"): binary documents, so the FHIR checks of the base
 * class do not apply ({@link #bundleProfilePrefix()} is {@code null}); instead the format is checked from the
 * content, the images are decoded with ImageIO and the output of the create mode is compared with its source.
 */
class MedicalImageExamplesTest extends AbstractMioExampleTest {

    private static final String TEST_KVNR = "X110485291";
    private static final long EPA_MAX_SIZE = 25L * 1024 * 1024;
    private static final Path LIBRARY = Path.of("src/main/ui5/medunited/mio/medicalimage");

    @Override
    protected String mioId() {
        return "medicalimage";
    }

    @Override
    protected List<String> igNames() {
        return List.of("medical-image");
    }

    /** default Content-Type of the descriptor; created documents are sent with the type of their content */
    @Override
    protected String uploadContentType() {
        return "application/pdf";
    }

    @Override
    protected String bundleProfilePrefix() {
        return null;
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void formatByContentIsAllowedByIgAndMatchesExtension(Path example) throws Exception {
        byte[] bytes = Files.readAllBytes(example);
        String mimeType = sniff(bytes);
        assertTrue(igMimeTypes("medical-image").contains(mimeType), example.getFileName() + " is " + mimeType);
        String name = example.getFileName().toString();
        String extension = name.substring(name.lastIndexOf('.') + 1);
        assertEquals(mimeType, switch (extension) {
            case "jpg", "jpeg" -> "image/jpeg";
            case "png" -> "image/png";
            case "tif", "tiff" -> "image/tiff";
            case "pdf" -> "application/pdf";
            default -> "unknown extension " + extension;
        });
        assertTrue(bytes.length < EPA_MAX_SIZE, "the ePA accepts at most 25 MB");
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void imagesDecodeAndPdfsAreComplete(Path example) throws Exception {
        byte[] bytes = Files.readAllBytes(example);
        if ("application/pdf".equals(sniff(bytes))) {
            String pdf = new String(bytes, StandardCharsets.ISO_8859_1);
            assertTrue(pdf.startsWith("%PDF-1."), "PDF header");
            assertTrue(pdf.stripTrailing().endsWith("%%EOF"), "complete PDF");
            assertTrue(Pattern.compile("/Type\\s*/Page(?![a-zA-Z])").matcher(pdf).find(), "at least one page");
        } else {
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(bytes));
            assertNotNull(image, example.getFileName() + " cannot be decoded");
            assertTrue(image.getWidth() > 0 && image.getHeight() > 0);
        }
    }

    /** every example except the minimal one carries the fictitious test person in its metadata (insured person of the ITs) */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void examplesBelongToTheTestPatient(Path example) throws Exception {
        if (example.getFileName().toString().contains("minimal")) {
            return;
        }
        String content = new String(Files.readAllBytes(example), StandardCharsets.ISO_8859_1);
        // PDF text strings may be UTF-16BE (Pillow writes them so)
        String utf16 = new String(TEST_KVNR.getBytes(StandardCharsets.UTF_16BE), StandardCharsets.ISO_8859_1);
        assertTrue(content.contains(TEST_KVNR) || content.contains(utf16), example.getFileName() + " must name the test KVNR " + TEST_KVNR);
    }

    @Test
    void descriptorListsEveryExample() throws Exception {
        String descriptor = Files.readString(LIBRARY.resolve("MioDescriptor.js"));
        List<String> listed = new ArrayList<>();
        Matcher m = Pattern.compile("\"examples/([^\"]+)\"").matcher(descriptor);
        while (m.find()) {
            listed.add(m.group(1));
        }
        List<String> files = examples().stream().map(p -> p.getFileName().toString()).sorted().toList();
        assertEquals(files, listed.stream().sorted().toList());
    }

    /** the formats the library displays and uploads are exactly those of the IG shipped with api-xds */
    @Test
    void descriptorAndTerminologyMimeTypesAreThoseOfTheIg() throws Exception {
        List<String> ig = igMimeTypes("medical-image");
        String descriptor = Files.readString(LIBRARY.resolve("MioDescriptor.js"));
        Matcher m = Pattern.compile("const MIME_TYPES = \\[([^]]*)]").matcher(descriptor);
        assertTrue(m.find(), "MIME_TYPES in MioDescriptor.js");
        List<String> declared = Arrays.stream(m.group(1).split(",")).map(s -> s.trim().replace("\"", "")).toList();
        assertEquals(ig, declared);

        JsonNode terminology = new ObjectMapper().readTree(LIBRARY.resolve("model/terminology.json").toFile());
        List<String> mimeTypes = new ArrayList<>();
        terminology.path("mimeTypes").forEach(v -> mimeTypes.add(v.asText()));
        assertEquals(ig, mimeTypes);
    }

    /** model/terminology.json is generated from the IG (tools/generate_terminology.py): same modality codes */
    @Test
    void terminologyModalitiesAreTheEventCodesOfTheIg() throws Exception {
        List<String> igCodes = new ArrayList<>();
        try (InputStream is = getClass().getClassLoader().getResourceAsStream("ig-schema/ig-medical-image.json")) {
            assertNotNull(is);
            for (JsonNode element : new ObjectMapper().readTree(is).path("elements")) {
                for (JsonNode metadata : element.path("metadata")) {
                    if ("documentEntry.eventCodeList".equals(metadata.path("name").asText())) {
                        metadata.path("value").forEach(v -> igCodes.add(v.path("code").asText()));
                    }
                }
            }
        }
        List<String> codes = new ArrayList<>();
        new ObjectMapper().readTree(LIBRARY.resolve("model/terminology.json").toFile()).path("modalities")
            .forEach(v -> codes.add(v.path("code").asText()));
        assertFalse(igCodes.isEmpty());
        assertEquals(igCodes, codes);
    }

    @Test
    void ultrasoundTiffHasTwoPages() throws Exception {
        try (ImageInputStream in = ImageIO.createImageInputStream(Files.newInputStream(example("medical-image-ultrasound.tif")))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(in);
            assertTrue(readers.hasNext(), "TIFF reader (Java 9+)");
            ImageReader reader = readers.next();
            reader.setInput(in);
            assertEquals(2, reader.getNumImages(true));
            assertEquals(240, reader.getWidth(0));
            assertEquals(180, reader.getHeight(0));
        }
    }

    /**
     * Output of the create mode (FileUploader → "In ePA hochladen" with "remove location data" chosen):
     * the source photo without GPS IFD, otherwise unchanged (same length, same pixels, other EXIF kept).
     */
    @Test
    void createdExampleIsTheSourcePhotoWithoutLocation() throws Exception {
        byte[] source = Files.readAllBytes(example("medical-image-wound-photo.jpg"));
        byte[] created = Files.readAllBytes(example("medical-image-created-by-ui.jpg"));
        assertEquals("image/jpeg", sniff(created));
        assertTrue(hasGpsIfd(source), "the source photo has GPS data");
        assertFalse(hasGpsIfd(created), "the uploaded photo has no GPS data");
        assertEquals(source.length, created.length, "GPS data is zeroed, nothing is re-encoded");
        int differences = 0;
        for (int i = 0; i < source.length; i++) {
            differences += source[i] != created[i] ? 1 : 0;
        }
        assertTrue(differences > 0 && differences < 200, differences + " bytes changed");
        String exif = new String(created, StandardCharsets.ISO_8859_1);
        assertTrue(exif.contains("2026:11:28 10:42:00"), "DateTimeOriginal kept");
        assertTrue(exif.contains(TEST_KVNR), "ImageDescription kept");

        BufferedImage a = ImageIO.read(new ByteArrayInputStream(source));
        BufferedImage b = ImageIO.read(new ByteArrayInputStream(created));
        assertEquals(a.getWidth(), b.getWidth());
        assertEquals(a.getHeight(), b.getHeight());
        assertArrayEquals(a.getRGB(0, 0, a.getWidth(), a.getHeight(), null, 0, a.getWidth()),
            b.getRGB(0, 0, b.getWidth(), b.getHeight(), null, 0, b.getWidth()), "same pixels");
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    /** MIME type from the magic bytes, as ImageInfo.sniff in the library */
    static String sniff(byte[] b) {
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') {
            return "image/png";
        }
        if (b.length >= 4 && ((b[0] == 'I' && b[1] == 'I' && b[2] == 42 && b[3] == 0) || (b[0] == 'M' && b[1] == 'M' && b[2] == 0 && b[3] == 42))) {
            return "image/tiff";
        }
        String head = new String(b, 0, Math.min(b.length, 1024), StandardCharsets.ISO_8859_1);
        return head.contains("%PDF-") ? "application/pdf" : "unknown";
    }

    /** true if IFD0 of the EXIF APP1 segment of a JPEG has a GPSInfo (0x8825) entry */
    static boolean hasGpsIfd(byte[] jpeg) throws IOException {
        int i = 2;
        while (i + 4 <= jpeg.length && (jpeg[i] & 0xFF) == 0xFF) {
            int marker = jpeg[i + 1] & 0xFF;
            int length = ((jpeg[i + 2] & 0xFF) << 8) | (jpeg[i + 3] & 0xFF);
            if (marker == 0xE1 && new String(jpeg, i + 4, 4, StandardCharsets.ISO_8859_1).equals("Exif")) {
                ByteBuffer tiff = ByteBuffer.wrap(jpeg, i + 10, length - 8).slice();
                tiff.order(tiff.get(0) == 'I' ? ByteOrder.LITTLE_ENDIAN : ByteOrder.BIG_ENDIAN);
                int ifd0 = tiff.getInt(4);
                int count = tiff.getShort(ifd0) & 0xFFFF;
                for (int e = 0; e < count; e++) {
                    if ((tiff.getShort(ifd0 + 2 + e * 12) & 0xFFFF) == 0x8825) {
                        return true;
                    }
                }
                return false;
            }
            if (marker == 0xDA) {
                break;
            }
            i += 2 + length;
        }
        return false;
    }
}
