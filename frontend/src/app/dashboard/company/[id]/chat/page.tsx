'use client';

import { useState, useEffect, use } from 'react';
import { useSearchParams } from 'next/navigation';
import { companyApi, chatApi } from '@/lib/api';
import { Topbar } from '@/components/layout/Topbar';
import { ChatWindow } from '@/components/chat/ChatWindow';
import { Company, Message } from '@/types';
import { Loader2 } from 'lucide-react';

export default function CompanyChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const searchParams = useSearchParams();
  const documentId = searchParams.get('doc') || undefined;
  const conversationId = searchParams.get('conversation') || undefined;
  const [company, setCompany] = useState<Company | null>(null);
  const [initialMessages, setInitialMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetches: Promise<unknown>[] = [
      companyApi.getById(id).then((res) => setCompany(res.data)),
    ];
    if (conversationId) {
      fetches.push(
        chatApi
          .getMessages(conversationId)
          .then((res) => setInitialMessages(res.data || []))
          .catch((err) => console.error('Failed to load conversation messages:', err)),
      );
    }
    Promise.all(fetches)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [id, conversationId]);

  if (loading) {
    return (
      <>
        <Topbar title="Chat" />
        <div className="flex h-96 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </>
    );
  }

  return (
    <>
      <Topbar title={`Chat - ${company?.name || 'Company'}`} />
      <div className="h-[calc(100vh-3.5rem)]">
        <ChatWindow
          key={conversationId || 'new'}
          companyId={id}
          companyName={company?.name || 'Company'}
          documentId={documentId}
          conversationId={conversationId}
          initialMessages={initialMessages}
        />
      </div>
    </>
  );
}
