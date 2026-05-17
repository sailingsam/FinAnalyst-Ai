-- Fix infinite recursion in RLS policies
-- The issue: admin policy checks profiles table from within profiles policy = infinite loop
-- Solution: Use a SECURITY DEFINER function that bypasses RLS

-- Helper function to check if current user is admin (bypasses RLS)
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Drop ALL existing policies (clean slate)
DROP POLICY IF EXISTS "Users can read own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Admin can read all profiles" ON profiles;

DROP POLICY IF EXISTS "Users see accessible companies" ON companies;
DROP POLICY IF EXISTS "Admin can manage companies" ON companies;

DROP POLICY IF EXISTS "Users see financial data of accessible companies" ON financial_data;

DROP POLICY IF EXISTS "Users see own conversations" ON conversations;

DROP POLICY IF EXISTS "Users see messages of own conversations" ON messages;

DROP POLICY IF EXISTS "Users see own token analytics" ON token_analytics;
DROP POLICY IF EXISTS "Admin can see all token analytics" ON token_analytics;

DROP POLICY IF EXISTS "Users see documents of accessible companies" ON documents;

DROP POLICY IF EXISTS "Authenticated users can read company groups" ON company_groups;
DROP POLICY IF EXISTS "Admin can manage company groups" ON company_groups;

DROP POLICY IF EXISTS "Users see own access" ON user_company_access;
DROP POLICY IF EXISTS "Admin can manage access" ON user_company_access;

-- =========================================
-- Recreate policies using is_admin() function
-- =========================================

-- Profiles
CREATE POLICY "Users can read own profile or admin reads all"
  ON profiles FOR SELECT
  USING (auth.uid() = id OR is_admin());

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "Admin can insert profiles"
  ON profiles FOR INSERT
  WITH CHECK (is_admin() OR auth.uid() = id);

-- Companies
CREATE POLICY "Users see accessible companies"
  ON companies FOR SELECT
  USING (
    is_admin()
    OR EXISTS (
      SELECT 1 FROM user_company_access uca
      WHERE uca.user_id = auth.uid()
      AND (uca.company_id = companies.id OR uca.company_group_id = companies.group_id)
    )
  );

CREATE POLICY "Admin can manage companies"
  ON companies FOR ALL
  USING (is_admin());

-- Financial Data
CREATE POLICY "Users see financial data of accessible companies"
  ON financial_data FOR SELECT
  USING (
    is_admin()
    OR EXISTS (
      SELECT 1 FROM user_company_access uca
      JOIN companies c ON c.id = financial_data.company_id
      WHERE uca.user_id = auth.uid()
      AND (uca.company_id = c.id OR uca.company_group_id = c.group_id)
    )
  );

-- Conversations
CREATE POLICY "Users see own conversations"
  ON conversations FOR ALL
  USING (user_id = auth.uid() OR is_admin());

-- Messages
CREATE POLICY "Users see messages of own conversations"
  ON messages FOR ALL
  USING (
    is_admin()
    OR EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = messages.conversation_id AND c.user_id = auth.uid()
    )
  );

-- Token Analytics
CREATE POLICY "Users see own token analytics"
  ON token_analytics FOR SELECT
  USING (user_id = auth.uid() OR is_admin());

-- Documents
CREATE POLICY "Users see documents of accessible companies"
  ON documents FOR SELECT
  USING (
    is_admin()
    OR uploaded_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM user_company_access uca
      JOIN companies c ON c.id = documents.company_id
      WHERE uca.user_id = auth.uid()
      AND (uca.company_id = c.id OR uca.company_group_id = c.group_id)
    )
  );

-- Company Groups
CREATE POLICY "Authenticated users can read company groups"
  ON company_groups FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admin can manage company groups"
  ON company_groups FOR ALL
  USING (is_admin());

-- User Company Access
CREATE POLICY "Users see own access"
  ON user_company_access FOR SELECT
  USING (user_id = auth.uid() OR is_admin());

CREATE POLICY "Admin can manage access"
  ON user_company_access FOR ALL
  USING (is_admin());
