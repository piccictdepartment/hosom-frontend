import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { LoginForm } from '@/components/site/login-form';

const { apiRequest } = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/providers/auth-provider', () => ({ useAuth: () => ({ login: vi.fn() }) }));
vi.mock('@/lib/api', async (original) => ({ ...(await original<typeof import('@/lib/api')>()), apiRequest }));

beforeEach(() => {
  apiRequest.mockReset().mockResolvedValue({ data: { message: 'Done.' } });
  window.history.replaceState(null, '', '/login');
});

it('asks for a reset link by email and returns to sign in', async () => {
  const user = userEvent.setup();
  render(<LoginForm />);
  await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
  await user.type(screen.getByLabelText('Account email'), 'ann@example.com');
  await user.click(screen.getByRole('button', { name: 'Email me a reset link' }));
  expect(apiRequest).toHaveBeenCalledWith('/api/auth/forgot-password', expect.objectContaining({ body: { email: 'ann@example.com' } }));
  expect(await screen.findByRole('status')).toHaveTextContent('Done.');
  expect(screen.getByRole('button', { name: 'Forgot password?' })).toBeVisible();
});

it('opens the new password form from the emailed link and hides the token', async () => {
  window.history.replaceState(null, '', '/login#reset=abc123');
  const user = userEvent.setup();
  render(<LoginForm />);
  await user.type(await screen.findByLabelText(/New password/), 'a-new-password');
  expect(window.location.hash).toBe('');
  await user.click(screen.getByRole('button', { name: 'Reset password' }));
  expect(apiRequest).toHaveBeenCalledWith('/api/auth/reset-password', expect.objectContaining({ body: { token: 'abc123', password: 'a-new-password' } }));
});
