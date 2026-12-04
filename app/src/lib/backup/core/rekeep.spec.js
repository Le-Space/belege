// "Aleph erneut beauftragen": what a row offers, and when the chain may
// follow. Made-up CIDs.
import { describe, expect, it } from 'vitest';

import { refusalOfCode } from './refusal.js';
import { chainOfFull, isResume, rekeepOffer, resumeOf, resumes } from './rekeep.js';

const BASE = 'QmBase';
/** A chain that stands at increment 6. */
const chain = { base: BASE, sequence: 6, previous: 'QmInc6' };
/** Increment 7, built on it. */
const seven = resumeOf({
	cid: 'QmInc7',
	continuing: chain,
	heads: { db: ['h7'] },
	files: ['f9']
});

describe('resumeOf', () => {
	it('an increment: its chain, its number, and what came before it', () => {
		expect(seven).toEqual({
			cid: 'QmInc7',
			kind: 'increment',
			base: BASE,
			sequence: 7,
			after: 'QmInc6',
			heads: { db: ['h7'] },
			files: ['f9']
		});
		expect(isResume(seven)).toBe(true);
	});

	it('a full backup: the chain it was to replace', () => {
		const full = resumeOf({
			cid: 'QmFull2',
			continuing: null,
			replaces: BASE,
			heads: { db: ['h'] },
			files: ['f1', 'f2']
		});
		expect(full).toMatchObject({ kind: 'full', base: BASE, sequence: 0, after: null });
		expect(chainOfFull(full)).toEqual({
			base: 'QmFull2',
			sequence: 0,
			previous: null,
			heads: { db: ['h'] },
			files: ['f1', 'f2'],
			kept: { sequence: 0, previous: null, heads: { db: ['h'] }, files: 2 },
			pending: []
		});
	});

	it('what is no note is not read as one', () => {
		for (const no of [null, 'x', {}, { ...seven, heads: null }, { ...seven, kind: 'other' }]) {
			expect(isResume(no)).toBe(false);
		}
	});
});

describe('resumes', () => {
	it('while the chain stands right before the increment', () => {
		expect(resumes(chain, seven)).toBe(true);
	});

	it('not once the chain has moved on, gone back further, or is another', () => {
		expect(resumes({ ...chain, sequence: 7, previous: 'QmOther7' }, seven)).toBe(false);
		expect(resumes({ ...chain, sequence: 5, previous: 'QmInc5' }, seven)).toBe(false);
		expect(resumes({ ...chain, previous: 'QmInc6b' }, seven)).toBe(false);
		expect(resumes({ ...chain, base: 'QmOtherBase' }, seven)).toBe(false);
		expect(resumes(null, seven)).toBe(false);
		expect(resumes(chain, null)).toBe(false);
	});

	it('a full backup: while the chain is still the one it was to replace', () => {
		const full = resumeOf({
			cid: 'QmFull2',
			continuing: null,
			replaces: BASE,
			heads: {},
			files: []
		});
		expect(resumes(chain, full)).toBe(true);
		expect(resumes({ ...chain, base: 'QmFull3' }, full)).toBe(false);
		const first = resumeOf({ cid: 'QmFull1', continuing: null, heads: {}, files: [] });
		expect(resumes(null, first)).toBe(true);
		expect(resumes(chain, first)).toBe(false);
	});
});

describe('rekeepOffer', () => {
	const refused = { status: 'rejected', kind: 'increment' };

	it('nothing for a backup Aleph keeps or has not decided on', () => {
		for (const status of ['processed', 'pending', 'forgotten']) {
			expect(rekeepOffer({ status, kind: 'full' })).toBe('none');
		}
	});

	it('never where a new order would be refused again', () => {
		for (const code of [4, 0, 1, 200]) {
			expect(rekeepOffer(refused, { refusal: refusalOfCode(code), chain, resume: seven })).toBe(
				'never'
			);
		}
	});

	it('an increment: only while the chain can take it up', () => {
		const credits = refusalOfCode(6);
		expect(rekeepOffer(refused, { refusal: credits, chain, resume: seven })).toBe('retry');
		// The next backup went up as increment 7 meanwhile: a second copy would only cost.
		expect(
			rekeepOffer(refused, {
				refusal: credits,
				chain: { ...chain, sequence: 7, previous: 'QmOther7' },
				resume: seven
			})
		).toBe('next-backup');
		// A row from before there were notes.
		expect(rekeepOffer(refused, { refusal: credits, chain })).toBe('next-backup');
		expect(rekeepOffer({ status: 'unknown', kind: 'increment' }, { chain })).toBe('next-backup');
	});

	it('a full backup can always be asked for again: it needs no chain before it', () => {
		expect(rekeepOffer({ status: 'unknown', kind: 'full' })).toBe('retry');
		expect(rekeepOffer({ status: 'rejected' }, { refusal: refusalOfCode(6) })).toBe('retry');
		expect(rekeepOffer({ status: 'rejected', kind: 'full' }, { refusal: refusalOfCode(2) })).toBe(
			'retry'
		);
	});
});
