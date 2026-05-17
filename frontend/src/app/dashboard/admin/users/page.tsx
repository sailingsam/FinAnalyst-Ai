'use client';

import { useState } from 'react';
import { Topbar } from '@/components/layout/Topbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authApi, companyApi } from '@/lib/api';
import { UserPlus, Loader2 } from 'lucide-react';

export default function ManageUsersPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('analyst');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  // Access assignment
  const [accessUserId, setAccessUserId] = useState('');
  const [accessCompanyId, setAccessCompanyId] = useState('');
  const [accessGroupId, setAccessGroupId] = useState('');
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessMessage, setAccessMessage] = useState('');

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      const { data } = await authApi.register(email, password, fullName, role);
      setMessage(`User created successfully! ID: ${data.user?.id}`);
      setEmail('');
      setPassword('');
      setFullName('');
    } catch (error: any) {
      setMessage(`Error: ${error.response?.data?.message || 'Failed to create user'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleAssignAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccessLoading(true);
    setAccessMessage('');

    try {
      await companyApi.assignAccess({
        user_id: accessUserId,
        company_id: accessCompanyId || undefined,
        company_group_id: accessGroupId || undefined,
        access_level: 'view',
      });
      setAccessMessage('Access assigned successfully!');
    } catch (error: any) {
      setAccessMessage(`Error: ${error.response?.data?.message || 'Failed'}`);
    } finally {
      setAccessLoading(false);
    }
  };

  return (
    <>
      <Topbar title="Manage Users" />
      <div className="p-6">
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Create User */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserPlus className="h-4 w-4" />
                Create User
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateUser} className="space-y-4">
                <div className="space-y-2">
                  <Label>Full Name</Label>
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="John Doe"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="user@company.com"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>Password</Label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    required
                    minLength={6}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Role</Label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full rounded-md border px-3 py-2 text-sm"
                  >
                    <option value="analyst">Analyst</option>
                    <option value="ceo">CEO</option>
                    <option value="group_owner">Group Owner</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <Button type="submit" disabled={loading} className="w-full">
                  {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Create User
                </Button>
                {message && (
                  <p className={`text-sm ${message.startsWith('Error') ? 'text-destructive' : 'text-green-600'}`}>
                    {message}
                  </p>
                )}
              </form>
            </CardContent>
          </Card>

          {/* Assign Access */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Assign Company Access</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAssignAccess} className="space-y-4">
                <div className="space-y-2">
                  <Label>User ID</Label>
                  <Input
                    value={accessUserId}
                    onChange={(e) => setAccessUserId(e.target.value)}
                    placeholder="user-uuid"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>Company ID (for specific company)</Label>
                  <Input
                    value={accessCompanyId}
                    onChange={(e) => setAccessCompanyId(e.target.value)}
                    placeholder="company-uuid (optional)"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Company Group ID (for entire group)</Label>
                  <Input
                    value={accessGroupId}
                    onChange={(e) => setAccessGroupId(e.target.value)}
                    placeholder="group-uuid (optional)"
                  />
                </div>
                <Button type="submit" disabled={accessLoading} className="w-full">
                  {accessLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Assign Access
                </Button>
                {accessMessage && (
                  <p className={`text-sm ${accessMessage.startsWith('Error') ? 'text-destructive' : 'text-green-600'}`}>
                    {accessMessage}
                  </p>
                )}
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
