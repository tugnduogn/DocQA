import { ExtractedPage } from './textExtractor';

export interface Chunk {
  chunkIndex: number;
  content: string;
  tokenCount: number;
  pageNumber?: number;
  metadata?: Record<string, any>;
}

export interface SplitterOptions {
  chunkSize?: number;
  chunkOverlap?: number;
}

/**
 * Ước lượng số token cho đoạn văn bản (tương thích tiếng Việt & tiếng Anh)
 */
export function estimateTokenCount(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  // Trung bình ~3.5 ký tự hoặc ~1.35 * số từ cho văn bản tiếng Việt/Anh
  const charBased = Math.ceil(cleaned.length / 3.5);
  const wordBased = Math.ceil(cleaned.split(/\s+/).length * 1.35);
  return Math.max(1, Math.round((charBased + wordBased) / 2));
}

export class RecursiveCharacterTextSplitter {
  private chunkSize: number;
  private chunkOverlap: number;
  private separators: string[];

  constructor(options?: SplitterOptions) {
    this.chunkSize = options?.chunkSize ?? 800;
    this.chunkOverlap = options?.chunkOverlap ?? 150;
    this.separators = ['\n\n', '\n', '. ', '? ', '! ', ' ', ''];
  }

  splitText(text: string): string[] {
    const finalChunks: string[] = [];
    const textLength = text.length;

    if (textLength <= this.chunkSize) {
      if (text.trim().length > 0) {
        finalChunks.push(text.trim());
      }
      return finalChunks;
    }

    const rawPieces = this.splitRecursive(text, this.separators);
    let currentChunk = '';

    for (const piece of rawPieces) {
      if ((currentChunk + piece).length <= this.chunkSize) {
        currentChunk += piece;
      } else {
        if (currentChunk.trim().length > 0) {
          finalChunks.push(currentChunk.trim());
        }

        const overlapStart = Math.max(0, currentChunk.length - this.chunkOverlap);
        const overlapText = currentChunk.substring(overlapStart);

        currentChunk = overlapText + piece;
      }
    }

    if (currentChunk.trim().length > 0) {
      finalChunks.push(currentChunk.trim());
    }

    return finalChunks;
  }

  private splitRecursive(text: string, separators: string[]): string[] {
    if (separators.length === 0 || text.length <= this.chunkSize) {
      return [text];
    }

    const separator = separators[0];
    const nextSeparators = separators.slice(1);

    const parts = separator === '' ? text.split('') : text.split(separator);
    const result: string[] = [];

    for (let i = 0; i < parts.length; i++) {
      let part = parts[i];
      if (separator !== '' && i < parts.length - 1) {
        part += separator;
      }

      if (part.length > this.chunkSize) {
        result.push(...this.splitRecursive(part, nextSeparators));
      } else {
        result.push(part);
      }
    }

    return result;
  }

  splitPages(pages: ExtractedPage[]): Chunk[] {
    const chunks: Chunk[] = [];
    let globalIndex = 0;

    for (const page of pages) {
      if (!page.text || page.text.trim().length === 0) continue;

      const pageChunks = this.splitText(page.text);
      for (const piece of pageChunks) {
        const content = piece.trim();
        if (content.length > 0) {
          chunks.push({
            chunkIndex: globalIndex++,
            content,
            tokenCount: estimateTokenCount(content),
            pageNumber: page.pageNumber,
            metadata: {
              charCount: content.length,
              pageNumber: page.pageNumber,
            },
          });
        }
      }
    }

    return chunks;
  }
}
