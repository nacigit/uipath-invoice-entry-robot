# Invoice Desk

Small local web form that stands in for the business system the robot uses.
Plain HTML, CSS and JavaScript, with no dependencies. Invoices are kept in the
browser only. Use fictional data.

## Run
From the repository root:

    python3 -m http.server 8080 --bind 127.0.0.1 --directory demo-form

Open <http://127.0.0.1:8080/>.

## Fields
The form checks formats only. Business rules, such as NUIT length, totals,
date order and approval limits, belong to the robot.

| Field | Id | Accepted |
| --- | --- | --- |
| Invoice number | `invoice-number` | Any text, up to 30 characters |
| Supplier name | `supplier-name` | Any text, up to 100 characters |
| Supplier NUIT | `supplier-nuit` | Digits only |
| Currency | `currency` | A list: MZN, USD, ZAR or EUR. Starts on "Select currency" (empty) |
| Invoice date, due date | `invoice-date`, `due-date` | A real date as `YYYY-MM-DD`, typed, or chosen in the calendar that opens when the field is clicked or on Alt+Down |
| Net, VAT, total amount | `net-amount`, `vat-amount`, `total-amount` | Digits and one decimal point, at most two decimals, for example `1234.56`. The selected currency is shown beside each amount |

- Characters that do not fit a field are blocked as they are typed.
- A paste that would make the value invalid is rejected whole, with a message
  beside the field. A value is never changed silently: `1.000,00` is refused,
  not converted.
- On submit, each problem is shown beside its field (`aria-describedby`,
  `aria-invalid`) and the focus moves to the first field with a problem.
- After a successful submit, all fields and messages are cleared.
- Currency is a `<select>`: a robot chooses the item rather than typing it.

## Simulated failures
Add a mode to the address, for example `http://127.0.0.1:8080/?mode=slow`.

| Mode | Behaviour |
| --- | --- |
| `slow` | Page and submission each take 5 seconds |
| `unavailable` | The form never loads |
| `flaky` | Fails on the first load, works on the next |
| `lost-response` | The invoice is saved, but no confirmation is shown |
