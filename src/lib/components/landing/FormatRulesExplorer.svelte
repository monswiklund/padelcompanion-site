<script lang="ts">
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import CheckIcon from '@lucide/svelte/icons/check';
	import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';

	type ModeId = 'americano' | 'mexicano' | 'winners-court' | 'division' | 'bracket';
	type ScoringMode = 'total' | 'race' | 'time';
	type RepeatCap = 0 | 1 | 2 | 99;
	type PairingPattern = 'optimal' | 'oneThree' | 'oneTwo' | 'oneFour';
	type DivisionTiebreaker = 'difference' | 'most_won' | 'shared';

	const MODES: ReadonlyArray<{ id: ModeId; label: string }> = [
		{ id: 'americano', label: 'Americano' },
		{ id: 'mexicano', label: 'Mexicano' },
		{ id: 'winners-court', label: 'Winners Court' },
		{ id: 'division', label: 'Division' },
		{ id: 'bracket', label: 'Bracket' }
	];

	const SCORING_OPTIONS: ReadonlyArray<{ id: ScoringMode; label: string; short: string }> = [
		{ id: 'total', label: 'Total Points', short: '24 pts' },
		{ id: 'race', label: 'Race to', short: 'First to 14' },
		{ id: 'time', label: 'Timed', short: '11m clock' }
	];

	const REPEAT_OPTIONS: ReadonlyArray<{ id: RepeatCap; label: string }> = [
		{ id: 0, label: 'No repeats' },
		{ id: 1, label: 'Max 1x' },
		{ id: 2, label: 'Max 2x' },
		{ id: 99, label: 'Unlimited' }
	];

	const TIEBREAKER_OPTIONS: ReadonlyArray<{ id: DivisionTiebreaker; label: string; full: string }> = [
		{ id: 'difference', label: 'Game Diff', full: 'Game Difference' },
		{ id: 'most_won', label: 'Most Won', full: 'Most Games Won' },
		{ id: 'shared', label: 'Shared', full: 'Shared (Equal)' }
	];

	let activeMode = $state<ModeId>('americano');

	// Americano state
	let americanoTeam = $state<'individual' | 'team'>('individual');
	let americanoScoring = $state<ScoringMode>('total');
	let balanceByLevel = $state(true);

	// Mexicano state
	let mexicanoTeam = $state<'individual' | 'team'>('individual');
	let mexicanoScoring = $state<ScoringMode>('total');
	let maxRepeats = $state<RepeatCap>(1);
	let pairingStrategy = $state<PairingPattern>('optimal');
	let strictStrategy = $state(false);

	// Winners Court state
	let wcTwist = $state(true);

	// Division state
	let divisionScoring = $state<ScoringMode>('total');
	let divisionTiebreaker = $state<DivisionTiebreaker>('difference');

	const tabElements = $state<Record<string, HTMLButtonElement | null>>({});
	let underlineRect = $state<{ left: number; width: number } | null>(null);
	let underlineReady = $state(false);
	let prefersReducedMotion = $state(false);

	function updateUnderline(mode: ModeId = activeMode) {
		const el = tabElements[mode];
		if (!el) return;
		underlineRect = {
			left: el.offsetLeft + 8,
			width: Math.max(16, el.offsetWidth - 16)
		};
	}

	$effect(() => {
		updateUnderline(activeMode);
	});

	onMount(() => {
		prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		updateUnderline();
		const rafId = window.requestAnimationFrame(() => {
			underlineReady = true;
		});
		const handleResize = () => updateUnderline();
		window.addEventListener('resize', handleResize);
		return () => {
			window.cancelAnimationFrame(rafId);
			window.removeEventListener('resize', handleResize);
		};
	});

	function selectMode(mode: ModeId, focusTab = false) {
		activeMode = mode;
		const el = tabElements[mode];
		if (el) {
			if (focusTab) el.focus();
			el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		}
	}

	function handleTabKeydown(event: KeyboardEvent, index: number) {
		let nextIndex = -1;
		if (event.key === 'ArrowRight') {
			nextIndex = (index + 1) % MODES.length;
		} else if (event.key === 'ArrowLeft') {
			nextIndex = (index - 1 + MODES.length) % MODES.length;
		} else if (event.key === 'Home') {
			nextIndex = 0;
		} else if (event.key === 'End') {
			nextIndex = MODES.length - 1;
		}
		if (nextIndex >= 0) {
			event.preventDefault();
			selectMode(MODES[nextIndex].id, true);
		}
	}

	function scoringSentence(mode: ScoringMode): string {
		if (mode === 'race') return 'First side to reach 14 points wins the round.';
		if (mode === 'time') return 'Rounds run on an 11-minute countdown timer with audio cues.';
		return 'Both teams split a fixed 24-point pool every round.';
	}

	const mexicanoPatterns = $derived(
		mexicanoTeam === 'team'
			? ([
					{ id: 'optimal', label: 'Optimal' },
					{ id: 'oneThree', label: '1 vs 3, 2 vs 4' },
					{ id: 'oneTwo', label: '1 vs 2, 3 vs 4' },
					{ id: 'oneFour', label: '1 vs 4, 2 vs 3' }
				] as const)
			: ([
					{ id: 'optimal', label: 'Optimal' },
					{ id: 'oneThree', label: '1&3 vs 2&4' },
					{ id: 'oneTwo', label: '1&2 vs 3&4' },
					{ id: 'oneFour', label: '1&4 vs 2&3' }
				] as const)
	);

	const summary = $derived.by(() => {
		if (activeMode === 'americano') {
			const isTeam = americanoTeam === 'team';
			const formatParam = isTeam ? 'team' : 'americano';
			const scoringObj = SCORING_OPTIONS.find((s) => s.id === americanoScoring)!;
			const href = `/tournament/generator/?format=${formatParam}&scoring=${americanoScoring}${
				!isTeam ? `&balance=${balanceByLevel ? '1' : '0'}` : ''
			}`;

			return {
				headline: isTeam
					? `Team Americano · ${scoringObj.label}`
					: balanceByLevel
						? `Americano · Private 1–10 skill balance`
						: `Americano · Open partner rotation`,
				description: isTeam
					? `Fixed pairs rotate cleanly across opponents so every team meets the field. ${scoringSentence(americanoScoring)}`
					: balanceByLevel
						? `Everyone still partners with everyone while 1–10 ratings tighten each court matchup. Ratings stay on your device and never appear in shared links. ${scoringSentence(americanoScoring)}`
						: `Pure round-robin rotation with equal partner and opponent spread. ${scoringSentence(americanoScoring)}`,
				specs: isTeam
					? ['2–128 fixed teams', 'Booking & rest preview', 'Custom court names']
					: [
							'4–128 players',
							balanceByLevel ? 'Private 1–10 skill levels' : 'Equal rotation',
							'Custom court names'
						],
				ctaLabel: isTeam ? 'Open Team Americano' : 'Open Americano',
				href
			};
		}

		if (activeMode === 'mexicano') {
			const isTeam = mexicanoTeam === 'team';
			const formatParam = isTeam ? 'teamMexicano' : 'mexicano';
			const repeatLabel = REPEAT_OPTIONS.find((r) => r.id === maxRepeats)?.label ?? 'Max 1x';
			const patternLabel =
				mexicanoPatterns.find((p) => p.id === pairingStrategy)?.label ?? 'Optimal';
			const href = `/tournament/generator/?format=${formatParam}&scoring=${mexicanoScoring}&repeats=${maxRepeats}&pairing=${pairingStrategy}${
				pairingStrategy !== 'optimal' && strictStrategy ? '&strict=1' : ''
			}`;

			const patternNote =
				pairingStrategy === 'optimal'
					? `Matchups adapt dynamically to ${repeatLabel.toLowerCase()}.`
					: strictStrategy
						? `Forces ${patternLabel} every round even if pairings repeat.`
						: `Targets ${patternLabel} while honoring the ${repeatLabel.toLowerCase()} cap.`;

			return {
				headline: `${isTeam ? 'Team Mexicano' : 'Mexicano'} · ${repeatLabel} · ${patternLabel}`,
				description: `Live standings seed every next round so top courts tighten as the night goes on. ${patternNote} ${scoringSentence(mexicanoScoring)}`,
				specs: isTeam
					? ['2–128 fixed teams', `Opponents: ${repeatLabel}`, 'Booking & rest preview']
					: ['4–128 players', 'Optional Fixed Pairs', `Partners: ${repeatLabel}`],
				ctaLabel: isTeam ? 'Open Team Mexicano' : 'Open Mexicano',
				href
			};
		}

		if (activeMode === 'winners-court') {
			return {
				headline: wcTwist
					? 'Winners Court · Split partners (Twist)'
					: 'Winners Court · Keep partners paired',
				description: wcTwist
					? 'Court winners step up and losers step down, splitting partners after every round for constant mix-and-climb energy.'
					: 'Court winners climb toward Court 1 together and stay paired whenever both play in the next round.',
				specs: [
					'4–128 players',
					'Fair queue (fewest matches first)',
					'Late player join · Custom court names'
				],
				ctaLabel: 'Open Winners Court',
				href: `/tournament/winners-court/?twist=${wcTwist ? '1' : '0'}`
			};
		}

		if (activeMode === 'division') {
			const scoringObj = SCORING_OPTIONS.find((s) => s.id === divisionScoring)!;
			const tieObj = TIEBREAKER_OPTIONS.find((t) => t.id === divisionTiebreaker)!;
			return {
				headline: `Division & Playoffs · ${scoringObj.label} · ${tieObj.full}`,
				description: `Run seeded divisions (A, B, C...) with courts allocated per group. Equal match points resolve by ${tieObj.full.toLowerCase()} before semifinals and finals.`,
				specs: [
					'4–128 teams · Custom divisions',
					'Courts per division',
					'Auto Semis & Finals'
				],
				ctaLabel: 'Open Division',
				href: `/tournament/division/?scoring=${divisionScoring}&tiebreaker=${divisionTiebreaker}`
			};
		}

		return {
			headline: 'Knockout Bracket · Auto-seeded elimination',
			description:
				'Enter 4–128 players or teams and build a clean single-elimination tree with automatic power-of-two sizing, first-round byes and custom court labels.',
			specs: [
				'Auto 4 / 8 / 16 / 32 / 64 / 128 grid',
				'Automatic first-round byes',
				'Tree & court views · Undo support'
			],
			ctaLabel: 'Open Bracket',
			href: '/tournament/bracket/'
		};
	});
</script>

<section class="explorer" aria-label="Game mode settings explorer">
	<div class="explorer-head">
		<div class="explorer-heading-copy">
			<SlidersHorizontalIcon size={16} class="head-icon" aria-hidden="true" />
			<span>Every mode configures to your night</span>
		</div>

		<div class="tab-scroller">
			<div class="mode-tablist" role="tablist" aria-label="Game mode settings">
				<span
					class="tab-underline"
					class:animated={underlineReady && !prefersReducedMotion}
					style:transform={underlineRect ? `translateX(${underlineRect.left}px)` : undefined}
					style:width={underlineRect ? `${underlineRect.width}px` : undefined}
					style:opacity={underlineRect ? 1 : 0}
					aria-hidden="true"
				></span>
				{#each MODES as mode, idx (mode.id)}
					{@const isSelected = activeMode === mode.id}
					<button
						bind:this={tabElements[mode.id]}
						type="button"
						role="tab"
						id={`rules-tab-${mode.id}`}
						aria-selected={isSelected}
						tabindex={isSelected ? 0 : -1}
						onclick={() => selectMode(mode.id)}
						onkeydown={(e) => handleTabKeydown(e, idx)}
						class="mode-tab"
						class:fallback-underline={isSelected && !underlineRect}
					>
						{mode.label}
					</button>
				{/each}
			</div>
		</div>
	</div>

	{#key activeMode}
		<div
			class="explorer-body"
			role="tabpanel"
			aria-labelledby={`rules-tab-${activeMode}`}
			in:fly={{
				y: prefersReducedMotion ? 0 : 8,
				duration: prefersReducedMotion ? 0 : 260,
				easing: cubicOut
			}}
		>
		<div class="controls-pane">
			{#if activeMode === 'americano'}
				<div class="control-row">
					<span class="control-label">Play as</span>
					<div class="pill-row" role="group" aria-label="Americano team mode">
						<button
							type="button"
							aria-pressed={americanoTeam === 'individual'}
							class:active={americanoTeam === 'individual'}
							onclick={() => (americanoTeam = 'individual')}
						>
							Individual
						</button>
						<button
							type="button"
							aria-pressed={americanoTeam === 'team'}
							class:active={americanoTeam === 'team'}
							onclick={() => (americanoTeam = 'team')}
						>
							Team Mode
						</button>
					</div>
				</div>

				<div class="control-row">
					<span class="control-label">Scoring mode</span>
					<div class="pill-row" role="group" aria-label="Americano scoring mode">
						{#each SCORING_OPTIONS as opt (opt.id)}
							<button
								type="button"
								aria-pressed={americanoScoring === opt.id}
								class:active={americanoScoring === opt.id}
								onclick={() => (americanoScoring = opt.id)}
							>
								<span>{opt.label}</span>
								<small>{opt.short}</small>
							</button>
						{/each}
					</div>
				</div>

				<div class="control-row">
					<span class="control-label">Match balance</span>
					{#if americanoTeam === 'individual'}
						<button
							type="button"
							class="toggle-chip"
							aria-pressed={balanceByLevel}
							onclick={() => (balanceByLevel = !balanceByLevel)}
						>
							<span class="toggle-indicator" class:on={balanceByLevel} aria-hidden="true">
								{#if balanceByLevel}<CheckIcon size={13} />{/if}
							</span>
							<span>Balance by skill level (1–10)</span>
						</button>
					{:else}
						<span class="rule-note"
							>Fixed pairs rotate together against every team. Individual Americano unlocks 1–10
							skill balancing.</span
						>
					{/if}
				</div>
			{:else if activeMode === 'mexicano'}
				<div class="control-row-split">
					<div class="control-row">
						<span class="control-label">Play as</span>
						<div class="pill-row" role="group" aria-label="Mexicano team mode">
							<button
								type="button"
								aria-pressed={mexicanoTeam === 'individual'}
								class:active={mexicanoTeam === 'individual'}
								onclick={() => (mexicanoTeam = 'individual')}
							>
								Individual
							</button>
							<button
								type="button"
								aria-pressed={mexicanoTeam === 'team'}
								class:active={mexicanoTeam === 'team'}
								onclick={() => (mexicanoTeam = 'team')}
							>
								Team Mode
							</button>
						</div>
					</div>

					<div class="control-row">
						<span class="control-label">Scoring mode</span>
						<div class="pill-row" role="group" aria-label="Mexicano scoring mode">
							{#each SCORING_OPTIONS as opt (opt.id)}
								<button
									type="button"
									aria-pressed={mexicanoScoring === opt.id}
									class:active={mexicanoScoring === opt.id}
									onclick={() => (mexicanoScoring = opt.id)}
								>
									{opt.label}
								</button>
							{/each}
						</div>
					</div>
				</div>

				<div class="control-row">
					<span class="control-label">
						{mexicanoTeam === 'team' ? 'Opponent repeats' : 'Partner repeats'}
					</span>
					<div class="pill-row" role="group" aria-label="Repeat cap">
						{#each REPEAT_OPTIONS as rep (rep.id)}
							<button
								type="button"
								aria-pressed={maxRepeats === rep.id}
								class:active={maxRepeats === rep.id}
								onclick={() => (maxRepeats = rep.id)}
							>
								{rep.label}
							</button>
						{/each}
					</div>
				</div>

				<div class="control-row">
					<span class="control-label">Pairing style</span>
					<div class="pill-wrap">
						<div class="pill-row" role="group" aria-label="Mexicano pairing pattern">
							{#each mexicanoPatterns as pat (pat.id)}
								<button
									type="button"
									aria-pressed={pairingStrategy === pat.id}
									class:active={pairingStrategy === pat.id}
									onclick={() => (pairingStrategy = pat.id)}
								>
									{pat.label}
								</button>
							{/each}
						</div>
						{#if pairingStrategy !== 'optimal'}
							<button
								type="button"
								class="toggle-chip"
								aria-pressed={strictStrategy}
								onclick={() => (strictStrategy = !strictStrategy)}
							>
								<span class="toggle-indicator" class:on={strictStrategy} aria-hidden="true">
									{#if strictStrategy}<CheckIcon size={13} />{/if}
								</span>
								<span>Strict Pattern</span>
							</button>
						{/if}
					</div>
				</div>
			{:else if activeMode === 'winners-court'}
				<div class="control-row">
					<span class="control-label">Twist mode</span>
					<div class="pill-row" role="group" aria-label="Winners Court partner rule">
						<button
							type="button"
							aria-pressed={wcTwist === true}
							class:active={wcTwist === true}
							onclick={() => (wcTwist = true)}
						>
							Split Partners
						</button>
						<button
							type="button"
							aria-pressed={wcTwist === false}
							class:active={wcTwist === false}
							onclick={() => (wcTwist = false)}
						>
							Keep Partners
						</button>
					</div>
				</div>

				<ul class="mode-facts">
					<li>
						<strong>Court movement</strong>
						<span>Winners climb toward Court 1 each round; losers step down one court.</span>
					</li>
					<li>
						<strong>Fair queue rotation</strong>
						<span>When courts are full, players with fewer played matches enter next.</span>
					</li>
					<li>
						<strong>Custom court labels</strong>
						<span>Name courts Numbered, Court 1, or custom club court names + late join.</span>
					</li>
				</ul>
			{:else if activeMode === 'division'}
				<div class="control-row">
					<span class="control-label">Scoring mode</span>
					<div class="pill-row" role="group" aria-label="Division scoring mode">
						{#each SCORING_OPTIONS as opt (opt.id)}
							<button
								type="button"
								aria-pressed={divisionScoring === opt.id}
								class:active={divisionScoring === opt.id}
								onclick={() => (divisionScoring = opt.id)}
							>
								<span>{opt.label}</span>
								<small>{opt.short}</small>
							</button>
						{/each}
					</div>
				</div>

				<div class="control-row">
					<span class="control-label">Tiebreaker</span>
					<div class="pill-row" role="group" aria-label="Division tiebreaker">
						{#each TIEBREAKER_OPTIONS as tie (tie.id)}
							<button
								type="button"
								aria-pressed={divisionTiebreaker === tie.id}
								class:active={divisionTiebreaker === tie.id}
								onclick={() => (divisionTiebreaker = tie.id)}
							>
								{tie.label}
							</button>
						{/each}
					</div>
				</div>

				<p class="rule-note">
					Allocate courts separately per division (A, B, C...) with 3/1/0 match points, full
					schedule preview and automatic Semifinals &amp; Finals.
				</p>
			{:else}
				<ul class="mode-facts">
					<li>
						<strong>Auto-seeded tree</strong>
						<span>Supports 4–128 players or teams, auto-sized to 4, 8, 16, 32, 64 or 128 slots.</span>
					</li>
					<li>
						<strong>Automatic first-round byes</strong>
						<span>Byes balance odd roster sizes cleanly so seeded rounds stay aligned.</span>
					</li>
					<li>
						<strong>Tree &amp; court views</strong>
						<span>Switch between the interactive knockout bracket and court cards with Undo.</span>
					</li>
					<li>
						<strong>Court labels &amp; booking estimate</strong>
						<span>Custom court names plus available-court time estimates before you start.</span>
					</li>
				</ul>
			{/if}
		</div>

		<div class="summary-pane">
			<div class="summary-copy">
				<strong class="summary-headline">{summary.headline}</strong>
				<p class="summary-desc">{summary.description}</p>

				<ul class="spec-tags" aria-label="Included mode options">
					{#each summary.specs as spec (spec)}
						<li>{spec}</li>
					{/each}
				</ul>
			</div>

			<a href={summary.href} class="explorer-cta">
				<span>{summary.ctaLabel}</span>
				<ArrowRightIcon size={16} aria-hidden="true" />
			</a>
		</div>
	</div>
	{/key}

	<div class="matchday-strip">
		<span class="strip-title">Also built into matchday</span>
		<p class="strip-items">
			Ranking by Pts · Avg · Wins · Win% · Pts% · Manual rest picker · Late player join · Custom
			court names · Hide standings · TV text scale 350%
		</p>
	</div>
</section>

<style>
	.explorer {
		margin-top: 2.5rem;
		border-radius: 1rem;
		border: 1px solid var(--border);
		background: var(--card);
		overflow: hidden;
	}

	.explorer-head {
		display: flex;
		flex-direction: column;
		border-bottom: 1px solid var(--border);
		background: var(--muted);
	}

	@media (min-width: 960px) {
		.explorer-head {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
			padding-inline: 1.4rem;
		}
	}

	.explorer-heading-copy {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.85rem 1.25rem 0.25rem;
		font-size: 0.82rem;
		font-weight: 650;
		color: var(--muted-foreground);
	}

	@media (min-width: 960px) {
		.explorer-heading-copy {
			padding: 0;
			flex-shrink: 0;
		}
	}

	.explorer-heading-copy :global(.head-icon) {
		color: var(--accent-ink);
		flex-shrink: 0;
	}

	.tab-scroller {
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;
		scroll-snap-type: inline proximity;
	}

	.tab-scroller::-webkit-scrollbar {
		display: none;
	}

	.mode-tablist {
		position: relative;
		display: flex;
		align-items: stretch;
		gap: 0.15rem;
		padding-inline: 0.75rem;
	}

	@media (min-width: 960px) {
		.mode-tablist {
			padding-inline: 0;
			gap: 0.35rem;
		}
	}

	.tab-underline {
		position: absolute;
		bottom: 0;
		left: 0;
		height: 2.5px;
		border-radius: 999px;
		background: var(--primary);
		pointer-events: none;
		will-change: transform, width;
	}

	.tab-underline.animated {
		transition:
			transform 320ms cubic-bezier(0.16, 1, 0.3, 1),
			width 320ms cubic-bezier(0.16, 1, 0.3, 1);
	}

	.mode-tab {
		position: relative;
		flex: none;
		scroll-snap-align: start;
		min-height: 2.85rem;
		padding: 0.65rem 0.85rem;
		font-size: 0.86rem;
		font-weight: 650;
		color: var(--muted-foreground);
		white-space: nowrap;
		cursor: pointer;
		transition: color 150ms ease;
	}

	.mode-tab:hover {
		color: var(--foreground);
	}

	.mode-tab[aria-selected='true'] {
		color: var(--foreground);
	}

	.mode-tab.fallback-underline::after {
		content: '';
		position: absolute;
		inset: auto 0.5rem 0;
		border-block-end: 2.5px solid var(--primary);
	}

	.explorer-body {
		display: grid;
		min-width: 0;
	}

	@media (min-width: 960px) {
		.explorer-body {
			grid-template-columns: minmax(0, 1.18fr) minmax(0, 0.82fr);
		}
	}

	.controls-pane {
		display: flex;
		flex-direction: column;
		gap: 1.05rem;
		padding: 1.35rem 1.25rem;
		min-width: 0;
	}

	@media (min-width: 640px) {
		.controls-pane {
			padding: 1.5rem 1.4rem;
		}
	}

	.control-row-split {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem 1.35rem;
	}

	.control-row {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		min-width: 0;
	}

	.control-label {
		font-size: 0.76rem;
		font-weight: 650;
		color: var(--muted-foreground);
	}

	.pill-wrap {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.65rem;
	}

	.pill-row {
		display: inline-flex;
		flex-wrap: wrap;
		align-self: flex-start;
		padding: 0.2rem;
		gap: 0.2rem;
		border-radius: 0.6rem;
		border: 1px solid var(--border);
		background: var(--muted);
		max-width: 100%;
	}

	.pill-row button {
		display: inline-flex;
		align-items: baseline;
		gap: 0.35rem;
		min-height: 2.75rem;
		padding: 0.4rem 0.65rem;
		border-radius: 0.42rem;
		font-size: 0.8rem;
		font-weight: 650;
		color: var(--muted-foreground);
		cursor: pointer;
		transition:
			background-color 150ms ease,
			color 150ms ease;
	}

	@media (min-width: 640px) {
		.pill-row button {
			padding: 0.4rem 0.78rem;
			font-size: 0.82rem;
		}
	}

	.pill-row button small {
		font-size: 0.74rem;
		font-weight: 500;
		opacity: 0.78;
		font-variant-numeric: tabular-nums;
	}

	.pill-row button:hover {
		color: var(--foreground);
	}

	.pill-row button.active {
		background: var(--primary);
		color: var(--primary-foreground);
	}

	.pill-row button.active small {
		opacity: 0.92;
	}

	.toggle-chip {
		display: inline-flex;
		align-items: center;
		align-self: flex-start;
		gap: 0.55rem;
		min-height: 2.75rem;
		padding: 0.4rem 0.85rem;
		border-radius: 0.6rem;
		border: 1px solid var(--border);
		background: var(--muted);
		font-size: 0.84rem;
		font-weight: 650;
		color: var(--foreground);
		cursor: pointer;
		transition:
			border-color 150ms ease,
			background-color 150ms ease;
	}

	.toggle-chip:hover {
		border-color: var(--primary);
	}

	.toggle-indicator {
		display: inline-grid;
		place-items: center;
		width: 1.15rem;
		height: 1.15rem;
		border-radius: 0.3rem;
		border: 1.5px solid var(--border);
		background: var(--card);
		color: var(--primary-foreground);
		flex-shrink: 0;
		transition:
			background-color 150ms ease,
			border-color 150ms ease;
	}

	.toggle-indicator.on {
		background: var(--primary);
		border-color: var(--primary);
	}

	.rule-note {
		font-size: 0.84rem;
		line-height: 1.5;
		color: var(--muted-foreground);
		max-width: 54ch;
	}

	.mode-facts {
		display: grid;
		gap: 0.65rem;
	}

	.mode-facts li {
		display: flex;
		flex-direction: column;
		gap: 0.12rem;
		padding-top: 0.65rem;
		border-top: 1px solid var(--border);
	}

	.mode-facts li:first-child {
		padding-top: 0;
		border-top: none;
	}

	.mode-facts strong {
		font-size: 0.86rem;
		font-weight: 650;
		color: var(--foreground);
	}

	.mode-facts span {
		font-size: 0.82rem;
		line-height: 1.45;
		color: var(--muted-foreground);
	}

	.summary-pane {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 1.25rem;
		padding: 1.35rem 1.25rem;
		border-top: 1px solid var(--border);
		min-width: 0;
	}

	@media (min-width: 640px) {
		.summary-pane {
			padding: 1.5rem 1.4rem;
		}
	}

	@media (min-width: 960px) {
		.summary-pane {
			border-top: none;
			border-left: 1px solid var(--border);
		}
	}

	.summary-copy {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		min-width: 0;
	}

	.summary-headline {
		font-family: var(--font-display);
		font-size: clamp(1.25rem, 2.2vw, 1.45rem);
		line-height: 1.15;
		color: var(--foreground);
		font-variant-numeric: tabular-nums;
	}

	.summary-desc {
		font-size: 0.88rem;
		line-height: 1.55;
		color: var(--muted-foreground);
	}

	.spec-tags {
		margin-top: 0.25rem;
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem 0.65rem;
		font-size: 0.78rem;
		font-weight: 600;
		color: var(--accent-ink);
	}

	.spec-tags li {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
	}

	.spec-tags li:not(:last-child)::after {
		content: '·';
		color: var(--muted-foreground);
	}

	.explorer-cta {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		align-self: flex-start;
		gap: 0.5rem;
		min-height: 2.85rem;
		padding: 0.65rem 1.2rem;
		border-radius: var(--control-radius);
		background: var(--primary);
		color: var(--primary-foreground);
		font-size: 0.88rem;
		font-weight: 700;
		white-space: nowrap;
		transition: background-color 150ms ease;
	}

	.explorer-cta:hover {
		background: var(--accent-dark);
	}

	.matchday-strip {
		display: flex;
		flex-direction: column;
		gap: 0.25rem 0.9rem;
		padding: 0.9rem 1.25rem;
		border-top: 1px solid var(--border);
		background: var(--muted);
	}

	@media (min-width: 768px) {
		.matchday-strip {
			flex-direction: row;
			align-items: baseline;
			padding-inline: 1.4rem;
		}
	}

	.strip-title {
		font-size: 0.78rem;
		font-weight: 700;
		color: var(--foreground);
		white-space: nowrap;
	}

	.strip-items {
		font-size: 0.78rem;
		line-height: 1.45;
		color: var(--muted-foreground);
	}

	@media (prefers-reduced-motion: reduce) {
		.mode-tab,
		.tab-underline.animated,
		.pill-row button,
		.toggle-chip,
		.toggle-indicator,
		.explorer-cta {
			transition: none;
		}
	}
</style>
