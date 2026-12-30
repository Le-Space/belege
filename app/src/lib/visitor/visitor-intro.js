// What a first visit reads beside the passkey: where the product page is, and
// which picture stands for the app. The words are the catalogue's
// (`onboarding.visitor`); each of them has to be true in the code.
import { SCREENSHOT_SIZES, screenshotFile } from '../web-manifest.js';

/** @typedef {'de' | 'en'} Lang */

/**
 * The product page in the reader's language. le-space.de/belege/ only sends on
 * to the English one, so a German reader is sent to the German page directly.
 * @type {Record<Lang, string>}
 */
const PRODUCT_PAGES = {
	de: 'https://www.belege.le-space.de/de/',
	en: 'https://www.belege.le-space.de/'
};

/** @param {Lang} lang */
export const productPage = (lang) => PRODUCT_PAGES[lang];

const SHOT = /** @type {const} */ ({ name: 'payments', form: 'wide' });

/**
 * The picture: a payment with its receipt and why the two belong together, from
 * the made-up sample books. The install dialog's screenshot (web-manifest.js),
 * by its name below static/.
 * @param {Lang} lang
 */
export const visitorPicture = (lang) => ({
	file: /** @type {import('$app/types').AssetPath} */ (screenshotFile(SHOT, lang)),
	...SCREENSHOT_SIZES[SHOT.form]
});

/** The facts below the lead, in their order; their words: `onboarding.visitor.facts`. */
export const FACTS = /** @type {const} */ (['result', 'who', 'where', 'cost']);
