
'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { portalHref } from '@/lib/demo-data';
import { ApiClientError, apiRequest, roleEnumToSlug } from '@/lib/api';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import './login-form.css';

export function LoginForm() {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [resetMode, setResetMode] = useState<'none' | 'forgot' | 'reset'>(
    'none',
  );
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const user = await login(email.trim(), password);
      const slug = roleEnumToSlug(user.role);

      setNotice(
        `Signed in as ${user.firstName} ${user.surname}. Opening your workspace…`,
      );

      router.push(portalHref(slug));
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError(
          'Unable to sign in. Please check your credentials and try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const { data } = await apiRequest<{ message: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: { email: resetEmail.trim() },
          token: null,
        },
      );

      setNotice(data.message);
      setResetMode('reset');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not request password reset.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const { data } = await apiRequest<{ message: string }>(
        '/api/auth/reset-password',
        {
          method: 'POST',
          body: {
            token: resetToken.trim(),
            password: newPassword,
          },
          token: null,
        },
      );

      setNotice(data.message);
      setResetMode('none');
      setResetToken('');
      setNewPassword('');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not reset password.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-form-container">
      {error && (
        <div
          className="login-alert"
          role="alert"
          style={{
            background: '#fef2f2',
            borderColor: '#fecaca',
            color: '#991b1b',
            marginBottom: 12,
          }}
        >
          {error}
        </div>
      )}

      {notice && (
        <div className="login-alert" role="status" style={{ marginBottom: 12 }}>
          {notice}
        </div>
      )}

      {resetMode === 'none' ? (
        <form onSubmit={handleSubmit} className="auth-form">
          <div className="login-field">
            <Label htmlFor="login-email">
              Email address <span className="required-star">*</span>
            </Label>

            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@hosom.edu"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <div className="login-field">
            <div className="field-label-row">
              <Label htmlFor="login-password">
                Password <span className="required-star">*</span>
              </Label>

              <button
                type="button"
                className="forgot-link"
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0,
                }}
                onClick={() => {
                  setResetMode('forgot');
                  setResetEmail(email);
                  setError(null);
                  setNotice(null);
                }}
              >
                Forgot password?
              </button>
            </div>

            <div className="password-input-wrap">
              <Input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />

              <button
                type="button"
                className="toggle-password-btn"
                onClick={() => setShowPassword((previous) => !previous)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            className="login-button"
            disabled={submitting}
          >
            {submitting ? 'Signing in…' : 'Sign in '}
            <span aria-hidden="true"> </span>
          </Button>
        </form>
      ) : resetMode === 'forgot' ? (
        <form onSubmit={handleForgotPassword} className="auth-form">
          <div className="login-field">
            <Label htmlFor="reset-email">Account email</Label>

            <Input
              id="reset-email"
              type="email"
              autoComplete="email"
              required
              value={resetEmail}
              onChange={(event) => setResetEmail(event.target.value)}
              placeholder="name@hosom.edu"
            />
          </div>

          <Button
            type="submit"
            className="login-button"
            disabled={submitting}
          >
            {submitting ? 'Sending…' : 'Request reset token'}
          </Button>

          <button
            type="button"
            className="forgot-link"
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              textAlign: 'left',
            }}
            onClick={() => {
              setResetMode('none');
              setError(null);
              setNotice(null);
            }}
          >
            ← Back to sign in
          </button>
        </form>
      ) : (
        <form onSubmit={handleResetPassword} className="auth-form">
          <div className="login-field">
            <Label htmlFor="reset-token">Reset token</Label>

            <Input
              id="reset-token"
              type="text"
              required
              value={resetToken}
              onChange={(event) => setResetToken(event.target.value)}
              placeholder="Paste your reset token"
            />
          </div>

          <div className="login-field">
            <Label htmlFor="new-password">
              New password (minimum 8 characters)
            </Label>

            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </div>

          <Button
            type="submit"
            className="login-button"
            disabled={submitting}
          >
            {submitting ? 'Resetting…' : 'Reset password'}
          </Button>

          <button
            type="button"
            className="forgot-link"
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              textAlign: 'left',
            }}
            onClick={() => {
              setResetMode('none');
              setError(null);
              setNotice(null);
            }}
          >
            ← Back to sign in
          </button>
        </form>
      )}
    </div>
  );
}
