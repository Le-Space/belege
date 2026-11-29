// The secret `auto_stop` for "Bridge on a confidential node" (#1059, phase
// 3): an idle setting and a FORGET of exactly this INSTANCE, pre-signed by
// the key that pays for it, built with the app's own code
// (app/src/lib/integrations/hosted-vm.js `forgetContent`, `signedMessage`;
// hosted-auto-stop.js `autoStopSecret`), so the try hands over what a
// browser hands over: the same shape, the same fixed reason.
//
// bridge-try.yml copies this file, attest-live.mjs and the app modules it
// imports into one directory, keeping their paths.

import { forgetContent, signedMessage } from '../../../app/src/lib/integrations/hosted-vm.js';
import {
	SELF_STOP_REASON,
	autoStopSecret,
	autoStopSetting
} from '../../../app/src/lib/integrations/hosted-auto-stop.js';

export { SELF_STOP_REASON };

/** The idle minutes a try may ask for: long enough to see it wait, short enough to pay little. */
export const TRY_MIN_IDLE = 15;
export const TRY_MAX_IDLE = 60;

const HASH = /^[0-9a-f]{64}$/;

/**
 * @param {{
 *   instance: string,
 *   payer: string,
 *   sender: string,
 *   idleMinutes: number,
 *   sign: (payload: string) => string | Promise<string>,
 *   apiHost: string,
 *   now?: number
 * }} p `now` in ms
 * @returns {Promise<{ secret: string, forgetHash: string }>} the secret as the guest takes it
 */
export async function tryAutoStopSecret({
	instance,
	payer,
	sender,
	idleMinutes,
	sign,
	apiHost,
	now = Date.now()
}) {
	if (!HASH.test(String(instance ?? ''))) throw new Error('not an INSTANCE hash');
	if (!Number.isInteger(idleMinutes) || idleMinutes < TRY_MIN_IDLE || idleMinutes > TRY_MAX_IDLE) {
		throw new Error(`idle minutes must be ${TRY_MIN_IDLE} to ${TRY_MAX_IDLE}`);
	}
	if (!/^https:\/\//.test(apiHost)) throw new Error('the FORGET goes to an https API');
	const setting = autoStopSetting({ idleMinutes });
	if (!setting) throw new Error('no auto-stop setting');
	const message = await signedMessage({
		type: 'FORGET',
		content: forgetContent(payer, instance, now / 1000, SELF_STOP_REASON),
		sign,
		sender,
		now: now / 1000
	});
	return {
		secret: autoStopSecret(setting, { now, forget: { api: apiHost, message } }),
		forgetHash: message.item_hash
	};
}
