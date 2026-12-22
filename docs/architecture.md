# Architecture

The scheduler owns cadence. One process runs one scenario, saves evidence and returns an exit status.

| Boundary | Current responsibility | Extension |
| --- | --- | --- |
| src/config.js | Read and validate a single operator profile | Named profiles per independent deployment |
| src/nextcloud.js | Browser login and file selection, DAV lifecycle | Storage adapters with separate actor sessions |
| src/editors.js | Locate the editor, focus and type | Split input, observation and close before adding a second actor |
| src/docx.js | Generate synthetic DOCX, parse Word text across runs | XLSX and PPTX fixtures with independent verifiers |
| src/run.js | Schedule steps, time operations, enforce cleanup | Versioned scenarios that reuse adapters |
| src/report.js | Schema 1, HTML, metrics and upgrade comparison | Aggregate repeated runs, publish sanitized cross-product results |

## Boundaries that matter

The filename uses a per-run UUID. PUT requires a new resource. Cleanup checks the original Nextcloud file ID and sends the current ETag with DELETE. There is no bulk cleanup. The test account must be isolated. Generated filenames contain the nonce, but the content check reads only word/document.xml. The check verifies original text and one marker, not full document fidelity or a successful second browser open.

The runner records no raw server text. Keep the configuration object out of reports. Demo and live reports must never be mixed. Durations use a monotonic clock. Version labels are assertions by the operator.

## Next milestones

1. **Live acceptance** on staging for each connector. Record exact versions. Verify a normal run, rejected credentials, read-only access, delayed final storage and cleanup. Inspect the saved XML separately during development. Pin validated selectors and add fixtures per connector.
2. **Upgrade checks**. The initial comparison is pass/fail plus step deltas. Collect build metadata and repeated cold/warm samples before introducing performance thresholds.
3. **OfficeArena Live**. Start two independent contexts with two distinct accounts sharing one test file. Schedule deterministic edits in disjoint regions, record when the other user sees each marker and check every marker after both leave. Separate conflicting edits from loss of acknowledged disjoint changes. Compare like-for-like browser versions, resources, network conditions and scenarios. Publish only sanitized results from controlled runs.

No autonomous agents or remote AI services are required. Never use the live probe as a load generator.
