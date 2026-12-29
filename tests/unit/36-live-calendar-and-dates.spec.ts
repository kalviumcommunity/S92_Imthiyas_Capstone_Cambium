import * as fs from 'fs';
import * as path from 'path';
import {
  getCurrentWeekDays,
  getMonthCalendarGrid,
  computeDaysUntil,
  formatRelativeDaysLabel,
} from '@/lib/hooks/use-current-time';

const ROOT = path.resolve(__dirname, '../..');

describe('Suite 36 — Live Calendar Sync & Dynamic Date Guards', () => {
  test('os/page.tsx contains zero hardcoded August 13 / Aug 13 / Mon 10 / day === 13 calendar locks', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'client/app/(protected)/os/page.tsx'),
      'utf8',
    );
    expect(src).not.toContain('August 13');
    expect(src).not.toContain('Aug 13');
    expect(src).not.toContain('Aug 14');
    expect(src).not.toContain('Mon 10');
    expect(src).not.toContain('day === 13');
    expect(src).toContain('getCurrentWeekDays(');
    expect(src).toContain('getMonthCalendarGrid(');
    expect(src).toContain('new Date().getFullYear()');
  });

  test('getCurrentWeekDays computes exact Mon-Fri slots and highlights actual today', () => {
    // Tuesday, December 29, 2026
    const tuesday = new Date(2026, 11, 29, 13, 15).getTime();
    const week = getCurrentWeekDays(tuesday);
    expect(week).toHaveLength(5);
    expect(week[0].dateKey).toBe('2026-12-28');
    expect(week[1].dateKey).toBe('2026-12-29');
    expect(week[1].isToday).toBe(true);
    expect(week[4].dateKey).toBe('2027-01-01');
  });

  test('getMonthCalendarGrid computes accurate leading blanks and day counts (including leap years)', () => {
    const dec2026 = getMonthCalendarGrid(2026, 11);
    expect(dec2026.leadingBlanks).toBe(2); // Dec 1, 2026 is Tuesday
    expect(dec2026.days).toHaveLength(31);
    expect(dec2026.monthLabel).toContain('December 2026');

    const feb2028 = getMonthCalendarGrid(2028, 1);
    expect(feb2028.days).toHaveLength(29);
  });

  test('computeDaysUntil and formatRelativeDaysLabel handle closed, due today, singular, plural, and open calls', () => {
    const now = new Date(2026, 11, 29, 10, 0).getTime();
    expect(computeDaysUntil('2026-12-29', now)).toBe(0);
    expect(computeDaysUntil('2026-12-30', now)).toBe(1);
    expect(computeDaysUntil('2026-12-28', now)).toBe(-1);
    expect(computeDaysUntil('Open Call', now)).toBeNull();

    expect(formatRelativeDaysLabel(-3)).toBe('Closed');
    expect(formatRelativeDaysLabel(0, 'long')).toBe('Due today');
    expect(formatRelativeDaysLabel(0, 'short')).toBe('Today');
    expect(formatRelativeDaysLabel(1, 'long')).toBe('1 day left');
    expect(formatRelativeDaysLabel(1, 'short')).toBe('1d left');
    expect(formatRelativeDaysLabel(12, 'long')).toBe('12 days left');
    expect(formatRelativeDaysLabel(null, 'long')).toBe('Open call');
  });
});
