import type { FarmInputs } from './farmEngine';
import type { LiveWeather } from './liveWeather';
import type { CropAnalysisResult } from '@/types';
import { syncFarmStateToCloud, syncAnalysisToCloud, syncActivityToCloud } from './cloudSync';
import { trackCloudWrite } from './cloudSyncStatus';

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

export interface FarmReminder {
  id: string;
  kind: 'watering' | 'pest-treatment';
  title: string;
  dueAt: string;
  repeatEveryDays: number | null;
  lastCompletedAt: string | null;
  completed: boolean;
}

export interface GardenPlant {
  id: string;
  name: string;
  wateringIntervalDays: number;
  lastWateredAt: string | null;
  lastPestTreatmentAt: string | null;
}

export interface FarmState {
  profileConfigured: boolean;
  profile: FarmProfile;
  inputs: FarmInputs;
  weather: LiveWeather | null;
  analysis: CropAnalysisResult | null;
  history: AnalysisHistoryItem[];
  activities: ActivityItem[];
  dismissedAlerts: string[];
  reminders: FarmReminder[];
  gardenPlants: GardenPlant[];
}

const defaultState: FarmState = {
  profileConfigured: false,
  profile: { farmerName: 'Farmer', farmName: 'My Farm', locationName: '', areaHectares: 1 },
  inputs: { soilType: 'Loamy', soilPh: 6.2, areaHectares: 1, crop: 'Paddy', growthStage: 'Tillering' },
  weather: null,
  analysis: null,
  history: [],
  activities: [],
  dismissedAlerts: [],
  reminders: [],
  gardenPlants: [],
};

export function loadFarmState(): FarmState {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      ...defaultState, ...parsed,
      profileConfigured: parsed.profileConfigured === true,
      profile: { ...defaultState.profile, ...(parsed.profile ?? {}) },
      inputs: { ...defaultState.inputs, ...(parsed.inputs ?? {}) },
      history: Array.isArray(parsed.history) ? parsed.history : [],
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
      dismissedAlerts: Array.isArray(parsed.dismissedAlerts) ? parsed.dismissedAlerts : [],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      gardenPlants: Array.isArray(parsed.gardenPlants) ? parsed.gardenPlants : [],
    };
  } catch (error) {
    console.warn('Saved farm data could not be read; using an empty farm profile.', error);
    return defaultState;
  }
}

function notifyFarmStateChanged() {
  window.dispatchEvent(new Event('agrismart:farm-state'));
}

export function saveFarmState(patch: Partial<FarmState>) {
  const next = { ...loadFarmState(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(next));
  notifyFarmStateChanged();
  trackCloudWrite(syncFarmStateToCloud(next), 'Cloud farm-state sync');
  return next;
}

export function hydrateFarmState(state: FarmState) {
  localStorage.setItem(KEY, JSON.stringify(state));
  notifyFarmStateChanged();
}

export function addActivity(item: Omit<ActivityItem, 'at'>) {
  const state = loadFarmState();
  const activity = { ...item, at: new Date().toISOString() };
  saveFarmState({ activities: [activity, ...state.activities].slice(0, 100) });
  trackCloudWrite(syncActivityToCloud(activity), 'Cloud activity sync');
  return activity;
}

export function addAnalysisHistory(item: AnalysisHistoryItem) {
  const state = loadFarmState();
  saveFarmState({ history: [item, ...state.history].slice(0, 50) });
  trackCloudWrite(syncAnalysisToCloud(item), 'Cloud analysis sync');
}

export function clearFarmData() {
  localStorage.removeItem(KEY);
  notifyFarmStateChanged();
}
