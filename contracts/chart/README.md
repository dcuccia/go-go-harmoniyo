# Chart contract vectors

The [chart schema](../../packages/charts/schema/chart.schema.json) remains the contract
defined in [ADR-0007](../../docs/decisions/0007-chart-format.md). The compact, synthetic
[`schema-validation.json`](schema-validation.json) vectors preserve cases from S5:
a Short chart with host guide notes, compatibility with the legacy format, a missing
license, and an invalid note pitch.

For each case, start with a fresh copy of `chart`, apply its JSON Patch operations in
order (`replace` or `remove`), and validate the resulting chart against the schema.
Compare acceptance to `valid`; diagnostic wording is not part of the contract.
To run the reference checks, use `npm test -w @gogoharmoniyo/charts`. Root `npm test`
and the product workflow include them. The real handbell catalog under
[`content/charts`](../../content/charts/) is validated separately by the same suite.
