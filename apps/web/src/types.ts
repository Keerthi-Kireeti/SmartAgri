export type RouteKey =
  | 'landing'
  | 'login'
  | 'register'
  | 'gardener-login'
  | 'gardener-register'
  | 'garden'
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

export type AccountType = 'farmer' | 'gardener';

export type AlertSeverity = 'critical' | 'warning' | 'info';

export interface PestDetection {
  label: string;
  confidence: number;
  bbox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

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
  conditionModelAvailable?: boolean;
  pestDetections?: PestDetection[];
  pestDetectionError?: string;
  topPredictions?: Array<{ label: string; score: number }>;
}

export interface NavItem {
  key: RouteKey;
  label: string;
  icon: string;
}
