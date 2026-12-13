# DocQA - Hệ Thống Chatbot Hỏi Đáp Tài Liệu Sử Dụng RAG & LLM

Dự án xây dựng hệ thống hỏi đáp tài liệu thông minh theo mô hình Client - Server, sử dụng kiến trúc **Retrieval-Augmented Generation (RAG)** kết hợp với mô hình ngôn ngữ lớn (LLM), cơ sở dữ liệu vector **pgvector** và hàng đợi xử lý bất đồng bộ **BullMQ + Redis**.

---

## 🛠 Công Nghệ Sử Dụng

### Backend
- **Ngôn ngữ & Nền tảng**: Node.js, Express.js, TypeScript
- **Cơ sở dữ liệu**: PostgreSQL + Extension `pgvector`
- **ORM**: Prisma ORM
- **Hàng đợi & Xử lý bất đồng bộ**: Redis, BullMQ
- **Bóc tách văn bản**: `pdf-parse` (PDF kèm số trang), `mammoth` (DOCX)
- **Thuật toán Chunking**: Recursive Character Text Splitter (kèm Overlap)
- **AI & Embedding**: Google Generative AI (`text-embedding-004`, `gemini-1.5-flash`)
- **Bảo mật & Xác thực**: JWT (Access Token & Refresh Token), bcryptjs

### Frontend
- **Framework**: Next.js 14 (App Router), React 18, TypeScript
- **Giao diện**: Tailwind CSS, Lucide React
- **Gọi API**: Axios (tự động đính kèm token và cơ chế tự động refresh token)

---

## Kiến Trúc Hoạt Động Của Hệ Thống

```mermaid
flowchart TD
    subgraph Client [Frontend - Next.js]
        UI[Giao diện Chat & Quản lý Tài liệu]
    end

    subgraph Server [Backend - Express TypeScript]
        API[RESTful API & Auth Middleware]
        Queue[BullMQ Producer]
        Worker[BullMQ Background Worker]
        RAG[RAG Query Engine]
    end

    subgraph Data [Lưu Trữ & Hàng Đợi]
        Redis[(Redis Cache & Queue)]
        Postgres[(PostgreSQL + pgvector)]
    end

    subgraph AI [Dịch Vụ AI - Google Gemini]
        EmbedAPI[Embedding API: text-embedding-004]
        LLM[LLM: gemini-1.5-flash]
    end

    UI -->|Upload file PDF/DOCX| API
    API -->|Đẩy job xử lý ngầm| Queue
    Queue --> Redis
    Worker -->|Lấy job| Redis
    Worker -->|Trích xuất chữ & Chia chunk| Worker
    Worker -->|Tạo Vector 768 chiều| EmbedAPI
    Worker -->|Lưu chunk & vector| Postgres

    UI -->|Đặt câu hỏi| API
    API -->|Chuyển câu hỏi| RAG
    RAG -->|Tạo vector câu hỏi| EmbedAPI
    RAG -->|Cosine Distance <=>| Postgres
    Postgres -->|Top 4 chunks liên quan| RAG
    RAG -->|Prompt: Ngữ cảnh + Câu hỏi| LLM
    LLM -->|Câu trả lời kèm trích dẫn| RAG
    RAG -->|Lưu lịch sử & phản hồi| UI
```

---

## Hướng Dẫn Cài Đặt & Khởi Chạy

### 1. Chuẩn bị biến môi trường (Backend)
Vào thư mục `backend/` và kiểm tra file `.env`:

```env
PORT=5000
NODE_ENV=development

# Chuỗi kết nối PostgreSQL (có hỗ trợ extension vector)
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/docqa_db?schema=public"

# Cấu hình Redis (dùng cho BullMQ)
REDIS_HOST="127.0.0.1"
REDIS_PORT=6379
REDIS_PASSWORD=""

# Cấu hình JWT
JWT_ACCESS_SECRET="docqa_access_secret_key_super_secure_2026"
JWT_REFRESH_SECRET="docqa_refresh_secret_key_super_secure_2026"

# Google Gemini API Key (Lấy miễn phí tại: https://aistudio.google.com/app/apikey)
GEMINI_API_KEY="YOUR_GEMINI_API_KEY_HERE"
```

> **Mẹo nhanh về Database & Redis**:
> - Nếu chưa cài PostgreSQL + pgvector cục bộ, bạn có thể tạo Database miễn phí trên [Supabase](https://supabase.com) hoặc [Neon.tech](https://neon.tech) (đã bật sẵn pgvector 100%).
> - Redis có thể dùng dịch vụ cloud miễn phí [Upstash](https://upstash.com) hoặc cài đặt Redis Server.

### 2. Khởi tạo Cơ sở dữ liệu (Prisma)
Tại thư mục `backend/`, chạy lệnh đồng bộ schema vào PostgreSQL:
```bash
cd backend
npx prisma db push
```

### 3. Khởi chạy Backend
```bash
cd backend
npm run dev
```
Máy chủ backend sẽ chạy tại: `http://localhost:5000`

### 4. Khởi chạy Frontend (Next.js)
Mở một cửa sổ dòng lệnh (terminal) khác:
```bash
cd frontend
npm run dev
```
Giao diện người dùng sẽ chạy tại: `http://localhost:3000`

---

## 📌 Các Tính Năng Đã Hoàn Thiện

1. **Xác thực người dùng**: Đăng ký, đăng nhập, bảo vệ tuyến đường bằng JWT Access & Refresh Token.
2. **Quản lý tài liệu**: Tải lên PDF, Word (.docx), theo dõi trạng thái xử lý ngầm trong hàng đợi BullMQ.
3. **Chunking & Vectorization**: Cắt văn bản theo ngữ nghĩa kèm số trang, tạo embedding vector 768 chiều.
4. **Hỏi đáp thông minh (RAG)**: Tìm kiếm ngữ nghĩa bằng cosine distance, ghép ngữ cảnh và sinh câu trả lời với LLM.
5. **Trích dẫn minh bạch (Citations)**: Hiển thị nguồn trích dẫn từ tài liệu nào, trang số mấy và % độ tương đồng.
