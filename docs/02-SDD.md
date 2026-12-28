# Solution Design Document

Status: version 1.0. Describes the robot as built.

## Architecture
Style: modular monolith. One UiPath process, published as one package, made
of small workflows with one job each.

Excel input -> UiPath robot -> local web form -> Excel report

The web form stands in for an external business system. The robot uses it only
through the screen, as a user would.

The results dashboard is a separate web page. It reads the Excel report and
never talks to the robot or the form.

Steps: load settings, load invoices, validate, submit, report.

| Layer | Workflows | May know about |
| --- | --- | --- |
| Control | `Main`, `ProcessInvoice` | The workflows they call |
| Business | `ValidateInvoice` | Invoice data and rules only |
| Application | `OpenForm`, `FindInvoice`, `SubmitInvoice` | The web form only |
| Data and support | `InitSettings`, `LoadInvoices`, `CreateResults`, `WriteReport` | Files and the results table only |

Only `Main` and `ProcessInvoice` call other workflows. `Main` runs the whole
process, and `ProcessInvoice` handles one invoice. A change to the form
therefore affects the application layer only.

## Decisions
| Decision | Reason | Rejected |
| --- | --- | --- |
| Modular monolith | One process, one developer, 20 records | Microservices: more deployment and failure points, no benefit here |
| Simple sequences | REFramework template not available in Studio for Mac | REFramework: planned for a later version on Windows |
| Excel input and report | Matches how the manual process works | Database: planned for a later version |
| Screen automation | The target system is treated as having no API | API: the better choice when one exists |
| One invoice at a time | Easy to trace, retry and audit | Parallel runs: not needed for this volume |
| Enter VAT and total as printed on the invoice | Differences stay visible and BR05 can catch them | Automatic calculation: would hide supplier errors |
| Load a fresh form before every attempt | No data or error message remains from the previous attempt | Reusing the open form: faster, but less reliable |
| Keep the error message in the log and report | Gives the reason without permission to record the screen | Screenshots: need that permission and can show unrelated windows |
| Leave the browser open after the run | The register can be checked at once, and other tabs are not affected | Closing the browser |
| Store text that starts like a formula as plain text | Input data cannot run as a formula when the report is opened | Writing the text unchanged |
| Dashboard is read-only and has no login | It has no server, and a password checked in the browser can be bypassed | Admin area: planned for a later version, with a server and a database |

Planned evolution: a dispatcher that fills an Orchestrator queue and a
performer on REFramework. These become two processes, still not microservices.

## Workflows

| Workflow | Job |
| --- | --- |
| `Main` | Runs the steps, loops over invoices, stops after repeated failures |
| `InitSettings` | Reads `Config.xlsx` |
| `LoadInvoices` | Reads the input file and checks its columns |
| `CreateResults` | Creates the empty results table |
| `ValidateInvoice` | Applies the business rules, returns the reason |
| `ProcessInvoice` | Handles one invoice, catches exceptions and retries |
| `OpenForm` | Loads a fresh form and checks it is ready |
| `SubmitInvoice` | Fills the form, returns the confirmation number |
| `FindInvoice` | Checks whether an invoice is already registered |
| `WriteReport` | Writes results and summary |

## Settings
All in `Config.xlsx`. Paths are relative to the project.

| Setting | Meaning |
| --- | --- |
| `InputFile`, `InputSheet` | File and sheet the invoices are read from |
| `OutputFolder` | Where the report is written |
| `FormUrl` | Address of the local web form |
| `AllowedCurrencies`, `AmountTolerance` | Values used by BR06 and BR05 |
| `ApprovalLimitMZN`, `ApprovalLimitUSD`, `ApprovalLimitZAR` | Limit per currency, used by BR07 |
| `MaxRetries` | Retries after a system error (2) |
| `MaxConsecutiveFailures` | Failures in a row before stopping (3) |
| `TimeoutSeconds` | Longest wait for a screen element |

## Quality targets
- Every input row appears exactly once in the report.
- No invoice is entered twice, even after a retry or a second run.
- Any failure can be explained from the log and the report.
- The same input gives the same validation result.

## Exceptions
| | Business | System |
| --- | --- | --- |
| Cause | Data breaks a rule | Application or environment failed |
| Retry | No | Up to 2 times, each with a fresh form |
| Status | `Rejected` | `Failed`, with the error message |
| Next | Next invoice | Next invoice, stop after 3 in a row |

`FindInvoice` runs before the first attempt and before every retry. Found
before the first attempt: `Rejected`, "Already registered". Found before a
retry: `Success`, because the earlier attempt worked.

When the run stops early, the remaining invoices are reported as
`Not processed`, and the report is still written.

A missing input or config file stops the run.

## Logging
- Info: start, end, result of each invoice, totals
- Warn: rejections, failed attempts and skipped invoices
- Error: system failures

Each message about an invoice holds its row or invoice number.

## Deployment
The robot runs as an attended robot: a person starts it from UiPath Assistant.

1. Publish the project from Studio to the Orchestrator personal workspace.
2. Assistant installs the package and lists the robot.
3. Orchestrator keeps the job, its status and its log.

![A successful job in Orchestrator](screenshots/orchestrator-job.png)

A published package runs outside the repository, so relative paths do not work
there. Before publishing, set `InputFile` and `OutputFolder` in `Config.xlsx`
to full paths. This change is not committed.

In production, the same package would run unattended on a Windows virtual
machine, started by a schedule, with the settings in Orchestrator assets and
the invoices in a queue.

## Roadmap
Not part of v1.0:
- v1.1: read PDF invoices with a local AI model. The business rules still
  decide, and a person confirms each AI-read invoice.
- Later: Orchestrator queues, REFramework, SQL logging, Power BI,
  and an admin area with login and a database.
