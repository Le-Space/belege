<script>
	// A member who just joined can read before they can write: their write right
	// comes by sync, collection by collection (store/write-access.js). Says so
	// until all of it is here, and what to do when it takes long.
	import { app, writePending } from '#lib/session.svelte.js';
	import { t } from '#lib/i18n/index.js';
</script>

{#if writePending()}
	<p
		class="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
		role="status"
		data-testid="write-access"
		data-state={app.writeAccess}
	>
		{t(app.writeAccess === 'late' ? 'members.writeAccess.late' : 'members.writeAccess.arriving')}
	</p>
{/if}
