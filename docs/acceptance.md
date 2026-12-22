# Nextcloud integration tests

Open **Actions → Nextcloud acceptance → Run workflow**. Choose one editor for diagnosis or all three for a matrix run. Each job runs on its own temporary GitHub-hosted Ubuntu VM with a 15-minute limit. The workflow is manual to control costs. It does not read repository secrets or connect to a configured customer instance.

| Profile | Container | Nextcloud app |
| --- | --- | --- |
| onlyoffice | onlyoffice/documentserver | onlyoffice |
| eurooffice | ghcr.io/euro-office/documentserver | eurooffice |
| collabora | collabora/code | richdocuments |

The job creates a private Docker network, binds web ports to loopback, installs Nextcloud 33 with SQLite, creates a local non-admin account and configures one connector. HTTP and private network callbacks are specific to this disposable lab. Keep HTTPS and normal network policies on real installations.

After connector setup, Chromium uses the regular CLI and the Files UI. The probe reads back the stored document through WebDAV independently of the browser. Passing requires the original text, one copy of the new marker and successful cleanup.

## Reading a run

1. Check the job log first. Failures before the CLI starts are environment or connector setup failures, not evidence of lost edits.
2. Download the matching acceptance artifact within seven days. The version file records the installed builds. The JSON and HTML appear only if the probe produced them.
3. Compare image digests and connector versions before interpreting timing changes. The default images and app store versions can move between runs.
4. Do not attach raw Nextcloud logs, cookies or document contents to public issues.

The fixture workflow is separate. Its success checks the test harness only.
