# Test data

Files copied unchanged from the BudgetGate repositories. Each row names the source path, the
commit and the date it was copied, so every number can be traced back.

Measured snapshots and histories (real runs, not invented):

| File | Source (commit, date) | What it is |
|---|---|---|
| `snapshot_testnet.json` | `soroban-budget-core` `testdata/snapshot_testnet.json` at `69bacafab9df7640bf31f7533ae734ab855bb1c9` (2026-12-17) | Schema 2.0, measured on soroban-testnet from `fixture.json`; `commit_sha` is empty because the fixture calls the native-asset contract. |
| `counter_snapshot_v1.json`, `counter_snapshot_v2.json` | `soroban-budget-core` `testdata/counter/snapshot_v1.json` and `snapshot_v2.json` at `69bacafab9df7640bf31f7533ae734ab855bb1c9` (2026-12-17) | Two schema 2.0 measurements of the counter contract on soroban-testnet: CPU 291,573 → 449,005 and write bytes 80 → 380. |
| `action-test-history-2026-12-16.json` | `budgetgate-action-test` branch `budgetgate-history`, `history.json` at `db46827613cc1938521984babc6ccc4e1131fd2f` (2026-12-16) | Real history written by the Action: 21 schema 2.0 snapshots on testnet, 1 to 6 functions (`bump` first; `deposit`, `relay`, `deposit_alice`, `greet` and `total` appear later). |
| `core-snapshot-testnet-placeholder-2026-10-26.json` | `soroban-budget-core` `testdata/snapshot_testnet.json` at `083c0f2` (2026-10-26) | An old placeholder snapshot: schema 2.0, `generated_at` is `""`, `commit_sha` is `"dynamic"`, `pct_of_network_cap` is `0` (not recorded). The two functions were measured, but the metadata is a placeholder. |

Hand-written example snapshots (from core's own tests, **not measurements**):

| File | Source (commit, date) | What it is |
|---|---|---|
| `examples/core-baseline-1.0-2026-10-26.json`, `examples/core-new-1.0-2026-10-26.json` | `soroban-budget-core` `baseline.json` and `new.json` at `88a4279` (2026-10-26) | Schema 1.0 snapshots with no `read_entries` or `write_entries` fields. Core used them as examples in its tests before schema 2.0. They are kept because they are the schema 1.0 files core wrote and they cover missing entry counts. |

Invented data never goes in this folder. The built-in sample history lives in `src/api.ts`
(`SAMPLE_HISTORY`), and `scripts/generate-history.ts` writes invented histories into the
git-ignored `generated/` folder for trying long or untidy data.

## How to add another file

1. Copy the file unchanged from a real repository. Record the repository, path, branch, commit
   and date (use a commit address so the source cannot change under you).
2. Put a measured snapshot or history in `src/testdata/`. Put a hand-written file from another
   project's tests in `src/testdata/examples/` and say plainly that it is not a measurement.
3. Add a row above with the source, commit, date, schema version and what is unusual about it
   (missing fields, placeholder values, a function that appears later, and so on).
4. Import it in `src/testdata.test.ts` and add checks for loading, the numbers in the table and
   any alerts. Work the expected numbers out by hand and write them as numbers, not as calls
   back into the same function being tested. Check that unknown values stay unknown, never `0`.
5. Run `npm test` and `npm run build`.
