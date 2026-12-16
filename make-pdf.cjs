const fs = require('fs');

const pdfData = Buffer.from(
  '%PDF-1.1\n' +
  '1 0 obj\n' +
  '  << /Type /Catalog\n' +
  '     /Pages 2 0 R\n' +
  '  >>\n' +
  'endobj\n' +
  '2 0 obj\n' +
  '  << /Type /Pages\n' +
  '     /Kids [3 0 R]\n' +
  '     /Count 1\n' +
  '     /MediaBox [0 0 300 144]\n' +
  '  >>\n' +
  'endobj\n' +
  '3 0 obj\n' +
  '  <<  /Type /Page\n' +
  '      /Parent 2 0 R\n' +
  '      /Resources\n' +
  '       << /Font\n' +
  '           << /F1\n' +
  '               << /Type /Font\n' +
  '                  /Subtype /Type1\n' +
  '                  /BaseFont /Times-Roman\n' +
  '               >>\n' +
  '           >>\n' +
  '       >>\n' +
  '      /Contents 4 0 R\n' +
  '  >>\n' +
  'endobj\n' +
  '4 0 obj\n' +
  '  << /Length 55 >>\n' +
  'stream\n' +
  '  BT\n' +
  '    /F1 18 Tf\n' +
  '    0 0 Td\n' +
  '    (Hello World) Tj\n' +
  '  ET\n' +
  'endstream\n' +
  'endobj\n' +
  'xref\n' +
  '0 5\n' +
  '0000000000 65535 f \n' +
  '0000000010 00000 n \n' +
  '0000000078 00000 n \n' +
  '0000000171 00000 n \n' +
  '0000000373 00000 n \n' +
  'trailer\n' +
  '  <<  /Root 1 0 R\n' +
  '      /Size 5\n' +
  '  >>\n' +
  'startxref\n' +
  '479\n' +
  '%%EOF\n'
);

fs.writeFileSync('test.pdf', pdfData);
console.log('PDF created');
