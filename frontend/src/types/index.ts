export type Role = 'USER' | 'ADMIN';

export type DocumentStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type MessageRole = 'USER' | 'ASSISTANT';

export interface User {
  id: string;
  email: string;
  fullName?: string | null;
  role: Role;
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    documents: number;
    conversations: number;
  };
}

export interface Document {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  status: DocumentStatus;
  errorMessage?: string | null;
  totalChunks: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDocumentSummary {
  id: string;
  title: string;
  fileName: string;
  fileType?: string;
  fileSize?: number;
  status?: DocumentStatus;
  errorMessage?: string | null;
  totalChunks?: number;
}

export interface SourceCitation {
  chunkId: string;
  documentTitle: string;
  pageNumber: number | null;
  content: string;
  similarity: number;
}

export interface Message {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  sources?: SourceCitation[] | null;
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  documentId?: string | null;
  document?: ConversationDocumentSummary | null;
  documents?: ConversationDocumentSummary[];
  createdAt: string;
  updatedAt: string;
  messages?: Message[];
  _count?: {
    messages: number;
  };
}
