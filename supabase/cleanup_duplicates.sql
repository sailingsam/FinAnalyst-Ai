-- Delete duplicate financial_data rows (keep the most recent one)
DELETE FROM financial_data a
USING financial_data b
WHERE a.id < b.id
  AND a.company_id = b.company_id
  AND a.fiscal_year = b.fiscal_year
  AND a.statement_type = b.statement_type
  AND COALESCE(a.fiscal_quarter, 'annual') = COALESCE(b.fiscal_quarter, 'annual');

-- Update any NULL fiscal_quarter to 'annual' for consistency
UPDATE financial_data SET fiscal_quarter = 'annual' WHERE fiscal_quarter IS NULL;
