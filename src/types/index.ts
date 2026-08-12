export interface Case {
  id: string;
  company_name: string;
  ticker: string;
  market: string;
  fund: string;
  stage: string;
  stage_order: number;
  assigned_to: string;
  latest_est_irr: number | null;
  market_cap_usd: number | null;
  thesis_summary: string;
  key_next_steps: string;
  notes: string;
  created_at: string;
  updated_at: string;
  created_by: string;
}

export interface CaseHistory {
  id: number;
  case_id: string;
  field_changed: string;
  old_value: string | null;
  new_value: string | null;
  changed_by: string;
  changed_at: string;
}

export interface Stage {
  id: string;
  label: string;
  color: string;
  bgColor: string;
  description: string;
}
