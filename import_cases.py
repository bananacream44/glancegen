import pandas as pd
import sqlite3
import uuid
from datetime import datetime

f = r'G:/.shortcut-targets-by-id/1CeWFq28rFu8ajJrpkGGAdBWjrEW_TFKA/Weekly investment review/ECA - Weekly investment review - 23 Mar 2026.xlsx'

owner_map = {
    'HN': 'Hoa Trung Nguyen', 'LT': 'Linh Tran',
    'CB': 'Christopher B. Beselin', 'JG': 'Johan De Geer',
    'MT': 'Minh Tran', 'HuN': 'Huong Nguyen',
    'FW': 'Fransisca Widjaja', 'RH': 'Raymond Hor',
}

cases = []

# Parse watchlist
wl = pd.read_excel(f, sheet_name='Upsides_ASEAN_Watch list', header=None)
for i in range(8, len(wl)):
    row = wl.iloc[i]
    ticker = str(row.iloc[0]).strip() if pd.notna(row.iloc[0]) else ''
    if not ticker or ticker == 'nan':
        continue
    try:
        mkt_cap = float(row.iloc[2]) if pd.notna(row.iloc[2]) else None
    except (ValueError, TypeError):
        continue
    owner = owner_map.get(str(row.iloc[7]).strip(), str(row.iloc[7]).strip()) if pd.notna(row.iloc[7]) else ''
    irr = float(row.iloc[15]) * 100 if pd.notna(row.iloc[15]) else None
    topics = str(row.iloc[9]).strip() if pd.notna(row.iloc[9]) else ''
    if topics == 'nan': topics = ''
    cases.append(dict(ticker=ticker, company_name=ticker, market='Vietnam',
        fund='', stage='watchlist', assigned_to=owner, latest_est_irr=irr,
        market_cap_usd=mkt_cap, thesis_summary=topics, key_next_steps=''))

# Parse shortlist
sl = pd.read_excel(f, sheet_name='Upsides_ASEAN_Short list', header=None)
for i in range(7, len(sl)):
    row = sl.iloc[i]
    ticker = str(row.iloc[0]).strip() if pd.notna(row.iloc[0]) else ''
    if not ticker or ticker == 'nan':
        continue
    country = str(row.iloc[2]).strip() if pd.notna(row.iloc[2]) else ''
    if country == 'nan': country = ''
    mkt_cap = float(row.iloc[3]) if pd.notna(row.iloc[3]) else None
    desc = str(row.iloc[4]).strip() if pd.notna(row.iloc[4]) else ''
    if desc == 'nan': desc = ''
    intv = str(row.iloc[6]).strip().lower() if pd.notna(row.iloc[6]) else ''
    owner = owner_map.get(str(row.iloc[9]).strip(), str(row.iloc[9]).strip()) if pd.notna(row.iloc[9]) else ''
    irr = float(row.iloc[18]) * 100 if pd.notna(row.iloc[18]) else None
    topics = str(row.iloc[11]).strip() if pd.notna(row.iloc[11]) else ''
    if topics == 'nan': topics = ''
    stage = 'deep-dive' if ('had a call' in intv or 'met' in intv) else 'at-the-glance'
    cases.append(dict(ticker=ticker, company_name=ticker, market=country,
        fund='', stage=stage, assigned_to=owner, latest_est_irr=irr,
        market_cap_usd=mkt_cap, thesis_summary=desc, key_next_steps=topics))

# Write to DB
db = sqlite3.connect('local.db')
now = datetime.utcnow().isoformat()
db.execute('DELETE FROM cases')
db.execute('DELETE FROM case_history')
for idx, c in enumerate(cases):
    db.execute(
        'INSERT INTO cases (id,company_name,ticker,market,fund,stage,stage_order,'
        'assigned_to,latest_est_irr,market_cap_usd,thesis_summary,key_next_steps,'
        "notes,created_at,updated_at,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'',?,?,'system')",
        (str(uuid.uuid4()), c['company_name'], c['ticker'], c['market'], c['fund'],
         c['stage'], idx, c['assigned_to'], c['latest_est_irr'], c['market_cap_usd'],
         c['thesis_summary'], c['key_next_steps'], now, now))
db.commit()
db.close()
print(f'Imported {len(cases)} cases:')
for c in cases:
    irr_str = f"{c['latest_est_irr']:.1f}%" if c['latest_est_irr'] else 'N/A'
    print(f"  {c['ticker']:10s} -> {c['stage']:15s} | {c['market']:12s} | {c['assigned_to']:25s} | IRR: {irr_str}")
