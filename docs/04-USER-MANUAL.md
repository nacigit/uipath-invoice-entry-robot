# User Manual

For the person who runs the robot and handles the invoices it could not enter.
No UiPath knowledge is needed.

## Before you start
| Check | Why |
| --- | --- |
| The invoice file is where `InputFile` in the settings points | The robot reads this file only |
| The invoice file is closed in Excel | An open file can block the robot |
| The invoice system opens in Chrome | The robot enters invoices there |
| The UiPath extension is on in Chrome | Without it the robot cannot use the page |
| The previous report is saved elsewhere, if you still need it | Each run replaces it |

For the demonstration, the invoice system is a local form. Start it from the
repository root and open <http://127.0.0.1:8080/>:

    python3 -m http.server 8080 --bind 127.0.0.1 --directory demo-form

![The demonstration invoice system after a run](screenshots/demo-form.png)

### The invoice file
An Excel file with a sheet named `Invoices` and these columns:

`InvoiceNumber`, `SupplierName`, `SupplierNUIT`, `InvoiceDate`, `DueDate`,
`Currency`, `NetAmount`, `VATAmount`, `TotalAmount`

Do not rename the columns. `test-data/invoices.xlsx` is an example.

## Run the robot
1. Open **UiPath Assistant**.
2. Find **InvoiceEntryRobot** and click the play button.
3. Do not use Chrome until the robot has finished. Twenty invoices take about
   four minutes, start-up included.
4. Wait for the status **Success**.

![A finished run in UiPath Assistant](screenshots/assistant-success.png)

**Success** here means that the robot finished its work. It does not mean that
every invoice was registered. Always read the report.

To stop the robot, click the stop button in Assistant. A run you stop writes no
report, but invoices already registered stay registered. You can start the robot
again safely. When the robot stops by itself after repeated errors, it still
writes the report.

## Read the report
The robot writes `results.xlsx` in the folder set by `OutputFolder` in the
settings.

- **Summary** shows how many invoices have each status.
- **Results** has one line per invoice: `Row`, `InvoiceNumber`, `Status`,
  `Reason`, `ConfirmationNumber`, `Attempts` and `ProcessedAt`.

| Status | Meaning | What to do |
| --- | --- | --- |
| `Success` | Registered, with a confirmation number | Nothing |
| `Rejected` | Breaks a rule, or was already registered | See the table below |
| `Failed` | The system did not work, even after retries | Check the system, then run again |
| `Not processed` | The run stopped before this invoice | Check the system, then run again |

`Row` is the line number in the invoice file.

To see the same results as charts, open the
[dashboard](https://nacigit.github.io/uipath-invoice-entry-robot/dashboard/),
click **Open another report** and choose the file. It stays in your browser.
Click a chart to show only those invoices in the table, and use
**Export to PDF** to save or print the page.

## Rejected invoices
Correct the invoice file only when the file is wrong. If the invoice itself is
wrong, ask the supplier for a new one.

In the Excel report, each reason starts with a rule code such as `BR01`. The
dashboard shows the same reason without the code.

| Excel report | Dashboard | What to do |
| --- | --- | --- |
| `BR01` empty field | Empty field | Fill in the missing information |
| `BR02` NUIT | Supplier NUIT is not valid | Check the supplier's NUIT. It has 9 digits |
| `BR03` number already used in this file | Invoice number used twice in the file | Remove the repeated line, or correct the number |
| `BR04` date | Problem with a date | Check the invoice date and the due date |
| `BR05` net + VAT, or amount | Net and VAT do not match the total | Check the three amounts against the invoice |
| `BR06` currency | Currency not allowed | The robot accepts MZN, USD and ZAR. Enter other invoices by hand |
| `BR07` total | Total outside the approved range | Above the limit: ask for approval and enter it by hand. Zero or less: check the amount |
| `Already registered` | Already registered | Nothing, it was entered before. If it is a different invoice, check the number |

## Run it again
You can run the same file again at any time. Invoices that are already in the
system are reported as "Already registered" and are not entered twice.

## If something goes wrong
| What you see | Likely cause | What to do |
| --- | --- | --- |
| "The workbook does not exist" | The invoice file is missing or has another name | Put the file where `InputFile` points, with the right name |
| "Missing columns in the invoice file" | A column was renamed or removed | Restore the column named in the message |
| "The invoice file has no rows" | The file is empty | Check that you used the right file |
| "The invoice form did not become ready" | The invoice system is down or slow | Open it in Chrome. When it works, run the robot again |
| "No confirmation was received for this invoice" | The system did not answer in time | Run the robot again. It checks first whether the invoice was saved |
| The robot does not react in Chrome | The UiPath extension is off | Turn it on in Chrome under Extensions, then restart Chrome |

If the problem stays, send the report, the time of the run and the text of the
error to the person who maintains the robot. The full log is in Orchestrator,
under the job.

## Settings
For the person who maintains the robot. The settings are in
`InvoiceEntryRobot/Data/Config.xlsx`. Change only the **Value** column.

| Setting | Meaning |
| --- | --- |
| `InputFile`, `InputSheet` | Which file and sheet to read |
| `OutputFolder` | Where to write the report |
| `FormUrl` | Address of the invoice system |
| `AllowedCurrencies` | `MZN,USD,ZAR`. Each currency needs its own limit |
| `ApprovalLimitMZN`, `ApprovalLimitUSD`, `ApprovalLimitZAR` | Highest total the robot may enter |
| `AmountTolerance` | Accepted rounding difference |
| `MaxRetries` | Retries after a system error. A broken rule is never retried |
| `MaxConsecutiveFailures` | Failed invoices in a row before the run stops |
| `TimeoutSeconds` | Longest wait for the invoice system |

The settings are part of the published package. After a change, publish a new
version. See [Deployment](02-SDD.md#deployment).
