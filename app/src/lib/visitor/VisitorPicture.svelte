<script>
	// A look at the app for a first visit, below the passkey on a phone. The wide
	// screenshot shows a payment's panel on its right side; the frame shows only
	// that part, so its text can be read. Screenshots are not in the offline shell
	// (pwa/cache-rules.js): one that does not load leaves no empty frame.
	import { asset } from '$app/paths';
	import { currentLocale, t } from '#lib/i18n/index.js';
	import { visitorPicture } from './visitor-intro.js';

	let picture = $derived(visitorPicture(currentLocale()));
	/** @type {string | null} */
	let failed = $state(null);
</script>

{#if failed !== picture.file}
	<figure class="mx-auto w-full max-w-md lg:mx-0 lg:max-w-none" data-testid="visitor-picture">
		<div
			class="relative aspect-[576/515] overflow-hidden rounded-xl border border-border shadow-sm"
		>
			<img
				src={asset(picture.file)}
				width={picture.width}
				height={picture.height}
				alt={t('onboarding.visitor.pictureAlt')}
				class="absolute top-0 right-0 h-auto w-[222.3%] max-w-none"
				loading="lazy"
				onerror={() => (failed = picture.file)}
			/>
		</div>
		<figcaption class="mt-2 text-xs text-faint">
			{t('onboarding.visitor.pictureCaption')}
		</figcaption>
	</figure>
{/if}
