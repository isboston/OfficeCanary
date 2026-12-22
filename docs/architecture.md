# Architecture

The scheduler owns cadence. One process runs one scenario, saves evidence and returns an exit status.

| Boundary | Current responsibility | Extension |
| --- | --- | --- |
| src/config.js | Read and validate a single operator profile | Named profiles per independent deployment |
| src/nextcloud.js | Browser login and file selection, DAV lifecycle | Storage adapters with separate actor sessions |
| src/editors.js | Locate the editor, focus and type | Split input, observation and close before adding a second actor |
| src/docx.js, src/formats.js | Synthetic DOCX, XLSX and PPTX probes with independent XML readers | Additional scenarios with explicit content assertions |
| src/run.js | Schedule steps, time operations, enforce cleanup | Versioned scenarios that reuse adapters |
| src/report.js | Schema 1, HTML, metrics and upgrade comparison | Aggregate repeated runs, publish sanitized cross-product results |

## Boundaries that matter

The DOCX reader reads the body, the XLSX reader resolves shared and inline strings in A1 and B1, and the PPTX reader joins DrawingML runs per paragraph on slide 1. The bundled template was generated with PptxGenJS 4.0.1 using two text boxes (Edit here and OfficeCanary). The probe checks narrowly defined edits, not full document fidelity.

The filename uses a per-run UUID. PUT requires a new resource. Cleanup checks the original Nextcloud file ID and sends the current ETag with DELETE. There is no bulk cleanup. The test account must be isolated. Generated filenames contain the nonce, but the DOCX content check reads only word/document.xml. The check verifies original text and one marker, not full document fidelity or a successful second browser open.

The runner records no raw server text. Keep the configuration object out of reports. Demo and live reports must never be mixed. Durations use a monotonic clock. Version labels are assertions by the operator.

## Integration milestones

See the [roadmap](../ROADMAP.md) and [live acceptance guide](acceptance.md). The manual workflow uses the same CLI as an operator. Each matrix entry gets an isolated stack. The fixture suite stays independent of vendor images.

Never use a production probe as a load generator.
