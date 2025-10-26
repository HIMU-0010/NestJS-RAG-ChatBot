import { Logger } from '@nestjs/common';

const logger = new Logger('TextChunker');

export interface TextChunk {
  content: string;
  index: number;
  tokenCount: number;
}

/**
 * Split text into chunks with overlap
 * @param text - Full text to chunk
 * @param chunkSize - Max characters per chunk
 * @param overlap - Characters to overlap between chunks
 * @returns Array of text chunks
 */
export function chunkText(
  text: string,
  chunkSize: number = 500,
  overlap: number = 50,
): TextChunk[] {
  logger.debug(
    `Chunking text (length: ${text.length}, size: ${chunkSize}, overlap: ${overlap})`,
  );

  const chunks: TextChunk[] = [];
  let startIndex = 0;
  let chunkIndex = 0;

  while (startIndex < text.length) {
    // Calculate end index
    let endIndex = startIndex + chunkSize;

    // If this is not the last chunk, try to break at sentence boundary
    if (endIndex < text.length) {
      // Look for sentence endings: . ! ? followed by space
      const sentenceEnd = text
        .substring(startIndex, endIndex)
        .lastIndexOf('. ');
      const questionEnd = text
        .substring(startIndex, endIndex)
        .lastIndexOf('? ');
      const exclamationEnd = text
        .substring(startIndex, endIndex)
        .lastIndexOf('! ');

      const lastSentenceEnd = Math.max(
        sentenceEnd,
        questionEnd,
        exclamationEnd,
      );

      if (lastSentenceEnd > 0) {
        endIndex = startIndex + lastSentenceEnd + 1;
      }
    }

    // Extract chunk
    const content = text.substring(startIndex, endIndex).trim();

    if (content.length > 0) {
      chunks.push({
        content,
        index: chunkIndex,
        tokenCount: estimateTokenCount(content),
      });
      chunkIndex++;
    }

    // Move to next chunk with overlap
    startIndex = endIndex - overlap;

    // Prevent infinite loop
    if (startIndex <= endIndex - chunkSize) {
      startIndex = endIndex;
    }
  }

  logger.debug(`Created ${chunks.length} chunks`);
  return chunks;
}

/**
 * Estimate token count (rough approximation)
 * @param text - Text to estimate
 * @returns Estimated token count
 */
function estimateTokenCount(text: string): number {
  // Rough estimate: ~4 characters per token
  return Math.ceil(text.length / 4);
}
