export type RouteKey =
  | 'landing'
  | 'login'
  | 'dashboard'
  | 'farm-profile'
  | 'crop-recommendation'
  | 'crop-image-analysis'
  | 'pest-detection'
  | 'resource-optimization'
  | 'farm-map'
  | 'ai-advisor'
  | 'alerts'
  | 'analytics'
  | 'smart-plan';

export type AlertSeverity = 'critical' | 'warning' | 'info';

export interface CropAnalysisResult {
  crop: string;
  cropHealth: string;
  pestDisease: string;
  probability: number;
  severity: string;
  confidence: number;
  symptoms: string[];
  recommendations: string[];
  image: string | null;
}

export interface NavItem {
  key: RouteKey;
  label: string;
  icon: string;
}
