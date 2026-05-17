'use client';

import { useAuth } from './AuthProvider';
import { Badge } from '@/components/ui/badge';

export function Topbar({ title }: { title?: string }) {
  const { user } = useAuth();

  return (
    <header className="flex h-14 items-center justify-between border-b bg-card px-6">
      <h1 className="text-lg font-semibold">{title || 'Dashboard'}</h1>
      <div className="flex items-center gap-3">
        <Badge variant="outline" className="capitalize">
          {user?.role}
        </Badge>
        <span className="text-sm text-muted-foreground">{user?.email}</span>
      </div>
    </header>
  );
}
