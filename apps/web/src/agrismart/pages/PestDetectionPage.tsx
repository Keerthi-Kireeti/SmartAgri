import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/Badge';
import { ProgressBar } from '@/components/ProgressBar';
import { SpeechQuestionBox } from '@/components/SpeechQuestionBox';
import { PestTreatmentAdvice } from '@/components/PestTreatmentAdvice';
import { addActivity } from '@/lib/farmState';
import { calculatePestRisk } from '@/lib/farmEngine';
import { Bug, CloudRain, Thermometer, Droplets, ShieldAlert, CheckCircle2, RefreshCw } from 'lucide-react';
import type { CropAnalysisResult } from '@/types';
import { useFarmState } from '@/lib/useFarmState';
import { LocalizedContent } from '@/agrismart/i18n';

interface PestDetectionProps {
 cropAnalysis?: CropAnalysisResult | null;
 onAskQuestion: (question: string) => void;
}

export function PestDetectionPage({cropAnalysis=null, onAskQuestion}:PestDetectionProps){
 const farm=useFarmState();const weather=farm.weather;const analysis=cropAnalysis??farm.analysis;const risk=farm.profileConfigured&&weather?calculatePestRisk(analysis?.crop||farm.inputs.crop,farm.inputs.growthStage,weather):null;
 const run=()=>{if(risk)addActivity({type:'risk',title:'Pest risk analyzed',detail:`${risk.pest}: ${risk.score}/100 (${risk.level})`});};
 return <LocalizedContent><div className="space-y-6"><PageHeader title="Proactive Pest Detection" subtitle="Rule-based risk estimates from crop stage and observed weather" icon={<Bug size={22}/>} action={<button onClick={run} disabled={!risk} className="btn-primary flex items-center gap-2 disabled:opacity-50"><RefreshCw size={16}/>Analyze pest risk</button>}/>
 {!weather||!farm.profileConfigured?<div className="card p-8 text-center"><CloudRain size={32} className="mx-auto text-neutral-300"/><h2 className="font-semibold mt-3">{farm.profileConfigured?'Live weather is required':'Farm details are required'}</h2><p className="text-sm text-neutral-500 mt-1">Complete Farmer & Farm Details and load live weather before calculating risk.</p></div>:<div className="grid lg:grid-cols-3 gap-5"><div className="card p-6 lg:col-span-2"><div className="flex items-start justify-between"><div><p className="text-xs text-neutral-400 uppercase tracking-wide">Calculated risk</p><h2 className="text-3xl font-bold mt-2">{risk?.level}</h2><p className="text-sm text-neutral-500 mt-1">{risk?.pest}</p></div><div className={`w-16 h-16 rounded-2xl flex items-center justify-center ${risk?.level==='High'?'bg-error-50 text-error-600':risk?.level==='Moderate'?'bg-warning-50 text-warning-600':'bg-success-50 text-success-600'}`}><ShieldAlert size={30}/></div></div><div className="mt-6"><div className="flex justify-between text-sm"><span>Rule-based score</span><b>{risk?.score}/100</b></div><ProgressBar value={risk?.score??0} className="mt-2"/></div><div className="grid sm:grid-cols-4 gap-3 mt-6">{[[Thermometer,`${weather.temperature.toFixed(1)}°C`,'Temperature'],[Droplets,`${weather.humidity}%`,'Humidity'],[CloudRain,`${weather.precipitation.toFixed(1)} mm`,'Rainfall'],[Bug,farm.inputs.growthStage,'Stage']].map(([I,v,l])=>{const Icon=I as typeof Bug;return <div key={l as string} className="rounded-xl bg-neutral-50 p-3"><Icon size={16} className="text-primary-600"/><p className="text-xs text-neutral-400 mt-2">{l as string}</p><p className="font-semibold mt-1">{v as string}</p></div>})}</div></div>
 <div className="card p-6"><h3 className="font-semibold">Risk factors</h3><div className="space-y-3 mt-4">{(risk?.factors.length?risk.factors:['No strong environmental trigger']).map(f=><div key={f} className="flex gap-2 text-sm text-neutral-600"><CheckCircle2 size={16} className="text-primary-500 flex-shrink-0"/>{f}</div>)}</div><div className="mt-5 p-3 rounded-xl bg-primary-50 text-primary-700 text-xs">{risk?.level==='High'?'Scout the crop now and prioritize affected zones.':risk?.level==='Moderate'?'Increase scouting frequency and capture follow-up images.':'Continue routine scouting.'}</div></div></div>}
 {analysis&&<div className="card p-5"><h3 className="font-semibold">Latest crop-image context (unverified)</h3><div className="flex flex-wrap gap-3 mt-3"><Badge variant="info">{analysis.crop}</Badge>{analysis.conditionModelAvailable!==false&&<Badge variant={/healthy|no disease/i.test(analysis.pestDisease)?'success':'warning'}>{analysis.pestDisease}</Badge>}<Badge variant="info">{analysis.conditionModelAvailable===false?'Top insect score':'Top class score'}: {analysis.confidence}%</Badge></div>{analysis.pestDetectionError?<p role="alert" className="mt-3 text-sm text-error-700">Insect screening unavailable: {analysis.pestDetectionError}</p>:analysis.pestDetections?.length?<ul className="mt-4 space-y-3">{analysis.pestDetections.map((detection,index)=><li key={`${detection.label}-${index}`} className="rounded-xl bg-neutral-50 p-3"><Badge variant="warning">{detection.label}: {Math.round(detection.confidence*100)}%</Badge><PestTreatmentAdvice label={detection.label} confidence={detection.confidence} cropMismatch={analysis.symptoms[0]?.includes('did not match the selected crop') ?? false}/></li>)}</ul>:<p className="mt-3 text-xs text-neutral-500">No insect from the detector’s 12 classes was found in the last image; this does not prove pests are absent.</p>}</div>}
 <SpeechQuestionBox
  title="Ask a question about pests or crop symptoms"
  description="Ask in English or Telugu about pests or crop symptoms. Replies follow your selected app language."
  placeholder="Describe what you see, when it started, and which crop or plant is affected…"
  onSubmit={onAskQuestion}
 />
 <p className="text-xs text-neutral-400">This is an early-warning heuristic, not pest surveillance or a confirmed diagnosis. Confirm symptoms and follow local integrated pest-management guidance.</p></div></LocalizedContent>;
}
