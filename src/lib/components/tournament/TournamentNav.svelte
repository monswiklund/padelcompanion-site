<script lang="ts">
	import { page } from '$app/state';

	const modes = [
		{ code: 'AM/MX', name: 'Americano / Mexicano', path: '/tournament/generator/' },
		{ code: 'DV', name: 'Division', path: '/tournament/division/' },
		{ code: 'BR', name: 'Bracket', path: '/tournament/bracket/' },
		{ code: 'WC', name: 'Winners Court', path: '/tournament/winners-court/' },
		{ code: 'HX', name: 'History', path: '/tournament/history/' }
	];

	const pathname = $derived(
		page.url.pathname.endsWith('/') ? page.url.pathname : `${page.url.pathname}/`
	);
</script>

<nav aria-label="Tournament sections" class="border-b border-border bg-card">
	<div class="page-shell mode-list">
		{#each modes as mode (mode.path)}
			<a
				href={mode.path}
				aria-current={pathname === mode.path ? 'page' : undefined}
				class="mode-link">{mode.name}</a
			>
		{/each}
	</div>
</nav>

<style>
	.mode-list {
		display: flex;
		flex-wrap: wrap;
		align-items: stretch;
		gap: 0.25rem clamp(0.7rem, 2vw, 1.5rem);
	}
	.mode-link {
		flex: none;
		display: flex;
		align-items: center;
		min-height: 44px;
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--muted-foreground);
		border-bottom: 3px solid transparent;
	}
	.mode-link[aria-current='page'] {
		color: var(--accent-ink);
		border-color: currentColor;
	}
</style>
