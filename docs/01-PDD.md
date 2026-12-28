# Process Definition Document

Status: version 1.0

## Purpose
Enter supplier invoices from an Excel file into a web form, as an accounts
payable clerk would. All data is fictional.

## Input
`invoices.xlsx`: InvoiceNumber, SupplierName, SupplierNUIT, InvoiceDate,
DueDate, Currency, NetAmount, VATAmount, TotalAmount

## Output
`results.xlsx`: one row per invoice with status, reason, confirmation number,
attempts and time, plus a summary

## Business rules
| Rule | Check |
| --- | --- |
| BR01 | All required fields are filled |
| BR02 | NUIT has exactly 9 digits |
| BR03 | Invoice number was not used by an earlier row in the file |
| BR04 | Invoice date is not in the future, and due date is not before it |
| BR05 | Net + VAT = total, within 0.01 |
| BR06 | Currency is MZN, USD or ZAR |
| BR07 | Total is above zero and within the approval limit for its currency |

An invoice that breaks one or more rules is marked `Rejected`, and the report
lists every rule it breaks.

## Result of each invoice
| Status | When |
| --- | --- |
| `Success` | Registered in this run, with a confirmation number |
| `Rejected` | Breaks a rule, or was already registered before this run |
| `Failed` | System error remained after all retries |
| `Not processed` | The run stopped before reaching this invoice |

## Special cases
- Same file run twice: every invoice registered before is `Rejected` with the
  reason "Already registered". Nothing is entered twice.
- Timeout after submitting: if the invoice is found in the form, it is
  `Success`, not an error.
- Empty input file: the run ends normally with an empty report and a warning.
- Missing file or column: the run stops before opening the form.

## Out of scope
Email, PDF and OCR, login, real banks, suppliers or payments
