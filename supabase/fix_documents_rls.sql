-- Add INSERT/UPDATE/DELETE policies for documents and document_chunks

-- Documents: authenticated users can insert their own documents
CREATE POLICY "Users can upload documents"
  ON documents FOR INSERT
  WITH CHECK (uploaded_by = auth.uid() OR is_admin());

CREATE POLICY "Users can update own documents"
  ON documents FOR UPDATE
  USING (uploaded_by = auth.uid() OR is_admin());

CREATE POLICY "Users can delete own documents"
  ON documents FOR DELETE
  USING (uploaded_by = auth.uid() OR is_admin());

-- Document chunks: only accessible via document ownership
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read chunks of accessible documents"
  ON document_chunks FOR SELECT
  USING (
    is_admin()
    OR EXISTS (
      SELECT 1 FROM documents d
      WHERE d.id = document_chunks.document_id
      AND (d.uploaded_by = auth.uid() OR EXISTS (
        SELECT 1 FROM user_company_access uca
        WHERE uca.user_id = auth.uid()
        AND (uca.company_id = d.company_id OR uca.company_group_id = (SELECT group_id FROM companies WHERE id = d.company_id))
      ))
    )
  );

CREATE POLICY "Users can insert chunks for own documents"
  ON document_chunks FOR INSERT
  WITH CHECK (
    is_admin()
    OR EXISTS (
      SELECT 1 FROM documents d
      WHERE d.id = document_chunks.document_id
      AND d.uploaded_by = auth.uid()
    )
  );
