import { describe, expect, it } from 'vitest';
import { authMessage } from './authMessage';

describe('authMessage', () => {
  it('preserves useful messages from Supabase error values', () => {
    expect(authMessage({ message: 'email rate limit exceeded' })).toBe('email rate limit exceeded');
    expect(authMessage(new Error('Invalid login credentials'))).toBe('Invalid login credentials');
  });

  it('uses a neutral fallback for unrecognized authentication failures', () => {
    expect(authMessage(null)).toBe('Authentication failed. Please try again or contact your Supabase administrator.');
  });
});
