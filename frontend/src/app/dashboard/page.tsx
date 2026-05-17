'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/layout/AuthProvider';
import { companyApi, analyticsApi } from '@/lib/api';
import { Topbar } from '@/components/layout/Topbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Building2, MessageSquare, Coins, TrendingUp } from 'lucide-react';
import { Company } from '@/types';

export default function DashboardPage() {
  const { user } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [stats, setStats] = useState({ conversations: 0, tokens: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [companiesRes, tokenRes, convRes] = await Promise.all([
          companyApi.getMyCompanies(),
          analyticsApi.getTokenUsage().catch(() => ({ data: { totalTokens: 0 } })),
          analyticsApi.getConversationStats().catch(() => ({ data: { totalConversations: 0 } })),
        ]);

        setCompanies(companiesRes.data);
        setStats({
          tokens: tokenRes.data.totalTokens || 0,
          conversations: convRes.data.totalConversations || 0,
        });
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  return (
    <>
      <Topbar title="Dashboard" />
      <div className="p-6">
        {/* Welcome */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold">Welcome back, {user?.full_name}</h2>
          <p className="text-muted-foreground">
            Here&apos;s an overview of your financial analysis workspace.
          </p>
        </div>

        {/* Stats */}
        <div className="mb-8 grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="flex items-center gap-4 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
                <Building2 className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Companies</p>
                <p className="text-2xl font-bold">{companies.length}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-4 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-green-100">
                <MessageSquare className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Conversations</p>
                <p className="text-2xl font-bold">{stats.conversations}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-4 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-100">
                <Coins className="h-5 w-5 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Tokens Used</p>
                <p className="text-2xl font-bold">{stats.tokens.toLocaleString()}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-4 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-100">
                <TrendingUp className="h-5 w-5 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Role</p>
                <p className="text-2xl font-bold capitalize">{user?.role}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* My Companies */}
        <h3 className="mb-4 text-lg font-semibold">My Companies</h3>
        {loading ? (
          <div className="grid gap-4 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="h-32 p-6" />
              </Card>
            ))}
          </div>
        ) : companies.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-3">
            {companies.map((company) => (
              <Link key={company.id} href={`/dashboard/company/${company.id}`}>
                <Card className="transition-shadow hover:shadow-md cursor-pointer">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{company.name}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-2">
                      {company.ticker && (
                        <Badge variant="secondary">{company.ticker}</Badge>
                      )}
                      {company.exchange && (
                        <Badge variant="outline">{company.exchange}</Badge>
                      )}
                    </div>
                    {company.company_groups?.name && (
                      <p className="mt-2 text-sm text-muted-foreground">
                        {company.company_groups.name}
                      </p>
                    )}
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <Building2 className="mb-4 h-12 w-12 text-muted-foreground" />
              <h3 className="text-lg font-semibold">No companies assigned</h3>
              <p className="mb-4 text-sm text-muted-foreground">
                Search for public companies to get started
              </p>
              <Link
                href="/dashboard/company/search"
                className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"
              >
                Search Companies
              </Link>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
