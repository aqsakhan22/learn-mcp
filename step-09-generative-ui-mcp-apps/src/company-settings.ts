import type { Client } from "pg";
import { z } from "zod";

export const companySettingsSchema = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/),
  fiscalYearStart: z.number().int().min(1).max(12),
  salesThreshold: z.string().regex(/^\d+(\.\d{1,2})?$/),
});

export type CompanySettings = z.infer<typeof companySettingsSchema>;

export const updateCompanySettingsInputSchema = companySettingsSchema.strict();
export const companySettingsOutputSchema = companySettingsSchema;

type SettingsRow = {
  currency: string;
  fiscal_year_start: number;
  sales_threshold: string;
};

export async function readCompanySettings(client: Client, orgId: string): Promise<CompanySettings> {
  const result = await client.query<SettingsRow>(
    `SELECT currency, fiscal_year_start, sales_threshold::text
     FROM public.company_settings
     WHERE org_id = $1`,
    [orgId],
  );
  const row = result.rows[0];
  if (!row) {
    await client.query(
      `INSERT INTO public.company_settings (org_id)
       VALUES ($1)
       ON CONFLICT (org_id) DO NOTHING`,
      [orgId],
    );
    return { currency: "USD", fiscalYearStart: 1, salesThreshold: "0.00" };
  }
  return companySettingsSchema.parse({
    currency: row.currency,
    fiscalYearStart: row.fiscal_year_start,
    salesThreshold: row.sales_threshold,
  });
}

export async function updateCompanySettings(
  client: Client,
  orgId: string,
  settings: CompanySettings,
): Promise<CompanySettings> {
  const result = await client.query<SettingsRow>(
    `INSERT INTO public.company_settings (org_id, currency, fiscal_year_start, sales_threshold)
     VALUES ($1, $2, $3, $4::numeric)
     ON CONFLICT (org_id) DO UPDATE SET
       currency = EXCLUDED.currency,
       fiscal_year_start = EXCLUDED.fiscal_year_start,
       sales_threshold = EXCLUDED.sales_threshold,
       updated_at = NOW()
     RETURNING currency, fiscal_year_start, sales_threshold::text`,
    [orgId, settings.currency, settings.fiscalYearStart, settings.salesThreshold],
  );
  const row = result.rows[0];
  return companySettingsSchema.parse({
    currency: row.currency,
    fiscalYearStart: row.fiscal_year_start,
    salesThreshold: row.sales_threshold,
  });
}
