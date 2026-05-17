-- Delete all documents and chunks for TCS company
DELETE FROM document_chunks
WHERE document_id IN (
  SELECT id FROM documents WHERE company_id = 'f71ab702-5b3e-4004-b869-2d918ed2e1c3'
);

DELETE FROM documents WHERE company_id = 'f71ab702-5b3e-4004-b869-2d918ed2e1c3';
