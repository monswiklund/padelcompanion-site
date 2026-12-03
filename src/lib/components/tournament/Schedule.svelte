<script lang="ts">
	import Icons from '$lib/components/Icons.svelte';
	import FullScheduleModal from './FullScheduleModal.svelte';
	import { tournament, type Match } from '$lib/stores/tournament.svelte';
	import { showConfirmModal } from '$lib/tournament/core/modals';
	import { showToast, cn } from '$lib/shared/utils';
	import { showRoundReady } from '$lib/tournament/ui/setup/scheduleGeneration';
	import { launchConfetti } from '$lib/tournament/confetti';
	import { formatEstimatedRoundStart } from '$lib/tournament/ui/components/scheduleTiming';
	import { printTournamentSchedule } from '$lib/tournament/ui/setup/exportShare';
	import { getCourtDisplayName } from '$lib/tournament/courtNames';
	import {
		parseScoreInput,
		validateMatchScore,
		validateRoundScores
	} from '$lib/tournament/scoring/scoreValidation';
	import {
		validQualifierChoices,
		type qualificationTies
	} from '$lib/tournament/scoring/playoffGenerator';
	import { fade } from 'svelte/transition';
	import { tick, type Snippet } from 'svelte';

	import PadelCourt from './PadelCourt.svelte';
	const {
		courtView = false,
		matchControls,
		reportedMatches = {}
	}: {
		courtView?: boolean;
		matchControls: Snippet;
		reportedMatches?: Record<string, string>;
	} = $props();
	const teams = [1, 2] as const;
	const ts = $derived(tournament.state);
	const schedule = $derived(ts.schedule);
	const format = $derived(ts.format);
	const scoreLimit = $derived(ts.scoringMode === 'time' ? 999 : ts.pointsPerMatch);
	const quickPickMax = $derived(
		ts.scoringMode === 'time'
			? Math.min(40, Math.max(24, ts.pointsPerMatch * 2))
			: ts.pointsPerMatch
	);
	const showRestingPlayers = $derived(format !== 'division');
	const allRounds = $derived(ts.allRounds);
	const roundStartedAt = $derived(ts.roundStartedAt);

	let isFullScheduleOpen = $state(false);
	let selectedRoundIdx = $state(0);
	let lastScheduleLength = 0;
	let scoreEdit = $state<{ key: string; match: Match; sourceMatch: Match } | null>(null);
	let restError = $state('');
	let advancing = $state(false);
	let roundHeading = $state<HTMLHeadingElement>();
	let invalidMatch = $state('');
	let qualifierFields = $state<HTMLDivElement>();
	let ties = $state<ReturnType<typeof qualificationTies>>([]);
	let qualifierChoices = $state<(string | number)[]>([]);
	const fixedSchedule = $derived(format === 'americano' || format === 'team');
	const supportsInPlaceEdit = $derived(fixedSchedule || format === 'division');

	// Sync selected round only when rounds are added/removed or selection goes out of bounds.
	$effect(() => {
		const len = schedule.length;
		if (len === 0) {
			lastScheduleLength = 0;
			selectedRoundIdx = 0;
			scoreEdit = null;
			return;
		}
		if (len !== lastScheduleLength || selectedRoundIdx >= len) {
			selectedRoundIdx = len - 1;
			scoreEdit = null;
		}
		const sourceMatch = scoreEdit?.sourceMatch;
		if (sourceMatch && !schedule.some((round) => round.matches.includes(sourceMatch))) {
			scoreEdit = null;
		}
		lastScheduleLength = len;
	});

	function getCourtName(courtNum: number, division?: string | null) {
		return getCourtDisplayName(ts, courtNum, division);
	}

	const nextRoundPreview = $derived(
		format === 'division' && allRounds && schedule.length < allRounds.length
			? allRounds[schedule.length]
			: null
	);

	function handleScoreChange(
		rIdx: number,
		mIdx: number,
		team: 1 | 2,
		val: number | null,
		autoFill = false
	) {
		ties = [];
		qualifierChoices = [];
		const targetRound = schedule[rIdx];
		if (!targetRound?.matches[mIdx]) return;
		const key = `round-${rIdx}-match-${mIdx}`;
		const match = { ...(scoreEdit?.key === key ? scoreEdit.match : targetRound.matches[mIdx]) };

		if (val == null) {
			if (ts.scoringMode === 'total') {
				match.score1 = undefined;
				match.score2 = undefined;
			} else if (team === 1) {
				match.score1 = undefined;
			} else {
				match.score2 = undefined;
			}
		} else {
			if (team === 1) match.score1 = val;
			else match.score2 = val;

			if (ts.scoringMode === 'total') {
				if (team === 1) match.score2 = ts.pointsPerMatch - val;
				else match.score1 = ts.pointsPerMatch - val;
			} else if (ts.scoringMode === 'race') {
				if (val === ts.pointsPerMatch) {
					if (team === 1 && match.score2 === ts.pointsPerMatch) match.score2 = undefined;
					if (team === 2 && match.score1 === ts.pointsPerMatch) match.score1 = undefined;
				} else if (autoFill) {
					if (team === 1 && match.score2 == null) match.score2 = ts.pointsPerMatch;
					if (team === 2 && match.score1 == null) match.score1 = ts.pointsPerMatch;
				}
			}
		}

		if (targetRound.completed && supportsInPlaceEdit) {
			scoreEdit = { key, match, sourceMatch: targetRound.matches[mIdx] };
		} else {
			tournament.updateMatchScore(rIdx, mIdx, match);
		}
	}

	function handleRaceBlur(rIdx: number, mIdx: number, team: 1 | 2, rawValue: string) {
		if (ts.scoringMode !== 'race') return;
		const score = parseScoreInput(rawValue, scoreLimit);
		if (score == null || score >= ts.pointsPerMatch) return;
		const key = `round-${rIdx}-match-${mIdx}`;
		const match = scoreEdit?.key === key ? scoreEdit.match : schedule[rIdx]?.matches[mIdx];
		if (!match) return;
		const otherScore = team === 1 ? match.score2 : match.score1;
		if (otherScore == null) {
			handleScoreChange(rIdx, mIdx, team, score, true);
		}
	}

	async function handleCompleteRound(rIdx: number) {
		if (advancing || rIdx !== schedule.length - 1 || ts.completedAt) return;
		const round = schedule[rIdx];
		const errors = validateRoundScores(round, {
			scoringMode: ts.scoringMode,
			pointsPerMatch: ts.pointsPerMatch
		});
		if (errors.length > 0) {
			const index = round.matches.findIndex((match) =>
				validateMatchScore(match, {
					scoringMode: ts.scoringMode,
					pointsPerMatch: ts.pointsPerMatch,
					requireWinner: round.name === 'Semifinal' || round.name === 'Final'
				})
			);
			if (index < 0) {
				showToast(errors[0], 'error');
				return;
			}
			const match = round.matches[index];
			const court = getCourtName(
				match.court,
				format === 'division' ? match.team1[0]?.division : null
			);
			invalidMatch = `score-${rIdx}-${index}`;
			showToast(
				match.score1 == null || match.score2 == null
					? `Enter the score for ${court}`
					: `Check the score for ${court}`,
				'error'
			);
			await tick();
			const inputs = document.getElementById(invalidMatch)?.querySelectorAll('input');
			inputs?.[match.score1 != null && match.score2 == null ? 1 : 0]?.focus();
			return;
		}
		advancing = true;
		try {
			// Paint the busy button before computing a large draw on the main thread.
			await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
			if (rIdx !== schedule.length - 1 || ts.completedAt || round !== schedule[rIdx]) return;
			const result = tournament.completeRound(qualifierChoices);
			if (!result.ok) {
				if (result.ties) {
					ties = result.ties;
					qualifierChoices = [];
					await tick();
					qualifierFields?.querySelector('input')?.focus();
				}
				showToast(
					result.errors?.[0] || 'Could not finish the round. Check the scores and try again.',
					'error'
				);
				return;
			}
			ties = [];
			qualifierChoices = [];
			invalidMatch = '';
			restError = '';
			const completed = `${round.name || 'Round ' + round.number} complete`;
			const next = schedule[rIdx + 1];
			if (next) {
				showRoundReady(next, completed);
				await tick();
				roundHeading?.focus({ preventScroll: true });
				roundHeading?.scrollIntoView({ block: 'center', behavior: 'instant' });
			} else showToast(completed, 'success');
			if (round.name === 'Final') launchConfetti();
		} catch (error) {
			console.error('Could not advance the round', error);
			showToast('Could not finish the round. Check the schedule and try again.', 'error');
		} finally {
			advancing = false;
		}
	}

	function handleEditRound(rIdx: number, mIdx: number) {
		ties = [];
		qualifierChoices = [];
		const key = `round-${rIdx}-match-${mIdx}`;

		if (supportsInPlaceEdit) {
			tournament.editRound(rIdx, mIdx, { keepLaterRounds: true });
			const sourceMatch = schedule[rIdx].matches[mIdx];
			scoreEdit = { key, match: { ...sourceMatch }, sourceMatch };
			showToast(`Editing Round ${rIdx + 1}, Match ${mIdx + 1}`, 'info');
			return;
		}

		const laterRoundsCount = Math.max(0, schedule.length - 1 - rIdx);
		if (laterRoundsCount > 0) {
			showConfirmModal(
				'Edit past round?',
				`Re-opening Round ${rIdx + 1} will clear ${laterRoundsCount} later ${laterRoundsCount === 1 ? 'round' : 'rounds'} and recalculate standings from Round ${rIdx + 1}.`,
				'Re-open round',
				() => {
					tournament.editRound(rIdx, mIdx);
					showToast(`Round ${rIdx + 1} re-opened. Match ${mIdx + 1} is ready to edit`, 'info');
				},
				true
			);
			return;
		}

		tournament.editRound(rIdx, mIdx);
		showToast(`Round ${rIdx + 1} re-opened. Match ${mIdx + 1} is ready to edit`, 'info');
	}

	function finishInPlaceEdit(rIdx: number, mIdx: number) {
		const round = schedule[rIdx];
		const match = scoreEdit?.match;
		if (!round || !match) {
			scoreEdit = null;
			return;
		}
		const issue = validateMatchScore(match, {
			scoringMode: ts.scoringMode,
			pointsPerMatch: ts.pointsPerMatch,
			requireWinner: round.name === 'Semifinal' || round.name === 'Final'
		});
		if (issue) {
			invalidMatch = `score-${rIdx}-${mIdx}`;
			showToast(
				issue === 'missing score' ? 'Enter both teams’ scores before saving.' : issue,
				'error'
			);
			return;
		}
		tournament.editMatchScoreInPlace(rIdx, mIdx, match);
		invalidMatch = '';
		scoreEdit = null;
		showToast(`Round ${rIdx + 1} score updated`, 'success');
	}

	function handleToggleBye(playerId: string) {
		const newByes = ts.manualByes.includes(playerId)
			? ts.manualByes.filter((id) => id !== playerId)
			: [...ts.manualByes, playerId];
		restError = '';
		if (newByes.length > ts.manualByes.length) {
			const available = ts.players.filter((p) => !newByes.includes(p.id));
			if (available.length < (format === 'team' || format === 'teamMexicano' ? 2 : 4)) {
				restError = 'Keep enough participants available for at least one match.';
				return;
			}
			if (
				fixedSchedule &&
				!allRounds
					?.slice(schedule.length)
					.some((round) =>
						round.matches.some((match) =>
							[...match.team1, ...match.team2].every((p) => !newByes.includes(p.id))
						)
					)
			) {
				restError =
					'Every remaining fixture needs someone in this selection. Choose fewer participants to rest.';
				return;
			}
		}
		tournament.updateField('manualByes', newByes);
	}

	function getRoundMetaLabel(round: any, idx: number) {
		if (!round.completed && !ts.completedAt) {
			return `Estimated start: ${formatEstimatedRoundStart(ts, idx)}`;
		}
		if (round.durationSeconds == null) {
			return 'FINISHED';
		}
		return `FINISHED · ${Math.round(round.durationSeconds / 60)} MIN`;
	}

	function handlePrintSchedule() {
		const opened = printTournamentSchedule(ts as any) as unknown;
		if (opened === false) {
			showToast('Allow pop-ups in your browser to print the schedule.', 'error');
		}
	}
</script>

<div class="relative z-10 w-full font-sans select-none">
	<!-- Round Switcher Tabs (Minimal & Borderless) -->
	<div
		class="mb-4 flex scrollbar-none items-center gap-2 overflow-x-auto border-b border-border pb-4"
	>
		{#each schedule as round, idx (round.number ?? idx)}
			{@const isActiveRound = idx === schedule.length - 1}
			{@const isSelected = idx === selectedRoundIdx}
			<button
				type="button"
				aria-pressed={isSelected}
				aria-current={isActiveRound ? 'step' : undefined}
				onclick={() => {
					selectedRoundIdx = idx;
					scoreEdit = null;
				}}
				class={cn(
					'flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold tracking-normal transition-all duration-200',
					isSelected
						? 'bg-mint text-foreground shadow-sm shadow-foreground/5'
						: 'border border-border bg-foreground/[0.02] text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground'
				)}
			>
				{round.name || `Round ${round.number}`}
				{#if isActiveRound && !round.completed && !ts.completedAt}
					<span class="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-accent"></span>
				{:else if round.completed}
					<span class="inline-block text-xs font-bold text-success"
						><Icons name="check" size={16} /></span
					>
				{/if}
			</button>
		{/each}
		{#if schedule.length > 0}
			<button
				type="button"
				onclick={handlePrintSchedule}
				class="control-button control-secondary ml-auto min-h-[44px] shrink-0 cursor-pointer rounded-lg border border-border bg-foreground/[0.02] px-4 py-2.5 text-xs font-semibold tracking-normal text-muted-foreground transition-all duration-200 hover:bg-foreground/[0.05] hover:text-foreground"
			>
				Print schedule
			</button>
		{/if}
	</div>

	{#if schedule[selectedRoundIdx]}
		{@const round = schedule[selectedRoundIdx]}
		{@const idx = selectedRoundIdx}
		{@const scoring = {
			scoringMode: ts.scoringMode,
			pointsPerMatch: ts.pointsPerMatch,
			requireWinner: round.name === 'Semifinal' || round.name === 'Final'
		}}
		{@const nextMissing = round.matches.findIndex((match) => !!validateMatchScore(match, scoring))}
		{@const ready = nextMissing < 0 && validateRoundScores(round, ts).length === 0}
		{@const isActiveRound = idx === schedule.length - 1}

		<div class="animate-fade-in space-y-8" transition:fade={{ duration: 250 }}>
			<!-- Round Info Banner -->
			<div
				class="flex flex-col items-start justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-center"
			>
				<div class="space-y-1">
					<div class="flex items-center gap-3">
						<h3
							bind:this={roundHeading}
							tabindex="-1"
							class="font-display text-3xl leading-none font-semibold tracking-normal text-foreground"
						>
							{round.name || `Round ${round.number}`}
						</h3>

						{#if !round.completed && !ts.completedAt && !roundStartedAt && isActiveRound}
							<button
								type="button"
								class="control-button control-primary flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs font-semibold tracking-normal text-background shadow-sm transition-all active:scale-95"
								onclick={(e) => {
									e.stopPropagation();
									tournament.updateField('roundStartedAt', Date.now());
									showToast(`${round.name || 'Round ' + round.number} started`, 'success');
								}}
							>
								<Icons name="play" size={16} /> START ROUND
							</button>
						{/if}
					</div>
					<p class="text-xs leading-normal font-semibold tracking-normal text-muted-foreground">
						{getRoundMetaLabel(round, idx)}
					</p>
				</div>

				<div class="flex items-center gap-2">
					{#if round.completed || ts.completedAt}
						<span
							class="flex items-center gap-2 rounded-md border border-success/10 bg-mint/5 px-3 py-1.5 text-xs font-semibold tracking-normal text-success"
						>
							<div class="h-1.5 w-1.5 rounded-full bg-mint"></div>
							COMPLETED
						</span>
					{:else if roundStartedAt && isActiveRound}
						<span
							class="flex items-center gap-2 rounded-md border border-accent/15 bg-accent/5 px-3 py-1.5 text-xs font-semibold tracking-normal text-accent-ink"
						>
							<div class="h-1.5 w-1.5 rounded-full bg-accent"></div>
							In progress
						</span>
					{:else}
						<span
							class="flex items-center gap-2 rounded-md border border-border bg-foreground/[0.02] px-3 py-1.5 text-xs font-semibold tracking-normal text-muted-foreground"
						>
							<div class="h-1.5 w-1.5 rounded-full bg-foreground/20"></div>
							STANDBY
						</span>
					{/if}
				</div>
			</div>

			<!-- Resting Players (if any) -->
			{#if showRestingPlayers && round.byes && round.byes.length > 0}
				<div
					class="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-foreground/[0.02] p-4 text-xs"
				>
					<span
						class="mr-2 flex items-center gap-1.5 font-semibold tracking-normal text-muted-foreground"
					>
						Resting Players:
					</span>
					<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
						{#each round.byes as p, bIdx (p.id)}
							{#if bIdx > 0}
								<span class="text-muted-foreground select-none">•</span>
							{/if}
							<span
								class="rounded border border-border bg-foreground/[0.04] px-2 py-0.5 font-semibold text-foreground"
							>
								{p.name}
							</span>
						{/each}
					</div>
				</div>
			{/if}

			{#if !round.completed && !ts.completedAt}
				{@const scoredCount = round.matches.filter((m) => !validateMatchScore(m, scoring)).length}
				{@const totalMatches = round.matches.length}
				{@const progressRatio = totalMatches > 0 ? scoredCount / totalMatches : 0}
				<div class="round-progress" class:all-ready={ready} aria-live="polite">
					<div class="round-progress-lead">
						<span class="round-progress-count">{scoredCount}/{totalMatches}</span>
						{#if nextMissing >= 0}
							{@const next = round.matches[nextMissing]}
							<span>Next result</span><a href={'#score-' + idx + '-' + nextMissing}
								><span
									>{getCourtName(
										next.court,
										format === 'division' ? next.team1[0]?.division : null
									)}</span
								> <span aria-hidden="true">↓</span></a
							>
						{:else if ready}<span>All results entered</span><a href="#finish-round"
								>Finish this round <span aria-hidden="true">↓</span></a
							>
						{:else}<span>Review this round before finishing.</span>{/if}
					</div>
					<div class="round-progress-track" aria-hidden="true">
						<div style:transform={`scaleX(${progressRatio})`}></div>
					</div>
				</div>
			{/if}
			<!-- Active Matches Display (Television Scoreboard Grid) -->
			<div class="match-grid grid items-start gap-4">
				{#each round.matches as savedMatch, mIdx (`${idx}-${savedMatch.court}-${mIdx}`)}
					{@const matchKey = `round-${idx}-match-${mIdx}`}
					{@const isSelectedMatch = ts.ui.selectedMatchId === matchKey}
					{@const isInPlaceEditing =
						!ts.completedAt &&
						Boolean(round.completed) &&
						supportsInPlaceEdit &&
						scoreEdit?.key === matchKey}
					{@const match = isInPlaceEditing && scoreEdit ? scoreEdit.match : savedMatch}
					{@const matchDivision =
						format === 'division' ? (match.team1[0] as any)?.division || 'A' : null}
					{@const editable = (!round.completed || isInPlaceEditing) && !ts.completedAt}
					{@const issue = validateMatchScore(match, scoring)}
					{@const isReportedLive = Boolean(reportedMatches[matchKey])}
					{@const matchWinner =
						!issue && match.score1 != null && match.score2 != null
							? match.score1 > match.score2
								? 1
								: match.score2 > match.score1
									? 2
									: null
							: null}
					{@const errorId =
						invalidMatch === `score-${idx}-${mIdx}` && issue ? `error-${idx}-${mIdx}` : undefined}
					<article
						class="match-sheet"
						class:selected={isSelectedMatch}
						class:scored={editable && !issue}
						class:reported={isReportedLive}
						id={'score-' + idx + '-' + mIdx}
					>
						<header>
							<h4>
								{getCourtName(match.court, matchDivision)}{#if matchDivision}
									· Division {matchDivision}{/if}
							</h4>
							<div class="sheet-badges">
								{#if isReportedLive}
									<span class="reported-live">Reported live</span>
								{/if}
								<span
									class:pending={editable && !!issue}
									class:entered={editable && !issue}
									>{editable ? (issue ? 'Awaiting result' : 'Result entered') : 'Final score'}</span
								>
							</div>
						</header>
						{#snippet scoreField(team: 1 | 2)}
							{@const value = team === 1 ? match.score1 : match.score2}
							{#if editable}
								<input
									class="control-score"
									aria-invalid={errorId && (issue !== 'missing score' || value == null)
										? true
										: undefined}
									aria-describedby={errorId}
									type="text"
									inputmode="numeric"
									pattern="[0-9]*"
									enterkeyhint="done"
									aria-label={`${round.name || 'Round ' + round.number} match ${mIdx + 1} team ${team} score`}
									placeholder={courtView ? '–' : 'Enter'}
									value={value ?? ''}
									onfocus={(e) => e.currentTarget.select()}
									onkeydown={(e) => {
										if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
									}}
									oninput={(e) => {
										const el = e.currentTarget;
										const score = parseScoreInput(el.value, scoreLimit);
										if (score === null && el.value.trim()) {
											el.value = value == null ? '' : String(value);
											showToast('Scores must be whole numbers', 'error');
											return;
										}
										if (score !== null && el.value.trim() !== String(score)) {
											el.value = String(score);
										}
										handleScoreChange(idx, mIdx, team, score, false);
									}}
									onblur={(e) => handleRaceBlur(idx, mIdx, team, e.currentTarget.value)}
								/>
							{:else}
								<strong class="final-score">{value ?? '–'}</strong>
							{/if}
						{/snippet}
						{#if courtView}
							<PadelCourt
								team1={match.team1}
								team2={match.team2}
								winner={matchWinner}
								control={scoreField}
							/>
						{:else}
							{#each teams as team (team)}
								<div class="team-line">
									<span class="team-names"
										>{(team === 1 ? match.team1 : match.team2).map((p) => p.name).join(' · ')}</span
									>
									{#if editable}
										<label class="score-entry"><span>Points</span>{@render scoreField(team)}</label>
									{:else}
										{@render scoreField(team)}
									{/if}
								</div>
							{/each}
						{/if}
						{#if errorId}<p id={errorId} class="py-2 text-sm text-destructive">
								{issue === 'missing score' ? 'Enter both teams’ scores.' : issue}
							</p>{/if}
						{#if editable}
							<details class="score-choices">
								<summary>Pick a score</summary>
								{#each teams as team (team)}
									<fieldset>
										<legend
											>{(team === 1 ? match.team1 : match.team2)
												.map((p) => p.name)
												.join(' · ')}</legend
										>
										<div class="choice-grid">
											{#each Array.from({ length: quickPickMax + 1 }, (_, i) => i) as points (points)}
												<button
													type="button"
													class="control-secondary"
													onclick={(e) => {
														handleScoreChange(idx, mIdx, team, points, true);
														const details = e.currentTarget.closest('details');
														if (details) {
															details.open = false;
															details.querySelector('summary')?.focus();
														}
													}}>{points}</button
												>
											{/each}
										</div>
									</fieldset>
								{/each}
							</details>
							{#if isInPlaceEditing}
								<button
									type="button"
									class="control-button control-secondary mt-2 min-h-11"
									onclick={() => finishInPlaceEdit(idx, mIdx)}>Done editing</button
								>
							{/if}
						{:else if !ts.completedAt}
							<button
								type="button"
								class="control-button control-ghost min-h-11"
								onclick={() => handleEditRound(idx, mIdx)}>Edit Result</button
							>
						{/if}
					</article>
				{/each}
			</div>

			{@render matchControls()}

			<!-- Rest Rotation (Manual Byes) & Completion Panel (Only for Active Round) -->
			{#if !round.completed && !ts.completedAt && isActiveRound}
				<div class="flex flex-col gap-5 border-t border-border pt-5">
					{#if format !== 'division' && (!fixedSchedule || (allRounds && schedule.length < allRounds.length))}
						<div class="space-y-4">
							<div class="flex items-center justify-between">
								<div class="space-y-0.5">
									<h4 class="text-xs font-semibold tracking-normal text-foreground">
										Rest Rotation
									</h4>
									<p class="text-xs tracking-normal text-muted-foreground">
										{fixedSchedule
											? 'Selected participants rest next round. Their fixtures move to a later round.'
											: 'Choose who rests next round.'}
									</p>
								</div>
								<span class="text-xs font-semibold tracking-normal text-accent-ink">
									{ts.manualByes.length} selected
								</span>
							</div>

							<div class="flex flex-wrap gap-2">
								{#each ts.leaderboard as p (p.id)}
									<button
										type="button"
										class={cn(
											'min-h-[48px] min-w-0 cursor-pointer rounded-md border px-4 py-2.5 text-xs font-semibold tracking-normal transition-all',
											ts.manualByes.includes(p.id)
												? 'border-foreground bg-mint text-foreground shadow-sm'
												: 'border-border bg-foreground/[0.02] text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground'
										)}
										aria-pressed={ts.manualByes.includes(p.id)}
										onclick={() => handleToggleBye(p.id)}
									>
										{p.name}
										<span
											class={cn(
												'ml-1.5 text-xs font-normal',
												ts.manualByes.includes(p.id)
													? 'text-foreground/80'
													: 'text-muted-foreground'
											)}>({p.byeCount || 0})</span
										>
									</button>
								{/each}
							</div>
							{#if restError}<p role="alert" class="text-sm font-semibold text-destructive">{restError}</p>{/if}
						</div>
					{/if}

					{#if ties.length}
						<div
							bind:this={qualifierFields}
							class="space-y-4 rounded-xl border border-border p-4"
							style="order:-2"
						>
							<h3 class="font-semibold">Semifinal qualification</h3>
							{#each ties as tie (tie.division)}
								<fieldset>
									<legend
										>Division {tie.division} · Choose {tie.places} of the {tie.teams.length} tied teams</legend
									>
									{#each tie.teams as team (team.id)}
										<label class="flex min-h-11 items-center gap-3 break-words">
											<input type="checkbox" value={team.id} bind:group={qualifierChoices} />
											{team.name}
										</label>
									{/each}
								</fieldset>
							{/each}
						</div>
					{/if}
					<!-- Complete Button -->
					<button
						id="finish-round"
						disabled={advancing ||
							(ties.length > 0 && !validQualifierChoices(ties, qualifierChoices))}
						style="order:-1"
						type="button"
						class={cn(
							'control-button control-primary w-full cursor-pointer rounded-xl border-0 py-4 font-display text-base font-semibold tracking-normal shadow-sm shadow-foreground/5 transition-all duration-200 active:scale-[0.99]',
							ready && !advancing
								? 'ready-to-finish bg-primary text-primary-foreground'
								: 'bg-foreground text-background'
						)}
						onclick={(event) => {
							if (event.detail < 2) void handleCompleteRound(idx);
						}}
						aria-busy={advancing}
					>
						{#if advancing}
							{#if nextRoundPreview?.name}
								Starting {nextRoundPreview.name.toLowerCase()}…
							{:else if !round.name && (!fixedSchedule || idx + 1 < (allRounds?.length ?? 0))}
								Starting round {round.number + 1}…
							{:else}
								Finishing round…
							{/if}
						{:else if ties.length}
							Confirm qualifiers and start semifinals
						{:else if round.name === 'Final'}
							Finish final round
						{:else if round.name === 'Semifinal'}
							Finish semifinal round
						{:else}
							Finish round {round.number}
						{/if}
					</button>
				</div>
			{/if}
		</div>
	{:else}
		{@render matchControls()}
	{/if}

	<!-- View Full Schedule Matrix Link (Division Only) -->
	{#if format === 'division' && allRounds && allRounds.length > 0}
		<div class="mt-16 text-center">
			<button
				type="button"
				onclick={() => (isFullScheduleOpen = true)}
				class="min-h-[44px] cursor-pointer border-0 border-b border-border bg-transparent px-3 pb-1 text-xs font-semibold tracking-normal text-muted-foreground transition-all hover:text-foreground"
			>
				View Full Schedule Matrix
			</button>
		</div>
	{/if}

	<FullScheduleModal isOpen={isFullScheduleOpen} onClose={() => (isFullScheduleOpen = false)} />
</div>

<style>
	.match-sheet {
		min-width: 0;
		padding: 0 1rem 0.25rem;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 0.45rem;
		transition:
			border-color 180ms ease,
			box-shadow 200ms ease;
	}
	.match-sheet.scored {
		border-color: color-mix(in srgb, var(--success) 45%, var(--border));
	}
	.match-sheet.reported {
		border-color: var(--success);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--success) 25%, transparent);
	}
	.match-sheet.selected,
	.match-sheet:target {
		outline: 2px solid var(--ring);
		outline-offset: 2px;
	}
	.match-sheet header,
	.team-line {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
	}
	.match-sheet header {
		padding: 0.75rem 0;
		border-bottom: 1px solid var(--border);
		flex-wrap: wrap;
	}
	.sheet-badges {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		flex-wrap: wrap;
	}
	.match-sheet h4,
	.round-progress a,
	.round-progress a span,
	.team-names {
		min-width: 0;
		max-width: 100%;
		overflow-wrap: anywhere;
	}
	.match-sheet h4 {
		font: 700 1.4em/1.1 var(--font-display);
	}
	.match-sheet header span,
	.round-progress {
		font-size: 0.78rem;
		font-weight: 650;
	}
	.match-sheet header span {
		color: var(--muted-foreground);
	}
	.match-sheet .pending {
		color: var(--ball-ink);
		background: var(--ball);
		padding: 0.2rem 0.45rem;
		border-radius: 0.2rem;
	}
	.match-sheet .entered {
		color: var(--success-foreground);
		background: var(--success);
		padding: 0.2rem 0.45rem;
		border-radius: 0.2rem;
	}
	.match-sheet .reported-live {
		color: var(--success);
		border: 1px solid color-mix(in srgb, var(--success) 45%, transparent);
		padding: 0.16rem 0.4rem;
		border-radius: 999px;
		font-size: 0.7rem;
	}
	.team-line {
		flex-wrap: wrap;
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--border);
	}
	.team-line:last-child {
		border-bottom: 0;
	}
	.team-names {
		font-size: 1.12em;
		line-height: 1.25;
		font-weight: 650;
	}
	.score-entry {
		margin-inline-start: auto;
		max-width: 100%;
		display: grid;
		flex: none;
		gap: 0.2rem;
		font: 600 0.8125rem/1.25 var(--font-sans);
		color: var(--secondary-foreground);
	}
	.score-entry input {
		width: max(5rem, 2.2em);
		max-width: 100%;
		height: max(3rem, 1.3em);
		border: 2px solid var(--muted-foreground);
		background: var(--input);
		color: var(--foreground);
		caret-color: var(--foreground);
		text-align: center;
		font: 700 calc(1.875rem * var(--match-scale))/1 var(--font-display);
	}
	.score-entry input::placeholder {
		color: var(--muted-foreground);
		font: 500 1rem/1 var(--font-sans);
	}
	.score-entry input:focus {
		border-color: var(--primary);
		outline: 3px solid var(--ring);
		outline-offset: 2px;
	}

	.final-score {
		flex: none;
		min-width: 3.4rem;
		margin-inline-start: auto;
		text-align: center;
		font-size: 2em;
	}
	.final-score {
		font-family: var(--font-display);
	}
	.score-choices summary {
		display: flex;
		align-items: center;
		min-height: 44px;
		width: fit-content;
		color: var(--accent-ink);
		font-size: 0.8rem;
		font-weight: 650;
	}
	.score-choices summary::after {
		content: '+';
		margin-left: 0.5rem;
	}
	.score-choices[open] summary::after {
		content: '−';
	}
	.score-choices fieldset {
		margin-bottom: 0.8rem;
	}
	.score-choices legend {
		font-size: 0.8rem;
		font-weight: 650;
		margin-bottom: 0.3rem;
	}
	.choice-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
		gap: 0.25rem;
	}
	.choice-grid button {
		min-height: 44px;
	}
	.round-progress {
		position: relative;
		overflow: hidden;
		padding: 0 0.85rem 3px;
		border-left: 3px solid var(--primary);
		background: var(--mint);
	}
	.round-progress.all-ready {
		border-left-color: var(--success);
	}
	.round-progress-lead {
		display: flex;
		width: 100%;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.1rem 0.75rem;
	}
	.round-progress-count {
		padding: 0.15rem 0.45rem;
		border-radius: 999px;
		background: var(--card);
		border: 1px solid var(--border);
		color: var(--foreground);
		font-size: 0.72rem;
		font-variant-numeric: tabular-nums;
	}
	.round-progress a {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 44px;
		margin-inline-start: auto;
		color: var(--accent-ink);
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.round-progress-track {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 3px;
		background: color-mix(in srgb, var(--foreground) 10%, transparent);
	}
	.round-progress-track > div {
		width: 100%;
		height: 100%;
		transform-origin: left;
		background: var(--primary);
		transition:
			transform 240ms cubic-bezier(0.16, 1, 0.3, 1),
			background-color 200ms ease;
	}
	.round-progress.all-ready .round-progress-track > div {
		background: var(--success);
	}
	@media (prefers-reduced-motion: no-preference) {
		:global(#finish-round.ready-to-finish:hover:not(:disabled)) {
			transform: translateY(-1px);
		}
	}

	.match-grid {
		grid-template-columns: 1fr;
		font-size: calc(1rem * var(--match-scale));
	}

	/* Hide scrollbar for Chrome, Safari and Opera */
	.scrollbar-none::-webkit-scrollbar {
		display: none;
	}
	/* Hide scrollbar for IE, Edge and Firefox */
	.scrollbar-none {
		-ms-overflow-style: none; /* IE and Edge */
		scrollbar-width: none; /* Firefox */
	}
</style>
