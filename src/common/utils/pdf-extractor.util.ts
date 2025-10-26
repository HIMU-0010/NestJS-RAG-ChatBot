import axios from 'axios';
import { Logger } from '@nestjs/common';

const logger = new Logger('PDFExtractor');

// Minimal types for pdf.js-extract
interface PdfTextItem {
  str: string;
}

interface PdfPage {
  content: PdfTextItem[];
}

interface PdfData {
  pages: PdfPage[];
}

type PDFExtractConstructor = new () => {
  extractBuffer(buffer: Buffer): Promise<PdfData>;
};

/**
 * Extract text from PDF buffer
 * @param buffer - PDF file buffer
 * @returns Extracted text string
 */
export async function extractTextFromPDF(buffer: Buffer): Promise<string> {
  try {
    logger.debug('Extracting text from PDF...');

    // Dynamic import to avoid CommonJS issues. Use a typed assertion so TS
    // understands the constructor shape and we avoid `any` here.
    const pdfModule = (await import('pdf.js-extract')) as unknown as {
      PDFExtract?: PDFExtractConstructor;
      default?: PDFExtractConstructor;
    };

    const PDFExtractCtor = pdfModule.PDFExtract ?? pdfModule.default;
    if (!PDFExtractCtor) {
      throw new Error(
        'PDFExtract constructor not found in pdf.js-extract module',
      );
    }

    const pdfExtract = new PDFExtractCtor();

    const data = await pdfExtract.extractBuffer(buffer);

    logger.debug(`Extracted ${data.pages.length} pages`);

    // Combine all text from all pages
    const text = data.pages
      .map((page) => {
        return page.content.map((item) => item.str).join(' ');
      })
      .join('\n\n');

    // Clean up the text
    const cleanedText = text
      .replace(/\s+/g, ' ') // Remove excessive whitespace
      .replace(/\n{3,}/g, '\n\n') // Limit newlines
      .trim();

    logger.debug(`Extracted ${cleanedText.length} characters`);

    return cleanedText;
  } catch (error: unknown) {
    if (error instanceof Error) {
      logger.error(`Error extracting text from PDF: ${error.message}`);
    } else {
      logger.error('Unknown error extracting text from PDF');
    }
    throw new Error('Failed to extract text from PDF');
  }
}

/**
 * Download PDF from URL
 * @param url - PDF URL
 * @returns PDF buffer
 */
export async function downloadPDF(url: string): Promise<Buffer> {
  try {
    logger.debug(`Downloading PDF from: ${url}`);

    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 30000, // 30 second timeout
    });

    return Buffer.from(response.data);
  } catch (error) {
    logger.error('Error downloading PDF:', error);
    throw new Error('Failed to download PDF');
  }
}
