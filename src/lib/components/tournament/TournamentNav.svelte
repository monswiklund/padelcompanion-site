<script lang="ts">
	import { page } from '$app/state';
	import { tournament } from '$lib/stores/tournament.svelte';
	import { showToast } from '$lib/shared/utils';
	import ShuffleIcon from '@lucide/svelte/icons/shuffle';
	import TrendingUpIcon from '@lucide/svelte/icons/trending-up';
	import ArrowUpDownIcon from '@lucide/svelte/icons/arrow-up-down';
	import LayersIcon from '@lucide/svelte/icons/layers';
	import GitForkIcon from '@lucide/svelte/icons/git-fork';

	type ModeKey = 'americano' | 'mexicano' | 'winners-court' | 'division' | 'bracket';

	const modes: ReadonlyArray<{ key: ModeKey; name: string; path: string; href: string }> = [
		{
			key: 'americano',
			name: 'Americano',
			path: '/tournament/generator/',
			href: '/tournament/generator/?format=americano'
		},
		{
			key: 'mexicano',
			name: 'Mexicano',
			path: '/tournament/generator/',
			href: '/tournament/generator/?format=mexicano'
		},
		{
			key: 'winners-court',
			name: 'Winners Court',
			path: '/tournament/winners-court/',
			href: '/tournament/winners-court/'
		},
		{
			key: 'division',
			name: 'Division',
			path: '/tournament/division/',
			href: '/tournament/division/'
		},
		{
			key: 'bracket',
			name: 'Bracket',
			path: '/tournament/bracket/',
			href: '/tournament/bracket/'
		}
	];

	const pathname = $derived(
		page.url.pathname.endsWith('/') ? page.url.pathname : `${page.url.pathname}/`
	);

	const ts = $derived(tournament.state);
	const isGeneratorRoute = $derived(pathname === '/tournament/generator/');
	const isMexicanoFormat = $derived(ts.format === 'mexicano' || ts.format === 'teamMexicano');

	function isModeActive(key: ModeKey): boolean {
		if (isGeneratorRoute) {
			return key === 'mexicano' ? isMexicanoFormat : key === 'americano' ? !isMexicanoFormat : false;
		}
		const target = modes.find((m) => m.key === key);
		return target ? pathname === target.path : false;
	}

	function isAutoTitle(name: string): boolean {
		return [
			'americano setup',
			'mexicano setup',
			'team americano setup',
			'team mexicano setup',
			'team setup'
		].includes((name || '').trim().toLowerCase());
	}

	function titleForFormat(format: string): string {
		switch (format) {
			case 'mexicano':
				return 'Mexicano Setup';
			case 'team':
				return 'Team Americano Setup';
			case 'teamMexicano':
				return 'Team Mexicano Setup';
			default:
				return 'Americano Setup';
		}
	}

	function handleModeClick(event: MouseEvent, key: ModeKey) {
		if (!isGeneratorRoute || (key !== 'americano' && key !== 'mexicano')) return;

		event.preventDefault();
		const targetIsMex = key === 'mexicano';
		if (targetIsMex === isMexicanoFormat) return;

		if (ts.isLocked) {
			showToast(
				'Finish or reset the active tournament to switch between Americano and Mexicano.',
				'info'
			);
			return;
		}

		const isTeam = ts.format === 'team' || ts.format === 'teamMexicano';
		const nextFormat = targetIsMex
			? isTeam
				? 'teamMexicano'
				: 'mexicano'
			: isTeam
				? 'team'
				: 'americano';

		tournament.updateField('format', nextFormat);
		if (!ts.tournamentName || isAutoTitle(ts.tournamentName)) {
			tournament.updateField('tournamentName', titleForFormat(nextFormat));
		}
	}
</script>

<nav aria-label="Tournament sections" class="mode-subbar">
	<div class="page-shell subbar-inner">
		<span class="subbar-label">Game mode</span>

		<div class="mode-scroll">
			<div class="mode-track">
				{#each modes as mode (mode.key)}
					{@const active = isModeActive(mode.key)}
					<a
						href={mode.href}
						aria-current={active ? 'page' : undefined}
						onclick={(e) => handleModeClick(e, mode.key)}
						class="mode-pill"
						class:active
					>
						{#if mode.key === 'americano'}
							<ShuffleIcon size={14} aria-hidden="true" />
						{:else if mode.key === 'mexicano'}
							<TrendingUpIcon size={14} aria-hidden="true" />
						{:else if mode.key === 'winners-court'}
							<ArrowUpDownIcon size={14} aria-hidden="true" />
						{:else if mode.key === 'division'}
							<LayersIcon size={14} aria-hidden="true" />
						{:else}
							<GitForkIcon size={14} aria-hidden="true" />
						{/if}
						<span>{mode.name}</span>
						{#if active && ts.isLocked}
							<span class="live-indicator" title="Tournament in progress" aria-label="Live"></span>
						{/if}
					</a>
				{/each}
			</div>
		</div>

		{#if ts.isLocked && pathname !== '/tournament/history/'}
			<span class="live-session-tag">
				<span class="live-indicator" aria-hidden="true"></span>
				<span>Live matchday</span>
			</span>
		{/if}
	</div>
</nav>

<style>
	.mode-subbar {
		border-bottom: 1px solid var(--border);
		background: color-mix(in srgb, var(--muted) 72%, var(--background));
	}

	.subbar-inner {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		padding-block: 0.45rem;
		min-width: 0;
	}

	.subbar-label {
		display: none;
		font-size: 0.74rem;
		font-weight: 700;
		color: var(--muted-foreground);
		white-space: nowrap;
		flex-shrink: 0;
	}

	@media (min-width: 960px) {
		.subbar-label {
			display: inline;
		}
	}

	.mode-scroll {
		flex: 1;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;
		scroll-snap-type: inline proximity;
	}

	.mode-scroll::-webkit-scrollbar {
		display: none;
	}

	.mode-track {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.2rem;
		border-radius: 0.65rem;
		border: 1px solid var(--border);
		background: var(--background);
	}

	.mode-pill {
		flex: none;
		scroll-snap-align: start;
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-height: 2.75rem;
		padding: 0.4rem 0.62rem;
		border-radius: 0.45rem;
		border: 1px solid transparent;
		font-size: 0.78rem;
		font-weight: 600;
		color: var(--muted-foreground);
		white-space: nowrap;
		transition:
			background-color 150ms ease,
			color 150ms ease,
			border-color 150ms ease;
	}

	@media (min-width: 640px) {
		.mode-pill {
			gap: 0.4rem;
			padding: 0.4rem 0.78rem;
			font-size: 0.82rem;
		}
	}

	.mode-pill:hover {
		color: var(--foreground);
	}

	.mode-pill.active {
		background: var(--card);
		border-color: color-mix(in srgb, var(--primary) 42%, var(--border));
		color: var(--foreground);
		font-weight: 700;
		box-shadow: 0 1px 2px color-mix(in srgb, var(--foreground) 6%, transparent);
	}

	.mode-pill.active :global(svg) {
		color: var(--accent-ink);
	}

	.live-indicator {
		width: 0.45rem;
		height: 0.45rem;
		border-radius: 50%;
		background: var(--success);
		flex-shrink: 0;
	}

	.live-session-tag {
		display: none;
		align-items: center;
		gap: 0.4rem;
		padding: 0.25rem 0.65rem;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: var(--card);
		font-size: 0.74rem;
		font-weight: 650;
		color: var(--foreground);
		white-space: nowrap;
		flex-shrink: 0;
	}

	@media (min-width: 960px) {
		.live-session-tag {
			display: inline-flex;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.mode-pill {
			transition: none;
		}
	}
</style>
