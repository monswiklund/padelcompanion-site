<script lang="ts">
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fade, fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import ShuffleIcon from '@lucide/svelte/icons/shuffle';
	import GitForkIcon from '@lucide/svelte/icons/git-fork';
	import ArrowUpDownIcon from '@lucide/svelte/icons/arrow-up-down';
	import TrendingUpIcon from '@lucide/svelte/icons/trending-up';
	import CheckIcon from '@lucide/svelte/icons/check';
	import PauseIcon from '@lucide/svelte/icons/pause';
	import PlayIcon from '@lucide/svelte/icons/play';
	import TrophyIcon from '@lucide/svelte/icons/trophy';

	type ModeId = 'americano' | 'bracket' | 'winners-court' | 'mexicano';
	type BeatIndex = 0 | 1 | 2 | 3;
	type SubPhase = 0 | 1 | 2;

	const BEAT_DURATION_MS = 2200;
	const FINAL_BEAT_DURATION_MS = 2800;
	const SUBPHASE_1_MS = 600;
	const SUBPHASE_2_MS = 1100;

	const MODES: ReadonlyArray<{ id: ModeId; label: string; steps: readonly [string, string, string, string] }> = [
		{ id: 'americano', label: 'Americano', steps: ['Round 1', 'Round 2', 'Round 3', 'Winner'] },
		{ id: 'bracket', label: 'Division', steps: ['Semifinals', 'Advancing', 'Final', 'Champion'] },
		{ id: 'winners-court', label: 'Winners Court', steps: ['Round 1', 'Move up/down', 'Split round', 'Hold C1'] },
		{ id: 'mexicano', label: 'Mexicano', steps: ['Round 1', 'Seeded draw', 'Round 2', 'Winner'] }
	];

	// --- Americano 4-beat matchday (real rotating partners + cumulative points) ---
	interface StandingsRow {
		id: string;
		name: string;
		played: number;
		pts: number;
		delta: number; // + moved up, - moved down, 0 unchanged
		winner?: boolean;
	}

	const AMERICANO_BEATS = [
		{
			status: 'Americano · Round 1 of 3',
			caption: 'Rotating partners play 24-point sets.',
			c1: { a: 'Alex & Mika', sa: 14, b: 'Sam & Noor', sb: 10, state: 'Scored' },
			c2: { a: 'Camilla & Erica', sa: 11, b: 'Jonas & Lotta', sb: 13, state: 'Scored' },
			rows: [
				{ id: 'alex', name: 'Alex M.', played: 1, pts: 14, delta: 0 },
				{ id: 'jonas', name: 'Jonas L.', played: 1, pts: 13, delta: 0 },
				{ id: 'camilla', name: 'Camilla K.', played: 1, pts: 11, delta: 0 },
				{ id: 'mika', name: 'Mika R.', played: 1, pts: 14, delta: 0 }
			] as StandingsRow[]
		},
		{
			status: 'Americano · Round 2 of 3',
			caption: 'New partners every round — every point carries over.',
			c1: { a: 'Alex & Camilla', sa: 15, b: 'Mika & Jonas', sb: 9, state: 'Scored' },
			c2: { a: 'Sam & Erica', sa: 12, b: 'Noor & Lotta', sb: 12, state: 'Scored' },
			rows: [
				{ id: 'alex', name: 'Alex M.', played: 2, pts: 29, delta: 0 },
				{ id: 'camilla', name: 'Camilla K.', played: 2, pts: 26, delta: 1 },
				{ id: 'mika', name: 'Mika R.', played: 2, pts: 23, delta: 1 },
				{ id: 'jonas', name: 'Jonas L.', played: 2, pts: 22, delta: -2 }
			] as StandingsRow[]
		},
		{
			status: 'Americano · Round 3 of 3',
			caption: 'Final round flips the top spots as partners cross.',
			c1: { a: 'Camilla & Jonas', sa: 16, b: 'Alex & Sam', sb: 8, state: 'Scored' },
			c2: { a: 'Mika & Noor', sa: 13, b: 'Erica & Lotta', sb: 11, state: 'Scored' },
			rows: [
				{ id: 'camilla', name: 'Camilla K.', played: 3, pts: 42, delta: 1 },
				{ id: 'jonas', name: 'Jonas L.', played: 3, pts: 38, delta: 2 },
				{ id: 'alex', name: 'Alex M.', played: 3, pts: 37, delta: -2 },
				{ id: 'mika', name: 'Mika R.', played: 3, pts: 36, delta: -1 }
			] as StandingsRow[]
		},
		{
			status: 'Americano · Final table',
			caption: 'All 3 rounds scored · Camilla K. takes 1st with 42 pts.',
			c1: { a: 'Camilla & Jonas', sa: 16, b: 'Alex & Sam', sb: 8, state: 'Final' },
			c2: { a: 'Mika & Noor', sa: 13, b: 'Erica & Lotta', sb: 11, state: 'Final' },
			rows: [
				{ id: 'camilla', name: 'Camilla K.', played: 3, pts: 42, delta: 1, winner: true },
				{ id: 'jonas', name: 'Jonas L.', played: 3, pts: 38, delta: 2 },
				{ id: 'alex', name: 'Alex M.', played: 3, pts: 37, delta: -2 },
				{ id: 'mika', name: 'Mika R.', played: 3, pts: 36, delta: -1 }
			] as StandingsRow[]
		}
	] as const;

	// --- Mexicano 4-beat matchday (rank-seeded pairings #1&#3 vs #2&#4) ---
	const MEXICANO_BEATS = [
		{
			status: 'Mexicano · Round 1',
			caption: 'Opening scores set the live standings for the seeded draw.',
			c1Title: 'Court 1 · Open draw',
			c2Title: 'Court 2 · Open draw',
			c1: { a: 'Alex & Mika', sa: 13, b: 'Camilla & Jonas', sb: 11 },
			c2: { a: 'Sam & Noor', sa: 14, b: 'Erica & Lotta', sb: 10 },
			rows: [
				{ id: 'sam', name: 'Sam T.', played: 1, pts: 14, delta: 0 },
				{ id: 'alex', name: 'Alex M.', played: 1, pts: 13, delta: 0 },
				{ id: 'camilla', name: 'Camilla K.', played: 1, pts: 11, delta: 0 },
				{ id: 'jonas', name: 'Jonas L.', played: 1, pts: 11, delta: 0 }
			] as StandingsRow[]
		},
		{
			status: 'Mexicano · Ranked pairings',
			caption: 'Top 4 meet on Court 1: #1 & #4 pair up against #2 & #3.',
			c1Title: 'Court 1 · #1 & #4 vs #2 & #3',
			c2Title: 'Court 2 · #5 & #8 vs #6 & #7',
			c1: { a: 'Sam & Jonas', sa: null, b: 'Alex & Camilla', sb: null },
			c2: { a: 'Noor & Lotta', sa: null, b: 'Mika & Erica', sb: null },
			rows: [
				{ id: 'sam', name: 'Sam T.', played: 1, pts: 14, delta: 0 },
				{ id: 'alex', name: 'Alex M.', played: 1, pts: 13, delta: 0 },
				{ id: 'camilla', name: 'Camilla K.', played: 1, pts: 11, delta: 0 },
				{ id: 'jonas', name: 'Jonas L.', played: 1, pts: 11, delta: 0 }
			] as StandingsRow[]
		},
		{
			status: 'Mexicano · Tight Court 1 finish',
			caption: 'A 14–10 swing lifts Alex & Camilla to #1 and #2.',
			c1Title: 'Court 1 · #1 & #4 vs #2 & #3',
			c2Title: 'Court 2 · #5 & #8 vs #6 & #7',
			c1: { a: 'Sam & Jonas', sa: 10, b: 'Alex & Camilla', sb: 14 },
			c2: { a: 'Noor & Lotta', sa: 12, b: 'Mika & Erica', sb: 12 },
			rows: [
				{ id: 'alex', name: 'Alex M.', played: 2, pts: 27, delta: 1 },
				{ id: 'camilla', name: 'Camilla K.', played: 2, pts: 25, delta: 1 },
				{ id: 'sam', name: 'Sam T.', played: 2, pts: 24, delta: -2 },
				{ id: 'jonas', name: 'Jonas L.', played: 2, pts: 21, delta: 0 }
			] as StandingsRow[]
		},
		{
			status: 'Mexicano · Next top court locked',
			caption: 'Every new round pairs adjacent players as standings tighten.',
			c1Title: 'Court 1 · #1 & #4 vs #2 & #3',
			c2Title: 'Court 2 · Ranked draw',
			c1: { a: 'Alex & Jonas', sa: 13, b: 'Camilla & Sam', sb: 11 },
			c2: { a: 'Noor & Erica', sa: 15, b: 'Mika & Lotta', sb: 9 },
			rows: [
				{ id: 'alex', name: 'Alex M.', played: 3, pts: 40, delta: 0, winner: true },
				{ id: 'camilla', name: 'Camilla K.', played: 3, pts: 36, delta: 0 },
				{ id: 'sam', name: 'Sam T.', played: 3, pts: 35, delta: 0 },
				{ id: 'jonas', name: 'Jonas L.', played: 3, pts: 34, delta: 0 }
			] as StandingsRow[]
		}
	] as const;

	// --- Division & Bracket status copy ---
	const BRACKET_META = [
		{
			status: 'Division Playoffs · Semifinals',
			caption: 'Group winners face runners-up across Divisions A and B.'
		},
		{
			status: 'Division Playoffs · Semis decided',
			caption: 'Eliminated teams fade out; winners advance into the Final.'
		},
		{
			status: 'Division Playoffs · Championship Final',
			caption: 'Both bracket winners square off for the division title.'
		},
		{
			status: 'Division Playoffs · Champion crowned',
			caption: 'Alex / Mika close the Final 15–9 and claim the trophy.'
		}
	] as const;

	// --- Winners Court 4-beat ladder ---
	const WC_META = [
		{
			status: 'Winners Court · Round 1',
			caption: 'Every court battles to hold top ground or climb upward.'
		},
		{
			status: 'Winners Court · Court shift',
			caption: 'Court 2 winners climb up to Court 1; Court 1 losers step down.'
		},
		{
			status: 'Winners Court · Round 2 (Twist split)',
			caption: 'Partners split on each court before the next showdown.'
		},
		{
			status: 'Winners Court · Top Court decided',
			caption: 'Alex & Camilla hold Court 1 while Sam & Jonas earn promotion.'
		}
	] as const;

	let activeMode = $state<ModeId>('americano');
	let modeDirection = $state<1 | -1>(1);
	let beatIndex = $state<BeatIndex>(0);
	let subPhase = $state<SubPhase>(0);
	let isPlaying = $state(true);
	let prefersReducedMotion = $state(false);
	const tabElements = $state<Record<string, HTMLButtonElement | null>>({});
	let tabIndicator = $state<{ left: number; width: number } | null>(null);
	let tabIndicatorReady = $state(false);
	let fillEpoch = $state(0);
	let solidActiveStep = $state(false);
	let currentBeatDuration = $state(BEAT_DURATION_MS);

	const activeModeDef = $derived(MODES.find((m) => m.id === activeMode)!);

	const americanoRows = $derived.by(() => {
		if (beatIndex > 0 && subPhase < 2) {
			return AMERICANO_BEATS[beatIndex - 1].rows;
		}
		return AMERICANO_BEATS[beatIndex].rows;
	});

	const mexicanoRows = $derived.by(() => {
		if (beatIndex > 0 && subPhase < 2) {
			return MEXICANO_BEATS[beatIndex - 1].rows;
		}
		return MEXICANO_BEATS[beatIndex].rows;
	});

	const headerStatus = $derived.by(() => {
		if (activeMode === 'americano') return AMERICANO_BEATS[beatIndex].status;
		if (activeMode === 'bracket') return BRACKET_META[beatIndex].status;
		if (activeMode === 'winners-court') return WC_META[beatIndex].status;
		return MEXICANO_BEATS[beatIndex].status;
	});

	const stageCaption = $derived.by(() => {
		if (activeMode === 'americano') return AMERICANO_BEATS[beatIndex].caption;
		if (activeMode === 'bracket') return BRACKET_META[beatIndex].caption;
		if (activeMode === 'winners-court') return WC_META[beatIndex].caption;
		return MEXICANO_BEATS[beatIndex].caption;
	});

	let beatStartedAt = 0;
	let beatElapsedBeforePause = 0;
	let phaseTimers: number[] = [];

	function clearPhaseTimers() {
		for (const id of phaseTimers) {
			window.clearTimeout(id);
		}
		phaseTimers = [];
	}

	function updateTabIndicator(mode: ModeId = activeMode) {
		const el = tabElements[mode];
		if (!el) return;
		tabIndicator = {
			left: el.offsetLeft + 6,
			width: Math.max(16, el.offsetWidth - 12)
		};
	}

	function startBeatFrom(elapsedMs: number) {
		clearPhaseTimers();
		if (!isPlaying || prefersReducedMotion) return;

		const duration = beatIndex === 3 ? FINAL_BEAT_DURATION_MS : BEAT_DURATION_MS;
		currentBeatDuration = duration;
		beatStartedAt = performance.now() - elapsedMs;

		if (elapsedMs < SUBPHASE_1_MS) {
			subPhase = 0;
			phaseTimers.push(
				window.setTimeout(() => {
					if (isPlaying && !prefersReducedMotion) subPhase = 1;
				}, SUBPHASE_1_MS - elapsedMs)
			);
			phaseTimers.push(
				window.setTimeout(() => {
					if (isPlaying && !prefersReducedMotion) subPhase = 2;
				}, SUBPHASE_2_MS - elapsedMs)
			);
		} else if (elapsedMs < SUBPHASE_2_MS) {
			subPhase = 1;
			phaseTimers.push(
				window.setTimeout(() => {
					if (isPlaying && !prefersReducedMotion) subPhase = 2;
				}, SUBPHASE_2_MS - elapsedMs)
			);
		} else {
			subPhase = 2;
		}

		phaseTimers.push(
			window.setTimeout(() => {
				if (!isPlaying || prefersReducedMotion) return;
				beatElapsedBeforePause = 0;
				solidActiveStep = false;
				if (beatIndex < 3) {
					beatIndex = (beatIndex + 1) as BeatIndex;
				} else {
					const idx = MODES.findIndex((m) => m.id === activeMode);
					modeDirection = 1;
					activeMode = MODES[(idx + 1) % MODES.length].id;
					beatIndex = 0;
				}
				fillEpoch += 1;
				startBeatFrom(0);
			}, Math.max(40, duration - elapsedMs))
		);
	}

	$effect(() => {
		updateTabIndicator(activeMode);
	});

	onMount(() => {
		prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		updateTabIndicator();
		const rafId = window.requestAnimationFrame(() => {
			tabIndicatorReady = true;
		});

		const handleResize = () => updateTabIndicator();
		window.addEventListener('resize', handleResize);

		if (prefersReducedMotion) {
			isPlaying = false;
			beatIndex = 2;
			subPhase = 2;
			solidActiveStep = true;
		} else {
			solidActiveStep = false;
			startBeatFrom(0);
		}

		return () => {
			window.cancelAnimationFrame(rafId);
			window.removeEventListener('resize', handleResize);
			clearPhaseTimers();
		};
	});

	function selectMode(mode: ModeId, focusTab = false) {
		const nextIdx = MODES.findIndex((m) => m.id === mode);
		const currentIdx = MODES.findIndex((m) => m.id === activeMode);
		if (nextIdx !== currentIdx) {
			modeDirection = nextIdx > currentIdx ? 1 : -1;
		}

		activeMode = mode;
		beatIndex = prefersReducedMotion ? 2 : 0;
		subPhase = prefersReducedMotion ? 2 : 0;
		beatElapsedBeforePause = 0;
		solidActiveStep = prefersReducedMotion || !isPlaying;
		fillEpoch += 1;

		const el = tabElements[mode];
		if (el) {
			if (focusTab) el.focus();
			el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		}
		if (isPlaying && !prefersReducedMotion) {
			startBeatFrom(0);
		}
	}

	function jumpToBeat(idx: BeatIndex) {
		isPlaying = false;
		clearPhaseTimers();
		beatIndex = idx;
		subPhase = 2;
		solidActiveStep = true;
		beatElapsedBeforePause = 0;
	}

	function togglePlayback() {
		if (prefersReducedMotion) return;
		if (isPlaying) {
			isPlaying = false;
			beatElapsedBeforePause = Math.min(
				currentBeatDuration,
				Math.max(0, performance.now() - beatStartedAt)
			);
			clearPhaseTimers();
		} else {
			isPlaying = true;
			if (solidActiveStep) {
				if (beatIndex === 3) {
					beatIndex = 0;
				}
				solidActiveStep = false;
				beatElapsedBeforePause = 0;
				fillEpoch += 1;
				startBeatFrom(0);
			} else {
				startBeatFrom(beatElapsedBeforePause);
			}
		}
	}

	function handleTabKeydown(event: KeyboardEvent, index: number) {
		let nextIndex = -1;
		if (event.key === 'ArrowRight') nextIndex = (index + 1) % MODES.length;
		else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + MODES.length) % MODES.length;
		else if (event.key === 'Home') nextIndex = 0;
		else if (event.key === 'End') nextIndex = MODES.length - 1;
		if (nextIndex >= 0) {
			event.preventDefault();
			selectMode(MODES[nextIndex].id, true);
		}
	}
</script>

<section class="preview-console" aria-label="Animated game mode previews">
	<header class="console-head">
		<div class="console-title-row">
			<div class="console-live-id">
				<span class="live-dot" class:pulsing={isPlaying} aria-hidden="true"></span>
				<span class="console-name">{headerStatus}</span>
			</div>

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
		</div>

		<div class="tab-scroller">
			<div class="console-tabs" role="tablist" aria-label="Game mode previews">
				<span
					class="console-tab-indicator"
					class:animated={tabIndicatorReady && !prefersReducedMotion}
					style:transform={tabIndicator ? `translateX(${tabIndicator.left}px)` : undefined}
					style:width={tabIndicator ? `${tabIndicator.width}px` : undefined}
					style:opacity={tabIndicator ? 1 : 0}
					aria-hidden="true"
				></span>
				{#each MODES as mode, idx (mode.id)}
					{@const isSelected = activeMode === mode.id}
					<button
						bind:this={tabElements[mode.id]}
						type="button"
						role="tab"
						id={`hero-mode-tab-${mode.id}`}
						aria-selected={isSelected}
						tabindex={isSelected ? 0 : -1}
						onclick={() => selectMode(mode.id)}
						onkeydown={(e) => handleTabKeydown(e, idx)}
						class="console-tab"
						class:fallback-underline={isSelected && !tabIndicator}
					>
						{#if mode.id === 'americano'}
							<ShuffleIcon size={14} aria-hidden="true" />
						{:else if mode.id === 'bracket'}
							<GitForkIcon size={14} aria-hidden="true" />
						{:else if mode.id === 'winners-court'}
							<ArrowUpDownIcon size={14} aria-hidden="true" />
						{:else}
							<TrendingUpIcon size={14} aria-hidden="true" />
						{/if}
						<span>{mode.label}</span>
					</button>
				{/each}
			</div>
		</div>
	</header>

	<div class="console-body" role="tabpanel" aria-labelledby={`hero-mode-tab-${activeMode}`}>
		<div class="stage-grid">
			{#key activeMode}
				<div
					class="stage-panel"
					in:fly={{
						x: prefersReducedMotion ? 0 : modeDirection * 22,
						duration: prefersReducedMotion ? 0 : 420,
						easing: cubicOut
					}}
					out:fade={{ duration: prefersReducedMotion ? 0 : 220 }}
				>
					{#if activeMode === 'americano'}
						{@const frame = AMERICANO_BEATS[beatIndex]}
						{@const showScores = subPhase >= 1}
						{@const showDeltas = subPhase >= 2 && beatIndex > 0}
						{@const showWinner = subPhase >= 2 && beatIndex === 3}
						{#key `am-${beatIndex}`}
							<div class="courts-grid" class:beat-enter={!prefersReducedMotion}>
								<div class="court-panel">
									<div class="court-meta">
										<span class="court-label">Court 1</span>
										<span class="court-status" class:done={showScores}>
											{#if showScores}
												<CheckIcon size={11} aria-hidden="true" />
												{frame.c1.state}
											{:else}
												In play
											{/if}
										</span>
									</div>
									<div class="mini-court">
										<svg aria-hidden="true" focusable="false" viewBox="0 0 400 200" preserveAspectRatio="none">
											<rect width="400" height="200" rx="6" fill="#173e84" />
											<rect x="8" y="8" width="384" height="184" fill="#20539a" stroke="#c0dbf1" stroke-width="2" />
											<path d="M66 8v184m268-184v184M66 100h268" fill="none" stroke="#d0e5f7" stroke-width="1.5" />
											<path d="M200 5v190" stroke="#112b50" stroke-width="5" />
											<path d="M200 5v190" stroke="#f8f9ff" stroke-width="1.6" stroke-dasharray="3 2" />
										</svg>
										<div class="half" class:winning-half={showScores && frame.c1.sa > frame.c1.sb}>
											<span class="chip">{frame.c1.a}</span>
											<strong class="score-pill" class:score-pop={showScores && !prefersReducedMotion} class:score-pending={!showScores}>
												{showScores ? frame.c1.sa : '–'}
											</strong>
										</div>
										<div class="half" class:winning-half={showScores && frame.c1.sb > frame.c1.sa}>
											<span class="chip">{frame.c1.b}</span>
											<strong class="score-pill" class:score-pop={showScores && !prefersReducedMotion} class:score-pending={!showScores}>
												{showScores ? frame.c1.sb : '–'}
											</strong>
										</div>
									</div>
								</div>

								<div class="court-panel">
									<div class="court-meta">
										<span class="court-label">Court 2</span>
										<span class="court-status" class:done={showScores}>
											{#if showScores}
												<CheckIcon size={11} aria-hidden="true" />
												{frame.c2.state}
											{:else}
												In play
											{/if}
										</span>
									</div>
									<div class="mini-court">
										<svg aria-hidden="true" focusable="false" viewBox="0 0 400 200" preserveAspectRatio="none">
											<rect width="400" height="200" rx="6" fill="#173e84" />
											<rect x="8" y="8" width="384" height="184" fill="#20539a" stroke="#c0dbf1" stroke-width="2" />
											<path d="M66 8v184m268-184v184M66 100h268" fill="none" stroke="#d0e5f7" stroke-width="1.5" />
											<path d="M200 5v190" stroke="#112b50" stroke-width="5" />
											<path d="M200 5v190" stroke="#f8f9ff" stroke-width="1.6" stroke-dasharray="3 2" />
										</svg>
										<div class="half" class:winning-half={showScores && frame.c2.sa > frame.c2.sb}>
											<span class="chip">{frame.c2.a}</span>
											<strong class="score-pill" class:score-pop={showScores && !prefersReducedMotion} class:score-pending={!showScores}>
												{showScores ? frame.c2.sa : '–'}
											</strong>
										</div>
										<div class="half" class:winning-half={showScores && frame.c2.sb > frame.c2.sa}>
											<span class="chip">{frame.c2.b}</span>
											<strong class="score-pill" class:score-pop={showScores && !prefersReducedMotion} class:score-pending={!showScores}>
												{showScores ? frame.c2.sb : '–'}
											</strong>
										</div>
									</div>
								</div>
							</div>
						{/key}

						<div class="mini-standings" aria-label="Sample live standings">
							<div class="standings-header">
								<span>Live standings</span>
								<span>Pts</span>
							</div>
							{#each americanoRows as row, i (row.id)}
								<div
									class="standing-row"
									class:champion-row={showWinner && row.winner}
									animate:flip={{ duration: prefersReducedMotion ? 0 : 650, easing: cubicOut }}
								>
									<span class="standing-rank">{i + 1}</span>
									<span class="standing-name">
										<span class="name-text">{row.name}</span>
										{#if showDeltas && row.delta > 0}
											<svg class="rank-tri up" class:tri-fade={!prefersReducedMotion} viewBox="0 0 8 7" width="8" height="7" aria-label="Moved up">
												<polygon points="4,0.5 7.5,6.5 0.5,6.5" fill="currentColor" />
											</svg>
										{:else if showDeltas && row.delta < 0}
											<svg class="rank-tri down" class:tri-fade={!prefersReducedMotion} viewBox="0 0 8 7" width="8" height="7" aria-label="Moved down">
												<polygon points="4,6.5 7.5,0.5 0.5,0.5" fill="currentColor" />
											</svg>
										{/if}
										{#if showWinner && row.winner}
											<span class="winner-badge">
												<TrophyIcon size={10} aria-hidden="true" />
												Winner
											</span>
										{/if}
									</span>
									<span class="standing-matches">{row.played} played</span>
									<strong class="standing-pts">{row.pts}</strong>
								</div>
							{/each}
						</div>
					{:else if activeMode === 'bracket'}
						{@const sfScored = beatIndex >= 1 || subPhase >= 1}
						{@const sfDecided = beatIndex > 1 || (beatIndex === 1 && subPhase >= 1)}
						{@const finalistsSet = beatIndex >= 2 || (beatIndex === 1 && subPhase >= 2)}
						{@const finalActive = beatIndex > 2 || (beatIndex === 2 && subPhase >= 1)}
						{@const finalLocked = beatIndex === 3 && subPhase >= 1}
						{@const champDecided = beatIndex === 3 && subPhase >= 2}
						<div class="bracket-stage" class:beat-enter={!prefersReducedMotion && beatIndex === 0 && subPhase === 0} aria-label="Playoff bracket progression">
							<div class="bracket-col">
								<span class="bracket-col-title">Semifinals</span>

								<div class="bracket-match" class:dimmed-card={beatIndex >= 2}>
									<div class="bracket-slot" class:winner-slot={sfDecided}>
										<span class="seed">A1</span>
										<span class="team">Alex / Mika</span>
										<strong class="b-score" class:score-pop={sfScored && !prefersReducedMotion}>
											{sfDecided ? '16' : sfScored ? '11' : '–'}
										</strong>
									</div>
									<div class="bracket-slot" class:eliminated={sfDecided}>
										<span class="seed">B2</span>
										<span class="team">Sam / Noor</span>
										<strong class="b-score" class:score-pop={sfScored && !prefersReducedMotion}>
											{sfDecided ? '8' : sfScored ? '7' : '–'}
										</strong>
									</div>
								</div>

								<div class="bracket-match" class:dimmed-card={beatIndex >= 2}>
									<div class="bracket-slot" class:eliminated={sfDecided}>
										<span class="seed">B1</span>
										<span class="team">Camilla / Erica</span>
										<strong class="b-score" class:score-pop={sfScored && !prefersReducedMotion}>
											{sfDecided ? '10' : sfScored ? '9' : '–'}
										</strong>
									</div>
									<div class="bracket-slot" class:winner-slot={sfDecided}>
										<span class="seed">A2</span>
										<span class="team">Jonas / Lotta</span>
										<strong class="b-score" class:score-pop={sfScored && !prefersReducedMotion}>
											{sfDecided ? '14' : sfScored ? '10' : '–'}
										</strong>
									</div>
								</div>
							</div>

							<div class="bracket-col center">
								<span class="bracket-col-title">Final</span>
								<div class="bracket-match" class:active-match={beatIndex === 2} class:final-locked={finalLocked}>
									<div class="bracket-slot" class:winner-slot={finalLocked}>
										<span class="seed">SF1</span>
										<span class="team" class:tbd={!finalistsSet}>
											{finalistsSet ? 'Alex / Mika' : 'Winner SF1'}
										</span>
										{#if finalActive}
											<strong class="b-score" class:score-pop={!prefersReducedMotion}>
												{finalLocked ? '15' : '13'}
											</strong>
										{/if}
									</div>
									<div class="bracket-slot" class:eliminated={finalLocked}>
										<span class="seed">SF2</span>
										<span class="team" class:tbd={!finalistsSet}>
											{finalistsSet ? 'Jonas / Lotta' : 'Winner SF2'}
										</span>
										{#if finalActive}
											<strong class="b-score" class:score-pop={!prefersReducedMotion}>
												{finalLocked ? '9' : '11'}
											</strong>
										{/if}
									</div>
								</div>
							</div>

							<div class="bracket-col center">
								<span class="bracket-col-title">Champion</span>
								<div class="champion-box" class:crowned={champDecided}>
									<TrophyIcon size={18} class="champ-icon" aria-hidden="true" />
									<strong class="champ-name">
										{champDecided ? 'Alex / Mika' : 'TBD'}
									</strong>
									<span class="champ-sub">
										{champDecided ? '15 – 9 · Champion' : finalistsSet ? 'Finalists set' : 'Semis in play'}
									</span>
								</div>
							</div>
						</div>
					{:else if activeMode === 'winners-court'}
						{@const isShift = beatIndex === 1}
						{@const isSplit = beatIndex >= 2}
						{@const finalWc = beatIndex === 3}
						{@const showWcScores = beatIndex === 1 || subPhase >= 1}
						{@const showMovement = (isShift && subPhase >= 1) || (finalWc && subPhase >= 2)}
						{#key `wc-${beatIndex}`}
							<div class="wc-ladder" class:beat-enter={!prefersReducedMotion && (beatIndex === 0 || beatIndex === 2)} aria-label="Winners Court ladder progression">
								<div class="wc-court-card top-court" class:highlighted={finalWc && subPhase >= 2}>
									<div class="wc-court-head">
										<span class="wc-title">Court 1 · Top Court</span>
										<span class="wc-state">
											{finalWc ? 'Hold Court 1' : isSplit ? 'Split partners' : 'Round 1'}
										</span>
									</div>
									<div class="wc-teams">
										<div class="wc-pair" class:winner-pair={showWcScores && (finalWc || beatIndex === 0)}>
											<span>{isSplit ? 'Alex & Camilla' : 'Alex & Mika'}</span>
											<strong class:score-pop={showWcScores && !prefersReducedMotion}>
												{!showWcScores ? '–' : isShift ? '14' : isSplit ? (finalWc ? '14' : '11') : '14'}
											</strong>
										</div>
										<span class="wc-vs">vs</span>
										<div class="wc-pair" class:moving-down={showMovement && isShift}>
											<span>{isSplit ? 'Mika & Erica' : 'Sam & Noor'}</span>
											<strong class:score-pop={showWcScores && !prefersReducedMotion}>
												{!showWcScores ? '–' : isShift ? '10' : isSplit ? (finalWc ? '10' : '9') : '10'}
											</strong>
											{#if showMovement && isShift}
												<svg class="rank-tri down" class:tri-fade={!prefersReducedMotion} viewBox="0 0 8 7" width="8" height="7" aria-label="Drops to Court 2">
													<polygon points="4,6.5 7.5,0.5 0.5,0.5" fill="currentColor" />
												</svg>
											{/if}
										</div>
									</div>
								</div>

								<div class="wc-swap-bar" class:active-swap={showMovement && isShift}>
									<span class="swap-up">
										<svg class="rank-tri up" viewBox="0 0 8 7" width="8" height="7" aria-hidden="true">
											<polygon points="4,0.5 7.5,6.5 0.5,6.5" fill="currentColor" />
										</svg>
										{isShift ? 'Camilla & Erica promote' : finalWc ? 'Sam & Jonas promote next' : 'Winners step up to Court 1'}
									</span>
									<span class="swap-down">
										<svg class="rank-tri down" viewBox="0 0 8 7" width="8" height="7" aria-hidden="true">
											<polygon points="4,6.5 7.5,0.5 0.5,0.5" fill="currentColor" />
										</svg>
										{isShift ? 'Sam & Noor drop to Court 2' : 'Losers step down'}
									</span>
								</div>

								<div class="wc-court-card">
									<div class="wc-court-head">
										<span class="wc-title">Court 2</span>
										<span class="wc-state">{finalWc ? 'Next up' : isSplit ? 'Split partners' : 'Round 1'}</span>
									</div>
									<div class="wc-teams">
										<div class="wc-pair" class:moving-up={showMovement && isShift} class:winner-pair={showWcScores && finalWc}>
											<span>{isSplit ? 'Sam & Jonas' : 'Camilla & Erica'}</span>
											<strong class:score-pop={showWcScores && !prefersReducedMotion}>
												{!showWcScores ? '–' : isShift ? '15' : isSplit ? (finalWc ? '13' : '10') : '15'}
											</strong>
											{#if showMovement}
												<svg class="rank-tri up" class:tri-fade={!prefersReducedMotion} viewBox="0 0 8 7" width="8" height="7" aria-label="Promotes to Court 1">
													<polygon points="4,0.5 7.5,6.5 0.5,6.5" fill="currentColor" />
												</svg>
											{/if}
										</div>
										<span class="wc-vs">vs</span>
										<div class="wc-pair">
											<span>{isSplit ? 'Noor & Lotta' : 'Jonas & Lotta'}</span>
											<strong class:score-pop={showWcScores && !prefersReducedMotion}>
												{!showWcScores ? '–' : isShift ? '9' : isSplit ? (finalWc ? '11' : '8') : '9'}
											</strong>
										</div>
									</div>
								</div>
							</div>
						{/key}
					{:else}
						{@const mFrame = MEXICANO_BEATS[beatIndex]}
						{@const showScores = mFrame.c1.sa !== null && subPhase >= 1}
						{@const showDeltas = subPhase >= 2 && beatIndex > 0}
						{@const showLeader = subPhase >= 2 && beatIndex === 3}
						{#key `mx-${beatIndex}`}
							<div class="courts-grid" class:beat-enter={!prefersReducedMotion}>
								<div class="court-panel">
									<div class="court-meta">
										<span class="court-label">{mFrame.c1Title}</span>
										<span class="court-status" class:done={showScores}>
											{mFrame.c1.sa === null ? 'Next up' : showScores ? 'Scored' : 'In play'}
										</span>
									</div>
									<div class="mini-court">
										<svg aria-hidden="true" focusable="false" viewBox="0 0 400 200" preserveAspectRatio="none">
											<rect width="400" height="200" rx="6" fill="#173e84" />
											<rect x="8" y="8" width="384" height="184" fill="#20539a" stroke="#c0dbf1" stroke-width="2" />
											<path d="M66 8v184m268-184v184M66 100h268" fill="none" stroke="#d0e5f7" stroke-width="1.5" />
											<path d="M200 5v190" stroke="#112b50" stroke-width="5" />
											<path d="M200 5v190" stroke="#f8f9ff" stroke-width="1.6" stroke-dasharray="3 2" />
										</svg>
										<div class="half" class:winning-half={showScores && mFrame.c1.sa !== null && mFrame.c1.sb !== null && mFrame.c1.sa > mFrame.c1.sb}>
											<span class="chip">{mFrame.c1.a}</span>
											<strong class="score-pill" class:score-pop={showScores && !prefersReducedMotion} class:score-pending={!showScores}>
												{showScores ? mFrame.c1.sa : '–'}
											</strong>
										</div>
										<div class="half" class:winning-half={showScores && mFrame.c1.sa !== null && mFrame.c1.sb !== null && mFrame.c1.sb > mFrame.c1.sa}>
											<span class="chip">{mFrame.c1.b}</span>
											<strong class="score-pill" class:score-pop={showScores && !prefersReducedMotion} class:score-pending={!showScores}>
												{showScores ? mFrame.c1.sb : '–'}
											</strong>
										</div>
									</div>
								</div>

								<div class="court-panel">
									<div class="court-meta">
										<span class="court-label">{mFrame.c2Title}</span>
										<span class="court-status" class:done={showScores}>
											{mFrame.c2.sa === null ? 'Next up' : showScores ? 'Scored' : 'In play'}
										</span>
									</div>
									<div class="mini-court">
										<svg aria-hidden="true" focusable="false" viewBox="0 0 400 200" preserveAspectRatio="none">
											<rect width="400" height="200" rx="6" fill="#173e84" />
											<rect x="8" y="8" width="384" height="184" fill="#20539a" stroke="#c0dbf1" stroke-width="2" />
											<path d="M66 8v184m268-184v184M66 100h268" fill="none" stroke="#d0e5f7" stroke-width="1.5" />
											<path d="M200 5v190" stroke="#112b50" stroke-width="5" />
											<path d="M200 5v190" stroke="#f8f9ff" stroke-width="1.6" stroke-dasharray="3 2" />
										</svg>
										<div class="half" class:winning-half={showScores && mFrame.c2.sa !== null && mFrame.c2.sb !== null && mFrame.c2.sa > mFrame.c2.sb}>
											<span class="chip">{mFrame.c2.a}</span>
											<strong class="score-pill" class:score-pop={showScores && !prefersReducedMotion} class:score-pending={!showScores}>
												{showScores ? mFrame.c2.sa : '–'}
											</strong>
										</div>
										<div class="half" class:winning-half={showScores && mFrame.c2.sa !== null && mFrame.c2.sb !== null && mFrame.c2.sb > mFrame.c2.sa}>
											<span class="chip">{mFrame.c2.b}</span>
											<strong class="score-pill" class:score-pop={showScores && !prefersReducedMotion} class:score-pending={!showScores}>
												{showScores ? mFrame.c2.sb : '–'}
											</strong>
										</div>
									</div>
								</div>
							</div>
						{/key}

						<div class="mini-standings" aria-label="Sample live standings">
							<div class="standings-header">
								<span>Live standings</span>
								<span>Pts</span>
							</div>
							{#each mexicanoRows as row, i (row.id)}
								<div
									class="standing-row"
									class:champion-row={showLeader && row.winner}
									animate:flip={{ duration: prefersReducedMotion ? 0 : 650, easing: cubicOut }}
								>
									<span class="standing-rank">{i + 1}</span>
									<span class="standing-name">
										<span class="name-text">{row.name}</span>
										{#if showDeltas && row.delta > 0}
											<svg class="rank-tri up" class:tri-fade={!prefersReducedMotion} viewBox="0 0 8 7" width="8" height="7" aria-label="Moved up">
												<polygon points="4,0.5 7.5,6.5 0.5,6.5" fill="currentColor" />
											</svg>
										{:else if showDeltas && row.delta < 0}
											<svg class="rank-tri down" class:tri-fade={!prefersReducedMotion} viewBox="0 0 8 7" width="8" height="7" aria-label="Moved down">
												<polygon points="4,6.5 7.5,0.5 0.5,0.5" fill="currentColor" />
											</svg>
										{/if}
										{#if showLeader && row.winner}
											<span class="winner-badge">
												<TrophyIcon size={10} aria-hidden="true" />
												Leader
											</span>
										{/if}
									</span>
									<span class="standing-matches">{row.played} played</span>
									<strong class="standing-pts">{row.pts}</strong>
								</div>
							{/each}
						</div>
					{/if}
				</div>
			{/key}
		</div>

		<div class="story-footer">
			<p class="story-caption">{stageCaption}</p>
			<div class="step-scrubber" role="group" aria-label={`${activeModeDef.label} story steps`}>
				{#each activeModeDef.steps as stepLabel, idx (stepLabel)}
					{@const isActive = beatIndex === idx}
					{@const isDone = idx < beatIndex}
					<button
						type="button"
						class="step-btn"
						class:active={isActive}
						class:done={isDone}
						class:solid-fill={isActive && (solidActiveStep || prefersReducedMotion)}
						aria-pressed={isActive}
						onclick={() => jumpToBeat(idx as BeatIndex)}
					>
						{#if isActive}
							{#key `${activeMode}-${beatIndex}-${fillEpoch}`}
								<span
									class="step-fill"
									class:paused={!isPlaying && !solidActiveStep}
									style:--beat-duration={`${currentBeatDuration}ms`}
									aria-hidden="true"
								></span>
							{/key}
						{/if}
						<span class="step-label">{stepLabel}</span>
					</button>
				{/each}
			</div>
		</div>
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
		gap: 0.65rem;
		padding: 0.9rem 1.1rem 0;
		border-bottom: 1px solid var(--border);
		background: var(--muted);
	}

	.console-title-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.65rem;
		min-width: 0;
	}

	.console-live-id {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}

	.live-dot {
		width: 0.5rem;
		height: 0.5rem;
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
		font-size: 0.88rem;
		color: var(--foreground);
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.play-toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-height: 2.15rem;
		padding: 0.25rem 0.65rem;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: var(--card);
		color: var(--foreground);
		font-size: 0.74rem;
		font-weight: 650;
		flex-shrink: 0;
		cursor: pointer;
		transition: border-color 150ms ease;
	}

	.play-toggle:hover {
		border-color: var(--primary);
	}

	.tab-scroller {
		overflow-x: auto;
		scrollbar-width: none;
		scroll-snap-type: inline proximity;
		margin-inline: -0.25rem;
		padding-inline: 0.25rem;
	}

	.tab-scroller::-webkit-scrollbar {
		display: none;
	}

	.console-tabs {
		position: relative;
		display: flex;
		align-items: stretch;
		gap: 0.2rem;
	}

	.console-tab-indicator {
		position: absolute;
		bottom: 0;
		left: 0;
		height: 2.5px;
		border-radius: 999px;
		background: var(--primary);
		pointer-events: none;
		will-change: transform, width;
	}

	.console-tab-indicator.animated {
		transition:
			transform 360ms cubic-bezier(0.16, 1, 0.3, 1),
			width 360ms cubic-bezier(0.16, 1, 0.3, 1);
	}

	.console-tab {
		position: relative;
		flex: none;
		scroll-snap-align: start;
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 2.75rem;
		padding: 0.5rem 0.7rem;
		font-size: 0.8rem;
		font-weight: 650;
		white-space: nowrap;
		color: var(--muted-foreground);
		cursor: pointer;
		transition: color 150ms ease;
	}

	.console-tab:hover {
		color: var(--foreground);
	}

	.console-tab[aria-selected='true'] {
		color: var(--foreground);
	}

	.console-tab.fallback-underline::after {
		content: '';
		position: absolute;
		inset: auto 0.45rem 0;
		border-block-end: 2.5px solid var(--primary);
	}

	.console-body {
		padding: 1rem 1.1rem;
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
		min-width: 0;
	}

	.stage-grid {
		display: grid;
		min-width: 0;
		overflow-x: clip;
	}

	@media (min-width: 520px) {
		.stage-grid {
			min-height: 20.5rem;
		}
	}

	.stage-panel {
		grid-area: 1 / 1;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 0.85rem;
		min-width: 0;
		min-height: 19.5rem;
	}

	@media (prefers-reduced-motion: no-preference) {
		.beat-enter {
			animation: beat-glide 450ms cubic-bezier(0.16, 1, 0.3, 1) both;
		}

		.score-pop {
			animation: score-pop 340ms cubic-bezier(0.16, 1, 0.3, 1) both;
		}

		.tri-fade {
			animation: tri-fade-in 420ms cubic-bezier(0.16, 1, 0.3, 1) both;
		}
	}

	@keyframes beat-glide {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	@keyframes score-pop {
		0% {
			opacity: 0.45;
			transform: scale(0.84);
		}
		65% {
			transform: scale(1.06);
		}
		100% {
			opacity: 1;
			transform: scale(1);
		}
	}

	@keyframes tri-fade-in {
		from {
			opacity: 0;
			transform: translateY(3px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	/* Mini courts */
	.courts-grid {
		display: grid;
		gap: 0.7rem;
		grid-template-columns: 1fr;
	}

	@media (min-width: 520px) {
		.courts-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.court-panel {
		display: grid;
		gap: 0.4rem;
		min-width: 0;
	}

	.court-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
		min-width: 0;
	}

	.court-label {
		font-family: var(--font-display);
		font-size: 0.96rem;
		font-weight: 700;
		color: var(--foreground);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.court-status {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.14rem 0.48rem;
		border-radius: 999px;
		font-size: 0.7rem;
		font-weight: 650;
		flex-shrink: 0;
		background: var(--muted);
		color: var(--muted-foreground);
		border: 1px solid var(--border);
	}

	.mini-court {
		position: relative;
		aspect-ratio: 2 / 1;
		border-radius: 0.65rem;
		overflow: hidden;
		display: grid;
		grid-template-columns: 1fr 1fr;
		align-items: center;
		border: 1px solid color-mix(in srgb, var(--foreground) 12%, transparent);
	}

	.mini-court svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	.half {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		padding: 0.35rem;
		text-align: center;
	}

	.chip {
		padding: 0.14rem 0.42rem;
		border-radius: 0.35rem;
		background: rgba(11, 21, 41, 0.84);
		color: #ffffff;
		font-size: 0.68rem;
		font-weight: 650;
		max-width: 96%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.half.winning-half .chip {
		background: rgba(16, 42, 99, 0.94);
		box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.55);
	}

	.score-pill {
		min-width: 1.95rem;
		padding: 0.14rem 0.48rem;
		border-radius: 0.35rem;
		background: #ffffff;
		color: #102a63;
		font-family: var(--font-display);
		font-size: 1.05rem;
		font-weight: 700;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}

	.score-pill.score-pending {
		background: rgba(255, 255, 255, 0.84);
		color: #38507d;
	}

	/* Standings with subtle rank triangles */
	.mini-standings {
		border: 1px solid var(--border);
		border-radius: 0.7rem;
		overflow: hidden;
	}

	.standings-header {
		display: flex;
		justify-content: space-between;
		padding: 0.42rem 0.75rem;
		background: var(--muted);
		font-size: 0.72rem;
		font-weight: 650;
		color: var(--muted-foreground);
		border-bottom: 1px solid var(--border);
	}

	.standing-row {
		display: grid;
		grid-template-columns: 1.4rem minmax(0, 1fr) auto 2.1rem;
		align-items: center;
		gap: 0.45rem;
		padding: 0.46rem 0.75rem;
		font-size: 0.8rem;
		background: var(--card);
		transition: background-color 200ms ease;
	}

	.standing-row + .standing-row {
		border-top: 1px solid var(--border);
	}

	.standing-row.champion-row {
		background: color-mix(in srgb, var(--primary) 10%, var(--card));
	}

	.standing-rank {
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		color: var(--muted-foreground);
	}

	.standing-name {
		font-weight: 600;
		color: var(--foreground);
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-width: 0;
	}

	.name-text {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.rank-tri {
		flex-shrink: 0;
	}

	.rank-tri.up {
		color: #16a34a;
	}

	:global([data-theme='dark']) .rank-tri.up {
		color: #34d399;
	}

	.rank-tri.down {
		color: #dc2626;
	}

	:global([data-theme='dark']) .rank-tri.down {
		color: #f87171;
	}

	.winner-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		font-size: 0.66rem;
		font-weight: 700;
		padding: 0.08rem 0.45rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--primary) 18%, transparent);
		color: var(--accent-ink);
		flex-shrink: 0;
	}

	.standing-matches {
		font-size: 0.72rem;
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}

	.standing-pts {
		text-align: right;
		font-family: var(--font-display);
		font-size: 0.98rem;
		color: var(--accent-ink);
		font-variant-numeric: tabular-nums;
	}

	/* Division / Playoff Bracket stage */
	.bracket-stage {
		display: grid;
		gap: 0.75rem;
		align-content: center;
		flex: 1;
	}

	@media (min-width: 560px) {
		.bracket-stage {
			grid-template-columns: 1.15fr 1fr 0.85fr;
			align-items: center;
		}
	}

	.bracket-col {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		min-width: 0;
	}

	.bracket-col-title {
		font-size: 0.72rem;
		font-weight: 700;
		color: var(--muted-foreground);
	}

	.bracket-match {
		border: 1px solid var(--border);
		border-radius: 0.65rem;
		background: var(--background);
		overflow: hidden;
		transition:
			opacity 250ms ease,
			border-color 250ms ease;
	}

	.bracket-match.dimmed-card {
		opacity: 0.78;
	}

	.bracket-match.active-match {
		border-color: var(--primary);
	}

	.bracket-match.final-locked {
		border-color: var(--border);
	}

	.bracket-slot {
		display: grid;
		grid-template-columns: 1.65rem minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.35rem;
		padding: 0.5rem 0.65rem;
		font-size: 0.78rem;
		transition:
			opacity 250ms ease,
			background-color 250ms ease;
	}

	.bracket-slot + .bracket-slot {
		border-top: 1px solid var(--border);
	}

	.bracket-slot.winner-slot {
		background: color-mix(in srgb, var(--primary) 12%, var(--card));
	}

	.bracket-slot.eliminated {
		opacity: 0.36;
	}

	.bracket-slot.eliminated .team {
		text-decoration: line-through;
	}

	.seed {
		font-family: var(--font-mono);
		font-size: 0.68rem;
		font-weight: 700;
		color: var(--muted-foreground);
	}

	.team {
		font-weight: 650;
		color: var(--foreground);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.team.tbd {
		color: var(--muted-foreground);
		font-weight: 500;
	}

	.b-score {
		font-family: var(--font-display);
		font-size: 0.92rem;
		color: var(--foreground);
		font-variant-numeric: tabular-nums;
	}

	.champion-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		gap: 0.3rem;
		padding: 1rem 0.75rem;
		border-radius: 0.75rem;
		border: 1px solid var(--border);
		background: var(--background);
		transition:
			border-color 250ms ease,
			background-color 250ms ease;
	}

	.champion-box.crowned {
		border-color: var(--primary);
		background: color-mix(in srgb, var(--primary) 16%, var(--card));
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 16%, transparent);
	}

	.champion-box :global(.champ-icon) {
		color: var(--muted-foreground);
	}

	.champion-box.crowned :global(.champ-icon) {
		color: var(--accent-ink);
	}

	.champ-name {
		font-family: var(--font-display);
		font-size: 1.05rem;
		color: var(--foreground);
	}

	.champ-sub {
		font-size: 0.72rem;
		color: var(--muted-foreground);
	}

	/* Winners Court ladder */
	.wc-ladder {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 0.65rem;
		flex: 1;
	}

	.wc-court-card {
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		background: var(--background);
		padding: 0.75rem 0.9rem;
		display: grid;
		gap: 0.55rem;
		transition: border-color 220ms ease;
	}

	.wc-court-card.highlighted {
		border-color: var(--primary);
	}

	.wc-court-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.wc-title {
		font-family: var(--font-display);
		font-size: 0.98rem;
		font-weight: 700;
		color: var(--foreground);
	}

	.wc-state {
		font-size: 0.72rem;
		font-weight: 650;
		color: var(--accent-ink);
	}

	.wc-teams {
		display: grid;
		grid-template-columns: 1fr;
		align-items: center;
		gap: 0.35rem;
	}

	@media (min-width: 440px) {
		.wc-teams {
			grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
			gap: 0.5rem;
		}
	}

	.wc-pair {
		display: inline-flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.35rem;
		padding: 0.45rem 0.6rem;
		border-radius: 0.5rem;
		border: 1px solid var(--border);
		background: var(--card);
		font-size: 0.78rem;
		font-weight: 600;
		color: var(--foreground);
		min-width: 0;
	}

	.wc-pair span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.wc-pair strong {
		font-family: var(--font-display);
		font-size: 0.96rem;
		font-variant-numeric: tabular-nums;
		flex-shrink: 0;
	}

	.wc-pair.winner-pair {
		border-color: color-mix(in srgb, var(--primary) 55%, var(--border));
		background: color-mix(in srgb, var(--primary) 10%, var(--card));
	}

	.wc-pair.moving-up {
		border-color: color-mix(in srgb, #16a34a 55%, var(--border));
	}

	.wc-pair.moving-down {
		opacity: 0.72;
	}

	.wc-vs {
		font-size: 0.72rem;
		font-weight: 700;
		color: var(--muted-foreground);
	}

	.wc-swap-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.45rem 0.9rem;
		padding: 0.45rem 0.75rem;
		border-radius: 0.5rem;
		border: 1px dashed var(--border);
		font-size: 0.74rem;
		font-weight: 600;
		color: var(--muted-foreground);
		transition:
			border-color 200ms ease,
			background-color 200ms ease;
	}

	.wc-swap-bar.active-swap {
		border-style: solid;
		border-color: color-mix(in srgb, var(--primary) 45%, var(--border));
		background: color-mix(in srgb, var(--primary) 8%, var(--card));
		color: var(--foreground);
	}

	.swap-up,
	.swap-down {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	/* Story footer & step scrubber */
	.story-footer {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--border);
	}

	.story-caption {
		font-size: 0.78rem;
		line-height: 1.45;
		color: var(--muted-foreground);
	}

	.step-scrubber {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.25rem;
	}

	.step-btn {
		position: relative;
		min-height: 2.1rem;
		padding: 0.25rem 0.35rem;
		border-radius: 0.4rem;
		border: 1px solid var(--border);
		background: var(--background);
		font-size: 0.72rem;
		font-weight: 650;
		color: var(--muted-foreground);
		white-space: nowrap;
		overflow: hidden;
		cursor: pointer;
		transition:
			background-color 150ms ease,
			color 150ms ease,
			border-color 150ms ease;
	}

	.step-label {
		position: relative;
		z-index: 1;
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.step-fill {
		position: absolute;
		inset: 0;
		z-index: 0;
		background: color-mix(in srgb, var(--primary) 16%, transparent);
		border-bottom: 2.5px solid var(--primary);
		transform-origin: left;
		transform: scaleX(0);
		pointer-events: none;
	}

	@media (prefers-reduced-motion: no-preference) {
		.step-fill {
			animation: step-fill var(--beat-duration, 2200ms) linear forwards;
		}

		.step-fill.paused {
			animation-play-state: paused;
		}
	}

	.step-btn.solid-fill .step-fill {
		animation: none;
		transform: scaleX(1);
	}

	@keyframes step-fill {
		from {
			transform: scaleX(0);
		}
		to {
			transform: scaleX(1);
		}
	}

	.step-btn:hover {
		color: var(--foreground);
	}

	.step-btn.done {
		background: color-mix(in srgb, var(--primary) 9%, var(--background));
		color: var(--foreground);
		border-color: color-mix(in srgb, var(--primary) 38%, var(--border));
	}

	.step-btn.active {
		border-color: color-mix(in srgb, var(--primary) 65%, var(--border));
		color: var(--foreground);
		font-weight: 700;
	}

	@media (prefers-reduced-motion: reduce) {
		.console-tab,
		.console-tab-indicator.animated,
		.play-toggle,
		.bracket-match,
		.bracket-slot,
		.champion-box,
		.wc-court-card,
		.wc-swap-bar,
		.step-btn {
			transition: none;
		}

		.step-fill {
			animation: none;
			transform: scaleX(1);
		}
	}
</style>
