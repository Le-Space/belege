<script>
	// KI – Beleg-Auslesen (issue #152): which model the bridge uses, whether
	// its key is there, what was read so far. Moved from the Integrationen page.
	import { resolve } from '$app/paths';
	import WayOut from '#lib/help/WayOut.svelte';
	import CopyButton from '#lib/CopyButton.svelte';
	import TechnicalNote from '#lib/TechnicalNote.svelte';
	import { extractionTotals } from '#lib/activity/events.js';
	import { integer } from '#lib/receipts/how.js';
	import { describeMoment } from '#lib/moment.js';
	import { app, hostedSettingsView } from '#lib/session.svelte.js';
	import { llmFromStatus, redactionFromStatus } from '#lib/llm-redaction.js';
	import { currentLocale, list, t } from '#lib/i18n/index.js';
	import { docUrl } from '#lib/help/integration-help.js';
	import { bridge, bridgeClient, bridgePaired, checkBridge } from './bridge-state.svelte.js';
	import { llmAttested } from './bridge-status.js';
	import { ollamaHelp, providerText } from './llm-provider.js';
	import { booksExpectedBridge, hostedBridgeAnswers } from '#lib/bridge-connection/state.svelte.js';
	import { loadAleph, loadHostedPeers } from './hosted-status.svelte.js';

	/** @type {Awaited<ReturnType<ReturnType<typeof bridgeClient>['llmStatus']>> | null} */
	let llmStatus = $state(null);
	/** @type {string | null} */
	let llmError = $state(null);
	let totals = $derived(extractionTotals(app.events));
	// A model on this computer whose setup:llm answer is missing (a config from before #423).
	let unconfirmedLocal = $derived.by(() => {
		const status = /** @type {any} */ (llmStatus);
		return (
			status?.redaction?.mode === 'auto' &&
			/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(String(status?.provider ?? ''))
		);
	});
	let lastMoment = $derived(totals.lastAt ? describeMoment(totals.lastAt) : null);
	/** A confidential model's pin and last proof (#416), as /llm/status says. */
	let tee = $derived(/** @type {any} */ (llmStatus)?.tee ?? null);
	let token = $derived(bridgePaired());
	// A hosted bridge answers (#754): only LibertAI's enclave, set up in the books, not in a terminal.
	let hosted = $derived(Boolean(hostedBridgeAnswers()));
	let hostedNoModel = $derived(
		hosted && Boolean(llmStatus) && !(/** @type {any} */ (llmStatus)?.configured)
	);
	/** The model kept for a hosted bridge (non-secret values only), shown even while its VM is down. */
	let keptModel = $state(/** @type {{ model: string, itemHash: string } | null} */ (null));
	$effect(() => {
		// Whose node the books' bridge is, and what is kept for a hosted one; read again when sync may have brought it.
		void app.sync.online;
		loadHostedPeers().catch(() => {});
		loadAleph().catch(() => {});
		hostedSettingsView()
			.then((view) => {
				const llm = view.find((e) => e.id === 'llm');
				const value = (/** @type {string} */ key) =>
					llm?.fields.find((f) => f.key === key)?.value ?? '';
				keptModel = llm ? { model: value('model'), itemHash: value('itemHash') } : null;
			})
			.catch(() => (keptModel = null));
	});
	// No bridge answers: which one the books expect, to say what to do.
	let silent = $derived(!bridgePaired() || bridge.state === 'offline');
	let expected = $derived(silent ? booksExpectedBridge() : null);
	// Green only when the bridge itself reports the enclave's attestation as checked.
	let attested = $derived(llmAttested(llmStatus));
	let attestedMoment = $derived(attested ? describeMoment(attested.verifiedAt) : null);

	// Whose model, and where ("DeepSeek – China"); Ollama missing, with the steps.
	let providerLine = $derived(providerText(llmStatus, currentLocale()));
	let ollamaMissing = $derived(hosted ? null : ollamaHelp(llmStatus));
	// DeepSeek from the old default: asked once; the bridge keeps the answer (POST /llm/choice).
	let askDefault = $derived(!hosted && /** @type {any} */ (llmStatus)?.defaultQuestion === true);
	let restartNeeded = $derived(/** @type {any} */ (llmStatus)?.restartNeeded === true);
	let choosing = $state(false);
	/** @type {string | null} */
	let choiceError = $state(null);
	/** @param {'local' | 'keep'} answer */
	async function choose(answer) {
		choosing = true;
		choiceError = null;
		try {
			await bridgeClient().llmChoice(answer);
			await loadLlmStatus();
		} catch (error) {
			choiceError = error instanceof Error ? error.message : String(error);
		} finally {
			choosing = false;
		}
	}

	/** The bridge was asked again after a failed status: once, until a status comes. */
	let rechecked = false;
	/** A status asked for and not answered yet. */
	let asking = $state(false);
	async function loadLlmStatus() {
		asking = true;
		try {
			llmStatus = await bridgeClient().llmStatus();
			llmError = null;
			rechecked = false;
			// The AI hints elsewhere follow what the bridge says here (ai-text.js).
			app.llmRedaction = redactionFromStatus(llmStatus);
			app.llmModel = llmFromStatus(llmStatus);
		} catch (error) {
			llmStatus = null;
			llmError = error instanceof Error ? error.message : String(error);
			// It answered a moment ago and does not now (a VM stopped since): ask it once more,
			// so the page says that no bridge answers instead of only this error.
			if (!rechecked) {
				rechecked = true;
				checkBridge();
			}
		} finally {
			asking = false;
		}
	}
	$effect(() => {
		if (bridgePaired() && bridge.state === 'online') loadLlmStatus();
	});
</script>

<section
	class="mt-6 rounded-lg border border-border bg-surface px-5 py-4 shadow-sm"
	aria-labelledby="ki-h"
	data-testid="ki-card"
>
	<h2 id="ki-h" class="text-lg font-semibold">{t('integrationen.ki.title')}</h2>
	<p class="mt-1 text-sm text-text" data-testid="ki-simple">{t('integrationen.ki.simple')}</p>
	<p class="mt-1 text-sm text-text" data-testid="ki-key-where">
		{t(hosted ? 'integrationen.ki.keyWhereHosted' : 'integrationen.ki.keyWhere')}
	</p>
	{#if keptModel && !(hosted && llmStatus?.configured)}
		<!-- Kept for the hosted bridge: visible while its VM is down; a setting, not a state. -->
		<p class="mt-3 text-sm text-text" data-testid="ki-kept-model">
			{t('integrationen.ki.keptModel', {
				model: keptModel.model || '—',
				item: `${keptModel.itemHash.slice(0, 12)}…`
			})}
		</p>
	{/if}
	{#if expected}
		<!-- Nothing answers: say so, which bridge the books expect, and where to bring it up. -->
		<div
			class="mt-3 rounded-md border border-border bg-surface-2 px-4 py-3 text-sm text-text"
			data-testid="ki-no-bridge"
			data-expected={expected}
		>
			<p class="font-medium text-heading">{t('integrationen.ki.silent')}</p>
			<p class="mt-1">
				{t(`integrationen.ki.silentWhich.${expected}`)}
				<a
					class="underline hover:text-heading"
					href={resolve('/integrationen/[id]', { id: 'bridge' })}
					data-testid="ki-no-bridge-link">{t('integrationen.ki.silentWhere')}</a
				>.
			</p>
		</div>
	{:else if !token}
		<p class="mt-3 text-sm text-faint">{t('integrationen.ki.noBridge')}</p>
	{:else if llmError}
		<p class="mt-3 text-sm text-danger" role="alert" data-testid="ki-error">
			{t('integrationen.ki.unreachable', { error: llmError })}
		</p>
		<WayOut message={llmError} />
		<!-- Asked once when the bridge came online: a refusal or a lost answer may not last (#984). -->
		<button
			type="button"
			class="mt-3 min-h-11 rounded-md border border-border px-4 text-sm font-medium text-heading hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
			disabled={asking}
			onclick={loadLlmStatus}
			data-testid="ki-retry">{t('integrationen.ki.retry')}</button
		>
	{:else if llmStatus}
		{#if hostedNoModel}
			<!-- No defaults of a bridge on a computer here: a hosted one takes only the enclave (#754). -->
			<div
				class="mt-3 rounded-md border border-border bg-surface-2 px-4 py-3 text-sm text-text"
				data-testid="ki-hosted-no-model"
			>
				<p class="font-medium text-heading">{t('integrationen.ki.hostedNoModel')}</p>
				<p class="mt-1">
					{t('integrationen.ki.hostedNoModelHow')}
					<a
						class="underline hover:text-heading"
						href={`${resolve('/integrationen/[id]', { id: 'bridge' })}#hosted-settings`}
						data-testid="ki-hosted-settings-link">{t('integrationen.hostedSettings.title')}</a
					>.
				</p>
				<p class="mt-1">{t('integrationen.ki.hostedNoModelRestart')}</p>
			</div>
		{/if}
		{#if askDefault}
			<!-- DeepSeek because it was the default: asked once, the answer kept in bridge.json. -->
			<div
				class="mt-3 rounded-md border border-border bg-surface-2 px-4 py-3 text-sm text-text"
				role="group"
				aria-labelledby="ki-default-h"
				data-testid="ki-default-question"
			>
				<p id="ki-default-h" class="font-medium text-heading">
					{t('integrationen.ki.defaultQuestion.title')}
				</p>
				<p class="mt-1">{t('integrationen.ki.defaultQuestion.text')}</p>
				<div class="mt-2 flex flex-wrap gap-2">
					<button
						type="button"
						class="min-h-11 rounded-md bg-coral-700 px-4 text-sm font-medium text-white hover:bg-coral-800 disabled:cursor-not-allowed disabled:opacity-50"
						disabled={choosing}
						onclick={() => choose('local')}
						data-testid="ki-default-local">{t('integrationen.ki.defaultQuestion.local')}</button
					>
					<button
						type="button"
						class="min-h-11 rounded-md border border-border px-4 text-sm font-medium text-heading hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
						disabled={choosing}
						onclick={() => choose('keep')}
						data-testid="ki-default-keep">{t('integrationen.ki.defaultQuestion.keep')}</button
					>
				</div>
				{#if choiceError}
					<p class="mt-2 text-danger" role="alert" data-testid="ki-default-error">
						{t('integrationen.ki.defaultQuestion.failed', { error: choiceError })}
					</p>
				{/if}
			</div>
		{/if}
		{#if restartNeeded}
			<p class="mt-3 text-sm text-text" role="status" data-testid="ki-restart-needed">
				{t('integrationen.ki.restartNeeded')}
			</p>
		{/if}
		{#if ollamaMissing}
			<!-- Ollama is the model and does not answer, or lacks the model: what to do. No model elsewhere instead. -->
			<div
				class="mt-3 rounded-md border border-border bg-surface-2 px-4 py-3 text-sm text-text"
				role="alert"
				data-testid="ki-ollama-missing"
				data-state={llmStatus?.ollama?.state}
			>
				<p class="font-medium text-heading">{ollamaMissing.message}</p>
				<ol class="mt-1 list-decimal space-y-1 pl-5">
					{#each ollamaMissing.steps as step (step)}
						<li>{step}</li>
					{/each}
				</ol>
			</div>
		{/if}
		{#if attested}
			<p class="mt-3 text-sm" data-testid="ki-attested">
				<span
					class="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
					>{t('integrationen.overview.state.attested')}</span
				>
				<span class="ml-1 text-text"
					>{t('integrationen.ki.attestedDetail', {
						model: attested.model || '—',
						time: attestedMoment?.local ?? attested.verifiedAt
					})}</span
				>
			</p>
		{/if}
		<dl
			class="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm"
			data-testid="ki-status"
		>
			{#if !hostedNoModel}
				{#if providerLine}
					<!-- Whose model, and where: "DeepSeek – China", "Ollama – on this computer". -->
					<dt class="text-faint">{t('integrationen.ki.providerWho')}</dt>
					<dd class="text-heading" data-testid="ki-provider-who">{providerLine}</dd>
				{/if}
				<dt class="text-faint">{t('integrationen.ki.provider')}</dt>
				<dd class="font-mono text-xs break-all text-heading" data-testid="ki-provider">
					{llmStatus.provider ?? '—'}
					{#if !llmStatus.configured}
						<span class="font-sans text-danger">· {t('integrationen.ki.notSetUp')}</span>
					{/if}
				</dd>
				{#if tee}
					<!-- A model in an attested enclave (#416): which one is pinned, and the last proof. -->
					<dt class="text-faint">{t('integrationen.ki.tee')}</dt>
					<dd
						class="text-heading"
						data-testid="ki-tee"
						data-state={tee.error ? 'failed' : tee.verifiedAt ? 'verified' : 'pinned'}
					>
						{tee.error
							? t('integrationen.ki.teeFailed', { error: tee.error })
							: tee.verifiedAt
								? t('integrationen.ki.teeVerified', {
										time: new Date(tee.verifiedAt).toLocaleString()
									})
								: t('integrationen.ki.teePinned')}
						<span
							class="mt-0.5 block font-mono text-xs break-all text-faint"
							data-testid="ki-tee-pin"
							>{t('integrationen.ki.teePin', {
								item: tee.itemHash,
								measurement: `${String(tee.measurement).slice(0, 16)}…`,
								commit: tee.sourceCommit ?? '—'
							})}</span
						>
					</dd>
				{/if}
				<dt class="text-faint">{t('integrationen.ki.models')}</dt>
				<dd class="text-heading" data-testid="ki-models">
					{llmStatus.models.fallback
						? t('integrationen.ki.modelsValue', {
								primary: llmStatus.models.primary ?? '—',
								fallback: llmStatus.models.fallback
							})
						: (llmStatus.models.primary ?? '—')}
				</dd>
				<dt class="text-faint">{t('integrationen.ki.key')}</dt>
				<dd
					class={llmStatus.keyConfigured || llmStatus.keyRequired === false
						? 'font-medium text-success'
						: 'font-medium text-danger'}
					data-testid="ki-key"
					data-configured={llmStatus.keyConfigured ? 'true' : 'false'}
				>
					{llmStatus.keyConfigured
						? t('integrationen.ki.keyOk')
						: llmStatus.keyRequired === false
							? t('integrationen.ki.keyNotNeeded')
							: t(hosted ? 'integrationen.ki.keyMissingHosted' : 'integrationen.ki.keyMissing')}
				</dd>
				{#if llmStatus.redaction}
					<dt class="text-faint">{t('integrationen.ki.redaction')}</dt>
					<dd
						class="text-heading"
						data-testid="ki-redaction"
						data-active={llmStatus.redaction.active ? 'true' : 'false'}
					>
						{llmStatus.redaction.active
							? t('integrationen.ki.redactionOn')
							: /** @type {any} */ (llmStatus.redaction).enclave
								? t('integrationen.ki.redactionOffEnclave')
								: t('integrationen.ki.redactionOff')}
						{#if unconfirmedLocal}
							<!-- A model on this computer that setup:llm was not told about: blacked out until it is (#438). -->
							<span class="mt-1 block text-xs text-text" data-testid="ki-redaction-confirm">
								{t('integrationen.ki.redactionConfirm')}
								<CopyButton
									text="pnpm setup:llm"
									label={t('help.copyCommand')}
									testid="ki-redaction-command"
									valueClass="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs whitespace-nowrap text-heading"
									>pnpm setup:llm</CopyButton
								>
							</span>
						{/if}
					</dd>
				{/if}
				<dt class="text-faint">{t('integrationen.ki.terms')}</dt>
				<dd class="text-heading tabular-nums" data-testid="ki-terms">{llmStatus.redactTerms}</dd>
				<dt class="text-faint">{t('integrationen.ki.authServ')}</dt>
				<dd class="text-heading" data-testid="ki-authserv">
					{#if llmStatus.mail?.authServId}
						<span class="font-mono text-xs">{llmStatus.mail.authServId}</span>
					{:else}
						<span class="text-text"
							>{t(
								hosted ? 'integrationen.ki.authServNoneHosted' : 'integrationen.ki.authServNone'
							)}</span
						>
						<span class="block text-xs text-faint">{t('integrationen.ki.authServNoneHint')}</span>
					{/if}
				</dd>
			{/if}
			<dt class="text-faint">{t('integrationen.ki.last')}</dt>
			<dd class="text-heading" data-testid="ki-last">
				{#if lastMoment}
					<time datetime={lastMoment.datetime} title={lastMoment.utc}>{lastMoment.local}</time>
					{#if totals.lastModel}· <span class="font-mono text-xs">{totals.lastModel}</span>{/if}
				{:else}
					{t('integrationen.ki.lastNone')}
				{/if}
			</dd>
			<dt class="text-faint">{t('integrationen.ki.totals')}</dt>
			<dd class="text-heading tabular-nums">
				<span data-testid="ki-totals"
					>{t('integrationen.ki.totalsValue', {
						calls: integer(totals.calls),
						tokens: integer(totals.tokens)
					})}{totals.failed
						? t('integrationen.ki.totalsFailed', { count: totals.failed })
						: ''}{totals.fallbacks
						? t('integrationen.ki.totalsFallback', { count: totals.fallbacks })
						: ''}</span
				>
				{#if totals.failed}
					<span class="mt-1 block text-xs text-text" data-testid="ki-failed">
						{t('integrationen.ki.failedRecent', { count: integer(totals.failedRecent) })}
					</span>
					<ul class="mt-0.5 text-xs text-faint" data-testid="ki-failed-reasons">
						{#each totals.failedReasons as r (r.reason)}
							<li>{integer(r.count)} × <span class="break-all">{r.reason}</span></li>
						{/each}
					</ul>
				{/if}
			</dd>
		</dl>
		<a
			href={`${resolve('/verlauf')}?group=auslesen`}
			class="mt-3 inline-block text-sm text-text underline hover:text-heading"
			data-testid="ki-verlauf">{t('integrationen.ki.verlauf')}</a
		>
	{/if}
	<!-- A model on this computer (docs/ollama.md): open while none is set up or one is local. Not for a hosted bridge. -->
	{#if !hosted}
		<details
			class="mt-3 rounded-lg border border-border bg-surface px-4 py-2 text-sm"
			open={!llmStatus?.configured || /:11434$/.test(String(llmStatus?.provider ?? ''))}
			data-testid="ki-ollama"
		>
			<!-- Not flex: that hides the disclosure triangle, and a closed guide read as a statement. -->
			<summary class="min-h-11 cursor-pointer py-2.5 font-medium text-heading">
				{t('integrationen.ki.ollama.title')}
			</summary>
			<p class="text-text">{t('integrationen.ki.ollama.intro')}</p>
			<ol class="mt-2 list-decimal space-y-1 pl-5 text-text">
				{#each list('integrationen.ki.ollama.steps') as step (step)}
					<li>{step}</li>
				{/each}
			</ol>
			<a
				class="mt-2 mb-2 inline-block text-text underline hover:text-heading"
				href={docUrl('docs/ollama{de}.md', currentLocale())}
				rel="noreferrer"
				data-testid="ki-ollama-doc">{t('integrationen.ki.ollama.doc')}</a
			>
		</details>
	{/if}
	<TechnicalNote
		class="mt-3"
		lines={list(hosted ? 'integrationen.ki.technicalHosted' : 'integrationen.ki.technical')}
	/>
</section>
