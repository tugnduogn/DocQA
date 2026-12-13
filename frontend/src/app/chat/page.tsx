'use client';
export const dynamic = 'force-dynamic';
import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../lib/api';
import { formatBytes } from '../../lib/utils';
import {
  Conversation,
  ConversationDocumentSummary,
  Document,
  Message,
  SourceCitation,
} from '../../types';
import {
  MessageSquare,
  Plus,
  Send,
  Trash2,
  Sparkles,
  FileText,
  ChevronDown,
  ChevronUp,
  Loader2,
  Bot,
  User as UserIcon,
  Upload,
  FolderPlus,
  X,
  Check,
  CheckCircle2,
  AlertCircle,
  Clock,
  Search,
  Paperclip,
} from 'lucide-react';

function ChatPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading } = useAuth();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputQuestion, setInputQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [expandedSourceIndex, setExpandedSourceIndex] = useState<{ [msgId: string]: number | null }>({});

  // Modal chọn tài liệu từ thư viện
  const [showLibraryModal, setShowLibraryModal] = useState(false);
  const [libraryDocs, setLibraryDocs] = useState<Document[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [selectedLibraryDocIds, setSelectedLibraryDocIds] = useState<string[]>([]);
  const [attachingLibraryDocs, setAttachingLibraryDocs] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLoading && !user) {
      router.push('/login');
    }
  }, [user, isLoading, router]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, sending]);

  const getConversationDocs = (conv?: Conversation | null): ConversationDocumentSummary[] => {
    if (!conv) return [];
    if (conv.documents && conv.documents.length > 0) return conv.documents;
    if (conv.document) return [conv.document];
    return [];
  };

  const updateConversationDocsInState = (
    convId: string,
    docs: ConversationDocumentSummary[]
  ) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, documents: docs } : c))
    );
  };

  // Lấy danh sách cuộc trò chuyện
  const fetchConversations = async () => {
    try {
      const res = await api.get('/chat/conversations');
      const list: Conversation[] = res.data.data;
      setConversations(list);

      const queryId = searchParams.get('id');
      if (queryId && list.some((c) => c.id === queryId)) {
        setActiveConversationId(queryId);
      } else if (list.length > 0 && !activeConversationId) {
        setActiveConversationId(list[0].id);
      }
    } catch (err) {
      console.error('Lỗi lấy danh sách cuộc trò chuyện:', err);
    } finally {
      setLoadingConversations(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchConversations();
    }
  }, [user]);

  // Lấy tin nhắn và tài liệu của cuộc trò chuyện đang chọn
  useEffect(() => {
    setChatError(null);
    if (!activeConversationId) {
      setMessages([]);
      return;
    }

    const fetchMessages = async () => {
      setLoadingMessages(true);
      try {
        const res = await api.get(`/chat/conversations/${activeConversationId}`);
        const convData: Conversation = res.data.data;
        setMessages(convData.messages || []);
        updateConversationDocsInState(
          activeConversationId,
          getConversationDocs(convData)
        );
      } catch (err) {
        console.error('Lỗi lấy tin nhắn:', err);
      } finally {
        setLoadingMessages(false);
      }
    };

    fetchMessages();
  }, [activeConversationId]);

  const activeConv = conversations.find((c) => c.id === activeConversationId);
  const attachedDocs = getConversationDocs(activeConv);
  const hasProcessingDocs = attachedDocs.some(
    (d) => d.status === 'PENDING' || d.status === 'PROCESSING'
  );
  const hasReadyDocs = attachedDocs.some((d) => d.status === 'COMPLETED');

  // Tự động polling trạng thái tài liệu đang xử lý trong cuộc trò chuyện hiện tại
  useEffect(() => {
    if (!activeConversationId || !hasProcessingDocs) return;

    const interval = setInterval(async () => {
      try {
        const res = await api.get(`/chat/conversations/${activeConversationId}`);
        const convData: Conversation = res.data.data;
        updateConversationDocsInState(
          activeConversationId,
          getConversationDocs(convData)
        );
      } catch (err) {
        console.error('Lỗi cập nhật trạng thái tài liệu:', err);
      }
    }, 3500);

    return () => clearInterval(interval);
  }, [activeConversationId, hasProcessingDocs]);

  // Đảm bảo có cuộc trò chuyện đang chọn trước khi tải/gắn tài liệu
  const ensureActiveConversation = async (): Promise<string | null> => {
    if (activeConversationId) return activeConversationId;
    try {
      const newConvRes = await api.post('/chat/conversations', {
        title: 'Cuộc trò chuyện mới',
      });
      const newConv: Conversation = newConvRes.data.data;
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(newConv.id);
      return newConv.id;
    } catch {
      setChatError('Không thể tạo cuộc trò chuyện mới.');
      return null;
    }
  };

  // Tạo cuộc trò chuyện mới
  const handleCreateNewChat = async () => {
    setChatError(null);
    try {
      const res = await api.post('/chat/conversations', {
        title: 'Cuộc trò chuyện mới',
      });
      const newConv: Conversation = res.data.data;
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(newConv.id);
    } catch {
      setChatError('Không thể tạo cuộc trò chuyện mới.');
    }
  };

  // Xóa cuộc trò chuyện
  const handleDeleteConversation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm('Bạn có chắc chắn muốn xóa cuộc trò chuyện này?')) return;

    try {
      await api.delete(`/chat/conversations/${id}`);
      const remaining = conversations.filter((c) => c.id !== id);
      setConversations(remaining);
      if (activeConversationId === id) {
        setActiveConversationId(remaining.length > 0 ? remaining[0].id : null);
      }
    } catch {
      setChatError('Không thể xóa cuộc trò chuyện.');
    }
  };

  // Tải lên tài liệu mới trực tiếp cho cuộc trò chuyện hiện tại
  const handleUploadToConversation = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'pdf' && ext !== 'docx') {
      setChatError('Chỉ chấp nhận file định dạng PDF (.pdf) hoặc Word (.docx).');
      return;
    }

    setChatError(null);
    setUploadingDoc(true);

    try {
      const convId = await ensureActiveConversation();
      if (!convId) return;

      const formData = new FormData();
      formData.append('file', file);
      formData.append('conversationId', convId);

      const uploadRes = await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const uploadedDoc: Document = uploadRes.data.data;

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const currentDocs = getConversationDocs(c);
          if (currentDocs.some((d) => d.id === uploadedDoc.id)) return c;
          return { ...c, documents: [...currentDocs, uploadedDoc] };
        })
      );
    } catch (err: any) {
      setChatError(err.response?.data?.message || 'Tải tài liệu lên thất bại.');
    } finally {
      setUploadingDoc(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Mở modal chọn tài liệu từ thư viện cá nhân
  const handleOpenLibraryModal = async () => {
    setChatError(null);
    setShowLibraryModal(true);
    setSelectedLibraryDocIds([]);
    setLibrarySearch('');
    setLoadingLibrary(true);
    try {
      const res = await api.get('/documents');
      setLibraryDocs(res.data.data || []);
    } catch {
      setChatError('Không thể tải danh sách tài liệu từ thư viện.');
    } finally {
      setLoadingLibrary(false);
    }
  };

  const toggleSelectLibraryDoc = (docId: string) => {
    setSelectedLibraryDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  // Xác nhận thêm tài liệu từ thư viện vào cuộc trò chuyện
  const handleConfirmAttachFromLibrary = async () => {
    if (selectedLibraryDocIds.length === 0) return;

    setAttachingLibraryDocs(true);
    setChatError(null);

    try {
      if (!activeConversationId) {
        const res = await api.post('/chat/conversations', {
          title: 'Cuộc trò chuyện mới',
          documentIds: selectedLibraryDocIds,
        });
        const newConv: Conversation = res.data.data;
        setConversations((prev) => [newConv, ...prev]);
        setActiveConversationId(newConv.id);
      } else {
        const res = await api.post(`/chat/conversations/${activeConversationId}/documents`, {
          documentIds: selectedLibraryDocIds,
        });
        updateConversationDocsInState(activeConversationId, res.data.data || []);
      }
      setShowLibraryModal(false);
    } catch (err: any) {
      setChatError(
        err.response?.data?.message || 'Không thể thêm tài liệu vào cuộc trò chuyện.'
      );
    } finally {
      setAttachingLibraryDocs(false);
    }
  };

  // Gỡ tài liệu khỏi cuộc trò chuyện (giữ lại trong thư viện)
  const handleDetachDocument = async (documentId: string) => {
    if (!activeConversationId) return;
    setChatError(null);

    try {
      const res = await api.delete(
        `/chat/conversations/${activeConversationId}/documents/${documentId}`
      );
      updateConversationDocsInState(activeConversationId, res.data.data || []);
    } catch (err: any) {
      setChatError(err.response?.data?.message || 'Không thể gỡ tài liệu khỏi cuộc trò chuyện.');
    }
  };

  // Gửi câu hỏi
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputQuestion.trim() || sending) return;

    setChatError(null);

    let targetConvId = activeConversationId;
    if (!targetConvId) {
      targetConvId = await ensureActiveConversation();
      if (!targetConvId) return;
    }

    const questionText = inputQuestion.trim();
    setInputQuestion('');
    setSending(true);

    const tempUserMsg: Message = {
      id: `temp-${Date.now()}`,
      conversationId: targetConvId,
      role: 'USER',
      content: questionText,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const res = await api.post(`/chat/conversations/${targetConvId}/messages`, {
        question: questionText,
      });

      const { userMessage, assistantMessage } = res.data.data;

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempUserMsg.id),
        userMessage,
        assistantMessage,
      ]);

      fetchConversations();
    } catch (err: any) {
      setMessages((prev) => prev.filter((m) => m.id !== tempUserMsg.id));
      setInputQuestion(questionText);
      setChatError(err.response?.data?.message || 'Có lỗi xảy ra khi xử lý câu hỏi.');
    } finally {
      setSending(false);
    }
  };

  const toggleSource = (msgId: string, idx: number) => {
    setExpandedSourceIndex((prev) => ({
      ...prev,
      [msgId]: prev[msgId] === idx ? null : idx,
    }));
  };

  const filteredLibraryDocs = libraryDocs.filter((doc) => {
    const keyword = librarySearch.trim().toLowerCase();
    if (!keyword) return true;
    return (
      doc.title.toLowerCase().includes(keyword) ||
      doc.fileName.toLowerCase().includes(keyword)
    );
  });

  if (isLoading || !user) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="flex flex-1 h-[calc(100vh-4rem)] overflow-hidden">
      {/* Hidden File Input for Direct Chat Upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) {
            handleUploadToConversation(e.target.files[0]);
          }
        }}
      />

      {/* Sidebar: Danh sách cuộc trò chuyện */}
      <aside className="w-80 flex-shrink-0 border-r border-slate-200 bg-white flex flex-col">
        <div className="p-4 border-b border-slate-100">
          <button
            onClick={handleCreateNewChat}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 px-4 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Cuộc trò chuyện mới</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {loadingConversations ? (
            <div className="flex h-20 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
            </div>
          ) : conversations.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-8">
              Chưa có cuộc trò chuyện nào. Bấm nút phía trên để bắt đầu!
            </p>
          ) : (
            conversations.map((c) => {
              const docCount = getConversationDocs(c).length;
              return (
                <div
                  key={c.id}
                  onClick={() => setActiveConversationId(c.id)}
                  className={`group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm cursor-pointer transition-colors ${
                    activeConversationId === c.id
                      ? 'bg-indigo-50 text-indigo-900 font-medium'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <MessageSquare
                      className={`h-4 w-4 flex-shrink-0 ${
                        activeConversationId === c.id ? 'text-indigo-600' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="truncate">{c.title}</div>
                      {docCount > 0 && (
                        <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <FileText className="h-3 w-3" />
                          <span>{docCount} tài liệu</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={(e) => handleDeleteConversation(e, c.id)}
                    title="Xóa hội thoại"
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-500 rounded transition-opacity"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Chat Area */}
      <section className="flex-1 flex flex-col bg-slate-50 overflow-hidden">
        {/* Chat Header + Conversation Documents Bar */}
        <div className="border-b border-slate-200 bg-white/90 backdrop-blur-md px-6 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-800 truncate">
                {activeConv ? activeConv.title : 'DocQA Chatbot'}
              </h2>
              <p className="text-xs text-slate-400">
                {attachedDocs.length > 0
                  ? `Chỉ hỏi đáp trên ${attachedDocs.length} tài liệu thuộc cuộc trò chuyện này`
                  : 'Chưa gắn tài liệu nào — tài liệu ở các cuộc trò chuyện khác được tách biệt'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingDoc}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50 transition-colors"
              >
                {uploadingDoc ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{uploadingDoc ? 'Đang tải...' : 'Tải file lên'}</span>
              </button>

              <button
                type="button"
                onClick={handleOpenLibraryModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>Thêm từ thư viện</span>
              </button>
            </div>
          </div>

          {/* Attached Documents Chips */}
          {attachedDocs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {attachedDocs.map((doc) => (
                <div
                  key={doc.id}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs border ${
                    doc.status === 'FAILED'
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : doc.status === 'PENDING' || doc.status === 'PROCESSING'
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-indigo-50/70 border-indigo-200 text-indigo-800'
                  }`}
                  title={doc.errorMessage || doc.fileName}
                >
                  {doc.status === 'PROCESSING' || doc.status === 'PENDING' ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : doc.status === 'FAILED' ? (
                    <AlertCircle className="h-3 w-3" />
                  ) : (
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  )}

                  <span className="max-w-[200px] truncate font-medium">{doc.title}</span>

                  {(doc.status === 'PENDING' || doc.status === 'PROCESSING') && (
                    <span className="text-[10px] opacity-80">(Đang xử lý)</span>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDetachDocument(doc.id)}
                    title="Gỡ khỏi cuộc trò chuyện (vẫn giữ trong thư viện)"
                    className="ml-0.5 rounded-full p-0.5 hover:bg-black/10 transition-colors"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Inline Error Banner */}
        {chatError && (
          <div className="mx-6 mt-3 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              <span>{chatError}</span>
            </div>
            <button
              type="button"
              onClick={() => setChatError(null)}
              className="p-0.5 hover:bg-red-100 rounded"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {loadingMessages ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center max-w-md mx-auto">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 shadow-sm mb-4">
                <Sparkles className="h-7 w-7" />
              </div>
              <h3 className="text-base font-semibold text-slate-800">
                {attachedDocs.length === 0
                  ? 'Thêm tài liệu vào cuộc trò chuyện này'
                  : 'Sẵn sàng hỏi đáp trên tài liệu đã chọn'}
              </h3>
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                {attachedDocs.length === 0
                  ? 'Mỗi cuộc trò chuyện chỉ tìm kiếm trên các tài liệu được tải lên tại đây hoặc do bạn chủ động thêm từ thư viện.'
                  : 'Hệ thống RAG sẽ tìm kiếm các đoạn văn bản liên quan trong các tài liệu thuộc cuộc trò chuyện này và trả lời kèm trích dẫn.'}
              </p>

              {attachedDocs.length === 0 && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingDoc}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Tải PDF / DOCX lên</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenLibraryModal}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 shadow-sm transition-colors"
                  >
                    <FolderPlus className="h-4 w-4" />
                    <span>Chọn từ thư viện</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'USER';
              const sources = (msg.sources as SourceCitation[]) || [];

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 max-w-3xl ${
                    isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'
                  }`}
                >
                  {/* Avatar */}
                  <div
                    className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl text-xs font-semibold shadow-sm ${
                      isUser
                        ? 'bg-indigo-600 text-white'
                        : 'bg-gradient-to-tr from-violet-600 to-indigo-600 text-white'
                    }`}
                  >
                    {isUser ? <UserIcon className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </div>

                  {/* Bubble Content */}
                  <div className="space-y-2 max-w-[85%]">
                    <div
                      className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                        isUser
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white text-slate-800 border border-slate-200'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    </div>

                    {/* Citations / Sources Accordion */}
                    {!isUser && sources.length > 0 && (
                      <div className="rounded-xl border border-slate-200 bg-white/70 p-3 text-xs space-y-2">
                        <div className="font-semibold text-slate-600 flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5 text-indigo-600" />
                          <span>Nguồn tài liệu trích dẫn ({sources.length}):</span>
                        </div>

                        <div className="space-y-1.5">
                          {sources.map((src, idx) => {
                            const isExpanded = expandedSourceIndex[msg.id] === idx;
                            const matchPercent = Math.round(src.similarity * 100);

                            return (
                              <div
                                key={src.chunkId || idx}
                                className="rounded-lg border border-slate-200 bg-slate-50/70 p-2"
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleSource(msg.id, idx)}
                                  className="flex w-full items-center justify-between font-medium text-slate-700 hover:text-indigo-600 text-left"
                                >
                                  <span className="truncate">
                                    [Trích dẫn {idx + 1}] {src.documentTitle}
                                    {src.pageNumber ? ` • Trang ${src.pageNumber}` : ''}
                                  </span>
                                  <div className="flex items-center gap-2 flex-shrink-0">
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 font-semibold">
                                      {matchPercent}% khớp
                                    </span>
                                    {isExpanded ? (
                                      <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                                    ) : (
                                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                                    )}
                                  </div>
                                </button>

                                {isExpanded && (
                                  <p className="mt-2 text-slate-600 text-[11px] leading-relaxed border-t border-slate-200 pt-2 italic">
                                    "{src.content}"
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex gap-3 max-w-3xl mr-auto">
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-600 text-white shadow-sm">
                <Bot className="h-4 w-4" />
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 shadow-sm flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                <span>Đang tìm kiếm tài liệu tương đồng và sinh câu trả lời...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="p-4 bg-white border-t border-slate-200">
          <form
            onSubmit={handleSendMessage}
            className="mx-auto max-w-3xl flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-100 transition-all shadow-sm"
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingDoc || sending}
              title="Tải file PDF/DOCX vào cuộc trò chuyện này"
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 hover:text-indigo-600 disabled:opacity-40 transition-colors"
            >
              {uploadingDoc ? (
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              ) : (
                <Paperclip className="h-4 w-4" />
              )}
            </button>

            <input
              type="text"
              value={inputQuestion}
              onChange={(e) => setInputQuestion(e.target.value)}
              placeholder={
                attachedDocs.length === 0
                  ? 'Hãy tải lên hoặc thêm tài liệu vào cuộc trò chuyện để bắt đầu...'
                  : hasReadyDocs
                    ? 'Đặt câu hỏi về các tài liệu trong cuộc trò chuyện này...'
                    : 'Tài liệu đang được xử lý, vui lòng đợi hoàn tất...'
              }
              disabled={sending}
              className="flex-1 bg-transparent px-1 text-sm text-slate-800 placeholder-slate-400 focus:outline-none disabled:opacity-50"
            />

            <button
              type="submit"
              disabled={!inputQuestion.trim() || sending || !hasReadyDocs}
              title={
                !hasReadyDocs
                  ? 'Cần ít nhất 1 tài liệu đã xử lý xong trong cuộc trò chuyện này'
                  : 'Gửi câu hỏi'
              }
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 disabled:opacity-40 transition-all"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        </div>
      </section>

      {/* Modal chọn tài liệu từ thư viện */}
      {showLibraryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Thêm tài liệu từ thư viện
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chọn các tài liệu bạn muốn dùng thêm trong cuộc trò chuyện này.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLibraryModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-slate-100">
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  placeholder="Tìm kiếm theo tên tài liệu..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {loadingLibrary ? (
                <div className="flex h-32 items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
                </div>
              ) : filteredLibraryDocs.length === 0 ? (
                <div className="text-center py-8 text-sm text-slate-500">
                  Không tìm thấy tài liệu nào trong thư viện.
                </div>
              ) : (
                filteredLibraryDocs.map((doc) => {
                  const alreadyAttached = attachedDocs.some((d) => d.id === doc.id);
                  const isSelected = selectedLibraryDocIds.includes(doc.id);

                  return (
                    <button
                      key={doc.id}
                      type="button"
                      disabled={alreadyAttached}
                      onClick={() => toggleSelectLibraryDoc(doc.id)}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                        alreadyAttached
                          ? 'border-slate-100 bg-slate-50 opacity-60 cursor-not-allowed'
                          : isSelected
                            ? 'border-indigo-500 bg-indigo-50/60'
                            : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-bold uppercase text-indigo-600">
                          {doc.fileType}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-800 truncate">
                            {doc.title}
                          </div>
                          <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                            <span>{formatBytes(doc.fileSize)}</span>
                            <span>•</span>
                            {doc.status === 'COMPLETED' ? (
                              <span className="text-emerald-600 font-medium">Sẵn sàng</span>
                            ) : doc.status === 'FAILED' ? (
                              <span className="text-red-600 font-medium">Lỗi xử lý</span>
                            ) : (
                              <span className="text-amber-600 font-medium flex items-center gap-1">
                                <Clock className="h-3 w-3" /> Đang xử lý
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex-shrink-0">
                        {alreadyAttached ? (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-200 text-slate-600">
                            Đã thêm
                          </span>
                        ) : (
                          <div
                            className={`h-5 w-5 rounded-md border flex items-center justify-center ${
                              isSelected
                                ? 'bg-indigo-600 border-indigo-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="h-3.5 w-3.5" />}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setShowLibraryModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70 transition-colors"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={selectedLibraryDocIds.length === 0 || attachingLibraryDocs}
                onClick={handleConfirmAttachFromLibrary}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40 transition-colors"
              >
                {attachingLibraryDocs && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  Thêm vào cuộc trò chuyện
                  {selectedLibraryDocIds.length > 0 ? ` (${selectedLibraryDocIds.length})` : ''}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default function ChatPage() {
  return (
    <Suspense fallback={
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    }>
      <ChatPageContent />
    </Suspense>
  );
}
