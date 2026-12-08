"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { RouteKey } from "@/types";
import { LanguageProvider } from "@/agrismart/i18n";

const AgriSmartApp = dynamic(() => import("@/agrismart/App"), {
  ssr: false,
  loading: () => <div className="min-h-screen bg-neutral-50" aria-label="Loading AgriSmart" />,
});

const paths: Record<string, RouteKey> = {
  "/": "landing",
  "/login": "login",
  "/signup": "register",
  "/gardener-login": "gardener-login",
  "/gardener-signup": "gardener-register",
  "/garden": "garden",
  "/forgot-password": "login",
  "/reset-password": "login",
  "/dashboard": "dashboard",
  "/farms": "farm-profile",
  "/farms/new": "farm-profile",
  "/farm-profile": "farm-profile",
  "/onboarding": "farm-profile",
  "/crop-recommendation": "crop-recommendation",
  "/crop-image-analysis": "crop-image-analysis",
  "/pest-detection": "pest-detection",
  "/irrigation": "resource-optimization",
  "/fertilizer": "resource-optimization",
  "/resource-optimization": "resource-optimization",
  "/farm-map": "farm-map",
  "/advisor": "ai-advisor",
  "/ai-advisor": "ai-advisor",
  "/history": "alerts",
  "/alerts": "alerts",
  "/analytics": "analytics",
  "/smart-plan": "smart-plan",
  "/settings": "farm-profile",
};

export default function AgriSmartEntry() {
  const pathname = usePathname();
  const currentPath = pathname ?? "/";
  return (
    <LanguageProvider>
      <AgriSmartApp initialRoute={paths[currentPath] ?? "landing"} />
    </LanguageProvider>
  );
}
