import { useState, type FormEvent } from 'react';
import { Logo } from '@/components/Logo';
import type { AccountType, RouteKey } from '@/types';
import { ArrowRight, Flower2, Mail, Sprout, TrendingUp, ShieldCheck, UserPlus } from 'lucide-react';
import { loadFarmState, saveFarmState } from '@/lib/farmState';
import { isCloudConfigured, supabase } from '@/lib/supabase';
import { signInCloud, signUpCloud } from '@/agrismart/lib/cloudSync';
import { LanguageSelector, LocalizedContent } from '@/agrismart/i18n';

interface Props {
  onNavigate: (route: RouteKey) => void;
  onLogin: (email: string | undefined, accountType: AccountType, demoMode?: boolean) => void;
  initialRegister?: boolean;
  initialAccountType?: AccountType;
}

function authMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Authentication failed. Check your Supabase Auth email settings.';
}

export function LoginPage({ onNavigate, onLogin, initialRegister = false, initialAccountType = 'farmer' }: Props) {
  const [accountType, setAccountType] = useState<AccountType>(initialAccountType);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [farmName, setFarmName] = useState('');
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot-password' | 'reset-password'>(() => (
    typeof window !== 'undefined' && window.location.pathname === '/reset-password'
      ? 'reset-password'
      : typeof window !== 'undefined' && window.location.pathname === '/forgot-password'
        ? 'forgot-password'
        : initialRegister ? 'signup' : 'login'
  ));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const profileName = farmName.trim() || (accountType === 'gardener' ? 'My Garden' : 'My Farm');
  const normalizedEmail = email.trim().toLowerCase();
  const register = mode === 'signup';
  const canUseLocalDemo = process.env.NODE_ENV !== 'production'
    && typeof window !== 'undefined'
    && ['localhost', '127.0.0.1'].includes(window.location.hostname);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!isCloudConfigured || !supabase) {
      setError('Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to apps/web/.env.local to enable accounts.');
      return;
    }
    if (mode !== 'reset-password' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Enter your name before creating an account.');
      return;
    }
    if (['signup', 'login', 'reset-password'].includes(mode) && password.length < 8) {
      setError('Use at least 8 characters for your password.');
      return;
    }
    if (['signup', 'reset-password'].includes(mode) && password !== confirmPassword) {
      setError('Your passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        const data = await signInCloud(normalizedEmail, password);
        const savedAccountType = data.user.user_metadata.account_type === 'gardener' ? 'gardener' : 'farmer';
        if (savedAccountType !== accountType) {
          await supabase?.auth.signOut();
          throw new Error(`This account belongs to the ${savedAccountType} portal. Choose ${savedAccountType} login to continue.`);
        }
        onLogin(normalizedEmail, accountType);
      } else if (mode === 'signup') {
        const data = await signUpCloud(normalizedEmail, password, name.trim(), profileName, accountType);
        if (!data.session) {
          throw new Error('Email confirmation is still enabled in Supabase. Disable it in the hosted Auth settings to use password-only signup.');
        }
        const current = loadFarmState();
        saveFarmState({
          profile: {
            ...current.profile,
            farmerName: name.trim(),
            farmName: profileName,
          },
        });
        onLogin(normalizedEmail, accountType);
      } else if (mode === 'forgot-password') {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (resetError) throw resetError;
        setMessage('If an account exists for that email, a password reset link has been sent.');
      } else {
        const { error: updateError } = await supabase.auth.updateUser({ password });
        if (updateError) throw updateError;
        setMode('login');
        setPassword('');
        setConfirmPassword('');
        setMessage('Your password has been updated. You can now sign in.');
        onNavigate('login');
      }
    } catch (authError) {
      setError(authMessage(authError));
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode: typeof mode) {
    setMode(nextMode);
    setPassword('');
    setConfirmPassword('');
    setMessage('');
    setError('');
  }

  const switchPortal = () => {
    const next = accountType === 'gardener' ? 'farmer' : 'gardener';
    setAccountType(next);
    onNavigate(next === 'gardener'
      ? (register ? 'gardener-register' : 'gardener-login')
      : (register ? 'register' : 'login'));
  };

  return (
    <LocalizedContent><div className="min-h-screen flex relative">
      <LanguageSelector className="absolute right-4 top-4 z-10" />
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary-600 via-primary-700 to-primary-800 relative overflow-hidden flex-col justify-between p-12">
        <div><Logo size="lg" /></div>
        <div className="space-y-8">
          <div>
            <h2 className="text-3xl font-bold text-white">The future of growing<br />is within reach.</h2>
            <p className="mt-4 text-primary-100 text-lg leading-relaxed max-w-md">
              Get practical crop and garden guidance, track care routines, and ask questions in the way that works for you.
            </p>
          </div>
          <div className="space-y-4">
            {[
              { icon: Sprout, text: 'Personalized crop and plant care workspaces' },
              { icon: ShieldCheck, text: 'Photo screening and early-warning signals' },
              { icon: TrendingUp, text: 'Saved reminders and care history' },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3 text-primary-100">
                <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center">
                  <Icon size={18} className="text-white" />
                </div>
                <span className="text-sm">{text}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="text-xs text-primary-200">Email and password authentication with Supabase.</div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-12 bg-neutral-50">
        <div className="w-full max-w-sm">
          <div className="lg:hidden mb-8"><Logo size="md" /></div>
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-neutral-800">{mode === 'signup' ? `Create ${accountType} account` : mode === 'forgot-password' ? 'Reset your password' : mode === 'reset-password' ? 'Choose a new password' : `${accountType === 'gardener' ? 'Self Gardener' : 'Farmer'} Login`}</h1>
            <p className="mt-2 text-sm text-neutral-400">
              {mode === 'signup' ? `Create a private account for your ${accountType === 'gardener' ? 'garden' : 'farm'} data.` : mode === 'forgot-password' ? 'Enter your email address and we will send a password reset link.' : mode === 'reset-password' ? 'Choose a new password for your account.' : `Sign in to your ${accountType === 'gardener' ? 'garden' : 'farm'} account with your email and password.`}
            </p>
          </div>

          {!isCloudConfigured && (
            <div role="status" className="mb-5 rounded-xl border border-warning-100 bg-warning-50 p-3 text-sm text-warning-700">
              Supabase is not configured. Account access is unavailable until the app environment is connected.
            </div>
          )}
          <div role="status" className="mb-5 rounded-xl border border-neutral-200 bg-white p-3 text-sm text-neutral-600">
            Use the same email address as your existing account to access its saved farm or garden data.
          </div>

          <form onSubmit={submit} className="space-y-5">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="text-sm font-medium text-neutral-600 mb-1.5 block">{accountType === 'gardener' ? 'Your name' : 'Farmer name'}</label>
                  <input value={name} onChange={event => setName(event.currentTarget.value)} className="input-field" placeholder="Your name" required />
                </div>
                <div>
                  <label className="text-sm font-medium text-neutral-600 mb-1.5 block">{accountType === 'gardener' ? 'Garden name' : 'Farm name'}</label>
                  <input value={farmName} onChange={event => setFarmName(event.currentTarget.value)} className="input-field" placeholder={accountType === 'gardener' ? 'My Garden' : 'My Farm'} />
                </div>
              </>
            )}
            {mode !== 'reset-password' && (
              <div>
                <label htmlFor="email-address" className="text-sm font-medium text-neutral-600 mb-1.5 block">Email address</label>
                <div className="relative">
                  <Mail size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input
                    id="email-address"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={event => setEmail(event.currentTarget.value)}
                    className="input-field pl-11"
                    placeholder="you@example.com"
                    aria-describedby="email-address-hint"
                  />
                </div>
                <p id="email-address-hint" className="mt-1.5 text-xs text-neutral-400">Enter an email address you can access.</p>
              </div>
            )}

            {mode !== 'forgot-password' && (
              <div>
                <label htmlFor="password" className="text-sm font-medium text-neutral-600 mb-1.5 block">Password</label>
                <input id="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={event => setPassword(event.currentTarget.value)} className="input-field" placeholder="At least 8 characters" />
              </div>
            )}
            {['signup', 'reset-password'].includes(mode) && (
              <div>
                <label htmlFor="confirm-password" className="text-sm font-medium text-neutral-600 mb-1.5 block">Confirm password</label>
                <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={event => setConfirmPassword(event.currentTarget.value)} className="input-field" placeholder="Enter password again" />
              </div>
            )}
            {mode === 'login' && <button type="button" onClick={() => changeMode('forgot-password')} className="text-xs text-primary-600 hover:underline">Forgot password?</button>}

            {error && <div role="alert" className="p-3 rounded-xl bg-error-50 border border-error-100 text-sm text-error-700">{error}</div>}
            {message && <div role="status" className="p-3 rounded-xl bg-success-50 border border-success-100 text-sm text-success-700">{message}</div>}
            <button type="submit" disabled={busy || !isCloudConfigured} className="btn-primary w-full py-3 text-base flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? 'Please wait…' : mode === 'signup' ? <><UserPlus size={18} /> Create account</> : mode === 'forgot-password' ? 'Send reset link' : mode === 'reset-password' ? 'Update password' : <>Sign in <ArrowRight size={18} /></>}
            </button>
          </form>

          {canUseLocalDemo && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => onLogin(undefined, accountType, true)}
                className="w-full rounded-xl border border-neutral-200 bg-white py-3 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Continue in local demo mode
              </button>
              <p className="mt-2 text-center text-xs text-neutral-400">
                Local testing only. This keeps data in this browser.
              </p>
            </div>
          )}

          {mode !== 'reset-password' && <div className="mt-6 text-center">
            <button onClick={() => { const next = !register; changeMode(next ? 'signup' : 'login'); onNavigate(accountType === 'gardener' ? (next ? 'gardener-register' : 'gardener-login') : (next ? 'register' : 'login')); }} className="text-sm text-primary-600 font-semibold">
              {register ? 'Already have an account? Login' : accountType === 'gardener' ? 'New Gardener Registration' : 'New Farmer Registration'}
            </button>
          </div>}
          {mode !== 'reset-password' && <div className="mt-4 text-center">
            <button onClick={switchPortal} className="text-xs text-primary-600 font-medium inline-flex items-center gap-1">
              {accountType === 'gardener' ? <Sprout size={14} /> : <Flower2 size={14} />}
              Switch to {accountType === 'gardener' ? 'Farmer' : 'Self Gardener'} portal
            </button>
          </div>}
          <div className="mt-4 text-center text-xs text-neutral-400">
            {mode === 'forgot-password' ? <button onClick={() => changeMode('login')} className="text-primary-600">Back to login</button> : mode === 'reset-password' ? 'Use your recovery link to choose a new password.' : isCloudConfigured ? 'Your account uses email and password sign-in.' : 'Supabase connection required for account access.'}
          </div>
          {mode !== 'reset-password' && <div className="mt-4 text-center">
            <button onClick={() => onNavigate('landing')} className="text-xs text-neutral-400">← Back to home</button>
          </div>}
        </div>
      </div>
    </div></LocalizedContent>
  );
}
