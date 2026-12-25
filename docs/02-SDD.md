# Solution Design Document

Status: draft. Describes the planned design until each part is built.

## Architecture
Style: modular monolith. One UiPath process, published as one package, made
of small workflows with one job each.

Excel input -> UiPath robot -> local web form -> Excel report

The web form stands in for an external business system. The robot uses it only
through the screen, as a user would.

Steps: initialise, load invoices, validate, submit, report, close.

| Layer | Workflows | May know about |
| --- | --- | --- |
| Control | `Main` | All other workflows |
| Business | `ValidateInvoice` | Invoice data and rules only |
| Application | `OpenForm`, `SubmitInvoice`, `FindInvoice`, `CloseForm` | The web form only |
| Data and support | `InitSettings`, `LoadInvoices`, `WriteReport`, `TakeScreenshot` | Files only |

Only `Main` calls other workflows. A change to the form therefore affects the
application layer only.

## Decisions
| Decision | Reason | Rejected |
| --- | --- | --- |
| Modular monolith | One process, one developer, 20 records | Microservices: more deployment and failure points, no benefit here |
| Simple sequences | REFramework template not available in Studio for Mac | REFramework: planned for a later version on Windows |
| Excel input and report | Matches how the manual process works | Database: planned for a later version |
| Screen automation | The target system is treated as having no API | API: the better choice when one exists |
| One invoice at a time | Easy to trace, retry and audit | Parallel runs: not needed for this volume |
| Enter VAT and total as printed on the invoice | Differences stay visible and BR05 can catch them | Automatic calculation: would hide supplier errors |

Planned evolution: a dispatcher that fills an Orchestrator queue and a
performer on REFramework. These become two processes, still not microservices.

## Workflows

| Workflow | Job |
| --- | --- |
| `Main` | Runs the steps, loops over invoices, catches exceptions |
| `InitSettings` | Reads `Config.xlsx` |
| `LoadInvoices` | Reads the input file and checks its columns |
| `ValidateInvoice` | Applies the business rules, returns the reason |
| `OpenForm` | Opens the browser and checks the form is ready |
| `SubmitInvoice` | Fills the form, returns the confirmation number |
| `FindInvoice` | Checks whether an invoice is already registered |
| `TakeScreenshot` | Saves the screen on a system error |
| `WriteReport` | Writes results and summary |
| `CloseForm` | Closes the browser |

## Settings
All in `Config.xlsx`. Paths are relative to the project.

| Setting | Meaning |
| --- | --- |
| `InputFile`, `OutputFolder` | Where files are read and written |
| `FormUrl` | Address of the local web form |
| `AllowedCurrencies`, `AmountTolerance` | Values used by BR06 and BR05 |
| `ApprovalLimitMZN`, `ApprovalLimitUSD`, `ApprovalLimitZAR` | Limit per currency, used by BR07 |
| `MaxRetries` | Retries after a system error (2) |
| `MaxConsecutiveFailures` | Failures in a row before stopping (3) |
| `TimeoutSeconds` | Longest wait for a screen element |

## Quality targets
- Every input row appears exactly once in the report.
- No invoice is entered twice, even after a retry or a second run.
- Any failure can be explained from the log and screenshot.
- The same input gives the same validation result.

## Exceptions
| | Business | System |
| --- | --- | --- |
| Cause | Data breaks a rule | Application or environment failed |
| Retry | No | Up to 2 times, after reopening the form |
| Status | `Rejected` | `Failed`, with screenshot |
| Next | Next invoice | Next invoice, stop after 3 in a row |

`FindInvoice` runs before the first attempt and before every retry. Found
before the first attempt: `Rejected`, "Already registered". Found before a
retry: `Success`, because the earlier attempt worked.

When the run stops early, the remaining invoices are reported as
`Not processed`, and the report is still written.

A missing input or config file stops the run.

## Logging
- Info: start, end, result of each invoice, totals
- Warn: rejections and retries
- Error: system failures

Each message holds the run ID and invoice number.

## Roadmap
Not part of v1.0:
- v1.1: read PDF invoices with a local AI model. The business rules still
  decide, and a person confirms each AI-read invoice.
- Later: Orchestrator queues, REFramework, SQL logging, Power BI.
