import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env';

export class GeminiService {
  private genAI: GoogleGenerativeAI | null = null;

  constructor() {
    if (env.GEMINI_API_KEY) {
      this.genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
    }
  }

  private getClient(): GoogleGenerativeAI {
    if (!this.genAI) {
      if (!env.GEMINI_API_KEY) {
        throw new Error('GEMINI_API_KEY chưa được cấu hình trong file .env');
      }
      this.genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
    }
    return this.genAI;
  }

  /**
   * Tạo Vector Embedding cho một đoạn văn bản (dimension = 768)
   */
  async generateEmbedding(text: string): Promise<number[]> {
    const ai = this.getClient();
    const modelName = env.EMBEDDING_MODEL || 'gemini-embedding-001';
    const model = ai.getGenerativeModel({ model: modelName });

    // Cắt giảm text quá dài nếu cần và ép kiểu outputDimensionality về 768
    const result = await model.embedContent({
      content: { parts: [{ text }], role: 'user' },
      outputDimensionality: 768,
    } as any);

    return result.embedding.values;
  }

  /**
   * Tạo Vector Embedding cho nhiều đoạn văn bản theo batch
   */
  async generateEmbeddingsBatch(texts: string[], batchSize = 10): Promise<number[][]> {
    const embeddings: number[][] = [];

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const batchPromises = batch.map((text) => this.generateEmbedding(text));
      const batchResults = await Promise.all(batchPromises);
      embeddings.push(...batchResults);
    }

    return embeddings;
  }

  /**
   * Gọi LLM sinh câu trả lời RAG dựa trên ngữ cảnh được truyền vào
   */
  async generateRagAnswer(prompt: string, context: string, chatHistory: { role: 'user' | 'model'; parts: string }[] = []) {
    const ai = this.getClient();
    const candidateModels = [
      env.LLM_MODEL,
      'gemini-flash-lite-latest',
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash-lite',
    ].filter(Boolean);

    let lastError: any = null;

    for (const modelName of candidateModels) {
      try {
        const model = ai.getGenerativeModel({
          model: modelName,
          systemInstruction: `Bạn là trợ lý AI chuyên nghiệp trả lời câu hỏi dựa trên tài liệu được cung cấp.
QUY TẮC BẮT BUỘC:
1. Chỉ sử dụng thông tin có trong phần [NGỮ CẢNH TÀI LIỆU] dưới đây để trả lời câu hỏi.
2. Nếu ngữ cảnh không có thông tin để trả lời, hãy nói rõ: "Xin lỗi, thông tin bạn hỏi không có trong tài liệu được cung cấp." Không tự ý suy đoán hoặc bịa ra thông tin.
3. Trong câu trả lời, hãy trích dẫn rõ bạn lấy thông tin từ đoạn hoặc trang số mấy (nếu có thông tin trang).
4. Trả lời bằng ngôn ngữ tự nhiên, ngắn gọn, súc tích và chính xác.`,
        });

        const userMessage = `[NGỮ CẢNH TÀI LIỆU]:
${context}

[CÂU HỎI CỦA NGƯỜI DÙNG]:
${prompt}`;

        const chat = model.startChat({
          history: chatHistory.map((h) => ({
            role: h.role,
            parts: [{ text: h.parts }],
          })),
        });

        const result = await chat.sendMessage(userMessage);
        const response = await result.response;
        return response.text();
      } catch (err: any) {
        lastError = err;
        console.warn(`[Gemini LLM] Model ${modelName} gặp lỗi: ${err.message}. Đang thử model dự phòng...`);
      }
    }

    throw lastError || new Error('Không thể tạo câu trả lời từ bất kỳ mô hình LLM nào.');
  }

  /**
   * Hỗ trợ Streaming câu trả lời từ LLM (dùng cho Server-Sent Events)
   */
  async generateRagAnswerStream(prompt: string, context: string, chatHistory: { role: 'user' | 'model'; parts: string }[] = []) {
    const ai = this.getClient();
    const model = ai.getGenerativeModel({
      model: env.LLM_MODEL || 'gemini-flash-lite-latest',
      systemInstruction: `Bạn là trợ lý AI chuyên nghiệp trả lời câu hỏi dựa trên tài liệu được cung cấp.
QUY TẮC BẮT BUỘC:
1. Chỉ sử dụng thông tin có trong phần [NGỮ CẢNH TÀI LIỆU] dưới đây để trả lời câu hỏi.
2. Nếu ngữ cảnh không có thông tin để trả lời, hãy nói rõ: "Xin lỗi, thông tin bạn hỏi không có trong tài liệu được cung cấp." Không tự ý suy đoán hoặc bịa ra thông tin.
3. Trong câu trả lời, hãy trích dẫn rõ bạn lấy thông tin từ đoạn hoặc trang số mấy (nếu có thông tin trang).
4. Trả lời bằng ngôn ngữ tự nhiên, mạch lạc, dễ hiểu.`,
    });

    const userMessage = `[NGỮ CẢNH TÀI LIỆU]:
${context}

[CÂU HỎI CỦA NGƯỜI DÙNG]:
${prompt}`;

    const chat = model.startChat({
      history: chatHistory.map((h) => ({
        role: h.role,
        parts: [{ text: h.parts }],
      })),
    });

    const result = await chat.sendMessageStream(userMessage);
    return result.stream;
  }
}

export const geminiService = new GeminiService();
