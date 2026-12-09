// Extracts plain text from an uploaded resume, regardless of format.
const path = require('path');
const mammoth = require('mammoth');
const extractPdfText = require('./pdf-extract');

async function extractResumeText(buffer, originalFilename) {
  const ext = path.extname(originalFilename || '').toLowerCase();

  if (ext === '.pdf') return extractPdfText(buffer);

  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }

  if (ext === '.txt') return buffer.toString('utf-8');

  if (ext === '.doc') {
    throw new Error('Old-format .doc files are not supported. Save it as .docx or PDF and try again.');
  }

  throw new Error('Unsupported file type. Please upload a PDF, DOCX, or TXT file.');
}

module.exports = extractResumeText;
