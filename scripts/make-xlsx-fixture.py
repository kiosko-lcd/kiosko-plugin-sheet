# Writes owid-europe.xlsx from Our World in Data's CSV: a title row, the header,
# typed numbers and a date, and a small "Summary" tab with a total in B2.
# Run in a folder with owid.csv (src/fixtures/owid-renewables.csv) and this script:
#   docker run --rm -v "$PWD":/w python:3.12-slim sh -c 'pip install -q openpyxl; python /w/make-xlsx-fixture.py'
import csv, datetime
from openpyxl import Workbook
rows = list(csv.reader(open('/w/owid.csv', newline='')))
head, body = rows[0], rows[1:]
keep = [r for r in body if r[1] in ('ESP', 'DEU', 'GBR', 'FRA', 'ITA', 'PRT', 'NLD', 'POL', 'SWE', 'NOR') ]
wb = Workbook()
ws = wb.active
ws.title = 'Renewables'
ws.append(['Share of electricity from renewables (Our World in Data, CC BY 4.0)'])
ws.append(['Country', 'Code', 'Year', 'Renewables %', 'As of'])
for r in keep:
    ws.append([r[0], r[1], int(r[2]), float(r[3]), datetime.date(int(r[2]), 12, 31)])
s = wb.create_sheet('Summary')
s.append(['Countries', len({r[1] for r in keep})])
s.append(['Best share', max(float(r[3]) for r in keep)])
wb.save('/w/owid-europe.xlsx')
print(len(keep), 'rows')
