<script lang="ts">
	import { onMount } from 'svelte';
	import PlayerScoreReport from './PlayerScoreReport.svelte';
	import { canReport, currentReportingMatches } from '$lib/tournament/scoring/playerReports';
	import PadelCourt from './PadelCourt.svelte';
	import type { TournamentState } from '$lib/stores/tournament.svelte';
	import { activeTournamentName } from '$lib/tournament/navigation';
	import { getCourtDisplayName } from '$lib/tournament/courtNames';
	import { getRoundName, type BracketMatch } from '$lib/tournament/bracket/bracketGeneration';
	import type { WCSideState } from '$lib/tournament/winnersCourt/winnersCourtCore';

	let {
		state: tournament,
		code,
		errorMessage,
		lastContact
	}: {
		state: TournamentState;
		code: string;
		errorMessage: string;
		lastContact: string;
	} = $props();
	let board: HTMLElement;
	let fullscreenAvailable = $state(false);
	let fullscreen = $state(false);
	const round = $derived(tournament.schedule.at(-1));
	const bracketMatches = $derived((tournament.bracket?.matches ?? []) as BracketMatch[]);
	const bracketRound = $derived(
		bracketMatches.find((m) => !m.isBye && !m.completed)?.round ?? bracketMatches.at(-1)?.round
	);
	const heading = $derived(
		tournament.format === 'bracket' && bracketRound
			? getRoundName(bracketRound, tournament.bracket?.numRounds ?? bracketRound)
			: round?.name ||
					(round
						? 'Round ' + round.number
						: activeTournamentName(tournament.tournamentName, tournament.format))
	);

	const reporting = $derived(currentReportingMatches(tournament));
	let dialog: HTMLDialogElement;
	let reportKey = $state('');
	let playerId = $state('');
	let courtLabel = $state('');
	const selectedMatch = $derived(reporting.find((m) => m.key === reportKey));

	function openReport(key: string, label: string) {
		reportKey = key;
		courtLabel = label;
		playerId = '';
		dialog.showModal();
	}

	const courts = $derived.by(() => {
		if (tournament.format === 'bracket')
			return bracketMatches
				.filter((m) => m.round === bracketRound && !m.isBye)
				.map((m) => ({
					report: reporting.find((r) => r.index === m.id),
					label: 'Match ' + (m.position + 1),
					team1: [{ name: m.team1Name || 'TBD' }],
					team2: [{ name: m.team2Name || 'TBD' }],
					score1: m.score1,
					score2: m.score2
				}));
		if (tournament.format === 'winners-court')
			return Object.entries<WCSideState>(tournament.winnersCourt?.sides ?? {}).flatMap(
				([pool, side]) =>
					side.courts.map((c, index) => ({
						report: reporting.find((r) => r.index === index && r.pool === pool),
						label: `Pool ${pool} · Round ${side.round} · Court ${c.id}`,
						team1: c.team1,
						team2: c.team2,
						score1: c.winner === 1 ? 'Won' : null,
						score2: c.winner === 2 ? 'Won' : null
					}))
			);
		return (round?.matches ?? []).map((m, index) => ({
			report: reporting.find((r) => r.index === index),
			...m,
			label: getCourtDisplayName(tournament, m.court, m.team1[0]?.division)
		}));
	});

	let rotation = $state(0);
	let paused = $state(false);
	const pages = $derived(Math.ceil(courts.length / 4));
	const current = $derived(pages ? rotation % pages : 0);
	const visible = $derived(courts.slice(current * 4, current * 4 + 4));
	$effect(() => {
		if (pages < 2 || paused || reportKey) return;
		const timer = window.setInterval(() => rotation++, 12000);
		return () => window.clearInterval(timer);
	});
	onMount(() => {
		fullscreenAvailable = document.fullscreenEnabled;
		const changed = () => {
			fullscreen = document.fullscreenElement === board;
		};
		document.addEventListener('fullscreenchange', changed);
		return () => document.removeEventListener('fullscreenchange', changed);
	});
	async function toggleFullscreen() {
		try {
			if (fullscreen) await document.exitFullscreen();
			else await board.requestFullscreen();
		} catch {
			fullscreenAvailable = false;
		}
	}
</script>

<section bind:this={board} aria-label="TV scoreboard" class="tv-board" data-theme="dark">
	<header class="tv-header">
		<div>
			{#if heading !== activeTournamentName(tournament.tournamentName, tournament.format)}
				<p class="event-name">
					{activeTournamentName(tournament.tournamentName, tournament.format)}
				</p>
			{/if}
			<h1>{heading}</h1>
		</div>
		<nav aria-label="Display controls">
			{#if pages > 1}
				<button onclick={() => (paused = !paused)}
					>{paused ? 'Resume rotation' : 'Pause rotation'}</button
				>
				<button aria-label="Next courts" onclick={() => rotation++}
					>{current + 1} / {pages} →</button
				>
			{/if}
			{#if fullscreenAvailable}<button onclick={toggleFullscreen}
					>{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</button
				>{/if}
			<a href={'?code=' + encodeURIComponent(code) + '#follow-me'}>Player view</a>
		</nav>
	</header>
	<div role="status" class="signal" class:offline={!!errorMessage}>
		{errorMessage
			? 'Reconnecting · Last update received at ' + lastContact
			: tournament.completedAt
				? 'Tournament finished'
				: round?.completed
					? 'Round complete'
					: 'Live'}
	</div>
	{#if visible.length}
		<div class="boards" class:single={visible.length === 1} class:multiple={visible.length > 2}>
			{#each visible as court}
				<article>
					<div class="court-title">
						<h2>{court.label}</h2>
						{#if court.report && canReport(court.report)}
							<button
								class="report-button"
								onclick={() => openReport(court.report!.key, court.label)}>Report result</button
							>
						{/if}
					</div>
					<PadelCourt team1={court.team1} team2={court.team2}>
						{#snippet control(side)}<strong
								>{(side === 1 ? court.score1 : court.score2) ?? '–'}</strong
							>{/snippet}
					</PadelCourt>
				</article>
			{/each}
		</div>
	{:else}<p class="my-auto text-center text-3xl">Waiting for the next match</p>{/if}
	<dialog
		bind:this={dialog}
		aria-labelledby="report-court"
		onclose={() => {
			reportKey = '';
			playerId = '';
		}}
	>
		<div class="flex items-center justify-between gap-3">
			<h2 id="report-court" class="text-2xl font-bold">{courtLabel}</h2>
			<form method="dialog">
				<button class="control-button control-secondary min-h-11 px-4">Close</button>
			</form>
		</div>
		{#if selectedMatch}
			{#if canReport(selectedMatch) || playerId}
				<fieldset class="my-4">
					<legend class="mb-2 font-semibold">Choose your name or team</legend>
					<div class="flex flex-wrap gap-2">
						{#each [...selectedMatch.team1, ...selectedMatch.team2] as player}
							<button
								class="name-choice"
								aria-pressed={playerId === String(player.id)}
								onclick={() => (playerId = String(player.id))}>{player.name}</button
							>
						{/each}
					</div>
				</fieldset>
			{/if}
			{#if playerId || !canReport(selectedMatch)}
				<PlayerScoreReport {code} {playerId} match={selectedMatch} courtView>
					{#snippet children(reportForm)}{@render reportForm()}{/snippet}
				</PlayerScoreReport>
			{/if}
		{:else if reportKey}<p role="status">This match is closed.</p>{/if}
	</dialog>
</section>

<style>
	:global(html:has(.tv-board)) {
		scrollbar-gutter: auto;
	}
	.tv-board {
		box-sizing: border-box;
		width: 100%;
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
		padding: clamp(1rem, 2.8vw, 4rem);
		background: var(--background);
		color: var(--foreground);
	}
	.court-title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		margin-bottom: 0.55rem;
		min-height: 44px;
	}
	.report-button,
	.name-choice {
		min-height: 44px;
		padding: 0.4rem 0.85rem;
		border: 1px solid var(--border);
		border-radius: 0.45rem;
		font-weight: 650;
		cursor: pointer;
	}
	.report-button {
		background: var(--card);
		color: var(--accent-ink);
		flex-shrink: 0;
	}
	.name-choice[aria-pressed='true']::before {
		content: '✓';
		margin-right: 0.3em;
	}
	.name-choice[aria-pressed='true'] {
		background: var(--ball);
		color: var(--ball-ink);
		border-color: var(--ball);
	}
	dialog {
		margin: auto;
		padding: clamp(1rem, 3vw, 1.75rem);
		width: min(32rem, calc(100% - 1rem));
		max-height: 90dvh;
		overflow: auto;
		background: var(--card);
		color: var(--foreground);
		border: 1px solid var(--border);
		border-radius: 0.8rem;
	}
	dialog::backdrop {
		background: rgb(5 16 36 / 78%);
	}
	.tv-board:fullscreen {
		overflow: auto;
	}
	.tv-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 1rem;
	}
	.event-name {
		color: var(--muted-foreground);
		font-weight: 600;
		font-size: clamp(1rem, 1.5vw, 2rem);
	}
	h1 {
		font: 700 clamp(2.75rem, 5vw, 7rem)/1.05 var(--font-display);
		overflow-wrap: anywhere;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}
	nav :is(a, button) {
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		padding: 0.45rem 0.85rem;
		cursor: pointer;
	}
	nav :is(a, button):hover {
		background: var(--muted);
	}
	.signal {
		display: flex;
		align-items: center;
		gap: 0.6em;
		margin: 1rem 0;
		font-weight: 650;
		font-size: clamp(1rem, 1.4vw, 1.75rem);
	}
	.signal::before {
		content: '';
		width: 0.55em;
		height: 0.55em;
		border-radius: 50%;
		background: var(--ball);
	}
	.signal.offline::before {
		background: var(--warning);
	}
	.boards {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: clamp(1rem, 2vw, 3rem);
		align-content: center;
	}
	.boards.single {
		grid-template-columns: minmax(0, 1fr);
	}
	article {
		min-width: 0;
		container-type: inline-size;
	}
	.court-title h2 {
		font: 650 clamp(1.5rem, 4cqw, 4rem)/1.15 var(--font-display);
		margin: 0;
		overflow-wrap: anywhere;
	}
	article :global(.padel-court) {
		max-height: 62dvh;
		font-size: clamp(1.4rem, 5.8cqw, 5.5rem);
	}
	.multiple article :global(.padel-court) {
		max-height: 29dvh;
	}
	article :global(.court-half) {
		gap: 0.22em;
	}
	article :global(.player) {
		padding: 0.05em 0.3em;
	}
	article :global(.score strong) {
		min-width: 1.45em;
		padding: 0.05em 0.2em;
		font-size: clamp(2.75rem, 12cqw, 10rem);
	}
	.multiple article :global(.padel-court) {
		font-size: clamp(1.4rem, min(5.8cqw, 4.3dvh), 5rem);
	}
	.multiple article :global(.score strong) {
		font-size: clamp(2.75rem, min(12cqw, 9dvh), 10rem);
	}
	@media (max-width: 700px) {
		.boards {
			grid-template-columns: minmax(0, 1fr);
		}
		.tv-header {
			align-items: flex-start;
		}
	}
</style>
