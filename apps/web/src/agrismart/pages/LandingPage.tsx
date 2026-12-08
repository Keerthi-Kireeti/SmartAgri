import { Logo } from '@/components/Logo';
import type { RouteKey } from '@/types';
import { LanguageSelector, LocalizedContent } from '@/agrismart/i18n';
import {
  Sprout, ScanSearch, Bug, Droplets,
  ArrowRight, CheckCircle2, ShieldCheck, Zap, Leaf, TrendingUp,
} from 'lucide-react';

interface LandingProps {
  onNavigate: (route: RouteKey) => void;
}

const heroImage =
  'https://images.pexels.com/photos/9624662/pexels-photo-9624662.jpeg?auto=compress&cs=tinysrgb&w=1600';

const features = [
  {
    icon: Sprout,
    emoji: '🌱',
    title: 'AI Crop Recommendation',
    desc: 'Get personalized crop suggestions based on soil composition, climate data, and historical yield patterns.',
    color: 'bg-primary-50 text-primary-600',
  },
  {
    icon: ScanSearch,
    emoji: '📷',
    title: 'Crop Image Analysis',
    desc: 'Upload field photos for instant AI-powered disease detection and crop health assessment.',
    color: 'bg-secondary-50 text-secondary-600',
  },
  {
    icon: Bug,
    emoji: '🐛',
    title: 'Proactive Pest Detection',
    desc: 'Identify pests early with AI image recognition and receive targeted treatment recommendations.',
    color: 'bg-error-50 text-error-600',
  },
  {
    icon: Droplets,
    emoji: '💧',
    title: 'Resource Optimization',
    desc: 'Optimize water, fertilizer, and energy allocation across all fields with smart AI insights.',
    color: 'bg-accent-50 text-accent-600',
  },
];

const stats = [
  { value: 'Live', label: 'Weather & Forecast' },
  { value: 'AI', label: 'Crop Image Screening' },
  { value: '7-day', label: 'Weather Horizon' },
  { value: 'Local', label: 'Farm History Storage' },
];

export function LandingPage({ onNavigate }: LandingProps) {
  return (
    <LocalizedContent><div className="min-h-screen bg-white">
      {/* Nav */}
      <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-neutral-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <Logo size="md" />
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSelector />
            <button
              onClick={() => onNavigate('login')}
              className="text-sm font-medium text-neutral-600 hover:text-neutral-800 px-3 sm:px-4 py-2"
            >
              Farmer Login
            </button>
            <button
              onClick={() => onNavigate('register')}
              className="btn-primary text-sm"
            >
              Get Started
            </button>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-primary-50/50 via-white to-white" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20 pb-16">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Left: text content */}
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-50 border border-primary-100 text-primary-700 text-xs font-semibold mb-6 animate-fade-in">
                <span className="w-2 h-2 rounded-full bg-primary-500 animate-pulse" />
                AI-Powered Precision Agriculture
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-neutral-800 leading-[1.1] tracking-tight animate-slide-up">
                Smarter Farming{' '}
                <span className="bg-gradient-to-r from-primary-600 to-secondary-600 bg-clip-text text-transparent">
                  Decisions with AI
                </span>
              </h1>

              <p className="mt-6 text-lg text-neutral-500 leading-relaxed max-w-xl animate-slide-up">
                Make smarter farming decisions using AI, crop images, weather and environmental intelligence.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row gap-3 animate-slide-up">
                <button
                  onClick={() => onNavigate('login')}
                  className="btn-primary flex items-center justify-center gap-2 px-6 py-3 text-base"
                >
                  Farmer Login <ArrowRight size={18} />
                </button>
                <button
                  onClick={() => onNavigate('register')}
                  className="btn-secondary flex items-center justify-center gap-2 px-6 py-3 text-base"
                >
                  New Farmer Registration
                </button>
              </div>

              <button
                onClick={() => onNavigate('dashboard')}
                className="mt-3 flex items-center gap-1.5 text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors animate-fade-in"
              >
                <span className="underline underline-offset-4 decoration-primary-300">View Platform</span>
                <ArrowRight size={15} />
              </button>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-neutral-400">
                <span className="flex items-center gap-1.5"><CheckCircle2 size={15} className="text-primary-500" /> No physical sensors required</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 size={15} className="text-primary-500" /> Camera + weather + farm data</span>
              </div>
            </div>

            {/* Right: hero image */}
            <div className="relative animate-fade-in">
              <div className="absolute -top-6 -right-6 w-72 h-72 bg-primary-100/40 rounded-full blur-3xl" />
              <div className="absolute -bottom-6 -left-6 w-64 h-64 bg-secondary-100/30 rounded-full blur-3xl" />

              <div className="relative rounded-3xl overflow-hidden shadow-xl ring-1 ring-neutral-200/60">
                <img
                  src={heroImage}
                  alt="Aerial view of vibrant green farmland divided by a scenic roadway"
                  className="w-full h-[300px] sm:h-[400px] lg:h-[460px] object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-primary-900/30 via-transparent to-transparent" />

                {/* Floating stat card */}
                <div className="absolute bottom-5 left-5 right-5 flex items-center gap-3 bg-white/90 backdrop-blur-md rounded-2xl p-4 shadow-lg">
                  <div className="w-11 h-11 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center flex-shrink-0">
                    <Sprout size={22} />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-neutral-800">Your Farm</p>
                    <p className="text-xs text-neutral-400">Configure your farm after registration</p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-success-600">AI</p>
                    <p className="text-[10px] text-neutral-400">Decision Support</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Stats strip */}
          <div className="mt-16 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((s) => (
              <div key={s.label} className="card p-5 animate-fade-in text-center">
                <p className="text-3xl font-bold text-primary-600">{s.value}</p>
                <p className="text-sm text-neutral-400 mt-1">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature cards */}
      <section id="features" className="py-20 bg-neutral-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-50 border border-primary-100 text-primary-700 text-xs font-semibold mb-4">
              <Leaf size={14} /> Core Features
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold text-neutral-800">
              Everything Your Farm Needs
            </h2>
            <p className="mt-3 text-neutral-500">
              Four powerful AI tools designed to help you make better farming decisions.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="card card-hover p-6 animate-fade-in group"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div
                      className={`w-12 h-12 rounded-xl ${f.color} flex items-center justify-center transition-transform duration-200 group-hover:scale-110`}
                    >
                      <Icon size={24} strokeWidth={2} />
                    </div>
                    <span className="text-2xl">{f.emoji}</span>
                  </div>
                  <h3 className="text-base font-semibold text-neutral-800">{f.title}</h3>
                  <p className="mt-2 text-sm text-neutral-400 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold text-neutral-800">How It Works</h2>
            <p className="mt-3 text-neutral-500">From data to decisions in three simple steps.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                icon: Leaf,
                step: '01',
                title: 'Connect Your Farm',
                desc: 'Add your fields, crops, and soil data. AgriSmart AI integrates with satellite imagery, weather data, and crop photos.',
              },
              {
                icon: Zap,
                step: '02',
                title: 'AI Analyzes & Detects',
                desc: 'Our models analyze soil health, detect pests from images, and monitor crop conditions in real-time.',
              },
              {
                icon: TrendingUp,
                step: '03',
                title: 'Act on Insights',
                desc: 'Get personalized recommendations, automated alerts, and a full-season farming plan — all backed by data.',
              },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.step} className="relative text-center">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center mx-auto mb-5 shadow-md">
                    <Icon size={28} className="text-white" />
                  </div>
                  <span className="text-xs font-bold text-primary-300 tracking-wider">STEP {s.step}</span>
                  <h3 className="mt-1 text-lg font-semibold text-neutral-800">{s.title}</h3>
                  <p className="mt-2 text-sm text-neutral-400 leading-relaxed max-w-xs mx-auto">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-gradient-to-br from-primary-600 via-primary-700 to-primary-800 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary-400/20 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-secondary-400/15 rounded-full blur-3xl" />

        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <ShieldCheck size={40} className="text-white/80 mx-auto mb-4" />
          <h2 className="text-3xl sm:text-4xl font-bold text-white">Ready to Transform Your Farm?</h2>
          <p className="mt-4 text-primary-100 text-lg max-w-2xl mx-auto">
            Join thousands of farmers using AgriSmart AI to increase yields, reduce costs, and farm smarter.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => onNavigate('login')}
              className="px-8 py-3.5 rounded-xl bg-white text-primary-700 font-semibold text-base hover:bg-primary-50 transition-all duration-150 shadow-lg active:scale-[0.98]"
            >
              Farmer Login
            </button>
            <button
              onClick={() => onNavigate('dashboard')}
              className="px-8 py-3.5 rounded-xl bg-primary-500/30 text-white font-semibold text-base border border-white/20 hover:bg-primary-500/40 transition-all duration-150 active:scale-[0.98]"
            >
              View Platform
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-neutral-900 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <Logo size="md" />
            <div className="flex items-center gap-6 text-sm text-neutral-500">
              <a href="#features" className="hover:text-white">Features</a>
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-neutral-500">© 2026 AgriSmart AI. Precision Agriculture Intelligence Platform.</p>
            <p className="text-xs text-neutral-600 flex items-center gap-1.5">
              Decision-support platform • Verify agronomic decisions locally
            </p>
          </div>
        </div>
      </footer>
    </div></LocalizedContent>
  );
}
