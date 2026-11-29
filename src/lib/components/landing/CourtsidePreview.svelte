<script lang="ts">
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { renderSVG } from 'uqr';
	import QrCodeIcon from '@lucide/svelte/icons/qr-code';
	import WatchIcon from '@lucide/svelte/icons/watch';
	import LayoutGridIcon from '@lucide/svelte/icons/layout-grid';
	import CheckIcon from '@lucide/svelte/icons/check';
	import RotateCcwIcon from '@lucide/svelte/icons/rotate-ccw';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import PauseIcon from '@lucide/svelte/icons/pause';
	import PlayIcon from '@lucide/svelte/icons/play';

	type TabId = 'courts' | 'qr' | 'watch';
	type SampleResult = { score1: number; score2: number; label: string };

	let activeTab = $state<TabId>('courts');
	let pickedResult = $state<SampleResult | null>(null);
	let autoCue = $state<string | null>(null);
	let elapsedSeconds = $state(8 * 60 + 42);
	let isPlaying = $state(true);
	let userControlled = $state(false);
	let prefersReducedMotion = $state(false);

	// Watch teaser interactive match state
	const pointScale = ['0', '15', '30', '40'] as const;
	let youIdx = $state(2); // 30
	let oppIdx = $state(1); // 15
	let youGames = $state(4);
	let oppGames = $state(3);

	const samplePresets: SampleResult[] = [
		{ score1: 14, score2: 10, label: '14 – 10' },
		{ score1: 12, score2: 12, label: '12 – 12' },
		{ score1: 9, score2: 15, label: '9 – 15' }
	];

	const qrDataUri =
		'data:image/svg+xml;charset=utf-8,' +
		encodeURIComponent(
			renderSVG('https://padelcompanion.se/tournament/generator/', {
				border: 2,
				ecc: 'M'
			})
		);

	const formattedClock = $derived.by(() => {
		const mins = Math.floor(elapsedSeconds / 60)
			.toString()
			.padStart(2, '0');
		const secs = (elapsedSeconds % 60).toString().padStart(2, '0');
		return `${mins}:${secs}`;
	});

	const standings = $derived.by(() => {
		const camillaBonus = pickedResult ? pickedResult.score1 : 0;
		const jonasBonus = pickedResult ? pickedResult.score2 : 0;
		const rows = [
			{ id: 'alex', name: 'Alex M.', base: 44, delta: 0, baseRank: 1, matches: 3 },
			{ id: 'noor', name: 'Noor S.', base: 38, delta: 0, baseRank: 2, matches: 3 },
			{
				id: 'camilla',
				name: 'Camilla K.',
				base: 34,
				delta: camillaBonus,
				baseRank: 3,
				matches: pickedResult ? 3 : 2
			},
			{
				id: 'jonas',
				name: 'Jonas L.',
				base: 33,
				delta: jonasBonus,
				baseRank: 4,
				matches: pickedResult ? 3 : 2
			}
		];
		return rows
			.map((r) => ({ ...r, total: r.base + r.delta }))
			.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
			.map((r, index) => ({
				...r,
				rankDelta: pickedResult ? r.baseRank - (index + 1) : 0
			}));
	});

	onMount(() => {
		prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (prefersReducedMotion) {
			isPlaying = false;
			return;
		}

		const clockInterval = window.setInterval(() => {
			if (isPlaying) {
				elapsedSeconds += 1;
			}
		}, 1000);

		let stepTimer: number | undefined;
		const runCycle = () => {
			if (!isPlaying || userControlled || activeTab !== 'courts') return;
			pickedResult = null;
			autoCue = null;

			stepTimer = window.setTimeout(() => {
				if (!isPlaying || userControlled || activeTab !== 'courts') return;
				pickedResult = samplePresets[0];
				autoCue = 'Reported by Camilla · 14 – 10';

				stepTimer = window.setTimeout(() => {
					if (!isPlaying || userControlled || activeTab !== 'courts') return;
					runCycle();
				}, 5500);
			}, 2400);
		};

		runCycle();

		return () => {
			window.clearInterval(clockInterval);
			if (stepTimer) window.clearTimeout(stepTimer);
		};
	});

	function selectPreset(preset: SampleResult) {
		userControlled = true;
		isPlaying = false;
		autoCue = null;
		pickedResult = preset;
	}

	function resetScore() {
		userControlled = true;
		isPlaying = false;
		autoCue = null;
		pickedResult = null;
	}

	function switchTab(tab: TabId) {
		activeTab = tab;
		if (tab !== 'courts') {
			userControlled = true;
		}
	}

	function togglePlayback() {
		if (isPlaying) {
			isPlaying = false;
			userControlled = true;
		} else {
			userControlled = false;
			isPlaying = true;
			if (activeTab === 'courts' && !pickedResult) {
				pickedResult = samplePresets[0];
				autoCue = 'Reported by Camilla · 14 – 10';
			}
		}
	}

	function pointWatch(side: 'you' | 'opp') {
		if (side === 'you') {
			if (youIdx < 3) {
				youIdx += 1;
			} else {
				youGames += 1;
				youIdx = 0;
				oppIdx = 0;
			}
		} else if (oppIdx < 3) {
			oppIdx += 1;
		} else {
			oppGames += 1;
			youIdx = 0;
			oppIdx = 0;
		}
	}

	function resetWatch() {
		youIdx = 2;
		oppIdx = 1;
		youGames = 4;
		oppGames = 3;
	}
</script>

<section class="preview-console" aria-label="Interactive tournament and app preview">
	<header class="console-head">
		<div class="console-title-row">
			<div class="console-live-id">
				<span class="live-dot" class:pulsing={isPlaying} aria-hidden="true"></span>
				<span class="console-name">Friday Americano · Round 3</span>
				<span class="console-clock">{formattedClock}</span>
			</div>
			<div class="console-controls">
				<button
					type="button"
					class="play-toggle"
					onclick={togglePlayback}
					aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
				>
					{#if isPlaying}
						<PauseIcon size={12} aria-hidden="true" />
						<span>Pause</span>
					{:else}
						<PlayIcon size={12} aria-hidden="true" />
						<span>Play</span>
					{/if}
				</button>
				<span class="console-tag">Interactive preview</span>
			</div>
		</div>

		<div class="console-tabs" role="tablist" aria-label="Preview modes">
			<button
				type="button"
				role="tab"
				aria-selected={activeTab === 'courts'}
				class:active={activeTab === 'courts'}
				onclick={() => switchTab('courts')}
			>
				<LayoutGridIcon size={15} aria-hidden="true" />
				<span>Court view</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={activeTab === 'qr'}
				class:active={activeTab === 'qr'}
				onclick={() => switchTab('qr')}
			>
				<QrCodeIcon size={15} aria-hidden="true" />
				<span>Live QR</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={activeTab === 'watch'}
				class:active={activeTab === 'watch'}
				onclick={() => switchTab('watch')}
			>
				<WatchIcon size={15} aria-hidden="true" />
				<span>Watch app</span>
			</button>
		</div>
	</header>

	<div class="console-body">
		{#if activeTab === 'courts'}
			<div class="courts-grid">
				<!-- Court 1: Completed match -->
				<div class="court-panel">
					<div class="court-meta">
						<span class="court-label">Court 1</span>
						<span class="court-status done">
							<CheckIcon size={12} aria-hidden="true" />
							Final
						</span>
					</div>
					<div class="mini-court">
						<svg
							aria-hidden="true"
							focusable="false"
							viewBox="0 0 400 200"
							preserveAspectRatio="none"
						>
							<rect width="400" height="200" rx="6" fill="#173e84" />
							<rect
								x="8"
								y="8"
								width="384"
								height="184"
								fill="#20539a"
								stroke="#c0dbf1"
								stroke-width="2"
							/>
							<path
								d="M66 8v184m268-184v184M66 100h268"
								fill="none"
								stroke="#d0e5f7"
								stroke-width="1.5"
							/>
							<path d="M200 5v190" stroke="#112b50" stroke-width="5" />
							<path d="M200 5v190" stroke="#f8f9ff" stroke-width="1.6" stroke-dasharray="3 2" />
						</svg>
						<div class="half">
							<span class="chip">Alex &amp; Mika</span>
							<strong class="score-pill">15</strong>
						</div>
						<div class="half">
							<span class="chip">Sam &amp; Noor</span>
							<strong class="score-pill">9</strong>
						</div>
					</div>
				</div>

				<!-- Court 2: Interactive / auto-updating match -->
				<div class="court-panel">
					<div class="court-meta">
						<span class="court-label">Court 2</span>
						{#if pickedResult}
							<span class="court-status done scored-badge">
								<CheckIcon size={12} aria-hidden="true" />
								Scored
							</span>
						{:else}
							<span class="court-status awaiting">Awaiting result</span>
						{/if}
					</div>
					<div class="mini-court">
						<svg
							aria-hidden="true"
							focusable="false"
							viewBox="0 0 400 200"
							preserveAspectRatio="none"
						>
							<rect width="400" height="200" rx="6" fill="#173e84" />
							<rect
								x="8"
								y="8"
								width="384"
								height="184"
								fill="#20539a"
								stroke="#c0dbf1"
								stroke-width="2"
							/>
							<path
								d="M66 8v184m268-184v184M66 100h268"
								fill="none"
								stroke="#d0e5f7"
								stroke-width="1.5"
							/>
							<path d="M200 5v190" stroke="#112b50" stroke-width="5" />
							<path d="M200 5v190" stroke="#f8f9ff" stroke-width="1.6" stroke-dasharray="3 2" />
						</svg>
						<div class="half">
							<span class="chip">Camilla &amp; Erica</span>
							{#key pickedResult?.score1 ?? 'empty1'}
								<strong class="score-pill" class:score-pop={Boolean(pickedResult)}>
									{pickedResult ? pickedResult.score1 : '–'}
								</strong>
							{/key}
						</div>
						<div class="half">
							<span class="chip">Jonas &amp; Lotta</span>
							{#key pickedResult?.score2 ?? 'empty2'}
								<strong class="score-pill" class:score-pop={Boolean(pickedResult)}>
									{pickedResult ? pickedResult.score2 : '–'}
								</strong>
							{/key}
						</div>
					</div>
				</div>
			</div>

			<div class="score-picker" role="group" aria-label="Try entering a score for Court 2">
				<span class="picker-hint">
					{#if autoCue}
						{autoCue}
					{:else if pickedResult}
						Court 2 updated:
					{:else}
						Tap a score for Court 2:
					{/if}
				</span>
				<div class="picker-actions">
					{#each samplePresets as preset}
						<button
							type="button"
							class="preset-btn"
							class:selected={pickedResult?.label === preset.label}
							onclick={() => selectPreset(preset)}
						>
							{preset.label}
						</button>
					{/each}
					{#if pickedResult}
						<button
							type="button"
							class="reset-btn"
							onclick={resetScore}
							aria-label="Reset sample score"
						>
							<RotateCcwIcon size={14} aria-hidden="true" />
							<span>Reset</span>
						</button>
					{/if}
				</div>
			</div>

			<div class="mini-standings" aria-label="Sample live standings">
				<div class="standings-header">
					<span>Live standings</span>
					<span>Pts</span>
				</div>
				{#each standings as row, i (row.id)}
					<div
						class="standing-row"
						class:updated={pickedResult && (row.id === 'camilla' || row.id === 'jonas')}
						animate:flip={{ duration: prefersReducedMotion ? 0 : 320, easing: cubicOut }}
					>
						<span class="standing-rank">{i + 1}</span>
						<span class="standing-name">
							{row.name}
							{#if row.rankDelta > 0}
								<span class="rank-up" aria-label="Up {row.rankDelta}">
									<ArrowUpIcon size={10} aria-hidden="true" />{row.rankDelta}
								</span>
							{/if}
						</span>
						<span class="standing-matches">{row.matches} played</span>
						<strong class="standing-pts">{row.total}</strong>
					</div>
				{/each}
			</div>
		{:else if activeTab === 'qr'}
			<div class="qr-panel">
				<div class="qr-tile">
					<img
						src={qrDataUri}
						alt="Illustrative QR code linking to the tournament generator"
						width="136"
						height="136"
					/>
					<span class="qr-code-badge">CODE: FRIDAY</span>
				</div>
				<div class="qr-details">
					<h3>Players check courts from their own phone</h3>
					<p>
						Share one link or place the QR by the club desk. Everyone sees their next court, live
						standings, and can submit their match score with zero sign-up.
					</p>
					<div class="sample-report" aria-label="Sample player score report">
						<span class="report-badge">
							<CheckIcon size={12} aria-hidden="true" />
							Sample report
						</span>
						<span class="report-text">Camilla submitted Court 2: <strong>14 – 10</strong></span>
					</div>
				</div>
			</div>
		{:else}
			<div class="watch-teaser">
				<div class="teaser-watch" aria-label="Interactive Apple Watch score teaser">
					<div class="teaser-top">
						<span>Set 2</span>
						<strong>{youGames}–{oppGames}</strong>
					</div>
					<div class="teaser-scores">
						<button
							type="button"
							class="teaser-tap you"
							onclick={() => pointWatch('you')}
							aria-label="Add point for You"
						>
							<small>YOU</small>
							{#key youIdx}
								<strong class="watch-num-pop">{pointScale[youIdx]}</strong>
							{/key}
						</button>
						<button
							type="button"
							class="teaser-tap opp"
							onclick={() => pointWatch('opp')}
							aria-label="Add point for Opponent"
						>
							<small>OPP</small>
							{#key oppIdx}
								<strong class="watch-num-pop">{pointScale[oppIdx]}</strong>
							{/key}
						</button>
					</div>
					<button type="button" class="teaser-reset" onclick={resetWatch}
						>Tap score to increment · Reset</button
					>
				</div>

				<div class="teaser-copy">
					<h3>Scoring on your wrist, stats on your phone</h3>
					<p>
						The free web generator runs tournament nights. Outside tournaments, track every regular
						four-ball match directly on Apple Watch and sync your match history to iPhone.
					</p>
					<a href="#app" class="teaser-link">
						<span>See the iPhone &amp; Watch app</span>
						<ArrowRightIcon size={15} aria-hidden="true" />
					</a>
				</div>
			</div>
		{/if}
	</div>
</section>

<style>
	.preview-console {
		border: 1px solid var(--border);
		border-radius: 1rem;
		background: var(--card);
		overflow: hidden;
		box-shadow: 0 12px 32px color-mix(in srgb, var(--foreground) 7%, transparent);
	}

	.console-head {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 0.9rem 1.1rem;
		border-bottom: 1px solid var(--border);
		background: var(--muted);
	}

	.console-title-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.65rem;
		flex-wrap: wrap;
	}

	.console-live-id {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		flex-wrap: wrap;
		min-width: 0;
	}

	.live-dot {
		width: 0.48rem;
		height: 0.48rem;
		border-radius: 50%;
		background: var(--ball);
		flex-shrink: 0;
	}

	@media (prefers-reduced-motion: no-preference) {
		.live-dot.pulsing {
			animation: live-pulse 2.2s ease-in-out infinite;
		}
	}

	@keyframes live-pulse {
		0%,
		100% {
			opacity: 1;
			transform: scale(1);
		}
		50% {
			opacity: 0.45;
			transform: scale(0.82);
		}
	}

	.console-name {
		font-weight: 650;
		font-size: 0.9rem;
		color: var(--foreground);
	}

	.console-clock {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		font-weight: 600;
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}

	.console-controls {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
	}

	.play-toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-height: 1.75rem;
		padding: 0.2rem 0.55rem;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: var(--card);
		color: var(--foreground);
		font-size: 0.72rem;
		font-weight: 650;
		transition: border-color 150ms ease;
	}

	.play-toggle:hover {
		border-color: var(--primary);
	}

	.console-tag {
		font-size: 0.72rem;
		font-weight: 600;
		padding: 0.2rem 0.55rem;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: var(--card);
		color: var(--muted-foreground);
	}

	.console-tabs {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.35rem;
		padding: 0.25rem;
		border-radius: 0.65rem;
		background: var(--background);
		border: 1px solid var(--border);
	}

	.console-tabs button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		min-height: 2.75rem;
		padding: 0.35rem 0.35rem;
		border-radius: 0.45rem;
		font-size: clamp(0.7rem, 2.6vw, 0.8rem);
		font-weight: 600;
		white-space: nowrap;
		color: var(--muted-foreground);
		transition:
			background-color 150ms ease,
			color 150ms ease;
	}

	@media (min-width: 480px) {
		.console-tabs button {
			gap: 0.4rem;
			padding: 0.4rem 0.5rem;
		}
	}

	.console-tabs button:hover {
		color: var(--foreground);
	}

	.console-tabs button.active {
		background: var(--primary);
		color: var(--primary-foreground);
	}

	.console-body {
		padding: 1rem 1.1rem 1.1rem;
		display: grid;
		gap: 0.95rem;
	}

	.courts-grid {
		display: grid;
		gap: 0.75rem;
		grid-template-columns: 1fr;
	}

	@media (min-width: 520px) {
		.courts-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.court-panel {
		display: grid;
		gap: 0.45rem;
		min-width: 0;
	}

	.court-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.court-label {
		font-family: var(--font-display);
		font-weight: 700;
		font-size: 1rem;
		letter-spacing: 0.02em;
		color: var(--foreground);
	}

	.court-status {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		font-size: 0.7rem;
		font-weight: 700;
		padding: 0.18rem 0.5rem;
		border-radius: 0.25rem;
	}

	.court-status.done {
		background: var(--muted);
		color: var(--muted-foreground);
		border: 1px solid var(--border);
	}

	.court-status.scored-badge {
		background: var(--success);
		color: var(--success-foreground);
		border-color: transparent;
	}

	.court-status.awaiting {
		background: var(--ball);
		color: var(--ball-ink);
	}

	.mini-court {
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		aspect-ratio: 2 / 1;
		border-radius: 0.4rem;
		overflow: hidden;
		background: #173e84;
	}

	.mini-court svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		z-index: -1;
	}

	.half {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		padding: 0.4rem;
		min-width: 0;
	}

	.chip {
		max-width: 100%;
		padding: 0.12rem 0.4rem;
		border-radius: 0.2rem;
		background: #132e63e8;
		color: #ffffff;
		font-size: 0.72rem;
		font-weight: 650;
		line-height: 1.2;
		text-align: center;
		overflow-wrap: anywhere;
	}

	.score-pill {
		display: inline-grid;
		place-items: center;
		min-width: 2.25rem;
		min-height: 2rem;
		padding: 0.1rem 0.4rem;
		border-radius: 0.3rem;
		background: #ffffff;
		color: #142441;
		font: 700 1.25rem/1 var(--font-display);
		font-variant-numeric: tabular-nums;
	}

	@media (prefers-reduced-motion: no-preference) {
		.score-pop,
		.watch-num-pop {
			animation: score-snap 240ms cubic-bezier(0.16, 1, 0.3, 1);
		}
	}

	@keyframes score-snap {
		0% {
			transform: scale(0.86);
		}
		60% {
			transform: scale(1.08);
		}
		100% {
			transform: scale(1);
		}
	}

	.score-picker {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.5rem 0.75rem;
		padding: 0.65rem 0.85rem;
		border-radius: 0.65rem;
		background: var(--muted);
		border: 1px solid var(--border);
	}

	.picker-hint {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--foreground);
	}

	.picker-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		align-items: center;
	}

	.preset-btn,
	.reset-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		min-height: 2.25rem;
		padding: 0.3rem 0.65rem;
		border-radius: 0.4rem;
		font-size: 0.78rem;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		transition:
			background-color 150ms ease,
			border-color 150ms ease,
			color 150ms ease;
	}

	.preset-btn {
		border: 1px solid var(--border);
		background: var(--card);
		color: var(--foreground);
	}

	.preset-btn:hover {
		border-color: var(--accent);
	}

	.preset-btn.selected {
		border-color: var(--primary);
		background: var(--primary);
		color: var(--primary-foreground);
	}

	.reset-btn {
		border: 1px solid transparent;
		background: transparent;
		color: var(--muted-foreground);
	}

	.reset-btn:hover {
		color: var(--foreground);
	}

	.mini-standings {
		border: 1px solid var(--border);
		border-radius: 0.65rem;
		overflow: hidden;
		background: var(--background);
	}

	.standings-header,
	.standing-row {
		display: grid;
		grid-template-columns: 1.5rem minmax(0, 1fr) auto 2.5rem;
		align-items: center;
		gap: 0.5rem;
		padding: 0.45rem 0.85rem;
		font-size: 0.8rem;
	}

	.standings-header {
		font-size: 0.72rem;
		font-weight: 650;
		color: var(--muted-foreground);
		background: var(--muted);
		border-bottom: 1px solid var(--border);
	}

	.standings-header > span:first-child {
		grid-column: 1 / 4;
	}

	.standings-header > span:last-child,
	.standing-pts {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.standing-row {
		border-top: 1px solid var(--border);
		transition: background-color 200ms ease;
	}

	.standing-row:first-of-type {
		border-top: 0;
	}

	.standing-row.updated {
		background: var(--mint);
	}

	.standing-rank {
		font-weight: 700;
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}

	.standing-name {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		font-weight: 600;
		color: var(--foreground);
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.rank-up {
		display: inline-flex;
		align-items: center;
		gap: 0.05rem;
		padding: 0.05rem 0.32rem;
		border-radius: 999px;
		background: var(--success);
		color: var(--success-foreground);
		font-size: 0.66rem;
		font-weight: 750;
		font-variant-numeric: tabular-nums;
	}

	.standing-matches {
		font-size: 0.74rem;
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}

	.standing-pts {
		font-family: var(--font-display);
		font-size: 1.05rem;
		color: var(--accent-ink);
	}

	/* Live QR mode */
	.qr-panel {
		display: grid;
		gap: 1.25rem;
		align-items: center;
		padding: 0.5rem 0;
	}

	@media (min-width: 520px) {
		.qr-panel {
			grid-template-columns: auto minmax(0, 1fr);
		}
	}

	.qr-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.55rem;
		justify-self: center;
		padding: 0.85rem;
		border-radius: 0.75rem;
		background: #ffffff;
		border: 1px solid var(--border);
	}

	.qr-tile img {
		display: block;
		width: 8.5rem;
		height: 8.5rem;
	}

	.qr-code-badge {
		font-family: var(--font-mono);
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		color: #142441;
		background: #eeeee9;
		padding: 0.2rem 0.55rem;
		border-radius: 0.3rem;
	}

	.qr-details h3,
	.teaser-copy h3 {
		font-size: 1.1rem;
		font-weight: 650;
		color: var(--foreground);
	}

	.qr-details p,
	.teaser-copy p {
		margin-top: 0.5rem;
		font-size: 0.88rem;
		line-height: 1.6;
		color: var(--muted-foreground);
	}

	.sample-report {
		margin-top: 0.9rem;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		padding: 0.65rem 0.75rem;
		border-radius: 0.55rem;
		background: var(--muted);
		border: 1px solid var(--border);
		font-size: 0.82rem;
	}

	.report-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.15rem 0.45rem;
		border-radius: 999px;
		background: var(--success);
		color: var(--success-foreground);
		font-size: 0.7rem;
		font-weight: 700;
	}

	.report-text {
		color: var(--foreground);
	}

	/* Watch app teaser tab */
	.watch-teaser {
		display: grid;
		gap: 1.25rem;
		align-items: center;
		padding: 0.5rem 0;
	}

	@media (min-width: 520px) {
		.watch-teaser {
			grid-template-columns: 12.5rem minmax(0, 1fr);
		}
	}

	.teaser-watch {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		padding: 0.9rem;
		border-radius: 2rem;
		background: #0c0d10;
		border: 4px solid #353842;
		color: #f3f4f6;
		box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28);
	}

	.teaser-top {
		display: flex;
		justify-content: space-between;
		font-size: 0.74rem;
		color: #9ea3ae;
		font-variant-numeric: tabular-nums;
	}

	.teaser-top strong {
		color: #ffffff;
	}

	.teaser-scores {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.45rem;
	}

	.teaser-tap {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.15rem;
		min-height: 4rem;
		border-radius: 0.75rem;
		transition: transform 120ms ease;
	}

	.teaser-tap:active {
		transform: scale(0.96);
	}

	.teaser-tap.you {
		background: #2b67f0;
		color: #ffffff;
	}

	.teaser-tap.opp {
		background: #22252d;
		color: #f3f4f6;
	}

	.teaser-tap small {
		font-size: 0.65rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		opacity: 0.85;
	}

	.teaser-tap strong {
		font: 700 1.65rem/1 var(--font-display);
		font-variant-numeric: tabular-nums;
	}

	.teaser-reset {
		font-size: 0.68rem;
		color: #9ea3ae;
		text-align: center;
		padding: 0.25rem;
	}

	.teaser-reset:hover {
		color: #ffffff;
	}

	.teaser-link {
		margin-top: 0.9rem;
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 2.75rem;
		font-size: 0.88rem;
		font-weight: 650;
		color: var(--accent-ink);
		text-decoration: underline;
		text-underline-offset: 0.25em;
	}
</style>
