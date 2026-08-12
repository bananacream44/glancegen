import { createClient, Client } from "@libsql/client";

let client: Client;

export function getDb(): Client {
  if (!client) {
    client = createClient({
      url: process.env.TURSO_DATABASE_URL || "file:local.db",
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
  }
  return client;
}

export async function initDb() {
  const db = getDb();

  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      company_name TEXT NOT NULL,
      ticker TEXT DEFAULT '',
      market TEXT DEFAULT '',
      fund TEXT DEFAULT '',
      stage TEXT NOT NULL DEFAULT 'idea',
      stage_order INTEGER NOT NULL DEFAULT 0,
      assigned_to TEXT DEFAULT '',
      latest_est_irr REAL,
      market_cap_usd REAL,
      thesis_summary TEXT DEFAULT '',
      key_next_steps TEXT DEFAULT '',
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
  `);
}

export async function seedDb() {
  const db = getDb();
  const result = await db.execute("SELECT COUNT(*) as c FROM cases");
  const count = result.rows[0].c as number;

  if (count === 0) {
    await db.executeMultiple(`
      INSERT OR IGNORE INTO cases (id, company_name, ticker, market, fund, stage, stage_order, assigned_to, latest_est_irr, market_cap_usd, thesis_summary, key_next_steps, created_by) VALUES
      ('c001', 'FPT Corporation', 'FPT', 'Vietnam', 'Endurance Capital VN II', 'activated', 0, 'Christopher B. Beselin', 28.5, 12000, 'AI disruption risk to tech outsourcing thesis — key metric: revenue per engineer in Global IT Services', 'Monitor quarterly revenue per engineer trends', 'chris@endurancecapital.com');
      INSERT OR IGNORE INTO cases (id, company_name, ticker, market, fund, stage, stage_order, assigned_to, latest_est_irr, market_cap_usd, thesis_summary, key_next_steps, created_by) VALUES
      ('c002', 'DXS (Dat Xanh Services)', 'DXS', 'Vietnam', 'Endurance Capital VN II', 'ic-ready', 0, 'Christopher B. Beselin', 32.0, 450, 'Property developer subsidiary inside asset-light brokerage is the structural problem', 'Finalize activist letter v5, schedule IC presentation', 'chris@endurancecapital.com');
      INSERT OR IGNORE INTO cases (id, company_name, ticker, market, fund, stage, stage_order, assigned_to, latest_est_irr, market_cap_usd, thesis_summary, key_next_steps, created_by) VALUES
      ('c003', 'ACB Bank', 'ACB', 'Vietnam', 'Endurance Capital VN II', 'deep-dive', 0, 'Hoa Trung Nguyen', 26.0, 3200, 'Undervalued mid-cap bank with strong CASA ratio and room for governance improvement', 'Complete primary research interviews, build proprietary model', 'chris@endurancecapital.com');
      INSERT OR IGNORE INTO cases (id, company_name, ticker, market, fund, stage, stage_order, assigned_to, latest_est_irr, market_cap_usd, thesis_summary, key_next_steps, created_by) VALUES
      ('c004', 'Sea Limited', 'SE', 'Overseas Listed', 'Endurance Capital III - SEA', 'at-the-glance', 0, 'Fransisca Widjaja', 25.0, 35000, 'SOTP model stress-test; dual-class structure limits activist optionality — passive only', 'Complete SOTP valuation and peer benchmarking', 'chris@endurancecapital.com');
      INSERT OR IGNORE INTO cases (id, company_name, ticker, market, fund, stage, stage_order, assigned_to, latest_est_irr, market_cap_usd, thesis_summary, key_next_steps, created_by) VALUES
      ('c005', 'Capital A Berhad', 'CAPITALA', 'Malaysia', 'Endurance Capital III - SEA', 'deep-dive', 1, 'Raymond Hor', 30.0, 1800, 'PN17 restructuring play', 'Assess PN17 exit timeline, model restructuring scenarios', 'chris@endurancecapital.com');
      INSERT OR IGNORE INTO cases (id, company_name, ticker, market, fund, stage, stage_order, assigned_to, latest_est_irr, market_cap_usd, thesis_summary, key_next_steps, created_by) VALUES
      ('c006', 'Jollibee Foods', 'JFC', 'Philippines', 'Endurance Capital III - SEA', 'at-the-glance', 1, 'Fransisca Widjaja', 22.0, 5500, 'QSR international expansion; family control — passive only', 'Desktop valuation and international expansion analysis', 'chris@endurancecapital.com');
      INSERT OR IGNORE INTO cases (id, company_name, ticker, market, fund, stage, stage_order, assigned_to, latest_est_irr, market_cap_usd, thesis_summary, key_next_steps, created_by) VALUES
      ('c007', 'VNG Corporation', 'VNZ', 'Vietnam', 'Endurance Capital VN II', 'idea', 0, 'Huong Nguyen', NULL, 2000, 'Governance and capital allocation threshold questions before valuation', 'Assess governance structure and capital allocation track record', 'chris@endurancecapital.com');
    `);
  }
}

export default getDb;
