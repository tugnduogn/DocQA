'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../lib/api';
import { Document } from '../../types';
import { formatBytes, formatDate } from '../../lib/utils';
import {
  UploadCloud,
  FileText,
  Trash2,
  MessageSquare,
  CheckCircle2,
  Clock,
  Loader2,
  AlertCircle,
  FileUp,
} from 'lucide-react';

export default function DocumentsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLoading && !user) {
      router.push('/login');
    }
  }, [user, isLoading, router]);

  const fetchDocuments = async () => {
    try {
      const res = await api.get('/documents');
      setDocuments(res.data.data);
    } catch (err: any) {
      console.error('Lỗi lấy tài liệu:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchDocuments();
    }
  }, [user]);

  // Tự động kiểm tra trạng thái mỗi 4 giây nếu có tài liệu đang xử lý
  useEffect(() => {
    const hasProcessing = documents.some(
      (d) => d.status === 'PENDING' || d.status === 'PROCESSING'
    );

    if (hasProcessing) {
      const interval = setInterval(fetchDocuments, 4000);
      return () => clearInterval(interval);
    }
  }, [documents]);

  const handleUpload = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'pdf' && ext !== 'docx') {
      setError('Chỉ chấp nhận file định dạng PDF (.pdf) hoặc Word (.docx).');
      return;
    }

    setError(null);
    setUploading(true);

    const formData = new FormData();
    formData.append('file', file);

    try {
      await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await fetchDocuments();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Tải file lên thất bại.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleUpload(e.dataTransfer.files[0]);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa tài liệu này và toàn bộ dữ liệu vector liên quan?')) {
      return;
    }

    try {
      await api.delete(`/documents/${id}`);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
    } catch (err: any) {
      alert(err.response?.data?.message || 'Xóa tài liệu thất bại.');
    }
  };

  const handleStartChatWithDoc = async (documentId: string, title: string) => {
    try {
      const res = await api.post('/chat/conversations', {
        title: `Hỏi đáp: ${title}`,
        documentId,
      });
      router.push(`/chat?id=${res.data.data.id}`);
    } catch (err: any) {
      alert('Không thể tạo cuộc trò chuyện với tài liệu này.');
    }
  };

  if (isLoading || !user) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl w-full px-4 sm:px-6 py-8 space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Thư viện tài liệu
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Quản lý tất cả tài liệu PDF/DOCX đã tải lên. Tài liệu được tải trong cuộc trò chuyện nào sẽ chỉ dùng trong cuộc trò chuyện đó, trừ khi bạn chủ động thêm từ thư viện này.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-600 border border-red-200">
          <AlertCircle className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Drag & Drop Upload Zone */}
      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition-all ${
          dragActive
            ? 'border-indigo-600 bg-indigo-50/50 scale-[1.01]'
            : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/50 shadow-sm'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files[0]) {
              handleUpload(e.target.files[0]);
            }
          }}
        />

        {uploading ? (
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
            <p className="text-sm font-semibold text-slate-700">
              Đang tải lên và đưa vào hàng đợi BullMQ...
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <UploadCloud className="h-7 w-7" />
            </div>
            <div>
              <p className="text-base font-semibold text-slate-800">
                Kéo thả file vào đây hoặc <span className="text-indigo-600 hover:underline">chọn từ máy tính</span>
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Hỗ trợ định dạng PDF (.pdf) hoặc Word (.docx) tối đa 20MB
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Document List */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
          <FileText className="h-5 w-5 text-indigo-600" />
          <span>Danh sách tài liệu ({documents.length})</span>
        </h2>

        {loading ? (
          <div className="flex h-32 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
            <FileUp className="mx-auto h-12 w-12 text-slate-300" />
            <h3 className="mt-4 text-base font-medium text-slate-800">Chưa có tài liệu nào</h3>
            <p className="mt-1 text-sm text-slate-400">
              Hãy tải lên tài liệu đầu tiên của bạn để bắt đầu hỏi đáp.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition-shadow"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-slate-100 text-indigo-600 font-bold text-xs uppercase">
                        {doc.fileType}
                      </div>
                      <div>
                        <h4 className="font-semibold text-slate-800 text-sm line-clamp-1" title={doc.title}>
                          {doc.title}
                        </h4>
                        <span className="text-xs text-slate-400">
                          {formatBytes(doc.fileSize)} • {formatDate(doc.createdAt)}
                        </span>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <div>
                      {doc.status === 'COMPLETED' && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Sẵn sàng ({doc.totalChunks} chunks)</span>
                        </span>
                      )}
                      {doc.status === 'PROCESSING' && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 border border-blue-200">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Đang vector hóa...</span>
                        </span>
                      )}
                      {doc.status === 'PENDING' && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 border border-amber-200">
                          <Clock className="h-3.5 w-3.5" />
                          <span>Đang chờ hàng đợi</span>
                        </span>
                      )}
                      {doc.status === 'FAILED' && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200" title={doc.errorMessage || ''}>
                          <AlertCircle className="h-3.5 w-3.5" />
                          <span>Lỗi xử lý</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
                  <button
                    onClick={() => handleStartChatWithDoc(doc.id, doc.title)}
                    disabled={doc.status !== 'COMPLETED'}
                    className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 disabled:opacity-40 transition-colors"
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>Hỏi đáp tài liệu này</span>
                  </button>

                  <button
                    onClick={() => handleDelete(doc.id)}
                    title="Xóa tài liệu"
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
