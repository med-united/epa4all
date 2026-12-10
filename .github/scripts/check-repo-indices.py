#!/usr/bin/env python3
"""Guards for the CI publish to packages.service-health.de (INFRA-2731, INFRA-2736).

The package server is a static tree. Every publisher downloads conf/, db/ and
dists/, runs reprepro locally and uploads the result. If conf/ or db/ on the
server are stale or incomplete (as after the overwrite of 09.12.2026), reprepro
either refuses to work or, worse, rebuilds an index from a database that lacks
packages, and those packages silently disappear for every apt client.

Two subcommands, both stdlib only:

  precheck APT_DIR --dist noble [--dist trixie ...] [--sign-with FPR]
      Before reprepro: conf/distributions defines every distribution that has a
      dists/ directory, each target distribution signs with the expected key, and
      reprepro's database lists exactly the packages of the published indices.

  compare BEFORE_DIR AFTER_DIR --dist noble [--dist trixie ...] --package kim-relay --version 1.0.18
      After reprepro, before the upload: all other distributions are
      byte-identical, and in each target distribution only the published package
      was added or raised to the given version. Everything else is unchanged.

The same script is used by kim-relay, epa4all and popp-sample-code; keep the
copies identical.

Exit code 0 when everything holds, 1 with ::error:: lines otherwise.
"""

import argparse
import gzip
import subprocess
import sys
from pathlib import Path

errors = []


def error(message):
    errors.append(message)
    print(f"::error::{message}")


def parse_stanzas(text):
    """Parse deb822 text into a list of dicts; continuation lines are kept with their field."""
    stanzas, current, key = [], {}, None
    for line in text.splitlines():
        if not line.strip():
            if current:
                stanzas.append(current)
            current, key = {}, None
        elif line[0] in " \t" and key:
            current[key] += "\n" + line
        elif ":" in line:
            key, value = line.split(":", 1)
            current[key.strip()] = value.strip()
    if current:
        stanzas.append(current)
    return stanzas


def read_packages(path):
    """Return {package: stanza} for a Packages file, or for Packages.gz if only that exists."""
    if path.exists():
        text = path.read_text(encoding="utf-8")
    elif path.with_suffix(".gz").exists():
        text = gzip.decompress(path.with_suffix(".gz").read_bytes()).decode("utf-8")
    else:
        return None
    result = {}
    for stanza in parse_stanzas(text):
        result[stanza["Package"]] = stanza
    return result


def packages_files(dist_dir):
    """Relative paths of all index files (component/binary-arch/Packages) of one distribution."""
    found = set()
    for path in dist_dir.glob("*/binary-*/Packages*"):
        if path.name in ("Packages", "Packages.gz"):
            found.add(path.parent.relative_to(dist_dir) / "Packages")
    return sorted(found)


def normalise_fpr(value):
    return value.replace(" ", "").upper()


def precheck(args):
    apt = Path(args.apt_dir)
    conf = apt / "conf" / "distributions"
    if not conf.is_file():
        error(f"{conf} is missing. The downloaded repository state is unusable; do not publish.")
        return
    stanzas = {s.get("Codename"): s for s in parse_stanzas(conf.read_text(encoding="utf-8"))}

    for dist in args.dist:
        target = stanzas.get(dist)
        if target is None:
            error(f"conf/distributions does not define '{dist}' (defined: {', '.join(sorted(stanzas))}). "
                  "The configuration on the server is incomplete or was overwritten; see INFRA-2731.")
        elif args.sign_with and normalise_fpr(target.get("SignWith", "")) != normalise_fpr(args.sign_with):
            error(f"'{dist}' signs with '{target.get('SignWith', '')}', expected '{args.sign_with}'.")

    published = sorted(p.name for p in (apt / "dists").iterdir() if p.is_dir()) if (apt / "dists").is_dir() else []
    for dist in published:
        if dist not in stanzas:
            error(f"dists/{dist} is published but conf/distributions does not define it. "
                  "The configuration on the server is incomplete or was overwritten; see INFRA-2731.")

    # reprepro rebuilds an index from its database. If the database does not list
    # exactly what the published index lists, the next export would change it.
    for dist in published:
        if dist not in stanzas:
            continue
        listing = subprocess.run(["reprepro", "-b", str(apt), "list", dist],
                                 capture_output=True, text=True)
        if listing.returncode != 0:
            error(f"reprepro list {dist} failed: {listing.stderr.strip()}")
            continue
        in_db = set()
        for line in listing.stdout.splitlines():
            where, _, rest = line.partition(": ")
            _, component, arch = where.split("|")
            name, version = rest.split()[:2]
            in_db.add((f"{component}/binary-{arch}", name, version))
        in_index = set()
        for rel in packages_files(apt / "dists" / dist):
            for name, stanza in (read_packages(apt / "dists" / dist / rel) or {}).items():
                in_index.add((str(rel.parent), name, stanza["Version"]))
        for entry in sorted(in_index - in_db):
            error(f"{dist}: {entry[1]} {entry[2]} ({entry[0]}) is published but missing in reprepro's database. "
                  "Publishing now would remove it from the index; see INFRA-2731.")
        for entry in sorted(in_db - in_index):
            error(f"{dist}: {entry[1]} {entry[2]} ({entry[0]}) is in reprepro's database but not published.")
        if in_db == in_index:
            print(f"{dist}: database and published index agree ({len(in_index)} packages).")


def version_greater(new, old):
    return subprocess.run(["dpkg", "--compare-versions", new, "gt", old]).returncode == 0


def compare(args):
    before, after = Path(args.before_dir), Path(args.after_dir)

    dists = sorted({p.name for p in before.iterdir() if p.is_dir()} | {p.name for p in after.iterdir() if p.is_dir()})
    for dist in dists:
        if dist in args.dist:
            continue
        files = sorted({p.relative_to(before) for p in (before / dist).rglob("*") if p.is_file()}
                       | {p.relative_to(after) for p in (after / dist).rglob("*") if p.is_file()})
        changed = [str(f) for f in files
                   if not (before / f).is_file() or not (after / f).is_file()
                   or (before / f).read_bytes() != (after / f).read_bytes()]
        if changed:
            error(f"Publishing to {', '.join(args.dist)} changed another distribution: {', '.join(changed)}.")
        else:
            print(f"{dist}: unchanged.")

    for dist in args.dist:
        target_before, target_after = before / dist, after / dist
        rels = sorted(set(packages_files(target_before)) | set(packages_files(target_after)))
        if not rels:
            error(f"No index of '{dist}' found after reprepro.")
        found_published = False
        for rel in rels:
            old = read_packages(target_before / rel) or {}
            new = read_packages(target_after / rel) or {}
            where = f"{dist}/{rel.parent}"
            for name, stanza in old.items():
                if name == args.package:
                    continue
                if name not in new:
                    error(f"{where}: {name} {stanza['Version']} would disappear from the index.")
                elif new[name] != stanza:
                    error(f"{where}: {name} changed ({stanza['Version']} -> {new[name]['Version']}) although only "
                          f"{args.package} is being published.")
            for name in sorted(set(new) - set(old) - {args.package}):
                error(f"{where}: {name} {new[name]['Version']} appeared although only {args.package} is being published.")
            if args.package in new:
                found_published = True
                version = new[args.package]["Version"]
                if version != args.version:
                    error(f"{where}: {args.package} is {version} after reprepro, expected {args.version}.")
                elif args.package in old and not version_greater(version, old[args.package]["Version"]):
                    error(f"{where}: {args.package} {version} is not newer than the published "
                          f"{old[args.package]['Version']}.")
                else:
                    unchanged = [n for n in old if n != args.package and new.get(n) == old[n]]
                    print(f"{where}: {args.package} {old.get(args.package, {}).get('Version', 'new')} -> {version}; "
                          f"{len(unchanged)} of {len(old) - (args.package in old)} other packages unchanged.")
            elif args.package in old:
                error(f"{where}: {args.package} would disappear from the index.")
        if rels and not found_published:
            error(f"{args.package} {args.version} is not in any index of '{dist}' after reprepro.")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("precheck")
    p.add_argument("apt_dir")
    p.add_argument("--dist", required=True, action="append", help="target distribution; repeat for several")
    p.add_argument("--sign-with")
    c = sub.add_parser("compare")
    c.add_argument("before_dir", help="copy of dists/ taken right after the download")
    c.add_argument("after_dir", help="dists/ after reprepro")
    c.add_argument("--dist", required=True, action="append", help="target distribution; repeat for several")
    c.add_argument("--package", required=True)
    c.add_argument("--version", required=True)
    args = parser.parse_args()
    precheck(args) if args.command == "precheck" else compare(args)
    if errors:
        print(f"{len(errors)} problem(s) found; nothing is uploaded.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
