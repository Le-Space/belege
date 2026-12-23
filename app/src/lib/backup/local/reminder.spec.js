import { describe, expect, it } from 'vitest';
import { lastBackupAt, overdueDays } from './reminder.js';

const DAY = 86_400_000;

describe('backup reminder (#1198)', () => {
	it('counts the newest backup of any kind that is kept', () => {
		const last = lastBackupAt({
			aleph: [
				{ at: '2026-12-01T10:00:00Z', status: 'processed' },
				// Refused, or forgotten: not a backup to count.
				{ at: '2026-12-20T10:00:00Z', status: 'rejected' }
			],
			local: [{ at: '2026-12-10T10:00:00Z' }]
		});
		expect(last).toBe(Date.parse('2026-12-10T10:00:00Z'));
		expect(lastBackupAt({ aleph: [], local: [] })).toBeNull();
	});

	it('reminds after the chosen days, never with 0, and not for books never backed up', () => {
		const now = Date.parse('2026-12-23T12:00:00Z');
		expect(overdueDays(now - 9 * DAY, 7, now)).toBe(9);
		expect(overdueDays(now - 6 * DAY, 7, now)).toBeNull();
		expect(overdueDays(now - 90 * DAY, 0, now)).toBeNull();
		expect(overdueDays(null, 7, now)).toBeNull();
	});
});
