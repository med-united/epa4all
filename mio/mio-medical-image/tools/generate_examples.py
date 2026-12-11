"""
Generates the fictitious example images of mio-medical-image (ePA IG "medical-image").

There are no official gematik/KBV example images for this IG, so the images are drawn here: synthetic
shapes, no real patient data. The insured person is the fictitious test person of the ITs
(Erika Musterfrau-Test, born 1987-11-23, KVNR X110485291).

Usage (from the repository root, Pillow required):
    python3 -I mio/mio-medical-image/tools/generate_examples.py mio/mio-medical-image/src/main/resources/mio/medicalimage/examples

medical-image-created-by-ui.jpg is NOT written by this script: it is the output of the create mode of the
Object Page (see SPEC.md, chapter 7).
"""
import datetime
import os
import sys

from PIL import Image, ImageDraw, PngImagePlugin

KVNR = "X110485291"
PATIENT = "Musterfrau-Test, Erika"
ORIGIN = "Fiktives Testbild epa4all (tools/generate_examples.py)"


def wound_photo(path):
    """XC external-camera photo of a wound with a ruler, EXIF incl. fictitious GPS position (Darmstadt)."""
    image = Image.new("RGB", (320, 240))
    draw = ImageDraw.Draw(image)
    for y in range(240):  # skin tone gradient
        draw.line([(0, y), (319, y)], fill=(224 - y // 8, 172 - y // 10, 140 - y // 12))
    draw.ellipse([110, 80, 210, 150], fill=(170, 60, 60), outline=(120, 30, 30), width=3)
    draw.ellipse([140, 100, 180, 130], fill=(200, 110, 90))
    draw.rectangle([20, 190, 300, 215], fill=(250, 250, 240), outline=(40, 40, 40))
    for i, x in enumerate(range(25, 300, 10)):  # ruler, 1 cm ticks
        draw.line([(x, 190), (x, 200 if i % 5 else 207)], fill=(0, 0, 0))
    draw.text((8, 6), "FIKTIVES TESTBILD", fill=(255, 255, 255))
    draw.text((8, 20), KVNR, fill=(255, 255, 255))

    exif = Image.Exif()
    exif[0x010E] = "Wunde Unterschenkel links - " + PATIENT + " - KVNR " + KVNR + " - " + ORIGIN  # ImageDescription
    exif[0x010F] = "medunited"  # Make
    exif[0x0110] = "Testkamera 1"  # Model
    exif[0x0112] = 1  # Orientation
    exif[0x0131] = "epa4all generate_examples.py"  # Software
    exif[0x0132] = "2026:11:28 10:42:00"  # DateTime
    exif[0x8769] = {0x9003: "2026:11:28 10:42:00"}  # Exif IFD: DateTimeOriginal
    exif[0x8825] = {  # GPS IFD: fictitious position (Darmstadt), removed by the create mode
        0x0000: b"\x02\x03\x00\x00",  # GPSVersionID
        0x0001: "N", 0x0002: (49.0, 52.0, 21.0),
        0x0003: "E", 0x0004: (8.0, 39.0, 9.0),
    }
    image.save(path, "JPEG", quality=80, exif=exif.tobytes(), optimize=True)


def xray(path):
    """DX radiograph of a hand (grey scale PNG) with burned-in patient label and iTXt/tEXt metadata."""
    image = Image.new("L", (256, 320), 12)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle([60, 150, 196, 300], radius=30, fill=70)  # palm (soft tissue)
    for i, x in enumerate([66, 98, 128, 158]):  # fingers
        draw.rounded_rectangle([x, 40 + (i % 2) * 15, x + 26, 170], radius=12, fill=70)
        for y in (60 + (i % 2) * 15, 100, 135):
            draw.rounded_rectangle([x + 8, y, x + 18, y + 30], radius=4, fill=200)  # phalanges
        draw.rectangle([x + 8, 175, x + 18, 260], fill=190)  # metacarpals
    draw.rounded_rectangle([196, 190, 236, 220], radius=12, fill=70)  # thumb
    draw.rectangle([200, 198, 230, 210], fill=200)
    draw.text((6, 4), "MUSTERFRAU-TEST^ERIKA", fill=255)
    draw.text((6, 16), KVNR + " 19871123", fill=255)
    draw.text((236, 300), "L", fill=255)

    info = PngImagePlugin.PngInfo()
    info.add_itxt("Title", "Röntgen Hand links, d.p. (fiktiv)", lang="de", tkey="Titel")
    info.add_text("Description", "Patient " + PATIENT + ", KVNR " + KVNR + " - " + ORIGIN)
    info.add_text("Author", "Praxis Dr. med. Hans Topp-Glücklich")  # tEXt is Latin-1
    info.add_text("Creation Time", "2026-11-30T09:15:00+01:00")
    info.add_text("Software", "epa4all generate_examples.py")
    image.save(path, "PNG", pnginfo=info, optimize=True)


def ultrasound(path):
    """US: two LZW compressed grey scale TIFF pages (a multi-frame examination) with TIFF text tags."""
    pages = []
    for frame in range(2):
        image = Image.new("L", (240, 180), 0)
        draw = ImageDraw.Draw(image)
        draw.pieslice([-60, -150, 300, 210], 60, 120, fill=40)  # sector of the transducer
        for r in range(0, 160, 7):  # speckle rings
            draw.arc([120 - r, 30 - r, 120 + r, 30 + r], 62, 118, fill=60 + (r * 3 + frame * 20) % 120)
        draw.ellipse([95 + frame * 6, 90, 150 + frame * 6, 130], fill=8)  # cyst
        draw.text((4, 4), "US " + KVNR, fill=200)
        draw.text((4, 164), "Bild %d/2" % (frame + 1), fill=200)
        pages.append(image)
    tags = {
        270: "Sonographie Schilddruese - " + PATIENT + " - KVNR " + KVNR + " - " + ORIGIN,  # ImageDescription
        271: "medunited",  # Make
        272: "Testsonograph 1",  # Model
        305: "epa4all generate_examples.py",  # Software
        306: "2026:12:01 14:05:00",  # DateTime
    }
    pages[0].save(path, "TIFF", compression="tiff_lzw", save_all=True, append_images=pages[1:], tiffinfo=tags)


def mri_report(path):
    """MR slices as PDF (two pages) with document information (title, author, subject, dates)."""
    pages = []
    for slice_no in range(2):
        image = Image.new("RGB", (200, 200), (0, 0, 0))
        draw = ImageDraw.Draw(image)
        draw.ellipse([30, 20, 170, 190], fill=(90, 90, 90))  # thigh
        draw.ellipse([70 + slice_no * 4, 60, 130 + slice_no * 4, 150], fill=(210, 210, 210))  # bone
        draw.ellipse([88, 85, 112, 125], fill=(40, 40, 40))  # marrow
        draw.text((4, 4), "MR Knie re. " + KVNR, fill=(255, 255, 255))
        draw.text((4, 186), "Schicht %d" % (slice_no + 1), fill=(255, 255, 255))
        pages.append(image)
    fixed = datetime.datetime(2026, 12, 2, 8, 30, 0).timetuple()  # Pillow writes struct_time as PDF date
    pages[0].save(path, "PDF", save_all=True, append_images=pages[1:], resolution=72.0,
                  title="MRT Knie rechts (fiktiv)", author="Praxis Dr. med. Hans Topp-Gluecklich",
                  subject="Patient " + PATIENT + ", KVNR " + KVNR + " - " + ORIGIN,
                  creator="epa4all generate_examples.py", producer="Pillow",
                  creationDate=fixed, modDate=fixed)


def minimal(path):
    """Smallest variant: a PNG without any metadata."""
    image = Image.new("RGB", (32, 32), (230, 230, 230))
    ImageDraw.Draw(image).ellipse([6, 6, 26, 26], fill=(80, 120, 200))
    image.save(path, "PNG", optimize=True)


def main(target):
    os.makedirs(target, exist_ok=True)
    wound_photo(os.path.join(target, "medical-image-wound-photo.jpg"))
    xray(os.path.join(target, "medical-image-xray-hand.png"))
    ultrasound(os.path.join(target, "medical-image-ultrasound.tif"))
    mri_report(os.path.join(target, "medical-image-mri-knee.pdf"))
    minimal(os.path.join(target, "medical-image-minimal.png"))


if __name__ == "__main__":
    main(sys.argv[1])
