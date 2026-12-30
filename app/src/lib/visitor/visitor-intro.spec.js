// What a first visit reads: complete in both languages, with a picture that
// exists, and a price stated only as the consent screen's terms state it.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import de from '../i18n/de.js';
import en from '../i18n/en.js';
import { FACTS, productPage, visitorPicture } from './visitor-intro.js';

const STATIC = fileURLToPath(new URL('../../../static/', import.meta.url));

describe.each(
	/** @type {const} */ ([
		['de', de, 'kostenlos'],
		['en', en, 'free of charge']
	])
)('the introduction for a first visit, %s', (lang, catalogue, free) => {
	const words = catalogue.onboarding.visitor;

	it('has a name and a text for every fact, and no other', () => {
		expect(Object.keys(words.facts)).toEqual([...FACTS]);
		for (const fact of FACTS) {
			expect(words.facts[fact].name, fact).toBeTruthy();
			expect(words.facts[fact].text, fact).toBeTruthy();
		}
	});

	it('says of the price what the terms in the consent screen say', () => {
		expect(words.facts.cost.text).toContain(free);
		expect(catalogue.consent.terms.items[0]).toContain(free);
	});

	it('shows a picture that is there, in this language', () => {
		const { file } = visitorPicture(lang);
		expect(file).toMatch(new RegExp(`-${lang}\\.png$`));
		expect(existsSync(STATIC + file), file).toBe(true);
	});

	it('links the product page over https', () => {
		expect(productPage(lang)).toMatch(/^https:\/\/www\.belege\.le-space\.de\//);
	});
});

it('each language has a product page of its own', () => {
	expect(productPage('de')).not.toBe(productPage('en'));
});
