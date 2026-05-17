-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================
-- PROFILES (extends Supabase auth.users)
-- ============================================
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('analyst', 'ceo', 'group_owner', 'admin')),
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'User'),
    COALESCE(NEW.raw_user_meta_data->>'role', 'analyst')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================
-- COMPANY GROUPS (Reliance Group, Tata Group)
-- ============================================
CREATE TABLE company_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- COMPANIES
-- ============================================
CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  ticker TEXT,
  exchange TEXT,
  group_id UUID REFERENCES company_groups(id) ON DELETE SET NULL,
  parent_company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  sector TEXT,
  industry TEXT,
  country TEXT DEFAULT 'IN',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_companies_ticker ON companies(ticker);
CREATE INDEX idx_companies_group ON companies(group_id);

-- ============================================
-- USER COMPANY ACCESS (who can see what)
-- ============================================
CREATE TABLE user_company_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  company_group_id UUID REFERENCES company_groups(id) ON DELETE CASCADE,
  access_level TEXT NOT NULL DEFAULT 'view' CHECK (access_level IN ('view', 'analyze', 'admin')),
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT unique_user_company UNIQUE (user_id, company_id),
  CONSTRAINT at_least_one_target CHECK (company_id IS NOT NULL OR company_group_id IS NOT NULL)
);

CREATE INDEX idx_access_user ON user_company_access(user_id);

-- ============================================
-- FINANCIAL DATA (structured from API)
-- ============================================
CREATE TABLE financial_data (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  fiscal_year TEXT NOT NULL,
  fiscal_quarter TEXT,
  statement_type TEXT NOT NULL CHECK (statement_type IN ('balance_sheet', 'income_statement', 'cash_flow')),
  data JSONB NOT NULL,
  source TEXT DEFAULT 'yahoo',
  fetched_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(company_id, fiscal_year, fiscal_quarter, statement_type)
);

CREATE INDEX idx_financial_company ON financial_data(company_id);

-- ============================================
-- DOCUMENTS (uploaded PDFs)
-- ============================================
CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  uploaded_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_size INTEGER,
  page_count INTEGER,
  status TEXT DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'failed')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- DOCUMENT CHUNKS (RAG - embedded)
-- ============================================
CREATE TABLE document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  page_number INTEGER,
  embedding VECTOR(768),
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_chunks_document ON document_chunks(document_id);
CREATE INDEX idx_chunks_embedding ON document_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- ============================================
-- CONVERSATIONS
-- ============================================
CREATE TABLE conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  title TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_conversations_user ON conversations(user_id);

-- ============================================
-- MESSAGES (with traceability)
-- ============================================
CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  chunk_references JSONB,
  token_usage JSONB,
  model TEXT,
  latency_ms INTEGER,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_messages_conversation ON messages(conversation_id);

-- ============================================
-- TOKEN ANALYTICS
-- ============================================
CREATE TABLE token_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
  message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
  prompt_tokens INTEGER NOT NULL,
  completion_tokens INTEGER NOT NULL,
  total_tokens INTEGER NOT NULL,
  model TEXT NOT NULL,
  cost_estimate DECIMAL(10, 6) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_token_user ON token_analytics(user_id);

-- ============================================
-- EVALS (accuracy testing)
-- ============================================
CREATE TABLE evals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  expected_answer TEXT NOT NULL,
  actual_answer TEXT,
  company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  score DECIMAL(3, 2),
  eval_type TEXT CHECK (eval_type IN ('factual', 'numerical', 'analytical')),
  metadata JSONB,
  run_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================

-- Profiles
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own profile"
  ON profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "Admin can read all profiles"
  ON profiles FOR SELECT
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Companies
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see accessible companies"
  ON companies FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM user_company_access uca
      WHERE uca.user_id = auth.uid()
      AND (uca.company_id = companies.id OR uca.company_group_id = companies.group_id)
    )
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "Admin can manage companies"
  ON companies FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Financial Data
ALTER TABLE financial_data ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see financial data of accessible companies"
  ON financial_data FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM user_company_access uca
      JOIN companies c ON c.id = financial_data.company_id
      WHERE uca.user_id = auth.uid()
      AND (uca.company_id = c.id OR uca.company_group_id = c.group_id)
    )
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- Conversations
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own conversations"
  ON conversations FOR ALL
  USING (user_id = auth.uid());

-- Messages
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see messages of own conversations"
  ON messages FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = messages.conversation_id AND c.user_id = auth.uid()
    )
  );

-- Token Analytics
ALTER TABLE token_analytics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own token analytics"
  ON token_analytics FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Admin can see all token analytics"
  ON token_analytics FOR SELECT
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Documents
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see documents of accessible companies"
  ON documents FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM user_company_access uca
      JOIN companies c ON c.id = documents.company_id
      WHERE uca.user_id = auth.uid()
      AND (uca.company_id = c.id OR uca.company_group_id = c.group_id)
    )
    OR uploaded_by = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- Company Groups
ALTER TABLE company_groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read company groups"
  ON company_groups FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admin can manage company groups"
  ON company_groups FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- User Company Access
ALTER TABLE user_company_access ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own access"
  ON user_company_access FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Admin can manage access"
  ON user_company_access FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- ============================================
-- SEED DATA (Reliance Group example)
-- ============================================
INSERT INTO company_groups (name, description) VALUES
  ('Reliance Group', 'Reliance Industries and its subsidiaries');

-- Note: Companies will be seeded via the application after group creation
