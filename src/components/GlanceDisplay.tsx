"use client";

import { useState } from "react";
import type { GlanceData, ExcelUpside, ExcelEVEBITUpside, ExcelSOTP } from "@/lib/glance";

const C = {
  softWhite:"#F7F7F7",black:"#000000",gray:"#434444",lightGray:"#E0E0E0",
  green:"#359244",darkGreen:"#2C7C2E",blue:"#417AC4",purple:"#8D73BD",
  gold:"#C9A84C",red:"#D03232",
};
const serif="'Georgia','Times New Roman',serif";
const sans="'Arial','Helvetica Neue',sans-serif";

function fN(n:number|null|undefined,d=0):string{if(n==null||!isFinite(n))return"—";if(Math.abs(n)>=1e12)return(n/1e12).toFixed(1)+"T";if(Math.abs(n)>=1e9)return(n/1e9).toFixed(1)+"B";if(Math.abs(n)>=1e6)return(n/1e6).toFixed(1)+"M";if(Math.abs(n)>=1e3)return n.toLocaleString("en-US",{maximumFractionDigits:d});return n.toFixed(d);}
function fBn(n:number|null|undefined,d=1):string{if(n==null||!isFinite(n))return"—";return n.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:d});}
function pct(n:number|null|undefined,d=1):string{if(n==null||!isFinite(n))return"—";return(n*100).toFixed(d)+"%";}
function mx(n:number|null|undefined,d=1):string{if(n==null||!isFinite(n))return"—";return n.toFixed(d)+"x";}
function irrClr(irr:number){if(irr>=.25)return C.darkGreen;if(irr>=.15)return C.green;if(irr>=0)return C.gold;return C.red;}
function thClr(v:number|null,th?:string):string{
  if(v==null||!th)return C.black;
  const isPct=th.includes("%");
  const cleaned=th.replace(/[<>%x]/g,"").trim();
  const num=parseFloat(cleaned)*(isPct?0.01:1);
  if(th.startsWith(">")&&v>=num)return C.darkGreen;
  if(th.startsWith("<")&&v<=num)return C.darkGreen;
  if(th.startsWith(">")&&v<num)return C.red;
  if(th.startsWith("<")&&v>num)return C.red;
  return C.black;
}

const PANES=[
  {id:"share",   label:"Share & market statistics"},
  {id:"val",     label:"Valuation & Ratios"},
  {id:"upside",  label:"Upsides"},
  {id:"holders", label:"Shareholder structure"},
  {id:"bs",      label:"Balance Sheet"},
  {id:"div",     label:"Divisions"},
] as const;
type PaneId=(typeof PANES)[number]["id"];

export default function GlanceDisplay({data}:{data:GlanceData}){
  const [pane,setPane]=useState<PaneId>("share");
  return(
    <div>
      <div className="bg-white rounded-t-xl shadow-sm border border-gray-200 p-5 pb-3">
        <div className="flex items-start justify-between">
          <div>
            <h2 style={{fontFamily:serif,fontWeight:300,fontSize:26,color:C.black,lineHeight:1.1}}>{data.companyName}</h2>
            <div className="flex items-center gap-3 mt-1.5" style={{fontFamily:sans,fontSize:12,color:C.gray}}>
              <span className="font-medium">{data.ticker}</span><span>·</span><span>{data.market}</span>
              <span>·</span><span>{data.currency}</span>
              {data.isBank&&<><span>·</span><span style={{color:C.purple}}>Financial institution</span></>}
            </div>
          </div>
          <div className="text-right">
            <div style={{fontFamily:sans,fontSize:24,fontWeight:600,color:C.black}}>
              {fN(data.sharePrice,data.sharePrice<100?2:0)}
              <span className="ml-1 text-xs font-normal" style={{color:C.gray}}>{data.currency}</span>
            </div>
            <div className="text-[10px]" style={{fontFamily:sans,color:"#999"}}>as of {data.sharePriceDate}</div>
          </div>
        </div>
        <div className="flex gap-0 mt-4 -mb-3 border-b overflow-x-auto" style={{borderColor:C.lightGray}}>
          {PANES.map(p=>(
            <button key={p.id} onClick={()=>setPane(p.id)} className="px-4 py-2 text-xs transition-colors whitespace-nowrap"
              style={{fontFamily:sans,fontWeight:pane===p.id?600:400,color:pane===p.id?C.black:C.gray,
                borderBottom:pane===p.id?`2px solid ${C.green}`:"2px solid transparent",marginBottom:-1}}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="bg-white rounded-b-xl shadow-sm border border-gray-200 border-t-0 p-5">
        {pane==="share"  &&<PaneShare d={data}/>}
        {pane==="val"    &&<PaneVal d={data}/>}
        {pane==="upside" &&<PaneUpsides d={data}/>}
        {pane==="holders"&&<PaneHolders d={data}/>}
        {pane==="bs"     &&<PaneBS d={data}/>}
        {pane==="div"    &&<PaneDivisions d={data}/>}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// PANE 1: Share & Market Statistics
// ════════════════════════════════════════════════════════════════════════════
function PaneShare({d}:{d:GlanceData}){
  const ccy=d.currency;
  const stats=d.excelStats;
  const lastH=d.historicals?.length>0?d.historicals[d.historicals.length-1]:null;
  const revBn=stats?.latestRevenueBn??(lastH?lastH.revenue/1e9:0);

  return(
    <div className="max-w-2xl">
      <Sec>Share & market statistics</Sec>
      <div className="mt-3 space-y-1.5">
        <KV l={`Share price (${ccy}/share)`} v={fN(d.sharePrice,d.sharePrice<100?2:0)} a/>
        <KV l="No. of shares (million)" v={fN(d.sharesOutstanding/1e6,1)}/>
        <KV l={`Market Value (${ccy} billion)`} v={fBn(d.marketCap/1e9)}/>
        <KV l="Market Value (mUSD)" v={fBn(d.marketCapUSD/1e6)}/>
        <SepLine/>
        <KV l={`Net debt`} v={fBn(d.netDebt/1e9)} s={`${ccy} bn`}/>
        {stats&&stats.adjustedNetDebt!==d.netDebt/1e9&&<KV l="Adjusted net debt" v={fBn(stats.adjustedNetDebt)} s={`${ccy} bn`}/>}
        <SepLine/>
        <KV l={`EV (${ccy} billion)`} v={fBn(d.enterpriseValue/1e9)} a/>
        <KV l="Price / book" v={mx(d.priceToBook)}/>
      </div>

      <div className="mt-6">
        <Sub>Absolute size</Sub>
        <div className="space-y-1.5">
          <KV l={`${stats?.latestYear||lastH?.year||""} revenues (bn${ccy})`} v={fBn(revBn)}/>
          <KV l={`${stats?.latestYear||lastH?.year||""} revenues (mUSD)`} v={fBn(stats?.latestRevenueMUSD)}/>
          <KV l={`${stats?.latestYear||lastH?.year||""} NPATMI (bn${ccy})`} v={fBn(stats?.latestNPATMIBn??(lastH?lastH.npatmi/1e9:null))}/>
        </div>
      </div>

      <div className="mt-6">
        <Sub>Liquidity</Sub>
        <div className="space-y-1.5">
          <KV l="180 day ADTV (USD)" v={stats?.adtv180dUSD?fN(stats.adtv180dUSD,0):"—"}/>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// PANE 2: Valuation & Ratios — with As-is / Full-potential toggle
// ════════════════════════════════════════════════════════════════════════════
function PaneVal({d}:{d:GlanceData}){
  const [mode,setMode]=useState<"asis"|"fullpot"|"broker">("asis");
  const sm=d.screeningMetrics;

  if(!sm||sm.years.length===0){
    return <Empty>No valuation data available</Empty>;
  }

  const nActual=sm.years.length;
  const useForecast = mode==="asis" ? {
    years: sm.forecastYears,
    evSales: sm.f_evSales, evEbitda: sm.f_evEbitda, evEbit: sm.f_evEbit, pe: sm.f_pe, pb: sm.f_pb, netDebtEquity: sm.f_netDebtEquity,
    revenueGrowth: sm.f_revenueGrowth, netProfitGrowth: sm.f_netProfitGrowth,
    grossMargin: sm.f_grossMargin, ebitMargin: sm.f_ebitMargin, netMargin: sm.f_netMargin, fcfMargin: sm.f_fcfMargin,
    roe: sm.f_roe, roa: sm.f_roa, roce: sm.f_roce, roic: sm.f_roic,
    divYield: sm.f_divYield, fcfYield: sm.f_fcfYield,
  } : mode==="fullpot" ? {
    years: sm.fullPotYears,
    evSales: sm.fp_evSales, evEbitda: sm.fp_evEbitda, evEbit: sm.fp_evEbit, pe: sm.fp_pe, pb: sm.fp_pb, netDebtEquity: sm.fp_netDebtEquity,
    revenueGrowth: sm.fp_revenueGrowth, netProfitGrowth: sm.fp_netProfitGrowth,
    grossMargin: sm.fp_grossMargin, ebitMargin: sm.fp_ebitMargin, netMargin: sm.fp_netMargin, fcfMargin: sm.fp_fcfMargin,
    roe: sm.fp_roe, roa: sm.fp_roa, roce: sm.fp_roce, roic: sm.fp_roic,
    divYield: sm.fp_divYield, fcfYield: sm.fp_fcfYield,
  } : {
    years: sm.brokerYears,
    evSales: sm.bc_evSales, evEbitda: sm.bc_evEbitda, evEbit: sm.bc_evEbit, pe: sm.bc_pe, pb: sm.bc_pb, netDebtEquity: sm.bc_netDebtEquity,
    revenueGrowth: sm.bc_revenueGrowth, netProfitGrowth: sm.bc_netProfitGrowth,
    grossMargin: sm.bc_grossMargin, ebitMargin: sm.bc_ebitMargin, netMargin: sm.bc_netMargin, fcfMargin: sm.bc_fcfMargin,
    roe: sm.bc_roe, roa: sm.bc_roa, roce: sm.bc_roce, roic: sm.bc_roic,
    divYield: sm.bc_divYield, fcfYield: sm.bc_fcfYield,
  };
  const nForecast=useForecast.years.length;
  const totalCols=nActual+nForecast+2;
  const hasFP = sm.fullPotYears.length > 0;
  const hasBroker = sm.brokerYears.length > 0;
  const emptyF = Array(nForecast).fill(null);

  return(
    <div>
      <div className="flex items-center justify-between mb-3">
        <Sec>Summary of valuation multiples</Sec>
        <ToggleGroup value={mode} onChange={setMode} options={[
          {value:"asis" as const,label:"As-is (AI)"},
          ...(hasFP?[{value:"fullpot" as const,label:"Full potential (FP)"}]:[]),
          ...(hasBroker?[{value:"broker" as const,label:"Broker consensus"}]:[]),
        ]}/>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px]" style={{fontFamily:sans}}>
          <thead>
            <tr style={{borderBottom:`1px solid ${C.lightGray}`}}>
              <th className="text-left py-1 pr-2 w-56"></th>
              <th className="text-left py-1 pr-2 w-16"></th>
              {nActual>0&&<th colSpan={nActual} className="text-center text-[10px] py-1" style={{color:C.gray,fontWeight:500,borderBottom:`1px solid ${C.lightGray}`}}>Actuals</th>}
              {nForecast>0&&<th colSpan={nForecast} className="text-center text-[10px] py-1" style={{color:C.darkGreen,fontWeight:500,borderBottom:`1px solid ${C.lightGray}`,background:"#FAFFF9"}}>{mode==="asis"?"EC As-is estimates":mode==="fullpot"?"EC Full-potential estimates":"Broker consensus"}</th>}
            </tr>
            <tr style={{borderBottom:`2px solid ${C.lightGray}`}}>
              <th className="text-left py-1.5 pr-2" style={{color:C.gray,fontWeight:500}}></th>
              <th className="text-left py-1.5 pr-2" style={{color:C.gray,fontWeight:500}}>Good?</th>
              {sm.years.map(y=><th key={`a-${y}`} className="text-right py-1.5 px-1.5 min-w-[48px]" style={{color:C.gray,fontWeight:500}}>{y}</th>)}
              {useForecast.years.map(y=><th key={`f-${y}`} className="text-right py-1.5 px-1.5 min-w-[48px]" style={{color:C.darkGreen,fontWeight:500,background:"#FAFFF9"}}>{y}E</th>)}
            </tr>
          </thead>
          <tbody>
            <GH label="Valuation" cols={totalCols}/>
            <RR2 l="EV/Sales" a={sm.evSales} f={useForecast.evSales} fmt="mx"/>
            <RR2 l="EV/EBITDA" a={sm.evEbitda} f={useForecast.evEbitda} fmt="mx"/>
            <RR2 l="EV/EBIT" a={sm.evEbit} f={useForecast.evEbit} fmt="mx"/>
            <RR2 l="P/E" a={sm.pe} f={useForecast.pe} fmt="mx"/>
            <RR2 l="P/B" a={sm.pb} f={useForecast.pb} fmt="mx"/>
            <RR2 l="Net debt / Equity" a={sm.netDebtEquity} f={useForecast.netDebtEquity} fmt="mx"/>

            <GH label="Growth" cols={totalCols}/>
            <RR2 l="Revenue growth" th="> 15%" a={sm.revenueGrowth} f={useForecast.revenueGrowth} fmt="pct"/>
            <RR2 l="Net profit growth" th="> 15%" a={sm.netProfitGrowth} f={useForecast.netProfitGrowth} fmt="pct"/>

            <GH label="Margins" cols={totalCols}/>
            <RR2 l="Gross margin" th="> 40%" a={sm.grossMargin} f={useForecast.grossMargin} fmt="pct" note="Gross profit from Yahoo Finance fundamentalsTimeSeries (grossProfit field). May differ from VN GAAP if Yahoo reclassifies some costs differently — cross-check against annual report"/>
            <RR2 l="EBIT margin" a={sm.ebitMargin} f={useForecast.ebitMargin} fmt="pct"/>
            <RR2 l="Net profit margin" a={sm.netMargin} f={useForecast.netMargin} fmt="pct" note="Uses Yahoo's 'diluted NI available to common stockholders' (netIncomeCommonStockholders) — i.e. NPATMI excluding minority interests"/>
            <RR2 l="FCF margin" a={sm.fcfMargin} f={useForecast.fcfMargin} fmt="pct"/>

            <GH label="P&L Ratios" cols={totalCols} note="Sourced from Yahoo Finance fundamentalsTimeSeries using international reporting conventions. Investing.com overrides where available. Always verify SG&A and gross profit against VN GAAP annual report — some cost lines may be classified differently"/>
            <RR2 l="SG&A / Gross profit" th="< 30%" a={sm.sgaGrossProfit} f={emptyF} fmt="pct" note="SG&A = sellingAndMarketingExpense + generalAndAdministrativeExpense from Yahoo. VN GAAP often books distribution/admin expenses separately — some items may appear in 'other operating expenses' not captured here"/>
            <RR2 l="Depreciation / Gross profit" th="< 10%" a={sm.depGrossProfit} f={emptyF} fmt="pct" note="D&A from Yahoo's reconciledDepreciation field. Investing.com-derived (EBITDA − EBIT) used as override when available — that approach is an approximation, may differ from directly reported D&A"/>
            <RR2 l="Interest exp. / Op. income" th="< 15%" a={sm.intExpOpIncome} f={emptyF} fmt="pct" note="interestExpenseNonOperating from Yahoo. For conglomerates with finance arms or Vietnamese banks, this excludes interest income — the net financing cost is lower than this figure implies"/>

            <GH label="Cash conversion" cols={totalCols}/>
            <RR2 l="FCF ex tax / EBIT" th=">85%" a={sm.fcfExTaxEbit} f={emptyF} fmt="pct"/>
            <RR2 l="CFO / EBITDA" th=">85%" a={sm.cfoEbitda} f={emptyF} fmt="pct"/>
            <RR2 l="CAPEX / Net earnings" th="<25%" a={sm.capexNetEarnings} f={emptyF} fmt="pct" note="Capex from Yahoo Finance cash flow data — not available for all stocks or all years (gaps show as —)"/>

            <GH label="Leverage" cols={totalCols}/>
            <RR2 l="Short-term debt / Asset" a={sm.stDebtAsset} f={emptyF} fmt="pct"/>
            <RR2 l="Long-term debt / Net earn." th="< 4x" a={sm.ltDebtNetEarnings} f={emptyF} fmt="mx"/>
            <RR2 l="Total liabilities / Equity" th="< 80%" a={sm.totalLiabEquity} f={emptyF} fmt="pct"/>

            <GH label="Return on capital" cols={totalCols}/>
            <RR2 l="ROE" th=">20%" a={sm.roe} f={useForecast.roe} fmt="pct"/>
            <RR2 l="ROA" th=">15%" a={sm.roa} f={useForecast.roa} fmt="pct"/>
            <RR2 l="ROCE" th=">20%" a={sm.roce} f={useForecast.roce} fmt="pct"/>
            <RR2 l="ROIC" th=">20%" a={sm.roic} f={useForecast.roic} fmt="pct" note="EBIT ÷ Invested Capital (Equity + Debt − Cash). Invested capital from Yahoo Finance fundamentalsTimeSeries; where not available, computed as Equity + Debt − Cash"/>
            <RR2 l="EBITA / NWC" th=">45%" a={sm.ebitaNwc} f={emptyF} fmt="pct"/>

            <GH label="Distributions" cols={totalCols}/>
            <RR2 l="Dividend yield (% of M.cap)" th=">5%" a={sm.divYield} f={useForecast.divYield} fmt="pct"/>
            <RR2 l="FCF yield (% of M.cap)" th=">10%" a={sm.fcfYield} f={useForecast.fcfYield} fmt="pct"/>
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// PANE 3: Upsides — toggle As-is (AI) / Full potential (FP) / Downside
// (No broker consensus here — broker has no upside calc)
// ════════════════════════════════════════════════════════════════════════════
function PaneUpsides({d}:{d:GlanceData}){
  const [mode,setMode]=useState<"asis"|"fullpot"|"downside">("asis");
  const ccy=d.currency;

  const pe = mode==="asis" ? d.excelUpside
           : mode==="fullpot" ? d.excelUpsideFullPot
           : null;
  const ev = mode==="asis" ? d.excelEVEBITUpside
           : mode==="fullpot" ? d.excelEVEBITUpsideFullPot
           : null;
  const sotp = mode==="asis" ? d.excelSOTPai
             : mode==="fullpot" ? d.excelSOTPfp
             : null;
  const wc = d.excelWorstCase;

  const hasFP = (d.excelUpsideFullPot&&d.excelUpsideFullPot.irr!=null) || (d.excelEVEBITUpsideFullPot&&d.excelEVEBITUpsideFullPot.irr!=null) || (d.excelSOTPfp&&d.excelSOTPfp.irr!=null);
  const hasDownside = wc && (wc.totalUpside!=null || wc.revenues!=null);

  return(
    <div>
      <div className="flex items-center justify-between mb-3">
        <Sec>Upside calculations</Sec>
        <ToggleGroup value={mode} onChange={setMode} options={[
          {value:"asis" as const,label:"As-is (AI)"},
          ...(hasFP?[{value:"fullpot" as const,label:"Full potential (FP)"}]:[]),
          ...(hasDownside?[{value:"downside" as const,label:"Downside"}]:[]),
        ]}/>
      </div>
      <Ccy c={`${ccy} · EC 25% USD IRR hurdle · Scenario: ${mode==="asis"?"As-is":mode==="fullpot"?"Full potential":"Downside"}`}/>

      {/* As-is / Full potential: show P/E, EV/EBIT, SOTP cards */}
      {mode!=="downside" && (
        <div className="mt-4 grid grid-cols-2 gap-4">
          {pe&&pe.irr!=null&&<UpsideCardPE d={pe} ccy={ccy}/>}
          {ev&&ev.irr!=null&&<UpsideCardEV d={ev} ccy={ccy}/>}
          {sotp&&sotp.irr!=null&&<UpsideCardSOTP d={sotp} ccy={ccy} title={`SOTP valuation — ${mode==="asis"?"AI (As-is)":"FP (Full potential)"}`}/>}
        </div>
      )}

      {/* Downside: show worst case card full-width */}
      {mode==="downside" && wc && (
        <div className="mt-4 max-w-2xl">
          <UpsideCardWorst d={wc} ccy={ccy}/>
        </div>
      )}

      {/* Show "no upside" if needed */}
      {mode!=="downside" && !(pe&&pe.irr!=null) && !(ev&&ev.irr!=null) && !(sotp&&sotp.irr!=null) && (
        <Empty>No upside calculations for this scenario</Empty>
      )}

      {/* Auto-generated fallback (Yahoo) */}
      {!d.excelUpside && d.projections && d.projections.length > 0 && (
        <div className="mt-5">
          <Sub>Auto-generated scenarios</Sub>
          <div className="grid grid-cols-2 gap-3">
            {d.projections.map(p=>(
              <div key={p.scenario} className="p-3 rounded-lg" style={{background:C.softWhite}}>
                <div className="text-[10px] mb-1" style={{color:C.gray,fontFamily:sans}}>{p.label}</div>
                <KV l="15x PE IRR" v={pct(p.exitPE15.irr)}/>
                <KV l="10x EV/EBIT IRR" v={pct(p.exitEVEBIT10.irr)}/>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UpsideCardPE({d,ccy}:{d:ExcelUpside;ccy:string}){
  return(
    <div className="p-4 rounded-lg border" style={{background:"#FAFFF9",borderColor:C.green}}>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs font-semibold" style={{color:C.darkGreen,fontFamily:sans}}>5-year upside (P/E valuation)</span>
      </div>
      <div className="space-y-1.5">
        {d.netIncomeTerminal!=null&&<KV l={`Net income ${d.terminalYear||"terminal"}E`} v={`${fBn(d.netIncomeTerminal,0)} bn${ccy}`}/>}
        {d.fwdPE!=null&&<KV l="12m fwd P/E" v={mx(d.fwdPE,0)}/>}
        {d.marketCap!=null&&<KV l="Market cap" v={`${fBn(d.marketCap,0)} bn${ccy}`}/>}
        {d.marketCapUSD!=null&&<KV l="Market cap (mUSD)" v={fBn(d.marketCapUSD,0)}/>}
        {d.exitPrice!=null&&<KV l="Exit price" v={`${fN(d.exitPrice,0)} ${ccy}`} a/>}
        {d.impliedPB!=null&&<KV l={`Implied P/B`} v={mx(d.impliedPB)}/>}
        {d.accDivYield!=null&&<KV l="Acc. div yield" v={pct(d.accDivYield)}/>}
        <Div/>
        {d.totalUpside!=null&&<KV l="Total upside (USD)" v={pct(d.totalUpside)} a/>}
        {d.irr!=null&&(
          <div className="flex justify-between items-baseline pt-1">
            <span className="text-xs font-semibold" style={{fontFamily:sans,color:C.gray}}>IRR (USD)</span>
            <span className="text-lg font-bold" style={{fontFamily:sans,color:irrClr(d.irr)}}>{pct(d.irr)}</span>
          </div>
        )}
        <HurdleCheck irr={d.irr}/>
      </div>
      {(d.historicalPE||d.peersPE)&&(
        <div className="mt-3 pt-3 border-t" style={{borderColor:C.lightGray}}>
          <Sub>P/E context</Sub>
          <div className="space-y-1">
            {d.historicalPE!=null&&<KV l="Historical P/E" v={mx(d.historicalPE)}/>}
            {d.peersPE!=null&&<KV l="Peers P/E" v={mx(d.peersPE)}/>}
          </div>
        </div>
      )}
    </div>
  );
}

function UpsideCardEV({d,ccy}:{d:ExcelEVEBITUpside;ccy:string}){
  return(
    <div className="p-4 rounded-lg border" style={{background:"#FAFFF9",borderColor:C.green}}>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs font-semibold" style={{color:C.darkGreen,fontFamily:sans}}>5-year upside (EV/EBIT valuation)</span>
      </div>
      <div className="space-y-1.5">
        {d.ebit2029E!=null&&<KV l="EBIT terminal E" v={`${fBn(d.ebit2029E,0)} bn${ccy}`}/>}
        {d.evEbitMult!=null&&<KV l="EV/EBIT multiple" v={mx(d.evEbitMult,0)}/>}
        {d.ev!=null&&<KV l="EV" v={`${fBn(d.ev,0)} bn${ccy}`}/>}
        {d.adjNetDebt!=null&&<KV l="Adjusted net debt (terminal)" v={`${fBn(d.adjNetDebt,0)} bn${ccy}`}/>}
        {d.minorityInt!=null&&<KV l="Minority interest" v={`${fBn(d.minorityInt,0)} bn${ccy}`}/>}
        {d.marketCap!=null&&<KV l="Market cap" v={`${fBn(d.marketCap,0)} bn${ccy}`}/>}
        {d.marketCapUSD!=null&&<KV l="Market cap (mUSD)" v={fBn(d.marketCapUSD,0)}/>}
        {d.exitPrice!=null&&<KV l="Exit price" v={`${fN(d.exitPrice,0)} ${ccy}`} a/>}
        {d.accDivYield!=null&&<KV l="Acc. div yield" v={pct(d.accDivYield)}/>}
        <Div/>
        {d.totalUpside!=null&&<KV l="Total upside (USD)" v={pct(d.totalUpside)} a/>}
        {d.irr!=null&&(
          <div className="flex justify-between items-baseline pt-1">
            <span className="text-xs font-semibold" style={{fontFamily:sans,color:C.gray}}>IRR (USD)</span>
            <span className="text-lg font-bold" style={{fontFamily:sans,color:irrClr(d.irr)}}>{pct(d.irr)}</span>
          </div>
        )}
        <HurdleCheck irr={d.irr}/>
      </div>
    </div>
  );
}

function UpsideCardSOTP({d,ccy,title}:{d:ExcelSOTP;ccy:string;title:string}){
  return(
    <div className="p-4 rounded-lg border" style={{background:"#FAFFF9",borderColor:C.green}}>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs font-semibold" style={{color:C.darkGreen,fontFamily:sans}}>{title}</span>
      </div>
      {/* Segment table */}
      {d.segments.length>0&&(
        <div className="mb-3">
          <table className="w-full text-[11px]" style={{fontFamily:sans}}>
            <thead>
              <tr style={{borderBottom:`1px solid ${C.lightGray}`}}>
                <th className="text-left py-1" style={{color:C.gray,fontWeight:500,fontSize:10}}>Segment</th>
                <th className="text-right py-1 px-1" style={{color:C.gray,fontWeight:500,fontSize:10}}>EBIT/NPAT</th>
                <th className="text-right py-1 px-1" style={{color:C.gray,fontWeight:500,fontSize:10}}>Mult.</th>
                <th className="text-right py-1 px-1" style={{color:C.gray,fontWeight:500,fontSize:10}}>Value</th>
              </tr>
            </thead>
            <tbody>
              {d.segments.map((s,i)=>(
                <tr key={i} style={{borderBottom:`1px solid ${C.lightGray}`}}>
                  <td className="py-1" style={{color:C.gray,fontSize:11}}>{s.name}{s.stake!=null&&s.stake<1?` (${pct(s.stake,0)})`:""}</td>
                  <td className="text-right py-1 px-1" style={{color:C.black,fontSize:11}}>{fBn(s.ebit??s.npat,0)}</td>
                  <td className="text-right py-1 px-1" style={{color:C.black,fontSize:11}}>{mx(s.evEbitMult??s.pe,0)}</td>
                  <td className="text-right py-1 px-1 font-medium" style={{color:C.black,fontSize:11}}>{fBn(s.valuation,0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="space-y-1.5 pt-2 border-t" style={{borderColor:C.lightGray}}>
        {d.ev!=null&&<KV l="EV" v={`${fBn(d.ev,0)} bn${ccy}`}/>}
        {d.netCash!=null&&<KV l="Net cash" v={`${fBn(d.netCash,0)} bn${ccy}`}/>}
        {d.equityValue!=null&&<KV l="Equity value" v={`${fBn(d.equityValue,0)} bn${ccy}`}/>}
        {d.marketValue!=null&&<KV l="Market value" v={`${fBn(d.marketValue,0)} bn${ccy}`}/>}
        {d.marketValueUSD!=null&&<KV l="Market value (mUSD)" v={fBn(d.marketValueUSD,0)}/>}
        {d.accDivYield!=null&&<KV l="Acc. div yield" v={pct(d.accDivYield)}/>}
        <Div/>
        {d.totalUpside!=null&&<KV l="Total upside (USD)" v={pct(d.totalUpside)} a/>}
        {d.irr!=null&&(
          <div className="flex justify-between items-baseline pt-1">
            <span className="text-xs font-semibold" style={{fontFamily:sans,color:C.gray}}>IRR (USD)</span>
            <span className="text-lg font-bold" style={{fontFamily:sans,color:irrClr(d.irr)}}>{pct(d.irr)}</span>
          </div>
        )}
        <HurdleCheck irr={d.irr}/>
      </div>
    </div>
  );
}

function UpsideCardWorst({d,ccy}:{d:NonNullable<GlanceData["excelWorstCase"]>;ccy:string}){
  return(
    <div className="p-4 rounded-lg border" style={{background:"#FDF0F0",borderColor:`${C.red}60`}}>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs font-semibold" style={{color:C.red,fontFamily:sans}}>Worst-case / downside</span>
      </div>
      <div className="space-y-1.5">
        {d.revenues!=null&&<KV l="Revenues" v={`${fBn(d.revenues,0)} bn${ccy}`}/>}
        {d.growth!=null&&<KV l="% growth" v={pct(d.growth)}/>}
        {d.ebit!=null&&<KV l="EBIT" v={`${fBn(d.ebit,0)} bn${ccy}`}/>}
        {d.ebitMargin!=null&&<KV l="EBIT margin" v={pct(d.ebitMargin)}/>}
        {d.npatmi!=null&&<KV l="NPATMI" v={`${fBn(d.npatmi,0)} bn${ccy}`}/>}
        {d.netMargin!=null&&<KV l="Net margin" v={pct(d.netMargin)}/>}
        {d.fwdPE!=null&&<KV l="12m fwd P/E" v={mx(d.fwdPE,0)}/>}
        {d.marketCap!=null&&<KV l="Market cap" v={`${fBn(d.marketCap,0)} bn${ccy}`}/>}
        <Div/>
        {d.totalUpside!=null&&(
          <div className="flex justify-between items-baseline pt-1">
            <span className="text-xs font-semibold" style={{fontFamily:sans,color:C.gray}}>Total upside/downside</span>
            <span className="text-base font-bold" style={{fontFamily:sans,color:d.totalUpside>=0?C.darkGreen:C.red}}>{pct(d.totalUpside)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function HurdleCheck({irr}:{irr:number|null}){
  return(
    <div className="mt-1 text-[10px] flex items-center gap-1" style={{color:C.gray,fontFamily:sans}}>
      EC hurdle: 25% USD IRR
      {(irr??0)>=.25
        ?<span style={{color:C.darkGreen}}>&#10003; Passes</span>
        :<span style={{color:C.red}}>&#10007; Below hurdle</span>}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// PANE 4: Shareholder structure
// ════════════════════════════════════════════════════════════════════════════
function PaneHolders({d}:{d:GlanceData}){
  const shs=d.shareholders||[];
  const bd=d.ownershipBreakdown;
  const total=shs.reduce((a,s)=>a+s.pct,0);

  if(shs.length===0) return <Empty>No shareholder data available. For Vietnam stocks this is fetched from cafef.vn automatically.</Empty>;

  // For the pie chart, group holders <1% into "Other reported holders"
  const PIE_THRESHOLD=0.01;
  const bigShs=shs.filter(s=>s.pct>=PIE_THRESHOLD);
  const smallPct=shs.filter(s=>s.pct<PIE_THRESHOLD).reduce((a,s)=>a+s.pct,0);
  const pieSlices=[
    ...bigShs.map(s=>({label:s.name,value:s.pct})),
    ...(smallPct>0?[{label:"Other reported holders",value:smallPct}]:[]),
  ];

  return(
    <div className="max-w-2xl">
      <Sec>Shareholder structure</Sec>

      {/* Aggregate breakdown badges */}
      {bd&&(
        <div className="flex gap-4 mt-3 mb-1 flex-wrap">
          {[
            {label:"Foreign",val:bd.foreignPct,color:C.blue,tip:"% of shares held by foreign investors per HOSE/HNX registry"},
            {label:"State",val:bd.statePct,color:C.purple,tip:"State-owned entity holdings per cafef.vn categorisation — some state entities (e.g. SCIC) may be classified under 'Other/local' instead"},
            {label:"Other / local",val:bd.otherPct,color:C.gray,tip:"Domestic private + any state entities not categorised as state by cafef"},
          ].map(({label,val,color,tip})=>(
            <div key={label} style={{display:"flex",flexDirection:"column",alignItems:"center",minWidth:80}}>
              <span style={{fontSize:18,fontWeight:700,color,fontFamily:sans}}>{pct(val,1)}</span>
              <span style={{fontSize:10,color:C.gray,fontFamily:sans}}>{label}<Note t={tip}/></span>
            </div>
          ))}
          {bd.asOfDate&&<span style={{fontSize:9,color:C.lightGray,fontFamily:sans,alignSelf:"flex-end",marginLeft:"auto"}}>as of {bd.asOfDate}</span>}
        </div>
      )}

      <div className="mt-4">
        <table className="w-full text-xs" style={{fontFamily:sans}}>
          <thead>
            <tr style={{borderBottom:`2px solid ${C.lightGray}`}}>
              <th className="text-left py-2 pr-4" style={{color:C.gray,fontWeight:500}}>Holder<Note t="Named holders from HOSE/HNX regulatory filings via cafef.vn. The same legal entity may appear under multiple registrations (e.g. different nominee custodians for one fund). Cross-check against the company's latest annual report shareholding disclosure."/></th>
              <th className="text-right py-2 px-2" style={{color:C.gray,fontWeight:500}}>No. of shares</th>
              <th className="text-right py-2 px-2" style={{color:C.gray,fontWeight:500}}>% own</th>
            </tr>
          </thead>
          <tbody>
            {shs.map((sh,i)=>(
              <tr key={i} style={{borderBottom:`1px solid ${C.lightGray}`}}>
                <td className="py-1.5 pr-4" style={{color:C.gray}}>{sh.name}</td>
                <td className="text-right py-1.5 px-2" style={{color:C.black}}>{sh.shares>0?fN(sh.shares,0):"—"}</td>
                <td className="text-right py-1.5 px-2" style={{color:C.black,fontWeight:500}}>{pct(sh.pct)}</td>
              </tr>
            ))}
            <tr style={{borderTop:`2px solid ${C.lightGray}`}}>
              <td className="py-1.5 pr-4 font-semibold" style={{color:C.black}}>Total (reported)</td>
              <td className="text-right py-1.5 px-2 font-semibold" style={{color:C.black}}>{fN(shs.reduce((a,s)=>a+s.shares,0),0)}</td>
              <td className="text-right py-1.5 px-2 font-semibold" style={{color:C.black}}>{pct(total,1)}</td>
            </tr>
          </tbody>
        </table>

        {/* Pie chart */}
        <div className="mt-6">
          <Sub>Named holders</Sub>
          <PieChart slices={pieSlices}/>
        </div>

        {/* Source attribution */}
        {bd?.source&&(
          <div className="mt-4" style={{fontSize:9,color:C.lightGray,fontFamily:sans}}>
            Source: {bd.source} · Regulatory disclosures (≥1% ownership threshold)
          </div>
        )}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// PANE 5: Simplified Balance Sheet
// ════════════════════════════════════════════════════════════════════════════
function PaneBS({d}:{d:GlanceData}){
  const ccy=d.currency;
  const bs=d.balanceSheet;
  if(!bs) return <Empty>No balance sheet data</Empty>;
  const lastH=d.historicals?.length>0?d.historicals[d.historicals.length-1]:null;
  const revBn=d.excelStats?.latestRevenueBn??(lastH?lastH.revenue/1e9:0);
  // Derive FX rate (local currency per USD) from market cap figures
  // fx = VND_per_USD / 1e3, giving bnVND per mUSD conversion factor
  // marketCap (abs VND) / marketCapUSD (abs USD) = VND/USD exchange rate (~25,500)
  // dividing by 1e3: bnVND per mUSD = (VND/USD) × (mUSD/1e6 USD) × (1e9 VND/bnVND) = rate/1e3
  const fx=(d.marketCapUSD&&d.marketCapUSD>0&&d.marketCap>0)?d.marketCap/d.marketCapUSD/1e3:undefined;

  return(
    <div className="max-w-4xl">
      <Sec>Simplified Balance Sheet</Sec>
      <Ccy c={`${ccy} billion · ${d.excelStats?.latestYear||lastH?.year||"Latest"}`}/>
      {bs.nwc!==0&&(
        <div className="mt-2 text-[10px] italic" style={{color:C.gray,fontFamily:sans}}>
          Note: NWC (Net Working Capital) intentionally mixes current assets and liabilities — it equals Receivables + Inventory − Payables + other WC items.
        </div>
      )}
      <div className="mt-3">
        <table className="w-full text-xs" style={{fontFamily:sans}}>
          <thead>
            <tr style={{borderBottom:`2px solid ${C.lightGray}`}}>
              <th className="text-left py-1.5 pr-2" style={{color:C.gray,fontWeight:500,fontSize:10}}></th>
              <th className="text-right py-1.5 px-2" style={{color:C.gray,fontWeight:500,fontSize:10}}>bn{ccy}</th>
              <th className="text-right py-1.5 px-2" style={{color:C.gray,fontWeight:500,fontSize:10}}>mUSD<Note t="Converted using today's implied FX rate (market cap ÷ market cap USD) — not the year-end exchange rate the financials were reported at"/></th>
              <th className="text-right py-1.5 px-2" style={{color:C.gray,fontWeight:500,fontSize:10}}>% of sales</th>
            </tr>
          </thead>
          <tbody>
            <BSR l="Cash & equivalents" v={bs.cash/1e9} sales={revBn} fx={fx}/>
            <BSR l="Short-term investment" v={bs.shortTermInvestment/1e9} sales={revBn} fx={fx}/>
            <BSRNote l="NWC (Net Working Capital)" v={bs.nwc/1e9} sales={revBn} note="intentionally mixes assets & liabilities" fx={fx} b/>
            <BSRSub l="Receivables" v={bs.receivables/1e9} sales={revBn} fx={fx}/>
            <BSRSub l="Inventory" v={bs.inventories/1e9} sales={revBn} fx={fx}/>
            <BSRSub l="Payables" v={bs.payables/1e9} sales={revBn} fx={fx}/>
            <BSRSub l="Other current assets" v={bs.otherCurrentAssets/1e9} sales={revBn} fx={fx}/>
            <BSR l="Long term receivables" v={bs.longTermReceivables/1e9} sales={revBn} fx={fx}/>
            <BSR l="Fixed assets" v={bs.fixedAssets/1e9} sales={revBn} fx={fx}/>
            <BSR l="Investment properties" v={bs.investmentProperties/1e9} sales={revBn} fx={fx}/>
            <BSR l="CIP" v={bs.cip/1e9} sales={revBn} fx={fx}/>
            <BSR l="Long term investments" v={bs.longTermInvestments/1e9} sales={revBn} fx={fx}/>
            <BSR l="Others non-current assets" v={bs.otherNonCurrentAssets/1e9} sales={revBn} fx={fx}/>
            <tr style={{borderTop:`2px solid ${C.lightGray}`,borderBottom:`2px solid ${C.lightGray}`}}>
              <td className="text-left py-1.5 pr-2 font-semibold" style={{color:C.black,fontSize:11}}>Total assets</td>
              <td className="text-right py-1.5 px-2 font-semibold" style={{color:C.black,fontSize:11}}>{fBn(bs.totalAssets/1e9)}</td>
              <td className="text-right py-1.5 px-2" style={{color:C.gray,fontSize:11}}>{fx&&bs.totalAssets?fBn(bs.totalAssets/1e9/fx):"—"}</td>
              <td className="text-right py-1.5 px-2" style={{color:C.gray,fontSize:11}}>{revBn>0?pct((bs.totalAssets/1e9)/revBn):"—"}</td>
            </tr>
            <tr><td colSpan={4} className="py-2"/></tr>
            <BSR l="Current liabilities" v={bs.currentLiabilities/1e9} sales={revBn} fx={fx}/>
            <BSR l="Non current liabilities" v={bs.nonCurrentLiabilities/1e9} sales={revBn} fx={fx}/>
            <BSR l="Equity" v={bs.equity/1e9} sales={revBn} fx={fx} b/>
            <BSR l="Minority interests" v={bs.minorityInterests/1e9} sales={revBn} fx={fx}/>
            <tr style={{borderTop:`2px solid ${C.lightGray}`}}>
              <td className="text-left py-1.5 pr-2 font-semibold" style={{color:C.black,fontSize:11}}>Total liab. & equities</td>
              <td className="text-right py-1.5 px-2 font-semibold" style={{color:C.black,fontSize:11}}>{fBn((bs.totalLiabilities+bs.equity+bs.minorityInterests)/1e9)}</td>
              <td className="text-right py-1.5 px-2" style={{color:C.gray,fontSize:11}}>{fx?fBn((bs.totalLiabilities+bs.equity+bs.minorityInterests)/1e9/fx):"—"}</td>
              <td className="text-right py-1.5 px-2" style={{color:C.gray,fontSize:11}}>—</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// PANE 6: Divisions
// ════════════════════════════════════════════════════════════════════════════
function PaneDivisions({d}:{d:GlanceData}){
  const ccy=d.currency;
  const divs=d.divisions||[];
  const divGP=d.divisionGP||[];
  const totalRev=divs.reduce((a,x)=>a+x.revenue,0);
  const totalGP=divGP.reduce((a,x)=>a+x.grossProfit,0);

  if(divs.length===0&&divGP.length===0) return <Empty>No division data in the Excel glance.</Empty>;

  return(
    <div className="grid grid-cols-2 gap-8">
      {divs.length>0&&(
        <div>
          <Sec>Revenues by division</Sec>
          <Ccy c={`${ccy} billion`}/>
          <table className="w-full text-xs mt-3" style={{fontFamily:sans}}>
            <thead>
              <tr style={{borderBottom:`2px solid ${C.lightGray}`}}>
                <th className="text-left py-1.5 pr-2" style={{color:C.gray,fontWeight:500,fontSize:10}}></th>
                <th className="text-right py-1.5 px-2" style={{color:C.gray,fontWeight:500,fontSize:10}}>bn{ccy}</th>
                <th className="text-right py-1.5 px-2" style={{color:C.gray,fontWeight:500,fontSize:10}}>% of tot.</th>
              </tr>
            </thead>
            <tbody>
              {divs.map((x,i)=>(
                <tr key={i} style={{borderBottom:`1px solid ${C.lightGray}`}}>
                  <td className="py-1 pr-2" style={{color:C.gray,fontSize:11}}>{x.name}</td>
                  <td className="text-right py-1 px-2" style={{color:C.black,fontSize:11}}>{fBn(x.revenue,0)}</td>
                  <td className="text-right py-1 px-2" style={{color:C.gray,fontSize:11}}>{pct(x.pctOfTotal)}</td>
                </tr>
              ))}
              <tr style={{borderTop:`2px solid ${C.lightGray}`}}>
                <td className="py-1.5 pr-2 font-semibold" style={{color:C.black,fontSize:11}}>Total</td>
                <td className="text-right py-1.5 px-2 font-semibold" style={{color:C.black,fontSize:11}}>{fBn(totalRev,0)}</td>
                <td className="text-right py-1.5 px-2 font-semibold" style={{color:C.black,fontSize:11}}>100.0%</td>
              </tr>
            </tbody>
          </table>

          {/* Pie chart */}
          <div className="mt-5">
            <PieChart slices={divs.map(x=>({label:x.name,value:x.pctOfTotal}))}/>
          </div>
        </div>
      )}

      {divGP.length>0&&(
        <div>
          <Sec>Gross profit by division</Sec>
          <Ccy c={`${ccy} billion`}/>
          <table className="w-full text-xs mt-3" style={{fontFamily:sans}}>
            <thead>
              <tr style={{borderBottom:`2px solid ${C.lightGray}`}}>
                <th className="text-left py-1.5 pr-2" style={{color:C.gray,fontWeight:500,fontSize:10}}></th>
                <th className="text-right py-1.5 px-2" style={{color:C.gray,fontWeight:500,fontSize:10}}>bn{ccy}</th>
                <th className="text-right py-1.5 px-2" style={{color:C.gray,fontWeight:500,fontSize:10}}>% of tot.</th>
              </tr>
            </thead>
            <tbody>
              {divGP.map((x,i)=>(
                <tr key={i} style={{borderBottom:`1px solid ${C.lightGray}`}}>
                  <td className="py-1 pr-2" style={{color:C.gray,fontSize:11}}>{x.name}</td>
                  <td className="text-right py-1 px-2" style={{color:C.black,fontSize:11}}>{fBn(x.grossProfit,0)}</td>
                  <td className="text-right py-1 px-2" style={{color:C.gray,fontSize:11}}>{pct(x.pctOfTotal)}</td>
                </tr>
              ))}
              <tr style={{borderTop:`2px solid ${C.lightGray}`}}>
                <td className="py-1.5 pr-2 font-semibold" style={{color:C.black,fontSize:11}}>Total</td>
                <td className="text-right py-1.5 px-2 font-semibold" style={{color:C.black,fontSize:11}}>{fBn(totalGP,0)}</td>
                <td className="text-right py-1.5 px-2 font-semibold" style={{color:C.black,fontSize:11}}>100.0%</td>
              </tr>
            </tbody>
          </table>

          {/* Pie chart */}
          <div className="mt-5">
            <PieChart slices={divGP.map(x=>({label:x.name,value:x.pctOfTotal}))}/>
          </div>
        </div>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// PRIMITIVES
// ════════════════════════════════════════════════════════════════════════════
function Sec({children}:{children:React.ReactNode}){
  return<h3 style={{fontFamily:serif,fontWeight:300,fontSize:18,color:C.black,lineHeight:1.2}}>{children}</h3>;
}
function Sub({children}:{children:React.ReactNode}){
  return<h4 className="mb-2 mt-3" style={{fontFamily:sans,fontSize:10,fontWeight:600,color:C.gray,textTransform:"uppercase",letterSpacing:.5}}>{children}</h4>;
}
function Ccy({c}:{c:string}){
  return<span className="inline-block mt-1 px-2 py-0.5 rounded text-[9px]" style={{background:"#EEF4FB",color:C.blue,fontFamily:sans,fontWeight:500}}>{c}</span>;
}
function KV({l,v,s,a}:{l:string;v:string;s?:string;a?:boolean}){
  return<div className="flex items-center justify-between text-xs" style={{fontFamily:sans}}>
    <span style={{color:C.gray}}>{l}</span>
    <span style={{color:a?C.black:C.gray,fontWeight:a?600:400}}>{v}{s&&<span className="ml-1 text-[10px]" style={{color:"#999"}}>{s}</span>}</span>
  </div>;
}
function Div(){return<div className="border-t my-1.5" style={{borderColor:C.lightGray}}/>;}
function SepLine(){return<div className="border-t my-2" style={{borderColor:C.lightGray}}/>;}
function Empty({children}:{children:React.ReactNode}){return<div className="text-xs py-12 text-center" style={{color:"#999",fontFamily:sans}}>{children}</div>;}

/** Pie chart using SVG arcs */
function PieChart({slices,size=200}:{slices:{label:string;value:number}[];size?:number}){
  const colors=["#00B0F0","#95D6BA","#9061DA","#FB87A8","#C9A84C","#2C7C2E","#8D73BD","#D03232"];
  const cx=size/2, cy=size/2, r=size/2-4;
  const total=slices.reduce((a,s)=>a+s.value,0) || 1;
  let cumulative=0;
  const paths=slices.map((s,i)=>{
    const startAngle=(cumulative/total)*2*Math.PI - Math.PI/2;
    cumulative+=s.value;
    const endAngle=(cumulative/total)*2*Math.PI - Math.PI/2;
    const x1=cx+r*Math.cos(startAngle), y1=cy+r*Math.sin(startAngle);
    const x2=cx+r*Math.cos(endAngle), y2=cy+r*Math.sin(endAngle);
    const largeArc = (s.value/total) > 0.5 ? 1 : 0;
    // Handle single-slice case (full circle)
    if (slices.length===1 || s.value/total >= 0.999) {
      return <circle key={i} cx={cx} cy={cy} r={r} fill={colors[i%colors.length]}/>;
    }
    const pathD=`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
    return <path key={i} d={pathD} fill={colors[i%colors.length]}/>;
  });
  return(
    <div className="flex items-center gap-4">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {paths}
      </svg>
      <div className="flex flex-col gap-1.5">
        {slices.map((s,i)=>(
          <div key={i} className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm" style={{background:colors[i%colors.length]}}/>
            <span className="text-xs" style={{color:C.gray,fontFamily:sans}}>{s.label}</span>
            <span className="text-xs font-medium" style={{color:C.black,fontFamily:sans}}>{pct(s.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ToggleGroup<T extends string>({value,onChange,options}:{value:T;onChange:(v:T)=>void;options:readonly {value:T;label:string}[]}){
  return(
    <div className="inline-flex rounded border" style={{borderColor:C.lightGray,fontFamily:sans}}>
      {options.map(o=>(
        <button key={o.value} onClick={()=>onChange(o.value)}
          className="px-3 py-1 text-[11px] transition-colors"
          style={{background:value===o.value?C.green:"white",color:value===o.value?"white":C.gray,fontWeight:500}}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function BSR({l,v,sales,fx,b}:{l:string;v:number;sales:number;fx?:number;b?:boolean}){
  const pctS=sales>0?v/sales:0;
  const vUSD=fx&&fx>0&&v!==0?v/fx:null;
  return<tr style={{borderBottom:`1px solid ${C.lightGray}`}}>
    <td className="text-left py-1 pr-2" style={{color:C.gray,fontWeight:b?600:400,fontFamily:sans,fontSize:11}}>{l}</td>
    <td className="text-right py-1 px-2" style={{color:v<0?C.red:C.black,fontWeight:b?600:400,fontFamily:sans,fontSize:11}}>{v===0?"—":fBn(v)}</td>
    <td className="text-right py-1 px-2" style={{color:C.gray,fontFamily:sans,fontSize:11}}>{vUSD!=null?fBn(vUSD):"—"}</td>
    <td className="text-right py-1 px-2" style={{color:C.gray,fontFamily:sans,fontSize:11}}>{pctS!==0?pct(pctS):"—"}</td>
  </tr>;
}

function BSRNote({l,v,sales,note,fx,b}:{l:string;v:number;sales:number;note:string;fx?:number;b?:boolean}){
  const pctS=sales>0?v/sales:0;
  const vUSD=fx&&fx>0&&v!==0?v/fx:null;
  return<tr style={{background:"#F7F7F7"}}>
    <td className="text-left py-1 pr-2" style={{color:C.black,fontWeight:b?600:500,fontFamily:sans,fontSize:11}}>
      {l} <span className="italic font-normal" style={{color:"#999",fontSize:9}}>({note})</span>
    </td>
    <td className="text-right py-1 px-2" style={{color:v<0?C.red:C.black,fontWeight:b?600:500,fontFamily:sans,fontSize:11}}>{v===0?"—":fBn(v)}</td>
    <td className="text-right py-1 px-2" style={{color:C.gray,fontFamily:sans,fontSize:11}}>{vUSD!=null?fBn(vUSD):"—"}</td>
    <td className="text-right py-1 px-2" style={{color:C.gray,fontFamily:sans,fontSize:11}}>{pctS!==0?pct(pctS):"—"}</td>
  </tr>;
}

/** BS row as a sub-component (indented, smaller, visually grouped under parent like NWC) */
function BSRSub({l,v,sales,fx}:{l:string;v:number;sales:number;fx?:number}){
  const pctS=sales>0?v/sales:0;
  const vUSD=fx&&fx>0&&v!==0?v/fx:null;
  return<tr>
    <td className="text-left py-0.5 pr-2 pl-6" style={{color:"#888",fontStyle:"italic",fontFamily:sans,fontSize:10,borderLeft:`2px solid ${C.lightGray}`,marginLeft:12}}>
      <span style={{borderLeft:`2px solid ${C.lightGray}`,paddingLeft:8,marginLeft:8}}>↳ {l}</span>
    </td>
    <td className="text-right py-0.5 px-2" style={{color:v<0?C.red:"#888",fontFamily:sans,fontSize:10,fontStyle:"italic"}}>{v===0?"—":fBn(v)}</td>
    <td className="text-right py-0.5 px-2" style={{color:"#888",fontFamily:sans,fontSize:10}}>{vUSD!=null?fBn(vUSD):"—"}</td>
    <td className="text-right py-0.5 px-2" style={{color:"#888",fontFamily:sans,fontSize:10,fontStyle:"italic"}}>{pctS!==0?pct(pctS):"—"}</td>
  </tr>;
}

function GH({label,cols,note}:{label:string;cols:number;note?:string}){
  return<tr><td colSpan={cols} className="pt-3 pb-1" style={{fontFamily:sans,fontSize:10,fontWeight:600,color:C.gray,textTransform:"uppercase",letterSpacing:.5}}>
    {label}{note&&<Note t={note}/>}
  </td></tr>;
}

function RR2({l,th,a,f,fmt,note}:{l:string;th?:string;a:(number|null)[];f:(number|null)[];fmt:"pct"|"mx";note?:string}){
  const format=(v:number|null)=>fmt==="pct"?pct(v):mx(v);
  return<tr style={{borderBottom:`1px solid ${C.lightGray}`}}>
    <td className="text-left py-1 pr-2" style={{color:C.gray,fontFamily:sans,fontSize:11}}>{l}{note&&<Note t={note}/>}</td>
    <td className="text-left py-1 pr-2" style={{color:C.gray,fontFamily:sans,fontSize:10}}>{th||""}</td>
    {a.map((v,i)=><td key={`a${i}`} className="text-right py-1 px-1.5" style={{color:thClr(v,th),fontFamily:sans,fontSize:11}}>{format(v)}</td>)}
    {f.map((v,i)=><td key={`f${i}`} className="text-right py-1 px-1.5" style={{color:thClr(v,th),fontFamily:sans,fontSize:11,background:"#FAFFF9"}}>{format(v)}</td>)}
  </tr>;
}

/** Small inline caveat indicator — ℹ icon with hover tooltip */
function Note({t}:{t:string}){
  return<span title={t} style={{cursor:"help",marginLeft:4,fontSize:9,color:"#AAAAAA",fontStyle:"normal",verticalAlign:"middle"}}>ℹ</span>;
}
