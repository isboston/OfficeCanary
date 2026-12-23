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
