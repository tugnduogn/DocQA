import Link from 'next/link';
import { Sparkles, FileText, Database, ShieldCheck, ArrowRight, Bot, Zap } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="flex-1 flex flex-col justify-center items-center py-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto text-center space-y-12">
      {/* Hero Badge */}
      <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold shadow-sm">
        <Sparkles className="h-4 w-4" />
        <span>Hệ thống RAG & Mô hình Ngôn ngữ Lớn (LLM)</span>
      </div>

      {/* Hero Title */}
      <div className="space-y-4 max-w-3xl">
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
          Hỏi đáp tài liệu thông minh với{' '}
          <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">
            Kiến trúc RAG & pgvector
          </span>
        </h1>
        <p className="text-lg text-slate-600 leading-relaxed">
          Tải lên tài liệu PDF hoặc DOCX, hệ thống sẽ tự động trích xuất nội dung, chia nhỏ văn bản và tạo Vector Embedding. Đặt câu hỏi bằng ngôn ngữ tự nhiên để nhận câu trả lời chính xác kèm dẫn chứng trang tài liệu.
        </p>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Link
          href="/chat"
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:shadow-xl transition-all"
        >
          <span>Trải nghiệm hỏi đáp ngay</span>
          <ArrowRight className="h-5 w-5" />
        </Link>
        <Link
          href="/documents"
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
        >
          <FileText className="h-5 w-5 text-indigo-600" />
          <span>Quản lý tài liệu</span>
        </Link>
      </div>

      {/* Feature Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full text-left pt-12 border-t border-slate-200">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 mb-4">
            <Database className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">PostgreSQL & pgvector</h3>
          <p className="mt-2 text-sm text-slate-500 leading-relaxed">
            Lưu trữ vector embedding 768 chiều và tìm kiếm tương đồng ngữ nghĩa bằng Cosine Similarity tốc độ cao.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600 mb-4">
            <Zap className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">BullMQ & Redis Queue</h3>
          <p className="mt-2 text-sm text-slate-500 leading-relaxed">
            Hàng đợi xử lý bất đồng bộ các tác vụ nặng: parse file PDF/DOCX, chia chunk và tính toán vector ngầm không gây nghẽn API.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 mb-4">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Trích dẫn minh bạch (Citations)</h3>
          <p className="mt-2 text-sm text-slate-500 leading-relaxed">
            Mỗi câu trả lời từ AI đều đính kèm nguồn trích dẫn cụ thể (tên file, số trang, tỷ lệ tương đồng) giúp kiểm chứng dễ dàng.
          </p>
        </div>
      </div>
    </div>
  );
}
