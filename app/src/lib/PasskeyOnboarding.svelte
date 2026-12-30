<script>
	// Ported from Le-Space/simple-todo apps/invoice01 (src/lib/PasskeyOnboarding.svelte) at 56647d5.
	// Changed: Svelte 5 runes, German text, no anonymous identity and no
	// storage choice (belege always uses a passkey and always keeps its data),
	// and the buttons act directly instead of feeding a consent dialog — a
	// WebAuthn call needs the click's user gesture. The look follows
	// apps/escrow01 at f0d3df4: a card on the brand tokens, one coral action.
	import {
		app,
		createPasskey,
		recoverWithWords,
		restorePasskey,
		unlockStoredPasskey
	} from './session.svelte.js';
	import { hasStoredPasskeyCredential } from './passkey-identity.js';
	import { intlLocale, t } from './i18n/index.js';
	import ResetDialog from './storage/ResetDialog.svelte';
	import PasskeyStepDialog from './PasskeyStepDialog.svelte';
	import NewBooksDialog from './NewBooksDialog.svelte';
	import OwnJoin from './sync/OwnJoin.svelte';
	import { sharedOrigin } from './shared-origin.js';
	import { stallAfterOf } from './unlock-progress.js';
	import { otherWindowOpen } from './other-windows.js';
	import VisitorIntro from './visitor/VisitorIntro.svelte';
	import VisitorPicture from './visitor/VisitorPicture.svelte';
	import { chooseBooks, chosenBooks, membershipChoices } from './members/open-choice.js';

	// On a path-style gateway nothing opens (shared-origin.js): no passkey asked, no books.
	const shared = sharedOrigin();

	// Read again after each attempt: a cancelled create or restore has stored its credential (#429).
	let hasStoredPasskey = $derived(app.status !== 'starting' && hasStoredPasskeyCredential());
	// No passkey kept here, so no books either: say what Belege is first. Read
	// when the status changes, and not only while idle: it stays while the first
	// passkey is made, and never shows up in a returning person's unlock.
	let newHere = $derived.by(() => {
		void app.status;
		return !shared && !hasStoredPasskeyCredential();
	});
	// A way to start over without unlocking: the passkey or the store may be what is broken (#212).
	let resetOpen = $state(false);
	// The books this unlock opens, when this browser keeps memberships (#612).
	const choices = membershipChoices();
	let openBooks = $state(chosenBooks());
	let label = $state('');
	let busy = $derived(app.status === 'starting');
	// "Mit Wiederherstellungswörtern öffnen" (#406, stage 2): the words, and the new passkey's name.
	let wordsText = $state('');
	let wordsLabel = $state('');

	// The unlock's step while the books open (unlock-progress.js), and the time
	// since it began, every second.
	let clock = $state(Date.now());
	$effect(() => {
		if (!busy) return;
		const id = setInterval(() => (clock = Date.now()), 1000);
		return () => clearInterval(id);
	});
	let unlock = $derived(app.unlock);
	/** @param {number} n */
	const count = (n) => new Intl.NumberFormat(intlLocale()).format(n);
	let stepText = $derived.by(() => {
		if (!unlock) return t('onboarding.busy');
		const collection =
			'collection' in unlock ? t(`onboarding.progress.collection.${unlock.collection}`) : '';
		if (unlock.step === 'move') {
			return t('onboarding.progress.move', {
				collection,
				done: count(unlock.done),
				total: count(unlock.total)
			});
		}
		if (unlock.step === 'network' && unlock.part) {
			return t(`onboarding.progress.part.${unlock.part}`);
		}
		return t(`onboarding.progress.${unlock.step}`, { collection });
	});
	// A step that waits far longer than it ever should (#803): say so, with
	// what helps. E2E builds can shorten the wait.
	const stallOverride =
		import.meta.env.VITE_E2E === 'true'
			? Number(/** @type {any} */ (globalThis).__belegeStallAfterMs)
			: NaN;
	let stalled = $derived(
		Boolean(
			unlock &&
				clock - unlock.stepSince >
					(Number.isFinite(stallOverride) ? stallOverride : stallAfterOf(unlock))
		)
	);
	let stalledOnStorage = $derived(
		stalled && unlock?.step === 'network' && 'part' in unlock && unlock.part === 'storage'
	);
	// Asked once per wait: is Belege open in another window of this browser?
	let otherWindow = $state(false);
	$effect(() => {
		if (!stalled) {
			otherWindow = false;
			return;
		}
		let stale = false;
		otherWindowOpen().then((open) => !stale && (otherWindow = open));
		return () => {
			stale = true;
		};
	});

	const primary =
		'w-full rounded-md bg-coral-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-coral-800 disabled:cursor-not-allowed disabled:opacity-50';
	const secondary =
		'w-full rounded-md border border-border bg-surface px-4 py-2.5 text-sm font-medium text-heading hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50';
</script>

<!-- A phone reads down: the intro, the passkey, the picture. A desktop has the passkey beside both. -->
<div
	class={newHere
		? 'mt-6 grid gap-6 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_28rem] lg:grid-rows-[auto_1fr] lg:gap-x-10'
		: 'mt-6 sm:mt-12'}
>
	{#if newHere}<VisitorIntro />{/if}
	<section
		class="mx-auto w-full max-w-md self-start rounded-xl border border-border bg-surface p-6 shadow-sm lg:col-start-2 lg:row-span-2 lg:row-start-1"
		data-testid="passkey-onboarding"
	>
		<svelte:element this={newHere ? 'h2' : 'h1'} class="text-xl font-semibold text-heading"
			>{t(newHere ? 'onboarding.visitor.start' : 'onboarding.title')}</svelte:element
		>
		<p class="mt-2 text-sm leading-relaxed text-text">{t('onboarding.intro')}</p>

		{#if shared}
			<div
				class="mt-6 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-heading"
				role="alert"
				data-testid="passkey-shared-origin"
			>
				<p>{t('onboarding.sharedOrigin')}</p>
				<a
					class="mt-2 inline-block font-medium underline"
					href="https://belege.le-space.de/"
					data-testid="passkey-shared-origin-link">belege.le-space.de</a
				>
			</div>
		{:else}
			{#if hasStoredPasskey && choices.length}
				<fieldset class="mt-6 text-sm" data-testid="open-books">
					<legend class="text-xs font-semibold tracking-wide text-faint uppercase">
						{t('onboarding.whichBooks')}
					</legend>
					{#each [{ id: '', label: t('onboarding.ownBooks') }, ...choices.map( (c) => ({ id: c.id, label: t( 'onboarding.memberBooks', { books: c.label } ) }) )] as choice (choice.id)}
						<label class="mt-1 flex items-center gap-2 text-heading">
							<input
								type="radio"
								name="open-books"
								value={choice.id}
								checked={openBooks === choice.id}
								onchange={() => {
									openBooks = choice.id;
									chooseBooks(choice.id);
								}}
								data-testid="open-books-{choice.id ? 'member' : 'own'}"
							/>
							{choice.label}
						</label>
					{/each}
				</fieldset>
			{/if}
			{#if hasStoredPasskey}
				<button
					type="button"
					class="mt-6 {primary}"
					disabled={busy}
					onclick={unlockStoredPasskey}
					data-testid="passkey-unlock"
				>
					{t('onboarding.unlock')}
				</button>
			{/if}

			<div class="mt-6 space-y-2">
				<h2 class="text-xs font-semibold tracking-wide text-faint uppercase">
					{t('onboarding.newHeading')}
				</h2>
				<label class="block text-sm font-medium text-heading" for="passkey-label"
					>{t('onboarding.label')}</label
				>
				<input
					id="passkey-label"
					type="text"
					bind:value={label}
					placeholder={t('onboarding.labelPlaceholder')}
					class="w-full rounded-md border px-3 py-2 text-sm"
					data-testid="passkey-label"
				/>
				<p class="text-xs text-faint">{t('onboarding.labelHint')}</p>
				<button
					type="button"
					class={hasStoredPasskey ? secondary : primary}
					disabled={busy}
					onclick={() => createPasskey(label)}
					data-testid="passkey-create"
				>
					{t('onboarding.create')}
				</button>
			</div>

			<div class="mt-6 space-y-2 border-t border-border pt-4">
				<h2 class="text-xs font-semibold tracking-wide text-faint uppercase">
					{t('onboarding.restoreHeading')}
				</h2>
				<button
					type="button"
					class={secondary}
					disabled={busy}
					onclick={restorePasskey}
					data-testid="passkey-restore"
				>
					{t('onboarding.restore')}
				</button>
				<details class="text-sm" data-testid="words-recover">
					<summary class="cursor-pointer text-text underline hover:text-heading"
						>{t('onboarding.words.open')}</summary
					>
					<div class="mt-2 space-y-2">
						<p class="text-xs text-faint">{t('onboarding.words.hint')}</p>
						<label class="block text-sm font-medium text-heading" for="words-text"
							>{t('onboarding.words.label')}</label
						>
						<textarea
							id="words-text"
							rows="4"
							bind:value={wordsText}
							autocomplete="off"
							autocapitalize="off"
							spellcheck="false"
							class="w-full rounded-md border px-3 py-2 font-mono text-sm"
							data-testid="words-recover-text"
						></textarea>
						<label class="block text-sm font-medium text-heading" for="words-passkey-label"
							>{t('onboarding.words.passkeyLabel')}</label
						>
						<input
							id="words-passkey-label"
							type="text"
							bind:value={wordsLabel}
							placeholder={t('onboarding.labelPlaceholder')}
							class="w-full rounded-md border px-3 py-2 text-sm"
							data-testid="words-recover-label"
						/>
						<button
							type="button"
							class={secondary}
							disabled={busy || !wordsText.trim()}
							onclick={() => recoverWithWords(wordsText, wordsLabel)}
							data-testid="words-recover-go"
						>
							{t('onboarding.words.go')}
						</button>
					</div>
				</details>
				<details class="text-sm" data-testid="own-join-open">
					<summary class="cursor-pointer text-text underline hover:text-heading"
						>{t('onboarding.ownJoin.open')}</summary
					>
					<OwnJoin />
				</details>
			</div>
		{/if}

		{#if busy}
			<div
				class="mt-4 text-sm text-text"
				role="status"
				data-testid="passkey-busy"
				data-step={unlock?.step}
			>
				<p data-testid="passkey-step">{stepText}</p>
				{#if unlock?.step === 'move'}
					<div
						class="mt-2 h-1.5 overflow-hidden rounded-full bg-border"
						role="progressbar"
						aria-valuemin="0"
						aria-valuemax={unlock.total}
						aria-valuenow={unlock.done}
						aria-label={stepText}
					>
						<div
							class="h-full bg-cyan-800 dark:bg-cyan"
							style:width="{unlock.total ? (100 * unlock.done) / unlock.total : 0}%"
						></div>
					</div>
					<p class="mt-2 text-xs text-faint" data-testid="passkey-move-hint">
						{t('onboarding.progress.moveHint')}
					</p>
				{/if}
				{#if unlock}
					<p class="mt-1 text-xs text-faint" data-testid="passkey-elapsed">
						{t('onboarding.progress.elapsed', {
							seconds: Math.max(0, Math.round((clock - unlock.since) / 1000))
						})}
					</p>
				{/if}
				{#if stalled}
					<div
						class="mt-3 rounded-md border border-border bg-surface-2 p-3 text-sm text-text"
						data-testid="passkey-stalled"
						data-part={stalledOnStorage ? 'storage' : 'other'}
					>
						<p class="font-medium text-heading">{t('onboarding.stall.title')}</p>
						{#if otherWindow}
							<p class="mt-1 font-medium text-heading" data-testid="passkey-stalled-window">
								{t('onboarding.stall.otherWindow')}
							</p>
						{/if}
						<p class="mt-1">
							{t(stalledOnStorage ? 'onboarding.stall.storage' : 'onboarding.stall.other')}
						</p>
						<p class="mt-1 text-xs text-faint">{t('onboarding.stall.report')}</p>
					</div>
				{/if}
			</div>
		{/if}
		{#if app.status === 'error' && app.error}
			<p
				class="mt-4 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-heading"
				role="alert"
				data-testid="passkey-error"
			>
				{app.error}
			</p>
		{/if}
		{#if hasStoredPasskey}
			<button
				type="button"
				class="mt-4 min-h-11 text-xs text-faint underline hover:text-heading"
				onclick={() => (resetOpen = true)}
				data-testid="reset-from-lock">{t('storage.reset.fromLock')}</button
			>
		{/if}
	</section>
	{#if newHere}<VisitorPicture />{/if}
</div>

<ResetDialog bind:open={resetOpen} onclose={() => (resetOpen = false)} />
<PasskeyStepDialog />
<NewBooksDialog />
