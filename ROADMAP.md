# OfficeCanary roadmap

The first release gate is a reproducible answer to one question. After the last user closes the editor, does Nextcloud return a DOCX, XLSX or PPTX containing their edit?

## 0.1 · Baseline

- [x] Create a synthetic DOCX, use Chromium to edit it and inspect downloaded Word XML.
- [x] Exercise the success, lost edit and file replacement cases on a loopback fixture.
- [x] Emit JSON, offline HTML and Prometheus textfile metrics. Compare matching runs.

## 0.2 · Real integrations (completed 2026-12-22)

- [x] Isolate each editor in its own disposable Nextcloud installation. Record image digests, connector version and probe result.
- [x] Pass a clean install twice per profile with identical image and connector versions. See [acceptance evidence](docs/acceptance.md).
- [x] Assert rejection of a wrong DAV password and independently check for leftover canaries.
- [x] Exercise a read-only share with a second account and confirm unrelated files remain untouched.
- [x] Exercise delayed storage writes and cleanup after an interrupted session. Document administrator recovery steps.
- [x] Publish a tested-version matrix with known limitations. Require a matching live result before claiming a combination works.

- [x] Add independent XLSX and PPTX content checks with their own scenario IDs.

## 0.3 · [Upgrade Guard](docs/upgrade.md)

- [x] Record build identifiers, image digests and browser versions.
- [x] Compare two builds per editor on matching Nextcloud and connector versions.
- [x] Separate first attempts from three repeats and apply configurable timing thresholds.
- [x] Publish a replayable example and interactive English/Russian HTML report.

## 0.3.1 · Failure diagnostics

- [x] Separate a verification deadline from a full GET timeout.
- [x] Count input events, file changes and connector requests without logging document contents.
- [x] Observe late writes separately and rerun intermittent scenarios outside the timing median.

## 0.4 · OfficeArena Live

- [ ] Share one fixture between two real accounts in separate browser contexts.
- [ ] Verify both directions of visibility, late join and reconnect with disjoint edits.
- [ ] Check that both markers occur exactly once after the final close and a fresh download.
- [ ] Publish reproducible results with environment, sample size and failure evidence. Keep network delay, edit visibility and persistence separate.

## Later · Operations

- [ ] Ship scheduler examples, freshness alerts and report retention guidance.
- [ ] Evaluate connectors beyond Nextcloud after the first three profiles are repeatable.

Milestones are acceptance criteria, not dates. Runs on a simulator do not count toward live acceptance.
