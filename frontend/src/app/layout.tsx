import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../contexts/AuthContext';
import { Navbar } from '../components/Navbar';

export const metadata: Metadata = {
  title: 'DocQA - Hệ thống Chatbot hỏi đáp tài liệu RAG & LLM',
  description: 'Hỏi đáp trực tiếp trên tài liệu PDF, DOCX với công nghệ RAG, pgvector và LLM',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body className="antialiased min-h-screen flex flex-col font-sans">
        <AuthProvider>
          <Navbar />
          <main className="flex-1 flex flex-col">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
