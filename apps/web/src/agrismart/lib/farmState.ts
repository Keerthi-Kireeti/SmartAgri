import type { FarmInputs } from './farmEngine';
import type { LiveWeather } from './liveWeather';
import type { CropAnalysisResult } from '@/types';
import { syncFarmStateToCloud, syncAnalysisToCloud, syncActivityToCloud } from './cloudSync';

const KEY = 'agrismart-live-state-v2';

export interface FarmProfile {
  farmerName: string;
  farmName: string;
  locationName: string;
  areaHectares: number;
  latitude?: number;
  longitude?: number;
}

export interface AnalysisHistoryItem {
  at: string;
  crop: string;
  disease: string;
  confidence: number;
  health: string;
  image?: string | null;
}

export interface ActivityItem {
  at: string;
  type: 'weather' | 'analysis' | 'recommendation' | 'risk' | 'resource' | 'plan';
  title: string;
  detail: string;
}

export interface FarmState {
  profile: FarmProfile;
  inputs: FarmInputs;
  weather: LiveWeather | null;
  analysis: CropAnalysisResult | null;
  history: AnalysisHistoryItem[];
  activities: ActivityItem[];
}

const defaultState: FarmState = {
  profile: { farmerName: 'Farmer', farmName: 'My Farm', locationName: 'India', areaHectares: 1 },
  inputs: { soilType: 'Loamy', soilPh: 6.2, areaHectares: 1, crop: 'Paddy', growthStage: 'Tillering' },
  weather: null,
  analysis: null,
  history: [],
  activities: [],
};

export function loadFarmState(): FarmState {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      ...defaultState, ...parsed,
      profile: { ...defaultState.profile, ...(parsed.profile ?? {}) },
      inputs: { ...defaultState.inputs, ...(parsed.inputs ?? {}) },
      history: Array.isArray(parsed.history) ? parsed.history : [],
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
    };
  } catch { return defaultState; }
}

export function saveFarmState(patch: Partial<FarmState>) {
  const next = { ...loadFarmState(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(next));
  void syncFarmStateToCloud(next).catch((error) => console.warn('Cloud farm-state sync failed:', error));
  return next;
}

export function addActivity(item: Omit<ActivityItem, 'at'>) {
  const state = loadFarmState();
  const activity = { ...item, at: new Date().toISOString() };
  saveFarmState({ activities: [activity, ...state.activities].slice(0, 100) });
  void syncActivityToCloud(activity).catch((error) => console.warn('Cloud activity sync failed:', error));
  return activity;
}

export function addAnalysisHistory(item: AnalysisHistoryItem) {
  const state = loadFarmState();
  saveFarmState({ history: [item, ...state.history].slice(0, 50) });
  void syncAnalysisToCloud(item).catch((error) => console.warn('Cloud analysis sync failed:', error));
}

export function clearFarmData() {
  localStorage.removeItem(KEY);
}
