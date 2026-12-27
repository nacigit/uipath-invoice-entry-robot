# Results dashboard

Shows the results of one robot run from `results.xlsx`: number tiles, a donut of
the results by status, the reasons invoices need attention, the time per
invoice, and the invoices themselves.
Plain HTML, CSS and JavaScript, with no dependencies. The charts are SVG.

The page starts with the sample report. **Open another report** shows another one. A note under the title names the file opened.
The file is read in the browser and is not sent anywhere.

Hover over or focus a chart element to see its numbers. Click it, or press
Enter or Space, to filter the table; choose it again, press Escape or use
**Clear filter** to show everything again. The search box finds an invoice
number. Click a column header to sort the table.

The time per invoice is its ProcessedAt minus the one before it. Invoices
without two valid times, such as the first one, are left out: nothing is
estimated.

**Export to PDF** opens the print window. Choose "Save as PDF" there. The page
prints as it is shown, filter included. The browser suggests a name such as
"Invoice robot results - sample - 2026-12-27".

## Run
From the repository root:

    python3 -m http.server 8081 --bind 127.0.0.1

Open <http://127.0.0.1:8081/dashboard/>.

## Files
| File | Job |
| --- | --- |
| `xlsx.js` | Reads a sheet from an Excel file |
| `report.js` | Checks the report, counts the results and filters the invoices |
| `charts.js` | Draws the charts |
| `app.js` | Shows the results and handles clicks, keys and search |

There is no login: the page is read-only and the sample data is fictional.
