import {
  LayoutDashboard,
  UserRound,
  Sprout,
  ScanSearch,
  Bug,
  Droplets,
  Map,
  Bot,
  Bell,
  BarChart3,
  ClipboardList,
  Flower2,
  type LucideIcon,
} from 'lucide-react';
import type { RouteKey } from './types';

export interface NavEntry {
  key: RouteKey;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavEntry[] = [
  { key: 'garden', label: 'My Garden', icon: Flower2 },
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'farm-profile', label: 'Farmer & Farm Details', icon: UserRound },
  { key: 'crop-recommendation', label: 'Crop Recommendation', icon: Sprout },
  { key: 'crop-image-analysis', label: 'Crop Image Analysis', icon: ScanSearch },
  { key: 'pest-detection', label: 'Pest Detection', icon: Bug },
  { key: 'resource-optimization', label: 'Resource Optimization', icon: Droplets },
  { key: 'farm-map', label: 'Farm Map', icon: Map },
  { key: 'ai-advisor', label: 'AI Farm Advisor', icon: Bot },
  { key: 'alerts', label: 'Reminders & Alerts', icon: Bell },
  { key: 'analytics', label: 'Analytics', icon: BarChart3 },
  { key: 'smart-plan', label: 'AI Smart Farming Plan', icon: ClipboardList },
];
