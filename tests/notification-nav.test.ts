import { describe, expect, it } from 'vitest';
import {
  badgeCountForNavHref,
  badgePathsForNavHref,
  matchingNavHref,
  resolveNotificationHref,
} from '@/lib/notification-nav';

describe('notification-nav', () => {
  it('resolves same-role and cross-role notification hrefs', () => {
    expect(resolveNotificationHref('/portal/student/assessments', 'student')).toBe(
      '/portal/student/assessments',
    );
    expect(resolveNotificationHref('/portal/lecturer/events?id=1', 'student')).toBe(
      '/portal/student/events',
    );
    expect(resolveNotificationHref('/portal/student/assessments?id=1', 'student')).toBe(
      '/portal/student/assessments',
    );
  });

  it('picks the longest matching nav href for nested paths', () => {
    const nav = ['/portal/student/learning', '/portal/student/learning/courses'];
    expect(matchingNavHref('/portal/student/learning/courses/abc', nav)).toBe(
      '/portal/student/learning/courses',
    );
    expect(matchingNavHref('/portal/student/overview', nav)).toBeNull();
  });

  it('sums unseen activity onto the matching nav link', () => {
    const badges = [
      { href: '/portal/lecturer/events', count: 2 },
      { href: '/portal/student/events', count: 1 },
      { href: '/portal/student/assessments', count: 4 },
    ];
    expect(badgeCountForNavHref('/portal/student/events', badges, 'student')).toBe(3);
    expect(badgeCountForNavHref('/portal/student/assessments', badges, 'student')).toBe(4);
    expect(badgeCountForNavHref('/portal/student/overview', badges, 'student')).toBe(0);
  });

  it('returns raw badge paths that should clear for a visited nav link', () => {
    const badges = [
      { href: '/portal/lecturer/events', count: 2 },
      { href: '/portal/student/assessments', count: 1 },
    ];
    expect(badgePathsForNavHref('/portal/student/events', badges, 'student')).toEqual([
      '/portal/lecturer/events',
    ]);
  });
});
