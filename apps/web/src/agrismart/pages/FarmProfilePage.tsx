import { useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/Badge';
import { loadFarmState, saveFarmState, addActivity, type FarmProfile } from '@/lib/farmState';
import { isCloudConfigured } from '@/lib/supabase';
import { syncProfileToCloud } from '@/lib/cloudSync';
import { getCloudErrorDetails } from '@/lib/cloudSyncStatus';
import { UserRound, Save, Database, Sprout } from 'lucide-react';
import { supportedCrops, type FarmInputs } from '@/lib/farmEngine';
import { LocalizedContent } from '@/agrismart/i18n';

export function FarmProfilePage() {
  const initial = loadFarmState();
  const [profile, setProfile] = useState(initial.profile);
  const [inputs, setInputs] = useState(initial.inputs);
  const [message, setMessage] = useState('');
  const setP = <K extends keyof FarmProfile,>(key: K, value: FarmProfile[K]) => setProfile(old => ({ ...old, [key]: value }));
  const setI = <K extends keyof FarmInputs,>(key: K, value: FarmInputs[K]) => setInputs(old => ({ ...old, [key]: value }));
  const save = () => {
    if (!profile.farmerName.trim() || !profile.farmName.trim() || !profile.locationName.trim()) {
      setMessage('Please enter farmer name, farm name and village/location.'); return;
    }
    const area = Number(inputs.areaHectares);
    const ph = Number(inputs.soilPh);
    if (!Number.isFinite(area) || area <= 0 || !Number.isFinite(ph) || ph < 3 || ph > 10) {
      setMessage('Enter a valid farm area and soil pH between 3 and 10.'); return;
    }
    if (!supportedCrops.includes(inputs.crop)) {
      setMessage('Choose a crop with a published profile before saving. Unsupported crops are not assigned another crop’s estimates.'); return;
    }
    const locationChanged = profile.locationName.trim() !== initial.profile.locationName.trim();
    const next = saveFarmState({
      profileConfigured: true,
      profile: {
        ...profile,
        ...(locationChanged ? { latitude: undefined, longitude: undefined } : {}),
        areaHectares: area,
      },
      inputs: { ...inputs, areaHectares: area, soilPh: ph },
      ...(locationChanged ? { weather: null } : {}),
    });
    addActivity({ type: 'plan', title: 'Farmer profile updated', detail: `${next.profile.farmerName} · ${next.profile.farmName} · ${next.profile.locationName}` });
    if (isCloudConfigured) {
      setMessage('Saved on this device. Cloud profile synchronization is running if you are signed in.');
      void syncProfileToCloud(next.profile.farmerName).then((synced) => setMessage(synced ? 'Farm details saved locally; your profile name synced to Supabase.' : 'Farm details saved locally. Sign in to enable cross-device cloud sync.')).catch((error) => { const detail = getCloudErrorDetails(error); console.error(`Cloud profile sync failed: ${detail}`); setMessage(`Saved locally, but cloud profile sync failed: ${detail}`); });
    } else setMessage('Saved on this device. Configure Supabase and sign in to enable cross-device storage.');
  };
  const field = 'input-field w-full';
  return <LocalizedContent><div className="space-y-6"><PageHeader title="Farmer & Farm Details" subtitle="Enter real farm information. Recommendations use these saved values." icon={<UserRound size={22}/>} action={<Badge variant={isCloudConfigured ? 'success' : 'warning'}>{isCloudConfigured ? 'Cloud configured' : 'Local mode'}</Badge>}/>
    <div className="card p-5"><div className="flex items-center gap-2 mb-5"><UserRound size={19} className="text-primary-600"/><h2 className="font-semibold text-neutral-800">Farmer information</h2></div><div className="grid md:grid-cols-2 gap-4">
      <label className="text-sm text-neutral-600">Farmer full name<input className={field+' mt-1'} value={profile.farmerName} onChange={e=>setP('farmerName',e.target.value)} placeholder="Enter farmer name"/></label>
      <label className="text-sm text-neutral-600">Farm name<input className={field+' mt-1'} value={profile.farmName} onChange={e=>setP('farmName',e.target.value)} placeholder="e.g. Lakshmi Farm"/></label>
      <label className="text-sm text-neutral-600">Village / Mandal / District<input className={field+' mt-1'} value={profile.locationName} onChange={e=>setP('locationName',e.target.value)} placeholder="e.g. Madanapalle, Andhra Pradesh"/></label>
      <label className="text-sm text-neutral-600">Farm area (hectares)<input className={field+' mt-1'} type="number" min="0.1" step="0.1" value={inputs.areaHectares} onChange={e=>{setI('areaHectares',Number(e.target.value));setP('areaHectares',Number(e.target.value));}}/></label>
    </div></div>
    <div className="card p-5"><div className="flex items-center gap-2 mb-5"><Sprout size={19} className="text-primary-600"/><h2 className="font-semibold text-neutral-800">Field and crop information</h2></div><div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
      <label className="text-sm text-neutral-600">Current crop<select className={field+' mt-1'} value={inputs.crop} onChange={e=>setI('crop',e.target.value)}>{!supportedCrops.includes(inputs.crop)&&<option value={inputs.crop} disabled>{inputs.crop} · no profile available</option>}{supportedCrops.map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="text-sm text-neutral-600">Growth stage<select className={field+' mt-1'} value={inputs.growthStage} onChange={e=>setI('growthStage',e.target.value as FarmInputs['growthStage'])}>{['Seedling','Vegetative','Tillering','Flowering','Fruiting'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="text-sm text-neutral-600">Soil type<select className={field+' mt-1'} value={inputs.soilType} onChange={e=>setI('soilType',e.target.value as FarmInputs['soilType'])}>{['Sandy','Loamy','Clay','Black','Red'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="text-sm text-neutral-600">Soil pH<input className={field+' mt-1'} type="number" min="3" max="10" step="0.1" value={inputs.soilPh} onChange={e=>setI('soilPh',Number(e.target.value))}/></label>
      <label className="text-sm text-neutral-600">Farm area (hectares)<input className={field+' mt-1'} type="number" min="0.1" step="0.1" value={inputs.areaHectares} onChange={e=>{setI('areaHectares',Number(e.target.value));setP('areaHectares',Number(e.target.value));}}/></label>
    </div><p className="text-xs text-neutral-400 mt-4">Tip: use a recent soil-test report for soil pH. Do not guess if you need precise fertilizer recommendations.</p></div>
    <div className="card p-5 flex flex-col sm:flex-row sm:items-center gap-4"><div className="w-11 h-11 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center"><Database size={22}/></div><div className="flex-1"><p className="font-semibold text-neutral-800">Data storage</p><p className="text-sm text-neutral-500 mt-1">{isCloudConfigured ? 'Supabase is configured. Sign in to sync this farm profile to your private account row.' : 'Current details are saved in this browser. Add Supabase credentials to enable online storage and cross-device access.'}</p></div><button onClick={save} className="btn-primary flex items-center justify-center gap-2"><Save size={17}/> Save farm details</button></div>
    {message && <div className="rounded-xl bg-primary-50 text-primary-800 border border-primary-100 p-4 text-sm" role="status">{message}</div>}
  </div></LocalizedContent>;
}
