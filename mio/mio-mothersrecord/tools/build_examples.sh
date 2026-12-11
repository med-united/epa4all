#!/bin/sh
# Rebuilds the example documents from the KBV packages (SPEC.md, chapter 7).
#   tools/build_examples.sh <kbv.mio.mutterpass-1.0.0>/package <kbv.mio.mutterpass-1.1.0>/package <work-dir>
# Needs python3 and java 21; HAPI FHIR comes from the test class path of this module.
set -e
cd "$(dirname "$0")/.."
WORK="$3"
mkdir -p "$WORK"
../../mvnw -q -o -f pom.xml dependency:build-classpath -Dmdep.outputFile="$WORK/cp.txt" -Dmdep.includeScope=test
python3 -I tools/prepare_examples.py "$1" "$2" "$WORK/json"
EXAMPLES=src/main/resources/mio/mothersrecord/examples
COMMON="Fiktive Daten. Patientin ist die Testversicherte Erika Musterfrau-Test (KVNR X110485291, geb. 1987-11-23); erzeugt mit tools/prepare_examples.py und tools/JsonToXml.java (siehe SPEC.md, Kapitel 7)."
convert() {
	java -cp "$(cat "$WORK/cp.txt")" tools/JsonToXml.java "$WORK/json/$1.json" "$EXAMPLES/$1.xml" "$2
$COMMON"
}
convert mothersrecord-v110-full "Mutterpass 1.1.0, alle Abschnitte. Grundlage: KBV, Paket kbv.mio.mutterpass 1.0.0, examples/Bundle.json
(Beispiel mit allen Elementen; Vorabstand von 1.1.0, an die veroeffentlichten Profile 1.1.0 angeglichen)."
convert mothersrecord-v110-birth "Mutterpass 1.1.0, Abschluss-Untersuchung/Epikrise einer Zwillingsgeburt.
Grundlage: KBV, Paket kbv.mio.mutterpass 1.1.0, examples/KBV_PR_MIO_MR_Bundle_Example.json."
convert mothersrecord-v100-laboratory "Mutterpass 1.0.0, Anamnese und Laboruntersuchung (Blutgruppe).
Grundlage: KBV, Paket kbv.mio.mutterpass 1.0.0, examples/REAL_EXAMPLE_1_Bundle.json."
convert mothersrecord-v100-chart "Mutterpass 1.0.0, ein Gravidogramm-Eintrag.
Grundlage: KBV, Paket kbv.mio.mutterpass 1.0.0, examples/REAL_EXAMPLE_2_Bundle.json."
