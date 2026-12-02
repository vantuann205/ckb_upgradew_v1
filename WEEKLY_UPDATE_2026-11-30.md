# Weekly Progress Update

- **Author:** Daniel Đỗ
- **Project:** CKB Upgrade Watch
- **Reporting period:** November 30–December 2, 2026 (week in progress)

## Completed

- Reviewed the V2 requirements against the V1 prototype and identified the remaining work.
- Released a more capable inspector with Summary, JSON, and History views; local comparison of two Scripts; and the five most recent lookups in the current session.
- Expanded the local watchlist with user tags, notes, JSON import and export, report copying, individual hash copying, and read-only share links.
- Added indexer health and latency reporting, a read-only health endpoint, 60-second lookup caching, and request rate limits.
- Added English and Vietnamese landing pages, a working facts ticker, dark mode, keyboard navigation for report tabs, and an offline app shell. The footer particle effect now loads when it approaches the viewport.
- Updated the README and product documentation to describe the V2 features and their limits.

## Validation and release

- Passed `npm test`, `npm run build`, and `npx tsc --noEmit`.
- Checked the English and Vietnamese pages at mobile, tablet, and desktop widths without horizontal page scrolling.
- Pushed the V2 release in commit [`0c9fec0`](https://github.com/vantuann205/ckb-upgradew_v1/commit/0c9fec0). Verified that the [live site](https://ckbupgrade.up.railway.app/), [Vietnamese page](https://ckbupgrade.up.railway.app/vi/), and mainnet health endpoint respond successfully.

## Next steps

- Run a full Lighthouse accessibility audit and address any findings.
- Exercise the live Script and address lookup flows against the deployed CKB providers and monitor deployment health.
