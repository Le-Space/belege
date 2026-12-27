// A rate as people read it: `'2.5'` → `2,5 %` (German), `2.5%`-like in English.

import { intlLocale } from '../i18n/index.js';

/**
 * @param {string | number} percent as kept (`'2.5'`)
 * @param {boolean} [sign] with the percent sign
 * @param {string} [locale]
 */
export function formatPercent(percent, sign = true, locale = intlLocale()) {
	const number = new Intl.NumberFormat(locale, {
		maximumFractionDigits: 4,
		useGrouping: false
	}).format(Number(percent));
	return sign ? `${number}\u00a0%` : number;
}
