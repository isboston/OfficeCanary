# Nextcloud integration tests

Open **Actions → Nextcloud acceptance → Run workflow**. Choose one editor for diagnosis or all three for a matrix run. Each job runs on its own temporary GitHub-hosted Ubuntu VM with a 15-minute limit. The workflow is manual to control costs. It does not read repository secrets or connect to a configured customer instance.

| Profile | Container | Nextcloud app |
| --- | --- | --- |
| onlyoffice | onlyoffice/documentserver | onlyoffice |
| eurooffice | ghcr.io/euro-office/documentserver | eurooffice |
| collabora | collabora/code | richdocuments |

The job creates a private Docker network, binds web ports to loopback, installs Nextcloud 33 with SQLite, creates a local non-admin account and configures one connector. HTTP and private network callbacks are specific to this disposable lab. Keep HTTPS and normal network policies on real installations.

After connector setup, Chromium uses the regular CLI and the Files UI. The probe reads back the stored document through WebDAV independently of the browser. Passing requires the original text, one copy of the new marker and successful cleanup. After the CLI exits successfully, the job lists the test directory independently, checks for leftover canaries and expects HTTP 401 for an incorrect DAV password. This last step tests WebDAV authentication only.

## Recovery and access checks

Each job runs PPTX, XLSX and DOCX independently. A failed format does not skip the other probes. The separate recovery test uses disposable accounts on this runner only.

- Give a second account a read-only DOCX share. Verify an identical download, HTTP 403 on overwrite and unchanged owner bytes.
- Exercise the storage poller with two stale reads before a separate WebDAV PUT. This simulates a delayed write without changing server timing settings.
- Close the browser context after opening a real DOCX. Require a reported failure in edit_close and successful conditional cleanup. Recheck the unrelated shared document byte for byte.
- Inspect the account root for leftovers and check HTTP 401 on a bad password. These checks exercise Nextcloud permissions, not the editor's read-only toolbar.

## Reading a run

1. Check the job log first. Failures before the CLI starts are environment or connector setup failures, not evidence of lost edits.
2. Download the matching acceptance artifact within seven days. The version file records the installed builds. The JSON and HTML appear only if the probe produced them.
3. Compare image digests and connector versions before interpreting timing changes. The default images and app store versions can move between runs.
4. Do not attach raw Nextcloud logs, cookies or document contents to public issues.

The fixture workflow is separate. Its success checks the test harness only.

## 0.2.0 acceptance · 2026-12-22

All 18 browser edits passed across [run 1](https://github.com/isboston/OfficeCanary/actions/runs/51053056023) and [run 2](https://github.com/isboston/OfficeCanary/actions/runs/51053799006). The second run adds the recovery suite. Each job starts a new Nextcloud 33.0.12 instance. The versions files matched between runs.

| Editor and connector | DOCX | XLSX | PPTX | Access and recovery |
| --- | --- | --- | --- | --- |
| ONLYOFFICE Docs 10.0.0.169 / onlyoffice 10.2.1 | 2/2 | 2/2 | 2/2 | [Pass](https://github.com/isboston/OfficeCanary/actions/runs/51053799006/job/157632353272) |
| Euro-Office 9.3.10.37 / eurooffice 11.0.7 | 2/2 | 2/2 | 2/2 | [Pass](https://github.com/isboston/OfficeCanary/actions/runs/51053799006/job/157632352828) |
| Collabora CODE 26.04.7.1 / richdocuments 10.3.5 | 2/2 | 2/2 | 2/2 | [Pass](https://github.com/isboston/OfficeCanary/actions/runs/51053799006/job/157632353223) |

These runs verify content and cleanup only. Separate runners and startup delays make these timings unsuitable for ranking products.

## Initial DOCX evidence · 2026-12-22

GitHub-hosted Ubuntu 24.04, Nextcloud 33.0.12 (SQLite), Node 24.22.3, Playwright 1.66.1. Each pass includes browser input, retrieval of the edited DOCX through WebDAV and conditional deletion. No claims about other versions, shared editing or production throughput.

| Server | Connector | Evidence |
| --- | --- | --- |
| ONLYOFFICE Docs 10.0.0.169 | onlyoffice 10.2.1 | [First pass](https://github.com/isboston/OfficeCanary/actions/runs/51047835784/job/157612070334) · [Fresh installation](https://github.com/isboston/OfficeCanary/actions/runs/51048555449/job/157614528843) |
| Euro-Office 9.3.10.37 | eurooffice 11.0.7 | [First pass](https://github.com/isboston/OfficeCanary/actions/runs/51047835784/job/157612069722) · [Fresh installation](https://github.com/isboston/OfficeCanary/actions/runs/51048555449/job/157614529183) |
| Collabora CODE 26.04.7.1 | richdocuments 10.3.5 | [Two sessions](https://github.com/isboston/OfficeCanary/actions/runs/51050655286/job/157621646925) · [Fresh installation](https://github.com/isboston/OfficeCanary/actions/runs/51051237647/job/157623616507) |

The first two matrix runs were red because the Collabora onboarding overlay intercepted browser input. The individual ONLYOFFICE and Euro-Office jobs above succeeded. The Writer profile now waits for a populated word count and dismisses the welcome iframe before editing. The original Collabora job repeated the probe with a fresh browser on the same stack to cover first and subsequent sessions.

### Observed image digests

| Image | SHA-256 |
| --- | --- |
| nextcloud | `ad7c9d301382ed1c2f4624ee55a087959ed6617f33fc193602fa940ed8494bdd` |
| onlyoffice/documentserver | `ca17889f10b11141cc6441836aebdd2835cf3e1b49681b2fd6e155c94b7850b3` |
| ghcr.io/euro-office/documentserver | `cf72abbbd8a1b2ab0516eb5f5a486c826debe763e1b73cf287d332443d03e486` |
| collabora/code | `4bd55e0ce1d019bd491c661136c69eac51d8e2d0b273ce3d3da33f54f2fc798d` |

## Upgrade Guard 0.3.0 · Nextcloud 33.0.12

| Editor | Baseline → candidate | [First run](https://github.com/isboston/OfficeCanary/actions/runs/51067806689) | [Fresh stacks](https://github.com/isboston/OfficeCanary/actions/runs/51261759951) |
| --- | --- | --- | --- |
| ONLYOFFICE Docs | 9.4.0.129 → 10.0.0.169 | 24/24 | 23/24, baseline DOCX verification timeout |
| Euro-Office | 9.3.9.37 → 9.3.10.37 | 24/24 | 24/24 |
| Collabora CODE | 26.04.6.2 → 26.04.7.1 | 22/24, candidate XLSX verification failures | 24/24 |

Each count combines four attempts per format on each side. Neither run passed the entire matrix. The second run did not reproduce the XLSX failures and its baseline DOCX failure prevents a conclusion about that upgrade. Investigate input readiness and storage timing before attributing failures to a vendor. The second workflow produced an invalid-baseline report, reproduced locally from all six artifacts.

## 0.3.1 diagnostic investigation

[Attempt-level evidence](diagnostics.csv) covers three independent six-stack runs. Each run verified 80 of 84 edits. Counts include six extra attempts for each of the original problem scenarios, so these totals cannot rank products. Blank fields mean unavailable or inapplicable. Main round numbers start at zero and extra attempts at one.

| Workflow | Evidence added | Observed failures |
| --- | --- | --- |
| [Input and DAV](https://github.com/isboston/OfficeCanary/actions/runs/51264542778) | Frame events, byte comparison and 15 s follow-up | Collabora XLSX twice, ONLYOFFICE baseline DOCX and candidate XLSX |
| [Request counts](https://github.com/isboston/OfficeCanary/actions/runs/51264905442) | Nextcloud access log counters | Collabora XLSX, both ONLYOFFICE builds on PPTX and Euro-Office candidate DOCX open |
| [Cell inspection](https://github.com/isboston/OfficeCanary/actions/runs/51266191966) | First-sheet marker search, partial matches and alternating delay | Collabora XLSX twice, ONLYOFFICE baseline PPTX and candidate XLSX |

### What explains the earlier failures?

The three 0.3.0 records contain no input counts, per-download evidence or surviving files. Two timeouts occurred in verification while reading DAV. The other check finished without finding the expected XLSX marker. None establishes a vendor defect.

- Collabora CODE 26.04.7.1 XLSX failed 5 of 30 attempts. All five returned changed files. In the last run, both failures had the entire marker elsewhere on sheet 1, an empty B1 and an intact A1. One followed a two-second pause and one started immediately. Check the active cell after keyboard navigation. A longer wait alone did not eliminate the problem. Earlier runs did not inspect other cells.
- ONLYOFFICE 9.4.0.129 DOCX failed 1 of 30 attempts. All 33 printable keydowns and Ctrl+S reached the frame. All 41 completed downloads across both observation windows matched the initial bytes. There were no callback counts for that run. In the next two runs four separate ONLYOFFICE PPTX/XLSX failures also returned original bytes and each had one matching connector POST. Successful ONLYOFFICE attempts had two in those runs. Capture the editor dirty state and callback status in a controlled reproduction before assigning cause.
- Euro-Office 9.3.10.37 once failed to expose an editor surface within the open timeout. No input or storage conclusion is possible for that attempt.

The last GET in one Collabora failure had only 105 ms remaining after 30 successful reads. A deadline during GET can mask an earlier content mismatch. No failed verification was rescued by the follow-up window. All three workflows correctly signalled issues.
