# Invoice entry robot

A UiPath robot that reads supplier invoices from Excel, checks them against
seven business rules, enters the valid ones in a web form and reports the
result of every invoice.

Personal project. All companies, invoices and limits are fictional.

**In short:** 20 invoices in about 2.5 minutes, no invoice entered twice, and
a result for every row, even when the run stops early.

**Try it online:**
[Demo form](https://nacigit.github.io/uipath-invoice-entry-robot/) ·
[Results dashboard](https://nacigit.github.io/uipath-invoice-entry-robot/dashboard/)

![Demo form with the invoices the robot registered](docs/screenshots/demo-form.png)

![Results dashboard after a run of 20 invoices](docs/screenshots/dashboard.png)

## The problem
Typing invoices into a business system by hand is slow, and mistakes such as a
wrong total or an invoice entered twice cost money. The robot does the typing,
stops invoices that break a rule before they are entered, and tells a person
which ones need attention and why.

## What it does

```mermaid
flowchart LR
    A[Excel file] --> B{Seven<br>business rules}
    B -- valid --> C{Already<br>registered?}
    B -- not valid --> R[Excel report]
    C -- no --> D[Enter in the web form]
    C -- yes --> R
    D --> R
    D -. error .-> E[Retry with<br>a fresh form] -.-> C
    R --> F[Dashboard]
```

With the sample file of 20 invoices, 13 are registered and 7 are rejected, each
for a different rule. From the first invoice to the last takes about 2.5
minutes.

### The seven rules
| Rule | Check |
| --- | --- |
| 1 | All required fields are filled |
| 2 | The supplier tax number (NUIT) has exactly 9 digits |
| 3 | The invoice number was not used earlier in the file |
| 4 | The invoice date is not in the future, and the due date is not before it |
| 5 | Net + VAT = total, within 0.01 |
| 6 | The currency is MZN, USD or ZAR |
| 7 | The total is above zero and within the approval limit for its currency |

### The result of each invoice
| Status | Meaning |
| --- | --- |
| Success | Registered in this run, with a confirmation number |
| Rejected | Breaks a rule, or was already registered before this run |
| Failed | A system error remained after all retries |
| Not processed | The run stopped before reaching this invoice |

## Key features
- **No double entry.** The robot searches the register before every attempt. If
  an invoice was saved but the confirmation got lost, it is found, not entered
  again.
- **Retries after system errors.** Up to two retries per invoice, each with a
  fresh form. A broken rule is never retried. After three failed invoices in a
  row, the run stops and the rest are marked "Not processed".
- **Every row has a result.** The report is written even when the run stops
  early.
- **Rules can be adjusted.** Limits, currencies and retries are in an Excel
  settings file, not in the code.
- **Results dashboard.** A web page with charts, filters and a PDF export,
  that reads the Excel report.

## Security and privacy
- **No credentials.** The robot needs no login and stores no password. The
  settings file holds no secrets.
- **Input is untrusted.** Every Excel value is checked before use, and a file
  with a missing column stops the run before the form is opened.
- **No formula injection.** Text that starts like a formula, such as `=1+1`,
  is stored as plain text and cannot run when the report is opened.
- **The dashboard stays in the browser.** The report is never uploaded. The
  page uses no external code, shows report data as plain text only, and has a
  strict Content-Security-Policy.
- **No data leaves the browser.** The robot uses a local copy of the form on
  `127.0.0.1`. The online demo keeps invoices in the visitor's browser only.
- **Fictional data only.** No real companies, people or tax numbers.

## Deployment
The robot is published to UiPath Orchestrator and started from UiPath
Assistant, as an attended robot. Orchestrator keeps each job, its status and
its log.

![Job log in Orchestrator](docs/screenshots/orchestrator-logs.png)

The demo form and the dashboard are published to GitHub Pages by a GitHub
Actions workflow on every change to `main`.

## Documents
| Document | Content |
| --- | --- |
| [Process definition](docs/01-PDD.md) | The process, the rules and the special cases |
| [Solution design](docs/02-SDD.md) | Architecture, decisions and error handling |
| [Test plan](docs/03-TEST-PLAN.md) | Ten test cases, all passed |
| [User manual](docs/04-USER-MANUAL.md) | How to run the robot and read the report |

## Run it yourself
You need UiPath Studio, Google Chrome with the UiPath extension, and Python 3
for the local pages.

1. Start the demo form from the repository root:

       python3 -m http.server 8080 --bind 127.0.0.1 --directory demo-form

2. Open `InvoiceEntryRobot/project.json` in UiPath Studio.
3. Open `Main.xaml` and choose **Run**.
4. The report is written to `sample-output/results.xlsx`. A published robot
   writes it to the `OutputFolder` set in `InvoiceEntryRobot/Data/Config.xlsx`.
5. To see it in the dashboard, start a second server from the repository root
   and open <http://127.0.0.1:8081/dashboard/>:

       python3 -m http.server 8081 --bind 127.0.0.1

   Then choose **Open another report** and pick `results.xlsx`.

The [user manual](docs/04-USER-MANUAL.md) explains each step.

## Folders
| Folder | Content |
| --- | --- |
| `InvoiceEntryRobot` | The UiPath project |
| `demo-form` | The web form that stands in for a business system |
| `dashboard` | The page that shows the results of a run |
| `test-data` | Input files and expected results |
| `sample-output` | Report of a sample run |
| `docs` | Documents and screenshots |

## Built with
UiPath Studio 2027.0 (cross-platform project, C#), Excel, HTML, CSS and
JavaScript, GitHub Actions and GitHub Pages.

## Design choices
- **One process made of small workflows**, not services: one developer and
  small files do not need more.
- **Simple sequences instead of REFramework:** the template is not available
  in Studio for Mac. REFramework is planned for a Windows version.
- **Screen automation:** the target system is treated as having no API. An API
  would be the better choice when one exists.

The [solution design](docs/02-SDD.md#decisions) lists every decision and the
options rejected.

## Limits
- Built and tested on macOS with Chrome. Windows has not been tested.
- Designed for small files, one invoice at a time.
- The web form is a demonstration system, not a real one.

## Ideas for later versions
Not part of v1.0: reading PDF invoices with a local AI model, Orchestrator
queues, REFramework on Windows, SQL logging, and an admin area with login. See
the [roadmap](docs/02-SDD.md#roadmap).

## Contact
[LinkedIn](https://www.linkedin.com/in/nacir-ibraimo/)
