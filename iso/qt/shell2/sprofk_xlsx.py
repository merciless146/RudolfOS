#!/usr/bin/env python3
"""1.6.5 (docs/plan-1.6.5.md Part 17, item 1b): made-up .xlsx files for sprofk_t.js, and what a second and a third reader see.
   sprofk_xlsx.py make DIR          kept.xlsx (all that SpreadsheetPro keeps), lost.xlsx (what it cannot), mac.xlsx (dates
                                    counted from 1904), plain.xlsx (nothing special). XlsxWriter writes them as Excel does; the
                                    parts it has no function for are added by hand.
   sprofk_xlsx.py see FILE          what openpyxl reads besides the cells, as JSON
   sprofk_xlsx.py lo FILE           what LibreOffice reads of it (through .fods), as JSON
   sprofk_xlsx.py xsd FILE SML.XSD  each part checked against ECMA-376's schema (not in the workflow: the schema is not ours to ship)"""
import base64, collections, datetime, io, json, os, re, subprocess, sys, tempfile, zipfile
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
ROWS = [('Pears', 4, 3, 'east'), ('Apples', 7, 10, 'west'), ('Pears', 2, 17, 'east'), ('Plums <big>', 9, 24, 'east'), ('Figs', 12, 31, ''), ('Grapes', 1.5, 38, 'west'), ('Apples', 6, 45, 'east')]
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')


def edit(path, change=(), add=()):
    """parts of a zip changed ((name, old, new)…) and added ((name, bytes)…)"""
    z = zipfile.ZipFile(path); parts = {n: z.read(n) for n in z.namelist()}; z.close()
    for n, a, b in change:
        assert parts[n].count(a.encode()) >= 1, (n, a); parts[n] = parts[n].replace(a.encode(), b.encode(), 1)
    parts.update({n: t if isinstance(t, bytes) else t.encode() for n, t in add})
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as o:
        for n, t in parts.items(): o.writestr(n, t)


def kept(xw, out):
    wb = xw.Workbook(out); f = wb.add_format; date = f({'num_format': 'yyyy-mm-dd'}); red, bold, green = f({'bg_color': '#FFC7CE', 'font_color': '#9C0006'}), f({'bold': 1}), f({'bg_color': '#C6EFCE'})
    s = wb.add_worksheet('Hidden first'); s.hide(); s.write(0, 0, 'on purpose')
    s = wb.add_worksheet('List'); s.activate(); s.set_first_sheet()
    for c, t in enumerate(('Item', 'Qty', 'When', 'Side', 'Price')): s.write(0, c, t)
    for i, (a, q, d, w) in enumerate(ROWS):
        s.write(i + 1, 0, a); s.write(i + 1, 1, q); s.write_datetime(i + 1, 2, datetime.datetime(2026, 1, 1) + datetime.timedelta(days=d), date); s.write(i + 1, 3, w)
        if w != 'east': s.set_row(i + 1, None, None, {'hidden': 1})
    s.autofilter('A1:D8'); s.filter_column_list('D', ['east'])
    s.set_row(12, None, None, {'hidden': 1})
    s.write_comment('A2', 'Ann: ask the grower\nbefore <Friday> & not after', {'author': 'Ann'}); s.write_comment('D1', 'a plain note'); s.write_comment('F40', '日本語 “quoted”')
    dv = s.data_validation
    dv('G2:G9', {'validate': 'list', 'source': ['Yes', 'No', '5" pipe'], 'error_message': 'Yes or no', 'error_title': 'Hm'}); dv('H2:H9', {'validate': 'list', 'source': "='Lists & more'!$A$1:$A$3"})
    dv('I2:I9', {'validate': 'integer', 'criteria': 'between', 'minimum': 1, 'maximum': 10, 'input_title': 'Qty', 'input_message': '1 to 10', 'other_cells': [[1, 10, 8, 10]]})
    dv('J2', {'validate': 'decimal', 'criteria': '>=', 'value': 0.5}); dv('J3', {'validate': 'integer', 'criteria': '>', 'value': 3}); dv('J4', {'validate': 'date', 'criteria': 'between', 'minimum': datetime.date(2026, 1, 1), 'maximum': datetime.date(2026, 12, 31)})
    dv('J5', {'validate': 'length', 'criteria': '<=', 'value': 5, 'ignore_blank': False}); dv('J6', {'validate': 'list', 'source': ['a', 'b'], 'error_type': 'warning'}); dv('J7', {'validate': 'list', 'source': '=Kinds'}); dv('J8', {'validate': 'any', 'input_title': 'Tip', 'input_message': 'anything'})
    cf = s.conditional_format
    cf('B2:B8', {'type': 'cell', 'criteria': '>', 'value': 8, 'format': red}); cf('B2:B8', {'type': 'cell', 'criteria': 'between', 'minimum': 2, 'maximum': 10, 'format': green}); cf('B2:B8', {'type': 'cell', 'criteria': '>=', 'value': 12, 'format': bold})
    cf('A2:A8', {'type': 'cell', 'criteria': '==', 'value': '"Pears"', 'format': green}); cf('A2:A8', {'type': 'text', 'criteria': 'containing', 'value': 'big', 'format': red}); cf('A2:A8', {'type': 'duplicate', 'format': bold})
    cf('C2:C8', {'type': 'top', 'value': 2, 'format': red}); cf('C2:C8', {'type': 'bottom', 'value': 1, 'format': green}); cf('E2:E8', {'type': '3_color_scale'}); cf('F2:F8', {'type': '2_color_scale', 'min_color': '#FFFFFF', 'max_color': '#63BE7B'}); cf('K2:K8', {'type': 'data_bar', 'bar_color': '#638EC6'})
    s.set_landscape(); s.set_paper(9); s.fit_to_pages(1, 0); s.repeat_rows(0); s.print_area('A1:D8'); s.set_margins(0.5, 0.5, 1, 1); s.set_header('&LStock &"Arial,Bold"list&R&D'); s.set_footer('&CPage &P of &N <x>'); s.hide_gridlines(0); s.center_horizontally()
    s.write_formula('F2', "=[1]Prices!$A$1*2", None, 14); s.write_formula('F3', "=SUM('[1]Price list'!A1:A2)+B3", None, 11); s.write(1, 5 + 7, 'theme', f({'bg_color': xw.color.Color.theme(4, 0), 'font_color': xw.color.Color.theme(5, 0)}))
    t = wb.add_worksheet('Lists & more'); t.hide()
    for i, a in enumerate(('small', 'large', 'huge')): t.write(i, 0, a)
    t.set_portrait(); t.set_paper(8); t.set_print_scale(75)
    u = wb.add_worksheet('Secret'); u.very_hidden(); u.write(0, 0, 1)
    wb.define_name('Kinds', "='Lists & more'!$A$1:$A$3"); wb.close()
    # colours of a theme of its own, and a link to another workbook
    link = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<externalLink xmlns="%s"><externalBook xmlns:r="%s" r:id="rId1"><sheetNames><sheetName val="Prices"/></sheetNames><sheetDataSet><sheetData sheetId="0"><row r="1"><cell r="A1"><v>7</v></cell></row></sheetData></sheetDataSet></externalBook></externalLink>' % (NS, R)
    edit(out, [('xl/worksheets/sheet2.xml', '5" pipe', '5"" pipe'), ('xl/theme/theme1.xml', 'val="4F81BD"' if b'4F81BD' in zipfile.ZipFile(out).read('xl/theme/theme1.xml') else 'val="4472C4"', 'val="156082"'),
               ('xl/workbook.xml', '<definedNames>', '<externalReferences><externalReference r:id="rIdExt"/></externalReferences><definedNames>'),
               ('xl/_rels/workbook.xml.rels', '</Relationships>', '<Relationship Id="rIdExt" Type="%s/externalLink" Target="externalLinks/externalLink1.xml"/></Relationships>' % R),
               ('[Content_Types].xml', '</Types>', '<Override PartName="/xl/externalLinks/externalLink1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.externalLink+xml"/></Types>')],
         [('xl/externalLinks/externalLink1.xml', link), ('xl/externalLinks/_rels/externalLink1.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="%s/externalLinkPath" Target="prices.xlsx" TargetMode="External"/></Relationships>' % R)])


def lost(xw, out):
    wb = xw.Workbook(out); s = wb.add_worksheet('All'); f = wb.add_format
    for r in range(6): s.write(r, 0, 'k%d' % r if r else 'Key'); s.write(r, 1, r if r else 'Val')
    for t in ('line', 'column'): c = wb.add_chart({'type': t}); c.add_series({'values': '=All!$B$2:$B$6'}); s.insert_chart('F2', c)
    s.insert_image('F20', 'dot.png', {'image_data': io.BytesIO(PNG)}); s.add_table('A1:B6', {'columns': [{'header': 'Key'}, {'header': 'Val'}]}); s.write_url('D1', 'https://example.org/', None, 'site'); s.write_url('D2', 'internal:All!A1')
    s.conditional_format('B2:B6', {'type': 'formula', 'criteria': '=$B2>3', 'format': f({'bold': 1})}); s.conditional_format('B2:B6', {'type': 'icon_set', 'icon_style': '3_arrows'}); s.conditional_format('B2:B6', {'type': 'cell', 'criteria': '>', 'value': 1, 'format': f({'italic': 1})})
    s.data_validation('D4', {'validate': 'custom', 'value': '=LEN(D4)>2'}); s.data_validation('D5', {'validate': 'time', 'criteria': '>', 'value': datetime.time(12, 0)}); s.add_sparkline('E1', {'range': 'All!B2:B6'}); s.protect('x'); s.set_row(8, None, None, {'level': 1}); s.set_h_pagebreaks([5])
    s.write_rich_string('D6', 'one ', f({'bold': 1}), 'two', ' ', f({'font_color': 'red'}), 'three'); s.write('D7', 'turned', f({'rotation': 45})); s.write_number(100001, 0, 5); s.write_number(0, 702, 5); s.write_comment('A3', 'x'); s.insert_button('H1', {'caption': 'Go'})
    s2 = wb.add_worksheet('Filter'); s2.write_column('A1', ['n', 1, 5, 9]); s2.autofilter('A1:A4'); s2.filter_column('A', 'x > 4'); s2.set_row(1, None, None, {'hidden': 1})
    c = wb.add_chart({'type': 'pie'}); c.add_series({'values': '=All!$B$2:$B$6'}); wb.add_chartsheet('Chart').set_chart(c); wb.define_name('All!Rate', '=0.1'); wb.define_name('Filter!Rate', '=0.2'); wb.close()
    rel = [n for n in zipfile.ZipFile(out).namelist() if n == 'xl/worksheets/_rels/sheet1.xml.rels'][0]
    th = 'http://schemas.microsoft.com/office/spreadsheetml/2018/threadedcomments'
    # a link over more cells than SpreadsheetPro puts one on (the links it keeps: sprofh_xlsx.py)
    edit(out, [('xl/worksheets/sheet1.xml', '<hyperlink ref="D1"', '<hyperlink ref="D1:Z9999"')])
    edit(out, [(rel, '</Relationships>', '<Relationship Id="rIdT" Type="http://schemas.microsoft.com/office/2017/10/relationships/threadedComment" Target="../threadedComments/threadedComment1.xml"/></Relationships>')],
         [('xl/threadedComments/threadedComment1.xml', '<ThreadedComments xmlns="%s"><threadedComment ref="A3" dT="2026-01-01T10:00:00" personId="{P1}" id="{C1}"><text>Is this right?</text></threadedComment><threadedComment ref="A3" dT="2026-01-01T11:00:00" personId="{P2}" id="{C2}" parentId="{C1}"><text>Yes &lt;b&gt;</text></threadedComment></ThreadedComments>' % th),
          ('xl/persons/person.xml', '<personList xmlns="%s"><person displayName="Ann" id="{P1}" userId="a" providerId="None"/><person displayName="Bo" id="{P2}" userId="b" providerId="None"/></personList>' % th),
          ('xl/pivotTables/pivotTable1.xml', '<pivotTableDefinition xmlns="%s"/>' % NS), ('xl/ctrlProps/ctrlProp1.xml', '<formControlPr objectType="Button"/>'), ('xl/vbaProject.bin', b'x')])


def make(d):
    import xlsxwriter as xw, xlsxwriter.color  # noqa: F401
    kept(xw, os.path.join(d, 'kept.xlsx')); lost(xw, os.path.join(d, 'lost.xlsx'))
    wb = xw.Workbook(os.path.join(d, 'mac.xlsx'), {'date_1904': True}); s = wb.add_worksheet(); f = wb.add_format; s.write_datetime('A1', datetime.datetime(2026, 12, 25), f({'num_format': 'yyyy-mm-dd'})); s.write_number('A2', 0.5, f({'num_format': 'h:mm'})); s.write_number('A3', 40000)
    s.write_formula('A4', '=A1+1', f({'num_format': 'd mmm yyyy'}), (datetime.date(2026, 12, 26) - datetime.date(1904, 1, 1)).days); s.data_validation('B1', {'validate': 'date', 'criteria': '>=', 'value': datetime.date(2026, 1, 1)}); wb.close()
    wb = xw.Workbook(os.path.join(d, 'plain.xlsx')); s = wb.add_worksheet(); s.write('A1', 'a'); s.write_formula('A2', '=1+1', None, 2); wb.close()


def see(path):
    import openpyxl
    wb = openpyxl.load_workbook(path); out = {'active': wb.active.title, 'sheets': {}, 'names': {n.upper(): d.attr_text for n, d in wb.defined_names.items()}, 'ext': [(x.file_link.Target, [c.v for r in x.externalBook.sheetDataSet.sheetData for x_ in r.row for c in x_.cell]) for x in wb._external_links]}
    col = lambda c: c.rgb[-6:] if c is not None and isinstance(c.rgb, str) else None
    for s in wb:
        if not hasattr(s, 'conditional_formatting'): continue
        cf = []
        for rg in s.conditional_formatting:
            for r in rg.rules:
                d = r.dxf; cf.append([r.priority, str(rg.sqref), r.type, r.operator, r.formula, r.rank, r.bottom or None, r.text, d and [bool(d.font and d.font.b), col(d.font and d.font.color), col(d.fill and d.fill.bgColor)],
                                      r.colorScale and [[c.type for c in r.colorScale.cfvo], [col(c) for c in r.colorScale.color]], r.dataBar and col(r.dataBar.color)])
        cf = [[i] + x[1:] for i, x in enumerate(sorted(cf, key=lambda x: x[0]))]
        ps, m = s.page_setup, s.page_margins; dv = []
        for d in s.data_validations.dataValidation:
            for g in str(d.sqref).split():
                gt = d.type == 'whole' and d.operator == 'greaterThan'          # more than 3 is 4 or more
                dv.append([g, d.type, 'greaterThanOrEqual' if gt else d.operator if d.type not in (None, 'list') else None, str(int(d.formula1) + 1) if gt else d.formula1, d.formula2, bool(d.allowBlank), bool(d.showErrorMessage), d.error, d.errorTitle, d.errorStyle, d.prompt, d.promptTitle])
        af = s.auto_filter
        out['sheets'][s.title] = {'state': s.sheet_state, 'filter': [af.ref, [[c.colId, sorted(c.filters.filter) if c.filters else None] for c in af.filterColumn]], 'hidden': sorted(r for r, d in s.row_dimensions.items() if d.hidden),
                                  'comments': {c.coordinate: c.comment.text for row in s.iter_rows() for c in row if c.comment}, 'dv': sorted(dv, key=lambda x: x[0]), 'cf': cf,
                                  'page': [ps.orientation if ps.orientation == 'landscape' else None, ps.paperSize, ps.scale, 1 if ps.fitToWidth is None and ps.fitToHeight is not None else ps.fitToWidth, ps.fitToHeight, bool(s.sheet_properties.pageSetUpPr and s.sheet_properties.pageSetUpPr.fitToPage), bool(s.print_options.gridLines), bool(s.print_options.horizontalCentered)],
                                  'margins': [m.left, m.right, m.top, m.bottom, m.header, m.footer], 'head': [s.oddHeader.left.text, s.oddHeader.right.text, s.oddFooter.center.text], 'area': s.print_area, 'rows': s.print_title_rows}
    return out


def lo(path):
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['soffice', '-env:UserInstallation=file://' + t + '/lo', '--headless', '--convert-to', 'fods', '--outdir', t, path], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
        x = open(os.path.join(t, os.path.basename(path).rsplit('.', 1)[0] + '.fods'), encoding='utf8').read()
    body = x[x.index('<office:body>'):]; n = collections.Counter(re.findall(r'<(office:annotation|table:content-validation|table:filter-set-item|table:filter-condition|calcext:condition|calcext:color-scale|calcext:data-bar)[ >]', body))
    return {'counts': dict(sorted(n.items())), 'filtered': len(re.findall(r'table:visibility="filter"', body)), 'conditions': sorted(re.findall(r'<calcext:condition [^>]*calcext:value="([^"]*)"', body)), 'print': re.findall(r'table:print-ranges="([^"]*)"', body), 'allowed': sorted(c.replace('()&gt;3', '()&gt;=4').replace('(Kinds)', '(KINDS)') for c in re.findall(r'<table:content-validation [^>]*table:condition="([^"]*)"', body)),
            'notes': [re.sub(r'<[^>]+>', '', a) for a in re.findall(r'<office:annotation .*?</office:annotation>', body, re.S)] and len(re.findall('<office:annotation ', body)), 'paper': sorted(set(re.findall(r'style:print-orientation="(\w+)"', x)))}


def xsd(path, schema):
    from lxml import etree
    x = etree.XMLSchema(etree.parse(schema)); bad = []; z = zipfile.ZipFile(path)
    for n in z.namelist():
        if re.match(r'xl/(workbook|styles|comments\d*|worksheets/sheet\d+|externalLinks/externalLink\d+)\.xml$', n):
            d = etree.fromstring(z.read(n))
            if not x.validate(d): bad += ['%s: %s' % (n, e.message[:300]) for e in x.error_log if 'namespace}space' not in e.message][:5]     # (xml:space, which Excel writes too)
    return bad


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'make': make(a[1])
    else: print(json.dumps({'see': see, 'lo': lo, 'xsd': xsd}[a[0]](*a[1:])))
