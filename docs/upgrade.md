# Upgrade Guard for Nextcloud administrators

Use this before rolling out a new editor image. The workflow compares **fresh installations**. It does not migrate an existing database, exercise production data or test concurrent users.

1. In a fork, edit the baseline and candidate image references in [images.json](../integration/images.json). Use trusted image tags with immutable digests. Keep the same editor family on both sides.
2. Start **Actions → Upgrade Guard → Run workflow** on your branch. Each side gets a separate Ubuntu runner with a temporary Nextcloud, connector and office container. No production credentials are needed.
3. Download **upgrade-report**, extract it and open `index.html`. Use **Issues only** and click a format. Inspect **Builds and environment** before comparing with your installation. Use `summary.json` for automation.
4. For a missing report, inspect the probe logs and the six guard artifacts. An incomplete batch or mismatched environment blocks comparison. The connector is installed at run time, so its version may change across runs.

## Decisions

| Row | Suggested action |
| --- | --- |
| Passed | Proceed to staging with representative documents. Only a synthetic edit was tested. |
| Invalid baseline | Fix or repeat the baseline before assessing the candidate. |
| Check failed | Hold rollout for this workflow. Inspect the failing stage in the raw JSON. For verify, examine editor input, save callback and storage latency. Repeat on a fresh stack. |
| Review timing | Repeat on comparable hardware. Hosted runners vary. Check open, edit/close and verification separately. |

Each format runs four times per build with a new document and browser. All four must succeed. First attempts are shown separately and may share already active services. The displayed median uses the three subsequent sums of open, edit/close and verification time, including scripted waits. Login, upload and cleanup are excluded from timing but must pass.

At least two of three candidate repeats must exceed the baseline median by **both** 20% and 1000 ms for a timing warning. Set OC_SLOW_PERCENT and OC_SLOW_MS in the comparison step to adjust these limits. Three samples are a screening signal. Avoid ranking different products by these numbers.

## Rebuild locally

Extract the guard artifacts into one directory, keeping the *-baseline.json and *-candidate.json files together. Each file contains meta and 12 live samples. See [example batches](../examples/guard). Single check results are incompatible.

    npm ci
    npm run guard -- measurements comparison

One or more complete pairs are supported. Set OC_REQUIRE_ALL=1 to require all three. Exit 0 means every row passed. Exit 1 means at least one issue in a generated report. Treat input errors or a missing fresh report as inconclusive. Use a new output directory for each run.

## Reading diagnostics in 0.3.1

Expand a format and select **Diagnostics** under an attempt. Earlier JSON batches still work and have no event counters. The paired workflow also writes *-repeats.json for six extra XLSX attempts on Collabora candidate and six DOCX attempts on ONLYOFFICE baseline. Extract those files alongside the main batches to include the extra checks. Failures affect the row verdict but extra timings never enter the median. A missing repeat file excludes that extra series, so check the count (12 expected on these stacks) and all probe job statuses.

| Observation | Interpretation and next check |
| --- | --- |
| Fewer printable keydowns than expected or no Ctrl+S | Inspect focus, overlays and readiness. Events are counted in the selected frame. Nested frames and intercepted events can change counts. Full counts do not confirm that the editor applied the edit. |
| deadline_during_get | A GET with a shortened budget timed out. Check lastBudgetMs before diagnosing a network issue. |
| get_timeout or get_error | A full 15-second GET timed out or a request failed. Check HTTP status in the raw sample and Nextcloud availability. |
| marker_absent | The last readable file lacked the marker. Compare successful downloads with changed bytes. A rewritten archive can still lack the edit. |
| verified in followUp | The marker was observed only after the deadline. Correlate editor flush and storage timestamps. The original attempt remains failed. |
| unreadable or content_mismatch | Check file format, preserved text, duplicate markers and the XLSX B1 location. |

The 40-second CI verification budget starts after edit and close. In paired CI runs only, a timeout or absent marker triggers up to 15 seconds of further polling before cleanup. No edit is retried on that file. Independent repeats use fresh documents.

In the disposable stack, request counts come from the Nextcloud access log during the attempt, including follow-up and cleanup. The parser counts matching canary DAV GETs and connector POSTs (track or WOPI contents). These include session notifications and may include delayed requests from a preceding attempt. Missing matches can mean a different route or log format. HTTP success cannot prove persistence. Only counts are retained. Browser key values, URLs, cookies, document contents and raw access logs are excluded.

In builds starting with 5562564, focused attempts 2, 4 and 6 wait two seconds after finding the editor surface, before focusing it. Attempts 1, 3 and 5 start immediately. This small alternating series is exploratory. The 72 primary checks have no added pause. The input delay is outside measured steps. Compare the two groups within a stack before drawing conclusions.

For XLSX the report records B1 length and whether a full marker appeared elsewhere on the first sheet. Prefix and suffix lengths count exact matches of at least four characters in B1 (or in the checked DOCX/PPTX text). Short matches may be coincidental. These observations refer to the last parsed download in each window. No partial match passes verification.
