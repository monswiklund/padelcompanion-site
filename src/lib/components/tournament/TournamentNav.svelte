<script module lang="ts">
	// Persists the active pill geometry across route transitions so the slider glides between pages.
	let lastPillRect: { left: number; width: number } | null = null;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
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

	const activeKey = $derived.by((): ModeKey | null => {
		if (isGeneratorRoute) {
			return isMexicanoFormat ? 'mexicano' : 'americano';
		}
		const target = modes.find((m) => m.path === pathname);
		return target ? target.key : null;
	});

	const pillElements = $state<Record<string, HTMLAnchorElement | null>>({});
	let sliderRect = $state<{ left: number; width: number } | null>(lastPillRect);
	let sliderAnimated = $state(false);
	let prefersReducedMotion = $state(false);
	let isMounted = $state(false);

	function measureActivePill(): { left: number; width: number } | null {
		if (!activeKey) return null;
		const el = pillElements[activeKey];
		if (!el) return null;
		return { left: el.offsetLeft, width: el.offsetWidth };
	}

	$effect(() => {
		const key = activeKey;
		if (!isMounted) return;
		const next = measureActivePill();
		sliderAnimated = !prefersReducedMotion;
		sliderRect = next;
		lastPillRect = next;
		if (key) {
			pillElements[key]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		}
	});

	onMount(() => {
		prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const next = measureActivePill();
		const hadPreviousRect = lastPillRect !== null;

		let raf1 = 0;
		let raf2 = 0;

		if (
			hadPreviousRect &&
			next &&
			!prefersReducedMotion &&
			(lastPillRect!.left !== next.left || lastPillRect!.width !== next.width)
		) {
			// Wait for the previous pill geometry to paint on frame 1 before sliding to the new route's pill.
			raf1 = window.requestAnimationFrame(() => {
				sliderAnimated = true;
				raf2 = window.requestAnimationFrame(() => {
					sliderRect = next;
					lastPillRect = next;
					isMounted = true;
				});
			});
		} else {
			sliderAnimated = false;
			sliderRect = next;
			lastPillRect = next;
			raf1 = window.requestAnimationFrame(() => {
				sliderAnimated = !prefersReducedMotion;
				isMounted = true;
			});
		}

		if (activeKey) {
			pillElements[activeKey]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		}

		const handleResize = () => {
			sliderAnimated = false;
			const updated = measureActivePill();
			sliderRect = updated;
			lastPillRect = updated;
		};
		window.addEventListener('resize', handleResize);

		return () => {
			window.cancelAnimationFrame(raf1);
			window.cancelAnimationFrame(raf2);
			window.removeEventListener('resize', handleResize);
		};
	});

	function isModeActive(key: ModeKey): boolean {
		return activeKey === key;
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
				{#if sliderRect}
					<span
						class="mode-slider"
						class:animated={sliderAnimated && !prefersReducedMotion}
						style:transform={`translateX(${sliderRect.left}px)`}
						style:width={`${sliderRect.width}px`}
						aria-hidden="true"
					></span>
				{/if}
				{#each modes as mode (mode.key)}
					{@const active = isModeActive(mode.key)}
					<a
						bind:this={pillElements[mode.key]}
						href={mode.href}
						aria-current={active ? 'page' : undefined}
						onclick={(e) => handleModeClick(e, mode.key)}
						class="mode-pill"
						class:active
						class:fallback-pill={active && !sliderRect}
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
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.2rem;
		border-radius: 0.65rem;
		border: 1px solid var(--border);
		background: var(--background);
	}

	.mode-slider {
		position: absolute;
		top: 0.2rem;
		bottom: 0.2rem;
		left: 0;
		z-index: 0;
		border-radius: 0.45rem;
		background: var(--card);
		border: 1px solid color-mix(in srgb, var(--primary) 42%, var(--border));
		box-shadow: 0 1px 2px color-mix(in srgb, var(--foreground) 6%, transparent);
		pointer-events: none;
		will-change: transform, width;
	}

	.mode-slider.animated {
		transition:
			transform 380ms cubic-bezier(0.16, 1, 0.3, 1),
			width 380ms cubic-bezier(0.16, 1, 0.3, 1);
	}

	.mode-pill {
		position: relative;
		z-index: 1;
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
		transition: color 150ms ease;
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
		color: var(--foreground);
		font-weight: 700;
	}

	.mode-pill.active.fallback-pill {
		background: var(--card);
		border-color: color-mix(in srgb, var(--primary) 42%, var(--border));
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
		.mode-pill,
		.mode-slider.animated {
			transition: none;
		}
	}
</style>
