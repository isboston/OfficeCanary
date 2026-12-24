# OfficeCanary

**Can someone edit a document in Nextcloud and get the change back from storage?**

A one-shot DOCX, XLSX or PPTX save probe for administrators. A browser types a unique marker, closes the editor, then an independent WebDAV client downloads the file and inspects the corresponding OOXML parts. A green connection check alone cannot pass this test.

[Инструкция на русском](docs/admin.ru.md) · [Architecture](docs/architecture.md) · [Roadmap](ROADMAP.md) · [Live acceptance](docs/acceptance.md)

## Upgrade Guard · 0.3.1

### CVE comparison prototype

For an automatic NVD keyword search, run `npm run cve:search -- reports/cve` (Node 22 or newer) and open `reports/cve/index.html`. The adjacent `cve.json` contains the results. Searches use `ONLYOFFICE`, `Collabora Online`, and `Euro-Office`, include all versions and follow NVD pagination. A match is only a candidate, not proof that the product or a particular installation is affected. Aliases, forks, versions and CVEs without those words may be missed. Check vendor advisories and CVE details before acting; do not compare raw counts as security scores. This is an inventory aid, not a penetration test. Uses the NVD API but is not endorsed or certified by NVD.

To assess a specific version, supply an optional targets JSON: `npm run cve:search -- reports/cve targets.json`. For example, the shape is `{"onlyoffice":{"version":"1.2.3","cpePrefix":"cpe:2.3:a:vendor:product"}}`; the product and version here are placeholders. Select the exact vendor/product CPE from NVD for the installed component. Each of the three IDs can be configured independently. Only purely numeric dotted versions and simple OR CPE entries with exact versions or numeric bounds are evaluated. Complex configurations, nonnumeric releases, missing CPEs and non-matches remain `unknown`; a match is a potential issue requiring review, not proof of exploitation or that vendor backports are absent. Keyword search may miss CVEs even when CPEs match. NVD references hosted on the vendor's domain or its GitHub organization are linked for manual review; the tool does not read or verify the contents of vendor bulletins, and a missing link is not evidence that none exists. Euro-Office's upstream ONLYOFFICE relationship requires separate review. `examples/cve/targets.json` is intentionally empty: populate it with only public versions before publishing; it is committed and visible to everyone.

For GitHub Pages, set repository Settings → Pages → Build and deployment → Source to GitHub Actions. The `CVE research page` workflow can be run manually and refreshes daily. It deploys only after all three searches succeed; if NVD fails, the previous published page remains and its timestamp shows its age. Optionally add an `NVD_API_KEY` Actions secret; no key is needed for basic usage. Publishing exposes the generated report to everyone. This workflow owns the Pages site and can replace an existing Pages deployment.

An offline, manually curated report compares findings for ONLYOFFICE, Collabora and Euro-Office at operator-supplied versions. Run `npm run cve -- examples/cve/demo.json reports/cve/index.html` and open the HTML file. The example contains fictional CVEs, not security research.

To use your own data, copy the example JSON, set `demo` to `false`, and enter the exact deployed product versions and reviewed findings. Each finding requires a CVE ID, `affected`, `not_affected` or `unknown` status, a rationale and at least one HTTPS source. Consult vendor advisories and CVE records; document how their affected products and versions correspond to the deployment. The tool does not fetch vulnerability feeds, verify sources or determine applicability. Empty findings mean no data, not a clean result. Differences in disclosure and product naming make counts unsuitable as a security ranking. Do not enter confidential information in reports intended for sharing.

**Will users still be able to save after the update?** Compare two builds per editor across DOCX, XLSX and PPTX. Open the offline report in English or Russian, filter to issues and expand any row for individual measurements.

New in 0.3.1 · [Inspect keyboard events, WebDAV reads and late writes](docs/upgrade.md#reading-diagnostics-in-031) for each fresh attempt. The example below preserves the original 0.3.0 failures.

![Upgrade Guard showing a failed XLSX verification on a real test stack](docs/upgrade.png)

### Replay the example in under a minute

With Node 24 and npm, run these commands from the repository root.

```sh
npm ci
npm run guard -- examples/guard
```

Open the generated report at `reports/upgrade/index.html`. **Exit 1 is expected for this example.** In [this run](https://github.com/isboston/OfficeCanary/actions/runs/51067806689), 70 of 72 saves were verified. Two Collabora CODE XLSX checks could not confirm the marker within 40 seconds. Both XLSX failures disappeared on fresh stacks, where one baseline DOCX check timed out instead. See [both runs](docs/acceptance.md#upgrade-guard-030--nextcloud-33012) before interpreting the example.

### Running your own comparison

Fork the repository, select your builds in [images.json](integration/images.json) and run **Actions → Upgrade Guard → Run workflow**. Six disposable stacks use Actions minutes. Download **upgrade-report** even if the comparison is red. See [the operator guide](docs/upgrade.md) for thresholds, limitations and troubleshooting.

## Previous acceptance

In 0.2.0 all nine editor and format combinations passed on two fresh installations each. See [live test results](docs/acceptance.md) for the exact combinations of Nextcloud and office connectors tested in GitHub Actions. No production compatibility or performance claims. ONLYOFFICE and Euro-Office use the same SDK interaction profile. The configured editor and release are labels supplied by the operator, not detected versions.

## Try without credentials

Node 24 and npm, from the repository root:

```sh
npm ci
npx playwright install --with-deps chromium
npm run demo
npm run demo -- lost
```

On Windows use `npx playwright install chromium` or select installed Edge with `$env:OC_CHANNEL="msedge"` in PowerShell. The second run intentionally exits 1. Both use an ephemeral loopback server, fake credentials and an editable HTML fixture, never your Nextcloud. Open the printed HTML paths.

## Select a live scenario

Set `OC_FORMAT` in `.env` or the shell. Each invocation runs one scenario. The loopback demo remains DOCX-only.

| OC_FORMAT | Edit and independent assertion |
| --- | --- |
| docx (default) | Append text. Verify the original and exactly one marker in the document body. |
| xlsx | Type into B1. Verify A1 is unchanged and B1 contains the marker on the first sheet. |
| pptx | Edit the first shape. Verify one marker and the original label on slide 1. |

```sh
for f in docx xlsx pptx; do OC_FORMAT=$f npm run check || exit 1; done
```

Compare only like scenarios. Timings and status are labelled by format. The DOCX textfile retains its original name, while spreadsheets and presentations use `officecanary-xlsx.prom` and `officecanary-pptx.prom`. Collect all three files and filter notifications by format. Version 0.2 adds a format label to metrics, so update dashboards that expect one series per editor.

## Check your staging deployment

1. Create a dedicated local non-admin test account, empty Files root, no real data or shared folders. Use the Nextcloud user ID. This prototype supports password login only. Do not disable MFA on existing accounts.
2. Copy `.env.example` to `.env`, restrict file permissions and fill in the URL, account and editor. Use the Nextcloud **base** URL including any subpath. Configure the chosen connector as the default handler for the selected file type. The browser and DAV client must trust the site's HTTPS certificate.
3. Run `npm run validate` for offline configuration checks, then `npm run check`. The check creates a file, edits it and attempts conditional deletion. Nextcloud may retain trash and versions. No server configuration is changed.
4. Check the step timings, status and downloaded-content verdict in the report. A failed check indicates a failed user journey, not necessarily an editor defect.

### Docker Compose

Use Compose 2.30+ with raw env-file support. Prepare a writable reports folder. On Linux the following sets the container user to the owner of the folder. Use an unprivileged account.

```sh
mkdir -p reports
export OC_UID=$(id -u) OC_GID=$(id -g)
docker compose build
docker compose run --rm canary demo
docker compose run --rm canary validate
docker compose run --rm canary check
```

Use plain unquoted values without inline comments in `.env`. Docker passes raw values, Node parses dotenv syntax, so avoid passwords with # or surrounding whitespace in that file. Use process environment variables for local secret injection. Do not commit secrets or publish container inspection output. Container localhost is not your Nextcloud host.

### Upgrade comparison

Set stable `OC_TARGET` and distinct `OC_RELEASE` labels. Run the same scenario before and after a change, then compare the saved JSON files:

```sh
npm run compare -- BEFORE.json AFTER.json
```

The comparison rejects different targets, scenarios, profiles and live vs demo. A failed baseline cannot establish a regression. Timings include browser startup, a flush delay and storage polling. A single timing difference is descriptive only. The tool never installs, updates or rolls back software.

### Monitoring

Exit codes: **0** successful check, **1** failed check or unusable baseline, **2** configuration, arguments or filesystem error. Run one job per target at a time via cron, systemd or CI. Collect the exit code as well as the last-run timestamp to detect stopped jobs.

`reports/<target>/<editor>/live/` contains dated JSON and self-contained HTML reports plus an atomically replaced `officecanary.prom` for the node_exporter textfile collector. Point the collector at that exact directory. Demo runs write to a separate directory and never emit live metrics. Keep reports private and rotate old files.

| Failure | First check |
| --- | --- |
| browser | Installed Playwright browser or Edge channel |
| login | Local login form, account and redirect |
| upload | DAV credentials, quota, file ID and ETag support |
| open | Files list, default file handler, frames and UI selectors |
| edit_close | Editor focus, edit permissions, keyboard handling |
| verify | Delayed final save, callback or WOPI storage path, downloaded file |
| cleanup | Inspect the named file manually. A changed ID or ETag blocks removal |

A network failure during PUT may leave a file even without a confirmed upload. Use a dedicated account and inspect its root periodically. No screenshots, cookies, raw exception messages or document contents are included in reports. Labels are public within reports.

## Recovery after an interrupted run

Pause scheduling and wait for all active checks to exit. A closed browser still allows the process to attempt conditional cleanup. A killed process or an interrupted upload can leave a file behind. Review the reported filename in the dedicated account and confirm its owner, time and contents before removing it manually. Never delete by wildcard. Rerun the same format once and inspect the cleanup result and Files root before resuming scheduling.

## Contributing

Run `npm test` with the browser installed. When reporting compatibility, include Nextcloud, connector and editor versions, browser, failing stage and sanitized observations. Do not attach real documents, credentials or private logs.

## License

[MIT](LICENSE) · Vladimir Ischenko
