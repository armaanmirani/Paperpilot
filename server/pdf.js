import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export async function extractTextFromFile(filePath, mimeType = '', originalName = '') {
  const ext = path.extname(originalName || filePath).toLowerCase();

  try {
    if (ext === '.pdf' || mimeType === 'application/pdf') {
      const pdfParse = require('pdf-parse/lib/pdf-parse.js');
      const buffer = fs.readFileSync(filePath);
      const data = await pdfParse(buffer);
      const text = (data?.text || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      return {
        text,
        pageCount: data?.numpages || 0,
        warning: text.length < 30 ? 'Little or no selectable text found in PDF (it may be a scanned image). You can paste text manually.' : '',
      };
    }

    if (['.txt', '.md', '.csv', '.json'].includes(ext) || mimeType.startsWith('text/')) {
      const text = fs.readFileSync(filePath, 'utf-8').replace(/\r\n/g, '\n').trim();
      return { text, pageCount: 1, warning: '' };
    }

    return {
      text: '',
      pageCount: 0,
      warning: `Automatic text extraction is supported for PDF, TXT, and MD files. Uploaded ${ext || 'file'} was saved; paste reference text if needed for AI grounding.`,
    };
  } catch (err) {
    return {
      text: '',
      pageCount: 0,
      warning: `Could not extract text automatically (${err.message}). You can paste text manually.`,
    };
  }
}
