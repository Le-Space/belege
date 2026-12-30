<script>
	// For a browser that holds no books yet: what Belege is, before it asks for a
	// passkey. Compact, so the passkey stays close on a phone.
	import { currentLocale, t } from '#lib/i18n/index.js';
	import { FACTS, productPage } from './visitor-intro.js';
</script>

<section
	class="mx-auto w-full max-w-md lg:mx-0 lg:max-w-none"
	aria-labelledby="visitor-title"
	data-testid="visitor-intro"
>
	<h1 id="visitor-title" class="text-xl font-semibold text-balance text-heading sm:text-2xl">
		{t('onboarding.visitor.title')}
	</h1>
	<p class="mt-2 text-sm leading-relaxed text-text sm:text-base">{t('onboarding.visitor.lead')}</p>
	<dl class="mt-4 space-y-2 text-sm leading-relaxed text-text">
		{#each FACTS as fact (fact)}
			<div data-testid="visitor-fact" data-fact={fact}>
				<dt class="inline font-semibold text-heading">
					{t(`onboarding.visitor.facts.${fact}.name`)}:
				</dt>
				<dd class="inline">{t(`onboarding.visitor.facts.${fact}.text`)}</dd>
			</div>
		{/each}
	</dl>
	<p class="mt-3 text-sm">
		<a
			class="inline-block py-1 font-medium text-link underline hover:text-heading"
			href={productPage(currentLocale())}
			target="_blank"
			rel="noopener noreferrer"
			data-testid="visitor-product-page">{t('onboarding.visitor.more')}</a
		>
	</p>
</section>
