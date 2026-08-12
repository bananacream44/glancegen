"""Sync watchlist & shortlist cases from weekly Excel to Turso cloud DB."""
import os
import sys
import pandas as pd
import requests
import uuid
import json
from datetime import datetime, timezone

EXCEL = r'G:/.shortcut-targets-by-id/1CeWFq28rFu8ajJrpkGGAdBWjrEW_TFKA/Weekly investment review'
TURSO_URL = os.environ.get('TURSO_URL', '')
TURSO_TOKEN = os.environ.get('TURSO_TOKEN', '')

if not TURSO_URL or not TURSO_TOKEN:
    sys.exit('Missing TURSO_URL / TURSO_TOKEN environment variables. See .env.example.')

OWNER_MAP = {
    'HN': 'Huong Nguyen',
    'HT': 'Hoa Trung Nguyen',
    'LT': 'Linh Tran',
    'CB': 'Christopher B. Beselin',
    'JG': 'Johan De Geer',
    'MT': 'Minh Tran',
    'FW': 'Fransisca Widjaja',
    'RH': 'Raymond Hor',
}

def turso_exec(stmts):
    """Execute statements via Turso HTTP API."""
    reqs = []
    for s in stmts:
        if isinstance(s, str):
            reqs.append({'type': 'execute', 'stmt': {'sql': s}})
        elif isinstance(s, dict) and 'sql' in s:
            reqs.append({'type': 'execute', 'stmt': s})
        else:
            reqs.append({'type': 'execute', 'stmt': s})
    reqs.append({'type': 'close'})
    r = requests.post(
        f'{TURSO_URL}/v2/pipeline',
        headers={'Authorization': f'Bearer {TURSO_TOKEN}', 'Content-Type': 'application/json'},
        json={'requests': reqs}
    )
    if r.status_code != 200:
        print(f'Turso error: {r.status_code} {r.text[:500]}')
    r.raise_for_status()
    return r.json()

def val(v, default=''):
    s = str(v).strip() if pd.notna(v) else default
    return default if s == 'nan' else s

def num(v):
    if pd.notna(v):
        try: return float(v)
        except: pass
    return None

def find_latest_excel():
    import os, glob
    files = [f for f in glob.glob(os.path.join(EXCEL, '*.xlsx'))
             if not os.path.basename(f).startswith('~$')]
    return max(files, key=os.path.getmtime) if files else None

def parse_ideas(f):
    """Parse 'Ideas' sheet. Skips gracefully if sheet doesn't exist yet."""
    try:
        df = pd.read_excel(f, sheet_name='Ideas', header=None, engine='openpyxl')
    except ValueError:
        print('  Ideas sheet not found yet — skipping')
        return []
    # Fixed layout: header row 6, data from row 7
    # Col 0=Ticker, 2=Country, 3=Description, 4=MktCap(USDm), 14=IRR As-is, 18=Owner, 19=Key concerns
    cases = []
    for i in range(7, len(df)):
        row = df.iloc[i]
        ticker = val(row.iloc[0])
        if not ticker:
            continue
        cases.append({
            'ticker': ticker, 'company_name': ticker,
            'market': val(row.iloc[2]),
            'fund': '', 'stage': 'idea',
            'assigned_to': OWNER_MAP.get(val(row.iloc[18]), val(row.iloc[18])),
            'latest_est_irr': num(row.iloc[14]) and num(row.iloc[14]) * 100,
            'market_cap_usd': num(row.iloc[4]),
            'thesis_summary': val(row.iloc[3]),
            'key_next_steps': val(row.iloc[19]),
        })
    print(f'  Ideas sheet: found {len(cases)} cases')
    return cases

def parse_watchlist(f):
    wl = pd.read_excel(f, sheet_name='Upsides_ASEAN_Watch list', header=None)
    cases = []
    for i in range(8, len(wl)):
        row = wl.iloc[i]
        ticker = val(row.iloc[0])
        if not ticker: continue
        try: mkt_cap = float(row.iloc[2])
        except: continue
        cases.append({
            'ticker': ticker, 'company_name': ticker,
            'market': 'Vietnam', 'fund': '', 'stage': 'watchlist',
            'assigned_to': OWNER_MAP.get(val(row.iloc[7]), val(row.iloc[7])),
            'latest_est_irr': num(row.iloc[15]) and num(row.iloc[15]) * 100,
            'market_cap_usd': mkt_cap,
            'thesis_summary': val(row.iloc[9]),
            'key_next_steps': '',
        })
    return cases

def parse_shortlist(f):
    sl = pd.read_excel(f, sheet_name='Upsides_ASEAN_Short list', header=None)
    cases = []
    for i in range(7, len(sl)):
        row = sl.iloc[i]
        ticker = val(row.iloc[0])
        if not ticker: continue
        try: float(row.iloc[3])
        except: continue
        intv = val(row.iloc[6]).lower()
        stage = 'deep-dive' if ('had a call' in intv or 'met' in intv) else 'at-the-glance'
        cases.append({
            'ticker': ticker, 'company_name': ticker,
            'market': val(row.iloc[2]), 'fund': '', 'stage': stage,
            'assigned_to': OWNER_MAP.get(val(row.iloc[9]), val(row.iloc[9])),
            'latest_est_irr': num(row.iloc[18]) and num(row.iloc[18]) * 100,
            'market_cap_usd': num(row.iloc[3]),
            'thesis_summary': val(row.iloc[4]),
            'key_next_steps': val(row.iloc[11]),
        })
    return cases

def main():
    f = find_latest_excel()
    if not f:
        print('No Excel file found'); return
    print(f'Reading: {f}')

    cases = parse_ideas(f) + parse_watchlist(f) + parse_shortlist(f)
    now = datetime.now(timezone.utc).isoformat()

    # Init schema
    turso_exec([
        {'sql': 'CREATE TABLE IF NOT EXISTS cases (id TEXT PRIMARY KEY, company_name TEXT NOT NULL, ticker TEXT DEFAULT \'\', market TEXT DEFAULT \'\', fund TEXT DEFAULT \'\', stage TEXT NOT NULL DEFAULT \'idea\', stage_order INTEGER NOT NULL DEFAULT 0, assigned_to TEXT DEFAULT \'\', latest_est_irr REAL, market_cap_usd REAL, thesis_summary TEXT DEFAULT \'\', key_next_steps TEXT DEFAULT \'\', notes TEXT DEFAULT \'\', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT DEFAULT \'\')'},
        {'sql': 'CREATE TABLE IF NOT EXISTS case_history (id INTEGER PRIMARY KEY AUTOINCREMENT, case_id TEXT NOT NULL, field_changed TEXT NOT NULL, old_value TEXT, new_value TEXT, changed_by TEXT DEFAULT \'\', changed_at TEXT NOT NULL)'}
    ])

    # Upsert: update existing by ticker, insert new ones
    stmts = []
    for idx, c in enumerate(cases):
        irr = c['latest_est_irr'] if c['latest_est_irr'] else 'null'
        mkt = c['market_cap_usd'] if c['market_cap_usd'] else 'null'
        stmts.append({
            'sql': (
                "INSERT INTO cases (id,company_name,ticker,market,fund,stage,stage_order,"
                "assigned_to,latest_est_irr,market_cap_usd,thesis_summary,key_next_steps,"
                "notes,created_at,updated_at,created_by) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'',?,?,'excel-sync') "
                "ON CONFLICT(id) DO UPDATE SET "
                "market_cap_usd=excluded.market_cap_usd, latest_est_irr=excluded.latest_est_irr, "
                "thesis_summary=excluded.thesis_summary, key_next_steps=excluded.key_next_steps, "
                "assigned_to=excluded.assigned_to, stage=excluded.stage, updated_at=excluded.updated_at"
            ),
            'args': [
                {'type': 'text', 'value': c['ticker'].lower()},
                {'type': 'text', 'value': c['company_name']},
                {'type': 'text', 'value': c['ticker']},
                {'type': 'text', 'value': c['market']},
                {'type': 'text', 'value': c['fund']},
                {'type': 'text', 'value': c['stage']},
                {'type': 'integer', 'value': str(idx)},
                {'type': 'text', 'value': c['assigned_to']},
                {'type': 'float', 'value': irr} if irr != 'null' else {'type': 'null'},
                {'type': 'float', 'value': mkt} if mkt != 'null' else {'type': 'null'},
                {'type': 'text', 'value': c['thesis_summary']},
                {'type': 'text', 'value': c['key_next_steps']},
                {'type': 'text', 'value': now},
                {'type': 'text', 'value': now},
            ]
        })

    # Batch upserts in groups of 10
    for i in range(0, len(stmts), 10):
        turso_exec(stmts[i:i+10])

    # Remove stale cases no longer in the current Excel
    current_ids = [c['ticker'].lower() for c in cases]
    placeholders = ','.join(['?' for _ in current_ids])
    delete_resp = turso_exec([{
        'sql': f'DELETE FROM cases WHERE id NOT IN ({placeholders})',
        'args': [{'type': 'text', 'value': t} for t in current_ids]
    }])
    rows_deleted = delete_resp['results'][0].get('response', {}).get('result', {}).get('rows_affected', 0)
    if rows_deleted:
        print(f'Removed {rows_deleted} stale case(s) no longer in the Excel')

    print(f'Synced {len(cases)} cases to Turso:')
    for c in cases:
        irr_s = f"{c['latest_est_irr']:.1f}%" if c['latest_est_irr'] else 'N/A'
        print(f"  {c['ticker']:10s} -> {c['stage']:15s} | {c['market']:12s} | {irr_s}")

if __name__ == '__main__':
    main()
