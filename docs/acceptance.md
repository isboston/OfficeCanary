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
