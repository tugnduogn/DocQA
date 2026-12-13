import fs from 'fs';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface ExtractedDocument {
  fullText: string;
  pages: ExtractedPage[];
}

export class TextExtractor {
  static async extractFromPdf(filePath: string): Promise<ExtractedDocument> {
    const dataBuffer = fs.readFileSync(filePath);
    const pages: ExtractedPage[] = [];

    // Custom pagerender to capture text per page
    const options = {
      pagerender: (pageData: any) => {
        return pageData.getTextContent().then((textContent: any) => {
          let lastY: number | undefined;
          let text = '';
          for (const item of textContent.items) {
            if (lastY === item.transform[5] || !lastY) {
              text += item.str;
            } else {
              text += '\n' + item.str;
            }
            lastY = item.transform[5];
          }

          pages.push({
            pageNumber: pageData.pageIndex + 1,
            text: text.trim(),
          });

          return text;
        });
      },
    };

    const data = await pdfParse(dataBuffer, options);

    return {
      fullText: data.text.trim(),
      pages: pages.length > 0 ? pages : [{ pageNumber: 1, text: data.text.trim() }],
    };
  }

  static async extractFromDocx(filePath: string): Promise<ExtractedDocument> {
    const result = await mammoth.extractRawText({ path: filePath });
    const fullText = result.value.trim();

    // DOCX does not naturally expose page numbers like PDF, so we treat it as single or paragraph-based
    return {
      fullText,
      pages: [
        {
          pageNumber: 1,
          text: fullText,
        },
      ],
    };
  }

  static async extract(filePath: string, fileType: string): Promise<ExtractedDocument> {
    const normalizedType = fileType.toLowerCase().replace('.', '');
    if (normalizedType === 'pdf') {
      return this.extractFromPdf(filePath);
    } else if (normalizedType === 'docx') {
      return this.extractFromDocx(filePath);
    } else {
      throw new Error(`Định dạng file không được hỗ trợ: ${fileType}`);
    }
  }
}
