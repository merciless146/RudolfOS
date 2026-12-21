// 1.6.4 Part 24: the one plain source document for the readers' fixtures, and the words each reader must keep.
// No binary fixture is committed: pixel.png is written by the fixture script from the base64 below.
const PIXEL_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';   // (its IDAT's CRC put right: libpng refused the old one, so no reader got the picture)
const SOURCE_HTML = `<!doctype html>
<meta charset="utf-8">
<title>Quarterly Report</title>
<h1>Quarterly Report</h1>
<p>Intro <b>bold</b> and <i>italic</i> and <u>underlined</u> and <s>struck</s> and <span style="color:#c00000;font-family:Arial;font-size:16pt">coloured</span>.</p>
<h2>Details</h2>
<ul><li>First bullet</li><li>Second bullet</li></ul>
<ol><li>First number</li><li>Second number</li></ol>
<table border="1" cellpadding="4"><tr><th>Item</th><th>Amount</th></tr><tr><td>Apples</td><td>12</td></tr><tr><td>Pears</td><td>7</td></tr></table>
<p>Before picture</p>
<p><img src="pixel.png" width="40" height="30" alt="Tiny picture"></p>
<p>After picture</p>
<p><a href="https://example.com/report">Example link</a></p>`;
const SOURCE_TEXT = ['Quarterly Report', 'Intro', 'bold', 'italic', 'underlined', 'struck', 'coloured', 'Details', 'First bullet', 'Second bullet', 'First number', 'Second number', 'Item', 'Amount', 'Apples', '12', 'Pears', '7', 'Before picture', 'After picture', 'Example link'];
const SOURCE_HEADINGS = [['H1', 'Quarterly Report'], ['H2', 'Details']];
const SOURCE_BULLETS = ['First bullet', 'Second bullet'];
const SOURCE_NUMBERS = ['First number', 'Second number'];
const SOURCE_TABLE = [['Item', 'Amount'], ['Apples', '12'], ['Pears', '7']];
const SOURCE_IMAGES = 1;
// Flat ODF plain sources for Calc and Impress, converted by LibreOffice on the runner to .ods and .odp.
const SOURCE_FODS = `<?xml version="1.0" encoding="UTF-8"?>
<office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:number="urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0" xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2" office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.spreadsheet">
<office:body><office:spreadsheet>
<table:table table:name="Budget">
<table:table-column table:number-columns-repeated="2"/>
<table:table-row>
<table:table-cell table:number-columns-spanned="2" office:value-type="string"><text:p>Budget</text:p></table:table-cell>
<table:covered-table-cell/>
</table:table-row>
<table:table-row>
<table:table-cell office:value-type="string"><text:p>Category</text:p></table:table-cell>
<table:table-cell office:value-type="string"><text:p>Amount</text:p></table:table-cell>
</table:table-row>
<table:table-row>
<table:table-cell office:value-type="string"><text:p>Apples</text:p></table:table-cell>
<table:table-cell office:value-type="float" office:value="12"><text:p>12</text:p></table:table-cell>
</table:table-row>
<table:table-row>
<table:table-cell office:value-type="string"><text:p>Pears</text:p></table:table-cell>
<table:table-cell office:value-type="float" office:value="7"><text:p>7</text:p></table:table-cell>
</table:table-row>
<table:table-row>
<table:table-cell office:value-type="string"><text:p>Total</text:p></table:table-cell>
<table:table-cell table:formula="of:=SUM([.B3:.B4])" office:value-type="float" office:value="19"><text:p>19</text:p></table:table-cell>
</table:table-row>
</table:table>
</office:spreadsheet></office:body></office:document>`;
const SOURCE_FODP = `<?xml version="1.0" encoding="UTF-8"?>
<office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.presentation">
<office:body><office:presentation>
<draw:page draw:name="Slide 1">
<draw:frame presentation:class="title" svg:x="2cm" svg:y="2cm" svg:width="22cm" svg:height="3cm"><draw:text-box><text:p>Quarterly Report</text:p></draw:text-box></draw:frame>
<draw:frame presentation:class="outline" svg:x="2cm" svg:y="6cm" svg:width="22cm" svg:height="5cm"><draw:text-box><text:p>First bullet</text:p><text:p>Second bullet</text:p></draw:text-box></draw:frame>
<draw:frame svg:x="18cm" svg:y="12cm" svg:width="4cm" svg:height="3cm" draw:name="Tiny picture"><draw:image><office:binary-data>${PIXEL_PNG_BASE64}</office:binary-data></draw:image></draw:frame>
<presentation:notes><draw:frame presentation:class="notes" svg:x="2cm" svg:y="14cm" svg:width="17cm" svg:height="10cm"><draw:text-box><text:p>Speaker note</text:p></draw:text-box></draw:frame></presentation:notes>
</draw:page>
<draw:page draw:name="Slide 2">
<draw:frame svg:x="2cm" svg:y="2cm" svg:width="22cm" svg:height="4cm"><draw:text-box><text:p>Second Slide</text:p></draw:text-box></draw:frame>
</draw:page>
</office:presentation></office:body></office:document>`;
module.exports = {PIXEL_PNG_BASE64, SOURCE_HTML, SOURCE_TEXT, SOURCE_HEADINGS, SOURCE_BULLETS, SOURCE_NUMBERS, SOURCE_TABLE, SOURCE_IMAGES, SOURCE_FODS, SOURCE_FODP};
