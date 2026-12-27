# Test Plan

Status: complete. 10 of 10 tests passed.

## Goal
Show that every invoice gets the right result, that no invoice is entered
twice, and that the robot reports clearly what went wrong.

## Setup
- The demo form runs at `http://127.0.0.1:8080/`.
- The register is empty before TC01, TC07, TC08 and TC10. TC02 needs the
  register left by TC01.
- The robot is started with **Run** from `Main`, with the settings in
  `Config.xlsx`.
- Failures are simulated by adding a mode to the form address, for example
  `?mode=flaky`. See the README in `demo-form`.

## Test data
| File | Content |
| --- | --- |
| `invoices.xlsx` | 20 invoices: 13 valid, 7 that each break one rule |
| `expected-results.csv` | Expected result of each row above |
| `invoices-edge-cases.xlsx` | 11 invoices at the limits of the rules: 2 valid, 9 not |
| `expected-edge-cases.csv` | Expected result of each row above |
| `invoices-empty.xlsx` | Column names, no invoices |
| `invoices-missing-column.xlsx` | No `TotalAmount` column |

All data is fictional.

## Normal use
| ID | Test | Expected | Result |
| --- | --- | --- | --- |
| TC01 | Run `invoices.xlsx` | 13 `Success`, 7 `Rejected`, every row as in `expected-results.csv` | Passed, 2026-12-27 |
| TC02 | Run the same file again, without emptying the register | 13 rows "Already registered", 7 rejected by the rules, no invoice added to the register | Passed, 2026-12-27 |
| TC03 | Run `invoices-edge-cases.xlsx` | 2 `Success`, 9 `Rejected`, every row as in `expected-edge-cases.csv`. The invoice number `=1+1` is shown as text | Passed, 2026-12-27 |

## Input problems
| ID | Test | Expected | Result |
| --- | --- | --- | --- |
| TC04 | Run `invoices-empty.xlsx` | Warning in the log, report with column names only, run ends normally | Passed, 2026-12-27 |
| TC05 | Run `invoices-missing-column.xlsx` | The run stops before opening the form and names the missing column | Passed, 2026-12-27 |
| TC06 | Use the name of a file that does not exist | The run stops before opening the form with a clear error | Passed, 2026-12-27: "The workbook does not exist" |

## Form problems
| ID | Test | Expected | Result |
| --- | --- | --- | --- |
| TC07 | `?mode=flaky`: the form fails once, then works (1 invoice) | `Success` on attempt 2 | Passed, 2026-12-26 |
| TC08 | `?mode=lost-response`: the invoice is saved, but no confirmation appears (1 invoice) | `Success` on attempt 2, one invoice in the register, not two | Passed, 2026-12-26 |
| TC09 | `?mode=unavailable`: the form stays down | 3 `Failed` with 3 attempts each, 17 `Not processed`, report still written | Passed, 2026-12-27 |
| TC10 | `?mode=slow`: each page and answer takes 5 seconds longer (1 invoice) | `Success` on attempt 1 | Passed, 2026-12-27 |

TC07 and TC08 ran before the Excel report was added. The workflow that handles
retries has not changed since.

## Found and fixed during testing
| Problem | Fix |
| --- | --- |
| The robot typed into the old page while a new one was loading, so the invoice number was lost | `OpenForm` waits until the page has loaded completely |

## Rules covered
| Rule | Covered by |
| --- | --- |
| BR01 to BR07, one at a time | TC01 |
| Several rules broken by one invoice | TC03 |
| Limits: total equal to the approval limit, difference of exactly 0.01 | TC03 |
| BR03 with different upper and lower case | TC03 |
| BR04 with a future date and with a date that is not valid | TC03 |

## Not tested
- Large files: the robot is designed for small batches.
- Windows and unattended runs: planned with Orchestrator.
- Other browsers: only Chrome is supported.
