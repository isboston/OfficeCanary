# Reproducing one package finding

Run `node examples/cve/repro/check.js` from the repository root. This offline example checks CVE-2026-150246 against the saved Canonical OSV record and package metadata captured from the ONLYOFFICE image digest in evidence.json. It asserts that the `login` package was in an affected Ubuntu source-package version and prints the fixed version. The saved record is a historical snapshot and may be outdated; consult the linked source for current data.

The scanner and inventory excerpts are inputs, not independent proof of their own authenticity. To reproduce their collection, use the image digest shown in evidence.json with the scanner versions and Linux amd64 platform in `.github/workflows/images.yml`, then compare the resulting package metadata. This validates a package-level match, not exploitability of the office service.
