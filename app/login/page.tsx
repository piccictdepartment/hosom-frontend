import type { Metadata } from 'next';
import Link from 'next/link';
import { BarChart3, GraduationCap, ShieldCheck, Users } from 'lucide-react';
import { Brand } from '@/components/site/brand';
import { LoginForm } from '@/components/site/login-form';

export const metadata: Metadata = {
  title: 'Login | Portal Access',
  description: 'Sign in to the Hope School of Ministry (HOSOM) e-learning and academic management portal.',
};

const heroHighlights = [
  { label: 'Learn Better', Icon: GraduationCap },
  { label: 'Manage Efficiently', Icon: BarChart3 },
  { label: 'Achieve More', Icon: Users },
  { label: 'Trusted Platform', Icon: ShieldCheck },
];

export default function LoginPage() {
  return (
    <div className="login-shell">
      <div className="login-page login-page-modern">
        <aside className="login-aside login-aside-modern">
          <div className="login-aside-top">
            <Brand light />
            <div className="login-aside-divider" aria-hidden="true" />
          </div>

          <div className="login-hero-copy">
            <h1>
              One place for every part of your{' '}
              <span className="login-hero-accent">learning journey.</span>
            </h1>
            <p>
              Access the role-specific e-learning workspace, academic administration, and student services portal.
            </p>

            <div className="login-feature-strip" aria-label="Platform highlights">
              {heroHighlights.map(({ label, Icon }) => (
                <div className="login-feature-item" key={label}>
                  <span className="login-feature-circle" aria-hidden="true">
                    <Icon size={20} />
                  </span>
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>

          <Link href="/" className="login-back-link">
            ← Back to homepage
          </Link>
        </aside>

        <main className="login-main login-main-modern">
          <div className="login-card-modern">
            <div className="login-card-avatar" aria-hidden="true">
              <Users size={26} />
            </div>

            <div className="login-card-intro">
              <h2>Welcome Back!</h2>
              <p>Sign in to HOSOM HELMS to continue</p>
              <span className="login-card-accent-bar" aria-hidden="true" />
            </div>

            <LoginForm />
          </div>
        </main>
      </div>

      <footer className="login-footer-bar">
        <span>
          <strong>HOSOM</strong> &nbsp;|&nbsp; Higher Education Management
        </span>
        <span>Educate &bull; Empower &bull; Transform</span>
      </footer>
    </div>
  );
}
