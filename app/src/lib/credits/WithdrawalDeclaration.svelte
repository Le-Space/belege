<script>
	// The declaration on withdrawal (§ 356 Abs. 4, § 357a Abs. 2 BGB) a person
	// ticks before a purchase: a top-up through Stripe (CreditsCard) and a plan
	// from the balance (HostedBridgeCard, le-space-credits#119). The text is the
	// service's own, which it records by its version; the app's only while the
	// service sends none.
	import { t } from '$lib/i18n/index.js';
	import { locale } from '$lib/i18n/locale.svelte.js';

	/**
	 * @type {{
	 *   checked: boolean,
	 *   withdrawal: { version: string, de: string, en: string } | null,
	 *   highlight?: boolean,
	 *   testid?: string,
	 *   textTestid?: string
	 * }}
	 */
	let {
		checked = $bindable(false),
		withdrawal,
		highlight = false,
		testid = 'credits-agree',
		textTestid = 'credits-withdrawal'
	} = $props();

	const text = $derived(
		withdrawal ? (locale.current === 'de' ? withdrawal.de : withdrawal.en) : t('credits.withdrawal')
	);
</script>

<label
	class="flex items-start gap-2 rounded-md text-sm {highlight
		? 'border border-warning bg-warning/10 p-2'
		: ''}"
	data-highlight={highlight ? 'true' : undefined}
>
	<input
		type="checkbox"
		class="mt-0.5"
		bind:checked
		aria-invalid={highlight ? 'true' : undefined}
		data-testid={testid}
	/>
	<span class="text-text" data-testid={textTestid}>{text}</span>
</label>
