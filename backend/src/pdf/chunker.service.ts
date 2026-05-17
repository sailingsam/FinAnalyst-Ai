import { Injectable } from '@nestjs/common';

export interface Chunk {
  content: string;
  chunkIndex: number;
  pageNumber: number | null;
  metadata: Record<string, any>;
}

@Injectable()
export class ChunkerService {
  private readonly CHUNK_SIZE = 4000; // ~1000 tokens
  private readonly CHUNK_OVERLAP = 800; // ~200 tokens overlap

  chunkText(text: string, pageMap?: Map<number, string>): Chunk[] {
    const chunks: Chunk[] = [];

    // If we have page-level text, chunk per page then combine
    if (pageMap && pageMap.size > 0) {
      let chunkIndex = 0;
      for (const [pageNum, pageText] of pageMap) {
        const pageChunks = this.splitTextIntoChunks(pageText);
        for (const chunkContent of pageChunks) {
          chunks.push({
            content: chunkContent,
            chunkIndex: chunkIndex++,
            pageNumber: pageNum,
            metadata: {},
          });
        }
      }
    } else {
      // Chunk the entire text
      const textChunks = this.splitTextIntoChunks(text);
      textChunks.forEach((content, index) => {
        chunks.push({
          content,
          chunkIndex: index,
          pageNumber: null,
          metadata: {},
        });
      });
    }

    return chunks;
  }

  private splitTextIntoChunks(text: string): string[] {
    const chunks: string[] = [];
    if (!text || text.length === 0) return chunks;

    // If entire text fits in one chunk, return it
    if (text.length <= this.CHUNK_SIZE) {
      const trimmed = text.trim();
      if (trimmed.length > 50) chunks.push(trimmed);
      return chunks;
    }

    let start = 0;
    let prevStart = -1;
    let safetyCounter = 0;
    const maxIterations = Math.ceil(text.length / (this.CHUNK_SIZE - this.CHUNK_OVERLAP)) + 10;

    while (start < text.length) {
      // Safety check to prevent infinite loops
      if (safetyCounter++ > maxIterations || start === prevStart) {
        break;
      }
      prevStart = start;

      let end = start + this.CHUNK_SIZE;

      if (end < text.length) {
        // Try to break at a sentence boundary
        const lastPeriod = text.lastIndexOf('.', end);
        const lastNewline = text.lastIndexOf('\n', end);
        const breakPoint = Math.max(lastPeriod, lastNewline);

        if (breakPoint > start + this.CHUNK_SIZE * 0.5) {
          end = breakPoint + 1;
        }
      } else {
        end = text.length;
      }

      const chunk = text.slice(start, end).trim();
      if (chunk.length > 50) {
        chunks.push(chunk);
      }

      // Ensure forward progress: must advance by at least 1
      const nextStart = end - this.CHUNK_OVERLAP;
      if (nextStart <= start) {
        start = start + Math.max(this.CHUNK_SIZE - this.CHUNK_OVERLAP, 1);
      } else {
        start = nextStart;
      }

      if (start >= text.length) break;
    }

    return chunks;
  }
}
