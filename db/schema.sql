CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  ticker TEXT DEFAULT '',
  market TEXT DEFAULT '',
  fund TEXT DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'idea',
  stage_order INTEGER NOT NULL DEFAULT 0,
  assigned_to TEXT DEFAULT '',
  target_irr REAL,
  market_cap_usd REAL,
  thesis_summary TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS case_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id TEXT NOT NULL,
  field_changed TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  changed_by TEXT DEFAULT '',
  changed_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cases_stage ON cases(stage);
CREATE INDEX IF NOT EXISTS idx_history_case ON case_history(case_id);
