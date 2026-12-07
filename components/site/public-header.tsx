
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Brand } from './brand';
import { LoginModal } from './login-modal';

export function PublicHeader() {
  const [open, setOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);

  return (
    <>
      <header className="site-header">
        <Brand />

        <button
          className="menu-toggle"
          type="button"
          aria-label="Toggle navigation"
          aria-expanded={open}
          onClick={() => setOpen((previous) => !previous)}
        >
          ☰
        </button>

        <nav
          className={open ? 'open' : ''}
          aria-label="Main navigation"
          onClick={() => setOpen(false)}
        >
          <Link href="/about">About</Link>
          <Link href="/programmes">Programmes</Link>
          <Link href="/admissions">Admissions</Link>
          <Link href="/#curriculum">Curriculum</Link>
          <Link href="/#experience">The experience</Link>
          <Link href="/#contact">Contact</Link>

          <button
            className="nav-login"
            type="button"
            onClick={() => setLoginOpen(true)}
          >
            Portal login
          </button>

          <Link className="button button-sm" href="/admissions">
            Apply now <span>↗</span>
          </Link>
        </nav>
      </header>

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
      />
    </>
  );
}
