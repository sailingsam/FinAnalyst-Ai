'use client';

import { useState, useRef, useEffect } from 'react';
import { chatApi } from '@/lib/api';
import { Message, ChunkReference } from '@/types';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Send, Loader2, FileText, Clock, Coins } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface ChatWindowProps {
  companyId: string;
  companyName: string;
  documentId?: string;
  initialMessages?: Message[];
  conversationId?: string;
}

export function ChatWindow({
  companyId,
  companyName,
  documentId,
  initialMessages = [],
  conversationId: initialConvId,
}: ChatWindowProps) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [convId, setConvId] = useState(initialConvId);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || loading) return;

    const userMessage: Message = {
      id: `temp-${Date.now()}`,
      conversation_id: convId || '',
      role: 'user',
      content: input,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setLoading(true);

    try {
      const { data } = await chatApi.sendMessage({
        company_id: companyId,
        message: input,
        conversation_id: convId,
        document_id: documentId,
      });

      setConvId(data.conversation_id);

      const assistantMessage: Message = {
        id: data.message.id,
        conversation_id: data.conversation_id,
        role: 'assistant',
        content: data.message.content,
        chunk_references: data.message.chunk_references,
        token_usage: data.message.token_usage,
        model: data.message.model,
        latency_ms: data.message.latency_ms,
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error: any) {
      const errorMessage: Message = {
        id: `error-${Date.now()}`,
        conversation_id: convId || '',
        role: 'assistant',
        content: 'Sorry, something went wrong. Please try again.',
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b px-4 py-3">
        <h3 className="font-semibold">{companyName}</h3>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          {documentId ? (
            <>
              <FileText className="h-3 w-3" />
              <span>Chatting with document (RAG mode)</span>
            </>
          ) : (
            <span>Chatting with financial data (API mode)</span>
          )}
        </div>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 p-4" ref={scrollRef}>
        <div className="space-y-4">
          {messages.length === 0 && (
            <div className="flex h-64 items-center justify-center text-center text-muted-foreground">
              <div>
                <p className="text-lg font-medium">Start a conversation</p>
                <p className="text-sm">
                  Ask anything about {companyName}&apos;s financial performance
                </p>
                <div className="mt-4 space-y-1 text-xs">
                  <p>Try: &quot;What is the total revenue trend?&quot;</p>
                  <p>Try: &quot;Compare assets vs liabilities over the years&quot;</p>
                  <p>Try: &quot;What is the debt-to-equity ratio?&quot;</p>
                </div>
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] rounded-lg px-4 py-3 ${
                  msg.role === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-card border'
                }`}
              >
                {msg.role === 'user' ? (
                  <div className="whitespace-pre-wrap text-sm">{msg.content}</div>
                ) : (
                  <div className="text-sm prose prose-sm max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0 prose-headings:my-2 prose-table:my-2">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {msg.content}
                    </ReactMarkdown>
                  </div>
                )}

                {/* References - deduplicated by page */}
                {msg.chunk_references && msg.chunk_references.length > 0 && (() => {
                  const seenPages = new Set<number | string>();
                  const uniqueRefs = msg.chunk_references.filter((ref: ChunkReference) => {
                    const key = ref.page_number ?? 'unknown';
                    if (seenPages.has(key)) return false;
                    seenPages.add(key);
                    return true;
                  });

                  return (
                    <div className="mt-3 space-y-1 border-t pt-2">
                      <p className="text-xs font-medium opacity-70">Source pages:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {uniqueRefs.map((ref: ChunkReference, i: number) => (
                          <Badge
                            key={i}
                            variant="outline"
                            className="text-xs"
                            title={ref.preview || ''}
                          >
                            Page {ref.page_number || 'N/A'}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Token usage & latency */}
                {msg.token_usage && (
                  <div className="mt-2 flex items-center gap-3 text-xs opacity-50">
                    <span className="flex items-center gap-1">
                      <Coins className="h-3 w-3" />
                      {msg.token_usage.totalTokens} tokens
                    </span>
                    {msg.latency_ms && (
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {(msg.latency_ms / 1000).toFixed(1)}s
                      </span>
                    )}
                    {msg.model && <Badge variant="outline" className="text-xs h-4">{msg.model}</Badge>}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-lg border bg-card px-4 py-3">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Input */}
      <div className="border-t p-4">
        <div className="flex gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Ask about ${companyName}'s financials...`}
            className="min-h-[44px] max-h-32 resize-none"
            rows={1}
          />
          <Button onClick={handleSend} disabled={loading || !input.trim()}>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
