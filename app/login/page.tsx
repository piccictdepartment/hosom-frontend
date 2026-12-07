
import type { Metadata } from 'next';
import { Brand } from '@/components/site/brand';
import { LoginForm } from '@/components/site/login-form';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Login | HOSOM HELMS',
  description:
    'Sign in to the Hope School of Ministry e-learning and academic management portal.',
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Brand />
        </div>

        <Card className="w-full border border-slate-200 bg-white shadow-xl shadow-slate-200/50">
          <CardHeader className="space-y-3 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">
              HOSOM HELMS
            </p>

            <CardTitle className="text-2xl font-bold tracking-tight text-slate-900">
              Welcome back
            </CardTitle>

            <CardDescription className="text-sm leading-6 text-slate-500">
              Sign in with HOSOM 
            </CardDescription>
          </CardHeader>

          <CardContent>
            <LoginForm />
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-slate-500">
          Hope School of Ministry (HOSOM)
          <br />
          Electronic Learning and Management System
        </p>
      </div>
    </main>
  );
}
