'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { chatApi } from '@/lib/api';
import { Topbar } from '@/components/layout/Topbar';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MessageSquare, Trash2, Loader2 } from 'lucide-react';
import { Conversation } from '@/types';

export default function ConversationsPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    chatApi
      .getConversations()
      .then((res) => setConversations(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = async (id: string) => {
    try {
      await chatApi.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
    } catch (error) {
      console.error('Delete failed:', error);
    }
  };

  return (
    <>
      <Topbar title="Conversations" />
      <div className="p-6">
        <h2 className="mb-4 text-xl font-bold">Your Conversations</h2>

        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : conversations.length > 0 ? (
          <div className="space-y-3">
            {conversations.map((conv) => (
              <Card key={conv.id}>
                <CardContent className="flex items-center justify-between p-4">
                  <Link
                    href={`/dashboard/company/${conv.company_id}/chat?conversation=${conv.id}`}
                    className="flex-1"
                  >
                    <div className="flex items-center gap-3">
                      <MessageSquare className="h-5 w-5 text-muted-foreground" />
                      <div>
                        <p className="font-medium">{conv.title || 'Untitled'}</p>
                        <p className="text-sm text-muted-foreground">
                          {conv.companies?.name || 'Unknown company'} -{' '}
                          {new Date(conv.updated_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(conv.id)}
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center justify-center p-12">
              <MessageSquare className="mb-4 h-12 w-12 text-muted-foreground" />
              <p className="text-muted-foreground">No conversations yet</p>
              <p className="text-sm text-muted-foreground">
                Start a conversation from any company page
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
