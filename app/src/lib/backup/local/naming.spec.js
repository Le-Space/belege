import { describe, expect, it } from 'vitest';
import {
	backupFileName,
	chainIdOf,
	namesToDelete,
	parseBackupName,
	restoreOrder
} from './naming.js';

const ROOT_A = 'bafyreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaachaina';
const ROOT_B = 'bafyreibbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbchainbb';

describe('backup file names (#1198)', () => {
	it('say the day, the chain and the file – nothing about whose books', () => {
		const at = new Date('2026-12-23T22:30:00Z');
		expect(backupFileName({ at, root: ROOT_A, sequence: 0 })).toBe(
			'Belege-Backup_2026-12-23_aachaina.belege'
		);
		expect(backupFileName({ at, root: ROOT_A, sequence: 4 })).toBe(
			'Belege-Backup_2026-12-23_aachaina_4.belege'
		);
		expect(chainIdOf(ROOT_B)).toBe('bchainbb');
	});

	it('are read back; other names are not ours', () => {
		expect(parseBackupName('Belege-Backup_2026-12-23_aachaina_12.belege')).toEqual({
			day: '2026-12-23',
			chain: 'aachaina',
			sequence: 12
		});
		expect(parseBackupName('Belege-Backup_2026-12-23_aachaina.belege')?.sequence).toBe(0);
		expect(parseBackupName('Belege-Backup_2026-12-23_aachaina (1).belege')).toBeNull();
		expect(parseBackupName('Steuer 2026.pdf')).toBeNull();
	});
});

describe('retention', () => {
	const names = [
		'Belege-Backup_2026-10-01_aaaaaaaa.belege',
		'Belege-Backup_2026-10-02_aaaaaaaa_1.belege',
		'Belege-Backup_2026-11-01_bbbbbbbb.belege',
		'Belege-Backup_2026-11-05_bbbbbbbb_1.belege',
		'Belege-Backup_2026-12-01_cccccccc.belege',
		// An increment whose full backup is gone: it restores nothing.
		'Belege-Backup_2026-09-03_dddddddd_2.belege',
		// Not ours: never touched.
		'Steuer 2026.pdf',
		'Belege-Backup_2026-08-01_eeeeeeee.belege.crswap'
	];

	it('keeps the newest chains whole and deletes the rest', () => {
		expect(namesToDelete(names, 2).sort()).toEqual(
			[
				'Belege-Backup_2026-10-01_aaaaaaaa.belege',
				'Belege-Backup_2026-10-02_aaaaaaaa_1.belege',
				'Belege-Backup_2026-09-03_dddddddd_2.belege'
			].sort()
		);
		expect(namesToDelete(names, 3)).toEqual(['Belege-Backup_2026-09-03_dddddddd_2.belege']);
	});

	it('never deletes the chain being written, and keeps at least one', () => {
		const out = namesToDelete(names, 1, 'aaaaaaaa');
		expect(out).not.toContain('Belege-Backup_2026-10-01_aaaaaaaa.belege');
		expect(out).toContain('Belege-Backup_2026-12-01_cccccccc.belege');
		expect(namesToDelete(names, 0)).toHaveLength(names.length - 3);
	});
});

describe('restore order', () => {
	it('full backups first, the newest first, then the increments by number, then strangers', () => {
		const files = [
			{ name: 'Belege-Backup_2026-12-03_aaaaaaaa_2.belege' },
			{ name: 'kopie.belege' },
			{ name: 'Belege-Backup_2026-12-01_aaaaaaaa.belege' },
			{ name: 'Belege-Backup_2026-12-02_aaaaaaaa_10.belege' },
			{ name: 'Belege-Backup_2026-12-02_aaaaaaaa_1.belege' }
		];
		expect(restoreOrder(files).map((f) => f.name)).toEqual([
			'Belege-Backup_2026-12-01_aaaaaaaa.belege',
			'Belege-Backup_2026-12-02_aaaaaaaa_1.belege',
			'Belege-Backup_2026-12-03_aaaaaaaa_2.belege',
			'Belege-Backup_2026-12-02_aaaaaaaa_10.belege',
			'kopie.belege'
		]);
	});
});
