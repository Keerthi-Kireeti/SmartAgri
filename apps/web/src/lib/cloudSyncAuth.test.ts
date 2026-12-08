import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
}));

vi.mock('../agrismart/lib/supabase', () => ({
  isCloudConfigured: true,
  supabase: { auth, from: vi.fn() },
}));

import { signInCloud, signUpCloud } from '../agrismart/lib/cloudSync';

describe('password authentication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates password accounts with the selected account type and profile metadata', async () => {
    auth.signUp.mockResolvedValue({ data: { user: null, session: null }, error: null });

    await signUpCloud('gardener@example.com', 'a-strong-password', 'Asha', 'Balcony Garden', 'gardener');

    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'gardener@example.com',
      password: 'a-strong-password',
      options: {
        data: {
          farmer_name: 'Asha',
          farm_name: 'Balcony Garden',
          full_name: 'Asha',
          account_type: 'gardener',
        },
      },
    });
  });

  it('signs in with an email and password', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { user: { id: 'farmer-1' } }, error: null });
    await signInCloud('farmer@example.com', 'a-strong-password');
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'farmer@example.com',
      password: 'a-strong-password',
    });
  });
});
