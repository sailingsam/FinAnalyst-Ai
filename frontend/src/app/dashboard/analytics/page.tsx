'use client';

import { useState, useEffect } from 'react';
import { analyticsApi } from '@/lib/api';
import { useAuth } from '@/components/layout/AuthProvider';
import { Topbar } from '@/components/layout/Topbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Coins, MessageSquare, Zap, TrendingUp } from 'lucide-react';
import { TokenAnalytics } from '@/types';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

export default function AnalyticsPage() {
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState<TokenAnalytics | null>(null);
  const [userAnalytics, setUserAnalytics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [tokenRes] = await Promise.all([
          analyticsApi.getTokenUsage(),
        ]);
        setAnalytics(tokenRes.data);

        if (user?.role === 'admin') {
          const userRes = await analyticsApi.getTokensByUser().catch(() => ({ data: [] }));
          setUserAnalytics(userRes.data);
        }
      } catch (error) {
        console.error('Failed to fetch analytics:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user]);

  if (loading) {
    return (
      <>
        <Topbar title="Analytics" />
        <div className="flex h-96 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </>
    );
  }

  const modelData = analytics?.byModel
    ? Object.entries(analytics.byModel).map(([model, data]) => ({
        name: model,
        tokens: data.tokens,
        requests: data.requests,
      }))
    : [];

  // Recent usage over time (group by date)
  const recentByDate: Record<string, number> = {};
  for (const entry of analytics?.recent || []) {
    const date = new Date(entry.created_at).toLocaleDateString();
    recentByDate[date] = (recentByDate[date] || 0) + entry.total_tokens;
  }
  const usageOverTime = Object.entries(recentByDate).map(([date, tokens]) => ({
    date,
    tokens,
  }));

  return (
    <>
      <Topbar title="Token Analytics" />
      <div className="p-6">
        {/* Section header */}
        <div className="mb-4">
          <h2 className="text-lg font-semibold">Your Token Usage</h2>
          <p className="text-sm text-muted-foreground">
            Tokens consumed by your own chat sessions. Admins can see all users below.
          </p>
        </div>
        {/* Summary Cards */}
        <div className="mb-8 grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="flex items-center gap-4 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
                <Coins className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Tokens</p>
                <p className="text-2xl font-bold">
                  {(analytics?.totalTokens || 0).toLocaleString()}
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-4 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-green-100">
                <Zap className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Prompt Tokens</p>
                <p className="text-2xl font-bold">
                  {(analytics?.totalPromptTokens || 0).toLocaleString()}
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-4 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-100">
                <TrendingUp className="h-5 w-5 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Completion Tokens</p>
                <p className="text-2xl font-bold">
                  {(analytics?.totalCompletionTokens || 0).toLocaleString()}
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-4 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-100">
                <MessageSquare className="h-5 w-5 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Requests</p>
                <p className="text-2xl font-bold">{analytics?.totalRequests || 0}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Charts */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Usage Over Time */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Token Usage Over Time</CardTitle>
            </CardHeader>
            <CardContent>
              {usageOverTime.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={usageOverTime}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="tokens" name="Tokens" fill="#3b82f6" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-64 items-center justify-center text-muted-foreground">
                  No usage data yet
                </div>
              )}
            </CardContent>
          </Card>

          {/* By Model */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Usage by Model</CardTitle>
            </CardHeader>
            <CardContent>
              {modelData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={modelData}
                      dataKey="tokens"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                      label={(entry) => entry.name}
                    >
                      {modelData.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-64 items-center justify-center text-muted-foreground">
                  No model data yet
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Admin: Usage by User */}
        {user?.role === 'admin' && userAnalytics.length > 0 && (
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="text-base">Token Usage by User</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {userAnalytics.map((item: any, i: number) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-lg border p-3"
                  >
                    <div>
                      <p className="font-medium">{item.user?.full_name || 'Unknown'}</p>
                      <p className="text-sm text-muted-foreground">{item.user?.email}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{item.totalTokens.toLocaleString()} tokens</p>
                      <p className="text-sm text-muted-foreground">{item.requests} requests</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
