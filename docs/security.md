# Security dashboard

OfficeCanary has two independent functions. The save probe checks whether edits made through Nextcloud reach storage. The security dashboard studies package vulnerability evidence in release images for ONLYOFFICE Docs, Collabora CODE and Euro-Office DocumentServer. The image scanner does not exercise a deployed service or establish exploitability.

## Review the evidence

Open the [dashboard](https://isboston.github.io/OfficeCanary/), select a product and expand a CVE. The row identifies the reported packages and sources. An affected-package status requires a supported distribution record and version match. An unverified status includes missing or ambiguous mappings. The comparison counts unique CVEs with complete distribution evidence across all reported package observations. Coverage measures reported findings only. The detailed view also counts repeated observations. Ubuntu 24.04 and Debian 13 use Syft source metadata. Debian image SBOM package URLs are mapped through the trixie amd64 main index, preserving the installed revision. The snapshot stores the derived binary-to-source map. Incomplete reviews use published CVE List V5 CNA records for numeric upstream ranges, with explicit aliases and restricted support for custom ranges. Upstream matches stay unverified and cannot close history. Missing data, unsupported ranges and version mismatches remain unresolved. Embedded SBOM entries can describe build dependencies and their presence does not prove that a component is reachable at runtime.

The oldest fix notice measures elapsed time between a distribution notice and the scan. It does not measure a vendor's response time. The history records observed episodes starting 2026-12-24. A finding is closed only when the current finding has complete matching evidence and the previously affected package versions meet the fix threshold. A missing finding stays open pending evidence. Reintroduced findings start a new episode.

The independent vendor lookup records CVE mentions in release notes and published GitHub repository security advisories. For GitHub advisories it preserves declared package ecosystems, version ranges, first patched versions and timestamps. These are evidence for human review, not an automatic product applicability decision. A missing mention is not a security verdict. The lookup does not cover all vendor publications or all downstream forks.

## Reproduce the reconciliation

The [offline example](../examples/cve/repro/README.md) verifies one historical package match without network access. Its saved input is a snapshot, not proof of exploitability or current status.

For a complete run, download `reconciliation-sources` from the desired [CVE research page workflow](https://github.com/isboston/OfficeCanary/actions/workflows/cve-pages.yml) into `source-capture`. It contains source responses with SHA-256 hashes, missing-source entries, the code and history revisions, the input history and the scan run ID. Download the three `image-*` artifacts from that specific [Scan release images workflow](https://github.com/isboston/OfficeCanary/actions/workflows/images.yml), and extract them under `input/image-onlyoffice`, `input/image-collabora` and `input/image-eurooffice`. Check out the recorded code revision and copy `source-capture/history-before.json` to `history-store/history.json`. Use the recorded Node version and Linux with `dpkg`, then execute:

```sh
OC_SOURCE_REPLAY=source-capture node src/cve-pages.js
```

Replay rejects a missing source or a hash mismatch and avoids fetching replacement sources. Use a copy of the corresponding history revision to compare the historical result. The workflow output also includes the scanner JSON, Syft inventory, embedded SBOM inputs, image inspection, image and scanner digests, runner information and scan timestamps. Artifacts are retained for 90 days, subject to repository settings. After expiry, retained history and the offline example remain available, but full reconstruction requires separately archived artifacts.

The reconciliation snapshot enables replay of source inputs. It does not include the scanners' vulnerability databases, so rerunning Trivy or Grype later can produce different results even on the same image. The saved scanner outputs are the evidence of what was actually observed. Scanner image tags are recorded with their resolved digests, while the target image digest identifies the scanned release. Independently verify the image and sources if the threat model requires supply-chain attestation.

Run the CVE tests with `node --test test/cve*.test.js`. For the wider save-probe suite, install project dependencies and the browser as described in the main README.

## Fix delivery

Daily reviews track each affected CVE, OS, source package and known fix threshold in the scan history. Tracking starts with the first eligible scan under this feature. The clock uses the earliest matching public Ubuntu Noble source publication or first Debian snapshot of the fixed source descriptor. GitHub commit messages from selected vendor repositories are leads only. Search covers up to 100 recent indexed CVE commits per vendor on default branches and may miss earlier changes, private branches and unlabelled fixes.

A changed image digest must contain the same source package at or above the target in every observed revision. Delivery is bounded by the last affected scan and the first qualifying image observation. Missing packages and scanner silence alone never close a delivery. This tracks package updates independently from the stricter CVE episode history. Dates do not establish registry upload time, runtime exposure or when a particular customer installed an update. Bundled libraries without a distribution threshold are outside these counts.

## Release changes

[Compare public images](https://isboston.github.io/OfficeCanary/#changes) for Linux amd64. The scheduled matrix selects the latest numbered release and the highest lower stable version of the same numeric depth among the first 100 results. GitHub releases must have been published by the current release date. Collabora uses Docker Hub tags. This is a version baseline, not a reconstruction of deployment order.

Each job scans both tags with the same local Trivy and Grype databases. Database refresh is disabled on the second scan. Jobs for different vendors have independent caches. The artifact contains the current files and a previous/ directory. Use the full artifact when replaying. Only the current image contributes to daily history.

- New IDs appear in the current merged Trivy, Grype and embedded inventory findings only. Inventory coverage changes can alter this set.
- Fixed requires complete mapping of the prior finding and a verified update of every affected source package in the same distribution. Missing packages, ambiguous versions and unresolved current findings cannot establish a fix.
- Open counts distinct CVEs with at least one distribution-confirmed affected package. New and open can overlap. Check individual package evidence before scheduling updates.
- Support windows cover detected Ubuntu 24.04 and OpenSSL 3.0 and 3.5. Review the linked upstream schedules when extending the rules. Distribution backports can continue after upstream support ends.
- The image user and health check are defaults. Check deployment overrides and entrypoint privilege changes separately. Neither check establishes exploitability.

Publication requires three complete comparisons, Docker metadata and a byte-identical offline replay. Check the scan timestamp and Actions status if a refresh fails.
