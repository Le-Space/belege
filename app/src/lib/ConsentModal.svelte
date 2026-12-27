<script>
	// The consent screen: what this app does with your data, before it does
	// anything.
	//
	// The structure is Le-Space/simple-todo apps/escrow01's (src/lib/ConsentModal.svelte
	// at f0d3df4, which wraps `<qr-intro>` from @le-space/libp2p-webrtc-qr): a
	// title with the "Technisch" switch beside it, the app's story, a statement
	// panel beside it on a wide screen and under it on a phone, a foot that
	// stays while the middle scrolls, and one explicit button to go on. Two
	// levels: a plain sentence for everyone, the technical detail only while
	// the switch is on.
	//
	// Changed: a native <dialog> rather than `<qr-intro>`. That element measures
	// the network on its first `open()` (an RTCPeerConnection against STUN
	// servers, escrow01 switches it off from outside), and its statement is one
	// flat list; this app makes no connection at all and its statement has
	// sections, a planned option and per-service detail. The look is the
	// element's, mapped onto the same tokens escrow01 maps it onto.
	import { currentLocale, has, t, list } from './i18n/index.js';
	import { docUrl } from '#lib/help/integration-help.js';
	import { IMPRINT_URL, PRIVACY_URL } from '#lib/legal.js';
	import { deviceSyncOn } from './sync/device-sync.js';
	import { setDevicesNetwork } from './session.svelte.js';
	import IntegrationLogo from './consent/IntegrationLogo.svelte';
	import { INTEGRATION_GROUPS } from './consent/integrations.js';
	import { consent } from './consent.js';
	import TechnicalToggle from './TechnicalToggle.svelte';
	import LanguageSwitch from './LanguageSwitch.svelte';
	import TechnicalNote from './TechnicalNote.svelte';
	import AiMark from './AiMark.svelte';
	import { technicalView } from './technical-view.js';

	// Crypto right after privacy: with "local, not cloud" what sets Belege apart.
	const FEATURE_GROUPS = [
		'privacy',
		'crypto',
		'payments',
		'receipts',
		'matching',
		'ai',
		'export',
		'travel',
		'devices'
	];

	const HIGHLIGHTS = ['local', 'crypto', 'books'];
	/** Each highlight's edge, in the colours of the sections that tell it in detail. */
	const HIGHLIGHT_EDGE = /** @type {Record<string, string>} */ ({
		local: 'border-l-data',
		crypto: 'border-l-coral',
		books: 'border-l-cyan'
	});

	/** @type {HTMLDialogElement | undefined} */
	let dialog = $state();

	// Device sync is this device's choice, kept in this browser (sync/device-sync.js).
	let syncOn = $state(deviceSyncOn());
	const { open, accepted, section } = consent;
	/** "Ich habe Nutzung und Haftung gelesen" (#1053): needed before the first "Verstanden" of a version. */
	let read = $state(false);
	/** @type {HTMLDetailsElement | undefined} */
	let networkSection = $state();

	$effect(() => {
		if (!dialog) return;
		if ($open && !dialog.open) {
			// The menu may have switched own devices since it was last open (#327).
			syncOn = deviceSyncOn();
			dialog.showModal();
			// "Einschalten …" in the network menu: straight to the switch.
			if ($section === 'network' && networkSection) {
				networkSection.open = true;
				networkSection.scrollIntoView({ block: 'start' });
			}
		}
		if (!$open && dialog.open) dialog.close();
	});

	/** Escape closes it only once it has been accepted: first it is a decision. */
	function onCancel(/** @type {Event} */ event) {
		event.preventDefault();
		consent.close();
	}

	/**
	 * Chrome lets a page cancel Escape only after a user activation; without
	 * one the dialog closes anyway. It is still undecided, so it comes back.
	 */
	function onClose() {
		if ($open && dialog && !dialog.open) dialog.showModal();
	}

	/**
	 * @typedef {{ id: string, status: 'active' | 'whenPaired' | 'whenSetUp' | 'notYet', planned?: boolean }} Service
	 * @type {Service[]}
	 */
	const SERVICES = [
		{ id: 'bridge', status: 'whenPaired' },
		{ id: 'camt', status: 'active' },
		{ id: 'enableBanking', status: 'whenSetUp' },
		{ id: 'deepseek', status: 'whenSetUp' },
		{ id: 'portals', status: 'whenSetUp' },
		{ id: 'blockchain', status: 'whenSetUp' },
		{ id: 'backup', status: 'whenSetUp' },
		{ id: 'credits', status: 'whenSetUp' },
		{ id: 'hostedBridge', status: 'whenSetUp' },
		{ id: 'nearBridge', status: 'whenSetUp' },
		{ id: 'ucep', status: 'whenPaired' },
		{ id: 'relays', status: 'whenSetUp' }
	];

	const chip = {
		active: 'border-success/30 bg-success/10 text-success',
		planned:
			'border-data-400 bg-data-100 text-data-800 dark:border-data/40 dark:bg-data/10 dark:text-data'
	};
</script>

<dialog
	bind:this={dialog}
	oncancel={onCancel}
	onclose={onClose}
	aria-labelledby="consent-title"
	data-testid="consent-modal"
	data-technical={$technicalView}
	class="consent m-auto w-[calc(100vw-2rem)] max-w-[52rem] rounded-[14px] border border-border bg-surface p-5 text-text shadow-2xl backdrop:bg-black/55"
>
	<div class="flex items-start justify-between gap-4">
		<h2 id="consent-title" class="text-lg font-semibold text-heading">{t('consent.title')}</h2>
		<div class="flex shrink-0 items-center gap-2">
			<LanguageSwitch testid="consent-language" />
			<TechnicalToggle testid="consent-technical" />
			{#if $accepted}
				<button
					type="button"
					class="rounded-md px-1.5 text-xl leading-none text-faint hover:text-heading"
					aria-label={t('consent.close')}
					onclick={() => consent.close()}
					data-testid="consent-close">×</button
				>
			{/if}
		</div>
	</div>

	<div
		class="consent-body mt-3 grid min-h-0 gap-4 overflow-auto md:grid-cols-[minmax(0,1fr)_19rem]"
	>
		<!-- The story and what sets Belege apart, across both columns. -->
		<div class="flex min-w-0 flex-col gap-3 md:col-span-2">
			<p class="text-sm leading-relaxed">{t('consent.intro')}</p>
			<!-- What sets Belege apart, before anything else: local, crypto, bank and receipts. -->
			<ul class="grid gap-2 sm:grid-cols-3" data-testid="consent-highlights">
				{#each HIGHLIGHTS as id (id)}
					<li
						class="rounded-md border border-l-4 border-border p-3 text-sm {HIGHLIGHT_EDGE[id] ??
							''}"
						data-highlight={id}
					>
						<p class="font-semibold text-heading">{t(`consent.highlights.${id}.title`)}</p>
						<p class="mt-1 leading-relaxed">{t(`consent.highlights.${id}.text`)}</p>
					</li>
				{/each}
			</ul>
			<!-- That this is the published app is not for the app to say, but for anybody to check. -->
			<section
				class="rounded-md border border-l-4 border-border border-l-success p-3 text-sm"
				aria-labelledby="consent-verify-title"
				data-testid="consent-verify"
			>
				<h3 id="consent-verify-title" class="font-semibold text-heading">
					{t('consent.verify.title')}
				</h3>
				<p class="mt-1 leading-relaxed">
					{t('consent.verify.text')}
					<a
						class="font-medium underline hover:text-heading"
						href={docUrl('docs/verify{de}.md', currentLocale())}
						target="_blank"
						rel="noopener noreferrer"
						data-testid="consent-verify-link">{t('consent.verify.link')}</a
					>
				</p>
				<p class="mt-1 text-xs text-faint">{t('consent.verify.forged')}</p>
			</section>
		</div>
		<div class="flex min-w-0 flex-col gap-5">
			<p class="rounded-md border border-border p-3 text-sm" data-testid="consent-warning">
				<span class="font-medium text-heading">{t('consent.earlyHeading')}</span>
				{t('consent.earlyBody')}
			</p>

			<!-- Who offers Belege, and on what terms: free, no warranty, the books are yours to keep.
			     Folded like the sections below (#431); the warning above stays open. -->
			<details
				class="rounded-md border border-l-4 border-border border-l-warning p-3 text-sm"
				data-testid="consent-terms"
			>
				<summary class="cursor-pointer font-medium text-heading">
					{t('consent.terms.heading')}
				</summary>
				<ul class="mt-1 list-disc space-y-1 pl-5 text-text">
					{#each list('consent.terms.items') as item (item)}
						<li>{item}</li>
					{/each}
				</ul>
				<p class="mt-2">
					<a
						class="underline hover:text-heading"
						href={IMPRINT_URL}
						target="_blank"
						rel="noopener noreferrer"
						data-testid="consent-imprint">{t('consent.terms.imprint')}</a
					>
					<span aria-hidden="true">·</span>
					<a
						class="underline hover:text-heading"
						href={PRIVACY_URL}
						target="_blank"
						rel="noopener noreferrer"
						data-testid="consent-company-privacy">{t('consent.terms.privacy')}</a
					>
				</p>
			</details>

			<!-- What Belege can do: folded, so the consent stays about the data. -->
			<details
				class="rounded-md border border-l-4 border-border border-l-cyan p-3 text-sm"
				data-testid="consent-features"
			>
				<summary class="cursor-pointer font-medium text-heading">
					{t('consent.features.title')}
				</summary>
				{#each FEATURE_GROUPS as group (group)}
					<h4 class="mt-3 font-semibold text-heading">{t(`consent.features.${group}.name`)}</h4>
					<ul class="mt-1 list-disc space-y-0.5 pl-5">
						{#each list(`consent.features.${group}.items`) as item (item)}
							<li>{item}</li>
						{/each}
					</ul>
				{/each}
				<p class="mt-3 text-xs text-faint">{t('consent.features.more')}</p>
			</details>

			<!-- Identity -->
			<details class="border-l-4 border-l-identity pl-3" data-testid="consent-identity">
				<summary class="cursor-pointer marker:text-faint">
					<h3 class="inline text-base font-semibold">{t('consent.identity.title')}</h3>
				</summary>
				{#each list('consent.identity.simple') as line (line)}
					<p class="mt-1.5 text-sm leading-relaxed">{line}</p>
				{/each}
				<TechnicalNote
					class="mt-3"
					lines={list('consent.identity.technical')}
					testid="consent-technical-identity"
				/>
			</details>

			<!-- Storage -->
			<!-- The loss stays in view when the section is folded: it is what one has to know. -->
			<div class="border-l-4 border-l-data pl-3" data-testid="consent-storage">
				<details>
					<summary class="cursor-pointer marker:text-faint">
						<h3 class="inline text-base font-semibold">{t('consent.storage.title')}</h3>
					</summary>
					{#each list('consent.storage.simple') as line (line)}
						<p class="mt-1.5 text-sm leading-relaxed">{line}</p>
					{/each}
					<TechnicalNote
						class="mt-3"
						lines={list('consent.storage.technical')}
						testid="consent-technical-storage"
					/>
				</details>
				<p
					class="mt-2 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-heading"
					data-testid="consent-loss"
				>
					<strong class="text-danger">{t('consent.storage.lossHeading')}</strong>
					{t('consent.storage.loss')}
					<!-- In a new tab: the consent stays where it is. -->
					<a
						class="underline hover:text-heading"
						href={docUrl('docs/keys{de}.md', currentLocale())}
						target="_blank"
						rel="noopener noreferrer"
						data-testid="consent-keys-doc">{t('consent.storage.keysDoc')}</a
					>
				</p>
			</div>

			<!-- Network -->
			<details
				class="border-l-4 border-l-infra pl-3"
				data-testid="consent-network"
				bind:this={networkSection}
			>
				<summary class="cursor-pointer marker:text-faint">
					<h3 class="inline text-base font-semibold">
						{syncOn ? t('consent.network.titleDevices') : t('consent.network.title')}
					</h3>
				</summary>
				{#each list('consent.network.simple') as line (line)}
					<p class="mt-1.5 text-sm leading-relaxed">{line}</p>
				{/each}
				<!--
					The options of the network section: own devices, switched here;
					collaboration (#6), which needs device sync and starts under
					Integrationen → Zusammenarbeit, not here.
				-->
				<ul
					class="mt-3 divide-y divide-border rounded-md border border-border"
					aria-label={t('consent.network.options')}
				>
					<!-- Own devices (#123): off until switched on here, for this device. -->
					<li data-testid="consent-devices" data-state={syncOn ? 'on' : 'off'}>
						<label class="flex cursor-pointer items-start gap-3 px-3 py-2.5">
							<input
								type="checkbox"
								role="switch"
								checked={syncOn}
								onchange={(e) => {
									syncOn = e.currentTarget.checked;
									// The menu's own path: online at once, or the reload hint (#327).
									setDevicesNetwork(syncOn);
								}}
								aria-describedby="consent-devices-text"
								class="peer sr-only"
								data-testid="consent-devices-switch"
							/>
							<span
								class="mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-500 {syncOn
									? 'justify-end border-cyan-800 bg-cyan-800 dark:border-cyan dark:bg-cyan'
									: 'border-border bg-surface-2'}"
								aria-hidden="true"
							>
								<span
									class="h-3.5 w-3.5 rounded-full {syncOn ? 'bg-white dark:bg-bg' : 'bg-faint/60'}"
								></span>
							</span>
							<span class="min-w-0 flex-1">
								<span class="text-sm font-medium text-heading">{t('consent.network.devices')}</span>
								<span id="consent-devices-text" class="mt-0.5 block text-sm"
									>{t('consent.network.devicesText')}</span
								>
							</span>
						</label>
					</li>
					<li data-testid="consent-collaboration" data-state={syncOn ? 'on' : 'off'}>
						<div class="px-3 py-2.5 pl-15">
							<span class="flex flex-wrap items-center gap-2">
								<span class="text-sm font-medium text-heading"
									>{t('consent.network.collaboration')}</span
								>
								<span class="rounded-md border px-1.5 py-0.5 text-xs font-medium {chip.planned}"
									>{t('consent.status.withDevices')}</span
								>
							</span>
							<span id="consent-collaboration-text" class="mt-0.5 block text-sm"
								>{t('consent.network.collaborationText')}</span
							>
						</div>
					</li>
				</ul>
				<TechnicalNote
					class="mt-3"
					lines={list('consent.network.technical')}
					testid="consent-technical-network"
				/>
			</details>

			<!-- Where a language model helps, and whose it is -->
			<details class="border-l-4 border-l-coral pl-3" data-testid="consent-ai">
				<summary class="cursor-pointer marker:text-faint">
					<h3 class="inline-flex items-center gap-1.5 text-base font-semibold">
						<AiMark />{t('consent.ai.title')}
					</h3>
				</summary>
				{#each list('consent.ai.simple') as line (line)}
					<p class="mt-1.5 text-sm leading-relaxed">{line}</p>
				{/each}
				<p class="mt-2 text-sm font-medium text-heading">{t('consent.ai.usesHeading')}</p>
				<ul class="mt-1 flex list-disc flex-col gap-1 pl-5 text-sm" data-testid="consent-ai-uses">
					{#each list('consent.ai.uses') as line (line)}
						<li>{line}</li>
					{/each}
				</ul>
				<p class="mt-2 text-sm">
					<span class="font-medium text-heading">{t('consent.ai.withoutHeading')}:</span>
					{t('consent.ai.without')}
				</p>
				<p class="mt-1.5 text-sm">{t('consent.ai.check')}</p>
				<TechnicalNote
					class="mt-2"
					lines={list('consent.ai.technical')}
					testid="consent-technical-ai"
				/>
			</details>

			<!-- External services -->
			<details class="border-l-4 border-l-cyan pl-3" data-testid="consent-services">
				<summary class="cursor-pointer marker:text-faint">
					<h3 class="inline text-base font-semibold">{t('consent.services.title')}</h3>
				</summary>
				{#each list('consent.services.simple') as line (line)}
					<p class="mt-1.5 text-sm leading-relaxed">{line}</p>
				{/each}
				<ul class="mt-3 divide-y divide-border rounded-md border border-border">
					{#each SERVICES as service (service.id)}
						<li
							class="px-3 py-2.5"
							data-testid="consent-service"
							data-service={service.id}
							data-planned={service.planned === true}
						>
							<span class="flex flex-wrap items-center gap-2">
								<span class="text-sm font-medium text-heading"
									>{t(`consent.services.${service.id}.name`)}</span
								>
								<span
									class="rounded-md border px-1.5 py-0.5 text-xs font-medium {service.planned
										? chip.planned
										: chip.active}"
									data-testid="consent-service-status"
									>{service.status === 'whenPaired' || service.status === 'whenSetUp'
										? `${t('consent.status.active')}, ${t(`consent.status.${service.status}`)}`
										: t(`consent.status.${service.status}`)}</span
								>
							</span>
							<span class="mt-0.5 block text-sm">{t(`consent.services.${service.id}.text`)}</span>
							<span class="mt-1 block text-sm">
								<span class="font-medium text-heading">{t('consent.services.leaves')}</span>
								{t(`consent.services.${service.id}.leaves`)}
							</span>
							<TechnicalNote
								class="mt-2"
								lines={[t(`consent.services.${service.id}.technical`)]}
								testid="consent-technical-service"
							/>
						</li>
					{/each}
				</ul>
			</details>

			<!-- What Belege works with: banks, exchanges, chains, data sources, explorers. -->
			<details class="border-l-4 border-l-cyan pl-3" data-testid="consent-integrations">
				<summary class="cursor-pointer marker:text-faint">
					<h3 class="inline text-base font-semibold">{t('consent.integrations.title')}</h3>
				</summary>
				<p class="mt-1.5 text-sm leading-relaxed">{t('consent.integrations.simple')}</p>
				<div class="mt-2 grid gap-3 sm:grid-cols-2">
					{#each INTEGRATION_GROUPS as group (group.id)}
						<div data-testid="consent-integration-group" data-group={group.id}>
							<h4 class="text-xs font-semibold tracking-wide text-faint uppercase">
								{t(`consent.integrations.groups.${group.id}`)}
							</h4>
							<ul class="mt-1 space-y-1">
								{#each group.items as item (item.id)}
									<li
										class="flex items-center gap-2 text-sm"
										data-testid="consent-integration"
										data-integration={item.id}
									>
										<IntegrationLogo logo={item.logo} initials={item.initials} />
										<span
											>{has(`consent.integrationNames.${item.id}`)
												? t(`consent.integrationNames.${item.id}`)
												: item.name}</span
										>
									</li>
								{/each}
							</ul>
						</div>
					{/each}
				</div>
				<p class="mt-2 text-xs text-faint">{t('consent.integrations.marks')}</p>
			</details>
		</div>

		<!-- The statement panel: what is kept where, in one look. -->
		<aside
			class="self-start rounded-[10px] border border-border bg-surface-2 px-3.5 py-3 text-sm"
			data-testid="consent-where"
		>
			<h3 class="text-xs font-semibold tracking-wide text-faint uppercase">
				{t('consent.where.heading')}
			</h3>
			<ul class="mt-2 flex list-disc flex-col gap-1.5 pl-4">
				{#each list('consent.where.items') as line (line)}
					<li>{line}</li>
				{/each}
			</ul>
			<p class="mt-3 border-t border-border pt-2.5 text-heading">{t('consent.where.cookies')}</p>
		</aside>
	</div>

	<div class="mt-4 flex flex-wrap items-center justify-between gap-3">
		<p class="max-w-md text-xs text-faint">{t('consent.reopenHint')}</p>
		{#if !$accepted}
			<label class="flex items-start gap-2 text-sm text-heading">
				<input type="checkbox" class="mt-1" bind:checked={read} data-testid="consent-read" />
				<span>{t('consent.terms.read')}</span>
			</label>
		{/if}
		<button
			type="button"
			onclick={() => consent.accept()}
			disabled={!$accepted && !read}
			data-testid="consent-proceed"
			class="rounded-md bg-coral-700 px-6 py-3 font-medium text-white transition-colors hover:bg-coral-800 disabled:cursor-not-allowed disabled:opacity-50"
		>
			{t('consent.proceed')}
		</button>
	</div>
</dialog>

<style>
	/* The head and the foot stay; only the middle scrolls (the same fix as in
	   `<qr-intro>`: a dialog taller than the screen took its way out with it).
	   Scoped to the open state: a closed dialog stays display:none. */
	.consent[open] {
		display: flex;
		flex-direction: column;
		max-height: calc(100dvh - 2rem);
	}
</style>
