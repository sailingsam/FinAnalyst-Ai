export interface User {
  id: string;
  email: string;
  full_name: string;
  role: 'analyst' | 'ceo' | 'group_owner' | 'admin';
  avatar_url?: string;
  created_at: string;
}

export interface CompanyGroup {
  id: string;
  name: string;
  description?: string;
  companies?: Company[];
}

export interface Company {
  id: string;
  name: string;
  ticker?: string;
  exchange?: string;
  group_id?: string;
  parent_company_id?: string;
  sector?: string;
  industry?: string;
  country?: string;
  company_groups?: { name: string };
}

export interface FinancialData {
  id: string;
  company_id: string;
  fiscal_year: string;
  fiscal_quarter?: string;
  statement_type: 'balance_sheet' | 'income_statement' | 'cash_flow';
  data: Record<string, any>;
  source: string;
  fetched_at: string;
}

export interface Document {
  id: string;
  company_id: string;
  uploaded_by: string;
  file_name: string;
  file_url: string;
  file_size: number;
  page_count?: number;
  status: 'processing' | 'ready' | 'failed';
  created_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  company_id: string;
  title?: string;
  created_at: string;
  updated_at: string;
  companies?: { name: string; ticker?: string };
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  chunk_references?: ChunkReference[];
  token_usage?: TokenUsage;
  model?: string;
  latency_ms?: number;
  created_at: string;
}

export interface ChunkReference {
  chunk_id: string;
  page_number: number;
  relevance_score: number;
  preview: string;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface TokenAnalytics {
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalTokens: number;
  totalRequests: number;
  byModel: Record<string, { tokens: number; requests: number }>;
  recent: any[];
}

export interface SearchResult {
  symbol: string;
  name: string;
  exchange: string;
  sector?: string;
  industry?: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  user: User;
}
