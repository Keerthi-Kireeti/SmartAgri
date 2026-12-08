import { useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/Badge';
import { useFarmState } from '@/lib/useFarmState';
import { calculateHealth, calculatePestRisk, optimizeResources, estimateYield } from '@/lib/farmEngine';
import { BarChart3, TrendingUp, Droplets, Bug, Wheat, Activity, CalendarDays } from 'lucide-react';
import { LocalizedContent } from '@/agrismart/i18n';

type Range = '7d'|'30d'|'all';

export function AnalyticsPage() {
  const [range,setRange]=useState<Range>('30d');
  const [now]=useState(()=>Date.now());
  const farm=useFarmState();
  const weather=farm.weather;
  const health=farm.profileConfigured&&weather?calculateHealth(farm.inputs,weather,farm.analysis?.pestDisease,farm.analysis?.confidence??0):null;
  const pest=farm.profileConfigured&&weather?calculatePestRisk(farm.inputs.crop,farm.inputs.growthStage,weather):null;
  const resources=farm.profileConfigured&&weather&&pest?optimizeResources(farm.inputs,weather,pest.score):null;
  const yieldEstimate=health!==null&&weather?estimateYield(farm.inputs,weather,health):null;
  const cutoff=range==='7d'?now-7*86400000:range==='30d'?now-30*86400000:0;
  const activities=farm.activities.filter(a=>new Date(a.at).getTime()>=cutoff);
  const history=farm.history.filter(h=>new Date(h.at).getTime()>=cutoff);
  const confidenceHistory=history
    .filter(item=>Number.isFinite(item.confidence))
    .slice(0,12)
    .reverse();
  const kpis=[['Farm health estimate',health===null?'—':`${health}%`,Activity],['Pest-risk estimate',pest?`${pest.score}/100`:'—',Bug],['Water estimate',resources?`${resources.totalWaterLDay.toLocaleString()} L/day`:'—',Droplets],['Yield estimate',yieldEstimate===null?'—':`${yieldEstimate} t`,Wheat]] as const;
  return <LocalizedContent><div className="space-y-6"><PageHeader title="Farm Analytics" subtitle="Live metrics and your saved activity history" icon={<BarChart3 size={22}/>} action={<div className="flex gap-1 bg-white border border-neutral-200 rounded-xl p-1">{(['7d','30d','all'] as Range[]).map(r=><button key={r} onClick={()=>setRange(r)} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${range===r?'bg-primary-600 text-white':'text-neutral-500 hover:bg-neutral-50'}`}>{r==='all'?'All':r}</button>)}</div>}/>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{kpis.map(([label,value,Icon])=><div key={label} className="card p-5"><Icon size={20} className="text-primary-600"/><p className="text-xs text-neutral-400 mt-3">{label}</p><p className="text-2xl font-bold mt-1">{value}</p></div>)}</div>
    <div className="grid lg:grid-cols-2 gap-6"><div className="card p-5"><div className="flex justify-between"><div><h3 className="font-semibold">Image-analysis history</h3><p className="text-xs text-neutral-400">Stored in your AgriSmart farm history</p></div><Badge variant={history.length?'success':'info'}>{history.length} records</Badge></div>{history.length?<div className="mt-4 space-y-3">{history.slice(0,8).map((h,i)=><div key={`${h.at}-${i}`} className="flex items-center justify-between rounded-xl bg-neutral-50 p-3"><div><p className="text-sm font-medium">{h.crop} — {h.disease}</p><p className="text-xs text-neutral-400">{new Date(h.at).toLocaleString()}</p></div><Badge variant={/healthy|no disease/i.test(h.disease)?'success':'warning'}>{h.confidence}%</Badge></div>)}</div>:<div className="py-10 text-center text-sm text-neutral-400">Capture and analyze a crop photo to create your first data point.</div>}</div>
      <div className="card p-5"><div className="flex items-center justify-between"><div><h3 className="font-semibold">Image-model confidence</h3><p className="text-xs text-neutral-400">Recorded confidence for each saved analysis</p></div><TrendingUp size={20} className="text-primary-600"/></div>{confidenceHistory.length?<div role="img" aria-label="Image-model confidence history" className="mt-6 flex h-48 items-end gap-3 overflow-x-auto">{confidenceHistory.map((item,i)=>{const confidence=Math.min(100,Math.max(0,item.confidence));return <div key={`${item.at}-${i}`} className="flex h-full w-14 shrink-0 flex-col items-center justify-end gap-2"><span className="text-[10px] font-medium text-neutral-600">{confidence}%</span><div className="flex h-32 w-full items-end rounded-t-lg bg-neutral-100"><div className="w-full rounded-t-lg bg-primary-400" style={{height:`${confidence}%`}} title={`${confidence}% confidence`} /></div><span className="text-[10px] text-neutral-400">{new Date(item.at).toLocaleDateString(undefined,{month:'numeric',day:'numeric'})}</span></div>})}</div>:<div className="py-10 text-center text-sm text-neutral-400">No historical image-analysis confidence measurements yet.</div>}</div></div>
    <div className="card p-5"><div className="flex items-center gap-2"><CalendarDays size={18} className="text-primary-600"/><h3 className="font-semibold">Farm activity timeline</h3></div>{activities.length?<div className="mt-4 space-y-3">{activities.slice(0,12).map((a,i)=><div key={`${a.at}-${i}`} className="flex gap-3"><div className="w-2 h-2 rounded-full bg-primary-500 mt-2"/><div><p className="text-sm font-medium">{a.title}</p><p className="text-xs text-neutral-500">{a.detail}</p><p className="text-[10px] text-neutral-400 mt-0.5">{new Date(a.at).toLocaleString()}</p></div></div>)}</div>:<p className="text-sm text-neutral-400 mt-4">Your actions will appear here as you use the platform.</p>}</div>
    {!weather&&<div className="p-4 rounded-xl bg-warning-50 border border-warning-100 text-xs text-warning-700">Current-condition estimates are unavailable until farm weather is loaded. History contains only actions and image analyses recorded in this account.</div>}
  </div></LocalizedContent>;
}
