<script lang="ts">
	import PlayoffStandings from '$lib/components/tournament/PlayoffStandings.svelte';
	import BracketView from '$lib/components/tournament/BracketView.svelte';
	import WinnersCourtView from '$lib/components/tournament/WinnersCourtView.svelte';
	import TournamentTV from '$lib/components/tournament/TournamentTV.svelte';
	import PadelCourt from '$lib/components/tournament/PadelCourt.svelte';
	import CourtViewSwitch from '$lib/components/tournament/CourtViewSwitch.svelte';
	import PlayerScoreReport from '$lib/components/tournament/PlayerScoreReport.svelte';
	import {
		canReport,
		currentReportingMatches,
		playsMatch,
		reportError,
		type ScoreReport
	} from '$lib/tournament/scoring/playerReports';
	import { followPlayer } from '$lib/tournament/followPlayer';
	import type { TournamentState } from '$lib/stores/tournament.svelte';
	import {
		rankedStandings,
		standingMetric,
		rankingLabels
	} from '$lib/tournament/scoring/playerStats';
	import { StorageService } from '$lib/shared/storage';
	import { createId } from '$lib/shared/utils';
	import { page } from '$app/state';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { tournament } from '$lib/stores/tournament.svelte';
	import { CloudService } from '$lib/tournament/sync/cloud';
	import { showConfirmModal } from '$lib/tournament/core/modals';
	import {
		activeTournamentName,
		getTournamentStorageKey,
		getTournamentRoute
	} from '$lib/tournament/navigation';
	import { getCourtDisplayName } from '$lib/tournament/courtNames';
	import Button from '$lib/components/ui/Button.svelte';
	import { fade } from 'svelte/transition';
	import { tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';

	let courtView = $state(false);
	const wideScreen = new MediaQuery('(min-width: 48rem)');
	let followExpanded = $state(false);
	const followVisible = $derived(!wideScreen.current || followExpanded);
	const POLL_MS = 4000;
	const shareCode = $derived(
		browser ? page.url.searchParams.get('code')?.trim().toUpperCase() : ''
	);

	let status = $state<'loading' | 'ready' | 'error'>('loading');
	let errorMessage = $state('');
	let liveState = $state<any>(null);
	let displayState = $state<any>(null);
	let lastUpdated = $state('');
	let lastContact = $state('');
	let codeInput = $state('');
	let retryNonce = $state(0);

	const activeRound = $derived(displayState?.schedule?.at(-1) ?? null);
	const upcomingRounds = $derived(
		(liveState?.allRounds ?? []).slice(liveState?.schedule?.length ?? 0)
	);
	const showStandings = $derived(
		liveState &&
			!liveState.hideLeaderboard &&
			!['winners-court', 'bracket'].includes(liveState.format)
	);
	const standingsHiddenNote = $derived(
		Boolean(
			liveState &&
				liveState.hideLeaderboard &&
				!['winners-court', 'bracket'].includes(liveState.format)
		)
	);
	const tvMode = $derived(browser && page.url.searchParams.get('view') === 'tv');
	const rawStandings = $derived(showStandings ? rankedStandings(liveState as TournamentState) : []);
	const standings = $derived.by(() => {
		if (!rawStandings.length || liveState?.format !== 'division' || !liveState?.divisions?.length) {
			return rawStandings;
		}
		const orderMap = new Map<string, number>();
		[...liveState.divisions]
			.sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0))
			.forEach((d: any, idx: number) => {
				orderMap.set(d.id, idx);
				orderMap.set(d.name, idx);
			});
		return [...rawStandings].sort((a: any, b: any) => {
			const oa = orderMap.get(a.divisionId ?? a.division ?? 'A') ?? 999;
			const ob = orderMap.get(b.divisionId ?? b.division ?? 'A') ?? 999;
			if (oa !== ob) return oa - ob;
			return a.currentRank - b.currentRank;
		});
	});
	const groupStage = $derived(
		liveState?.format === 'division' &&
			liveState.schedule.some((round: { name?: string }) => round.name)
	);
	const criteria = $derived(
		liveState?.format === 'division' ? 'matchPoints' : (liveState?.rankingCriteria ?? 'points')
	);
	let followedId = $state('');
	function showReportedScores(state: TournamentState, reports: ScoreReport[]) {
		if (!reports.length) return state;
		const display = structuredClone(state);
		const matches = currentReportingMatches(display);
		const appliedKeys = new Set<string>();
		for (const report of reports) {
			if (appliedKeys.has(report.key)) continue;
			const current = matches.find((m) => m.key === report.key);
			if (!current || !canReport(current) || reportError(current, report)) continue;
			if (current.pool != null) {
				display.winnersCourt.sides[current.pool].courts[current.index].winner =
					report.score1 === 1 ? 1 : 2;
			} else {
				const target =
					display.format === 'bracket'
						? display.bracket?.matches.find((m) => m.id === current.index)
						: display.schedule.at(-1)?.matches[current.index];
				if (target) Object.assign(target, { score1: report.score1, score2: report.score2 });
			}
			appliedKeys.add(report.key);
		}
		return display;
	}
	const match = $derived(
		liveState && followedId
			? currentReportingMatches(displayState).find((m) => playsMatch(m, followedId))
			: null
	);
	const selected = $derived(
		liveState?.players?.find((p: { id: string | number }) => String(p.id) === followedId)
	);
	const assignment = $derived(selected ? followPlayer(liveState, followedId) : null);
	const standing = $derived(selected ? standings.find((p) => String(p.id) === followedId) : null);
	function focusFollow(section: HTMLElement) {
		async function openFromLink() {
			if (window.location.hash !== '#follow-me') return;
			followExpanded = true;
			await tick();
			requestAnimationFrame(() => {
				if (!section.isConnected || window.location.hash !== '#follow-me') return;
				section.scrollIntoView({ block: 'start' });
				section.querySelector('select')?.focus({ preventScroll: true });
			});
		}
		void openFromLink();
		window.addEventListener('hashchange', openFromLink);
		return { destroy: () => window.removeEventListener('hashchange', openFromLink) };
	}
	function selectPlayer(id: string) {
		followedId = id;
		StorageService.setItem('follow-player-' + shareCode, id);
	}

	$effect(() => {
		const code = shareCode;
		void retryNonce;
		followExpanded = false;
		followedId = code ? (StorageService.getItem<string>('follow-player-' + code, '') ?? '') : '';
		codeInput = code ?? '';
		liveState = null;
		displayState = null;
		lastContact = '';
		errorMessage = '';
		if (!code) {
			status = 'error';
			errorMessage = 'Missing tournament code.';
			return;
		}
		status = 'loading';
		let active = true;
		let stopped = false;
		let timer: number | undefined;
		async function poll(sessionCode: string) {
			if (!active || stopped) return;
			if (typeof document !== 'undefined' && document.hidden) return;
			try {
				const snapshot = await CloudService.getSession(sessionCode);
				if (!active) return;
				const state = CloudService.restoreState(snapshot) as TournamentState;
				displayState = showReportedScores(state, snapshot.playerReports ?? []);
				liveState = state;
				lastUpdated = new Date(snapshot.exportedAt || Date.now()).toLocaleTimeString([], {
					hour: '2-digit',
					minute: '2-digit',
					second: '2-digit'
				});
				lastContact = new Date().toLocaleTimeString();
				status = 'ready';
				errorMessage = '';
				if (state.completedAt) {
					stopped = true;
					return;
				}
			} catch (error) {
				if (!active) return;
				if (!liveState) status = 'error';
				errorMessage = error instanceof Error ? error.message : 'Failed to load tournament';
				if ((error as { status?: number })?.status === 404) {
					stopped = true;
					return;
				}
			}
			if (active && !stopped) {
				timer = window.setTimeout(() => poll(sessionCode), POLL_MS);
			}
		}
		function handleVisibilityChange() {
			if (!active || stopped || document.hidden) return;
			window.clearTimeout(timer);
			void poll(code!);
		}
		document.addEventListener('visibilitychange', handleVisibilityChange);
		void poll(code);
		return () => {
			active = false;
			stopped = true;
			window.clearTimeout(timer);
			document.removeEventListener('visibilitychange', handleVisibilityChange);
		};
	});

	function handleRetry() {
		if (!shareCode) return;
		retryNonce += 1;
	}

	function handleOpenCode(event: SubmitEvent) {
		event.preventDefault();
		const cleaned = codeInput.trim().toUpperCase();
		if (!cleaned) return;
		if (cleaned === shareCode) {
			retryNonce += 1;
		} else {
			goto('/tournament/session/?code=' + encodeURIComponent(cleaned));
		}
	}

	function getCourtName(court: number, division?: string | null) {
		return getCourtDisplayName(liveState, court, division);
	}

	function formatTeam(players: Array<{ name: string }> = []) {
		return players.map((player) => player.name).join(' / ');
	}

	function openEditableCopy(confirmedSave?: string) {
		if (!liveState) return;
		const key = getTournamentStorageKey(liveState.format);
		const saved = localStorage.getItem(key);
		if (saved !== null && saved !== confirmedSave) {
			const local = StorageService.getItem<Partial<TournamentState>>(key);
			const name = activeTournamentName(local?.tournamentName, local?.format ?? liveState.format);
			const code = shareCode;
			showConfirmModal(
				'Replace local tournament?',
				`Opening an editable copy will replace “${name}” on this device, including its saved settings and results.`,
				'Replace with copy',
				() => {
					if (shareCode === code) openEditableCopy(saved);
				},
				true
			);
			return;
		}
		tournament.setState({ ...liveState, tournamentId: createId() });
		goto(getTournamentRoute(liveState));
	}
</script>

<svelte:head>
	<title>Live Tournament | Padel Companion</title>
	<meta name="robots" content="noindex, nofollow" />
	<meta
		name="description"
		content="Follow live padel tournament court assignments, scores, and standings in Padel Companion."
	/>
</svelte:head>

<div
	class={tvMode
		? 'min-h-dvh'
		: 'min-h-dvh bg-background px-4 py-8 text-foreground sm:px-6 lg:px-8 lg:py-12'}
>
	<div class={tvMode ? '' : 'mx-auto max-w-6xl'} in:fade>
		{#if status === 'loading'}
			<div class="flex min-h-[70dvh] items-center justify-center">
				<div class="space-y-5 text-center">
					<div
						class="mx-auto h-14 w-14 animate-spin rounded-full border-4 border-border border-t-accent"
					></div>
					<div class="space-y-1">
						<h1 class="font-display text-3xl font-semibold tracking-normal text-foreground">
							Live session
						</h1>
						<p class="text-xs font-semibold tracking-normal text-muted-foreground">
							Fetching {shareCode?.toUpperCase()}
						</p>
					</div>
				</div>
			</div>
		{:else if status === 'error'}
			<div class="flex min-h-[70dvh] items-center justify-center">
				<div class="broadcast-panel w-full max-w-md space-y-6 p-8 text-center">
					<div class="space-y-2">
						<h1 class="font-display text-3xl font-semibold tracking-normal text-foreground">
							Sync failed
						</h1>
						<p class="text-xs font-semibold tracking-normal text-destructive">
							{errorMessage}
						</p>
					</div>
					<form onsubmit={handleOpenCode} class="space-y-2 text-left">
						<label for="session-code-input" class="block text-xs font-semibold text-muted-foreground">
							Enter tournament code
						</label>
						<div class="flex gap-2">
							<input
								id="session-code-input"
								type="text"
								enterkeyhint="go"
								autocorrect="off"
								autocapitalize="characters"
								spellcheck="false"
								bind:value={codeInput}
								oninput={() => (codeInput = codeInput.toUpperCase())}
								placeholder="e.g. ABC123"
								class="control-field min-h-11 flex-1 border border-border bg-background px-3 text-base font-semibold text-foreground uppercase placeholder:text-muted-foreground focus:border-accent focus:outline-none"
							/>
							<button type="submit" class="control-button control-primary min-h-11 px-4">
								Open
							</button>
						</div>
					</form>
					<div class="space-y-2">
						{#if shareCode}
							<Button type="button" variant="primary" onclick={handleRetry} fullWidth>
								Retry
							</Button>
						{/if}
						<Button type="button" variant="secondary" onclick={() => goto('/tournament/history')} fullWidth>
							Back to history
						</Button>
					</div>
				</div>
			</div>
		{:else if liveState && tvMode}
			<TournamentTV state={displayState} {errorMessage} {lastContact} code={shareCode ?? ''} />
		{:else if liveState}
			<header
				class="mb-4 flex flex-col gap-2 border-b border-border pb-3 md:mb-8 md:flex-row md:items-end md:justify-between md:gap-5 md:pb-6"
			>
				<div class="space-y-2">
					<div class="status-chip" class:live={!liveState.completedAt && !errorMessage}>
						{errorMessage
							? 'Sync interrupted'
							: liveState.completedAt
								? 'Completed tournament'
								: 'Live spectator'}
					</div>
					<h1 class="section-heading break-words">
						{activeTournamentName(liveState.tournamentName, liveState.format)}
					</h1>
					<p class="text-xs font-semibold tracking-normal text-muted-foreground">
						Code {shareCode?.toUpperCase()} · Updated {lastUpdated}
					</p>
				</div>
				<div class="flex flex-wrap items-start gap-4">
					{#if wideScreen.current && liveState.players?.length}
						<button
							type="button"
							class="control-button control-secondary min-h-11 px-4"
							aria-expanded={followExpanded}
							aria-controls="follow-me"
							onclick={() => (followExpanded = !followExpanded)}>Follow me</button
						>
					{/if}
					<details class="w-fit max-w-full text-sm">
						<summary class="cursor-pointer py-3 font-semibold text-muted-foreground"
							>Tournament options</summary
						>
						<button
							type="button"
							class="control-button control-secondary min-h-11 px-4"
							onclick={() => openEditableCopy()}
						>
							Open editable copy
						</button>
					</details>
				</div>
			</header>

			<div role="status" class="sticky top-[4.5rem] z-20">
				{#if errorMessage}
					<p class="mb-4 border-l-4 border-warning bg-card px-4 py-3 text-sm">
						<strong>Reconnecting…</strong> Showing the last matches and results received at {lastContact}.
					</p>
				{/if}
			</div>
			<PlayerScoreReport {courtView} code={shareCode} playerId={followedId} {match}>
				{#snippet children(reportForm)}
					{#if liveState.players?.length}
						<section
							id="follow-me"
							use:focusFollow
							class:grid={followVisible}
							class:hidden={!followVisible}
							class="mb-4 min-w-0 gap-3 border border-border bg-card p-4 md:mb-6 md:grid-cols-[minmax(12rem,16rem)_1fr] md:gap-4 md:p-5"
							aria-label="Follow me"
						>
							<div class="min-w-0">
								<label for="follow-player" class="mb-2 block text-sm font-semibold">Follow me</label
								>
								<select
									id="follow-player"
									class="min-h-11 w-full rounded border border-border bg-background px-3 text-base"
									value={selected ? followedId : ''}
									onchange={(e) => selectPlayer(e.currentTarget.value)}
								>
									<option value="">Choose your name or team</option>
									{#each liveState.players as player (player.id)}
										<option value={String(player.id)}>{player.name}</option>
									{/each}
								</select>
							</div>
							{#if assignment}
								<div class="min-w-0 space-y-1 break-words">
									<div aria-live="polite" class="space-y-1">
										<p
											class={assignment.nextMatch && !assignment.detail
												? 'text-sm text-muted-foreground'
												: 'text-lg font-semibold'}
										>
											{assignment.now}
										</p>
										{#if assignment.detail}<p>{assignment.detail}</p>{/if}
										{#if assignment.nextMatch}
											<div class="mt-3 border-l-2 border-accent pl-3">
												<p class="text-xs font-semibold text-accent-ink">Next match</p>
												<p class={assignment.detail ? 'font-semibold' : 'text-xl font-bold'}>
													{assignment.nextMatch.title}
												</p>
												<p class="text-sm">{assignment.nextMatch.detail}</p>
											</div>
										{/if}
										{#if assignment.next}<p class="text-sm text-muted-foreground">
												{assignment.next}
											</p>{/if}
										{#if standing}
											<p class="text-sm font-semibold text-accent-ink">
												{liveState.format === 'division'
													? 'Division ' + (standing.division || 'A') + ' · '
													: ''}{groupStage ? 'Group rank' : 'Rank'}
												{standing.currentRank} · {standingMetric(standing, criteria)}
											</p>
										{/if}
									</div>
									{#if match && !courtView}{@render reportForm()}{:else if match}<a
											class="inline-flex min-h-11 items-center font-semibold text-accent-ink underline"
											href="#my-match">Go to my match ↓</a
										>{/if}
								</div>
							{/if}
						</section>
					{/if}

					<div class="mb-4 flex flex-wrap items-center gap-3">
						<CourtViewSwitch bind:courtView />
						<a
							class="control-button control-secondary min-h-11 px-4"
							href={'?code=' + encodeURIComponent(shareCode ?? '') + '&view=tv'}>TV view</a
						>
					</div>
					<div
						class={showStandings
							? 'grid gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.8fr)]'
							: 'grid grid-cols-1'}
					>
						<div class="min-w-0 space-y-8">
							{#if liveState.format === 'bracket'}
								<BracketView
									state={displayState}
									readOnly
									{courtView}
									reportMatch={match}
									{reportForm}
								/>
							{:else if liveState.format === 'winners-court'}
								<WinnersCourtView
									state={displayState}
									readOnly
									{courtView}
									{followedId}
									reportMatch={match}
									{reportForm}
								/>
							{:else}
								<section class="border border-border bg-card">
									<div class="border-b border-border p-5">
										<h2 class="font-display text-3xl font-semibold tracking-normal text-foreground">
											{activeRound?.name || `Round ${activeRound?.number ?? 1}`}
										</h2>
										<p class="text-xs font-semibold tracking-normal text-muted-foreground">
											{liveState.completedAt || activeRound?.completed
												? 'Completed'
												: errorMessage
													? 'Last known round'
													: 'Now playing'}
										</p>
									</div>
									<div class={courtView ? 'court-grid' : 'divide-y divide-border'}>
										{#each activeRound?.matches ?? [] as fixture, i (`${fixture.court}-${i}`)}
											{@const matchDivision =
												liveState.format === 'division'
													? (fixture.team1[0] as any)?.division || 'A'
													: null}
											{@const ownMatch = courtView && match?.index === i}
											<article
												class="spectator-match"
												class:court-card={courtView}
												id={ownMatch ? 'my-match' : undefined}
											>
												<h3>{getCourtName(fixture.court, matchDivision)}</h3>
												{#if ownMatch}{@render reportForm()}
												{:else if courtView}
													<PadelCourt team1={fixture.team1} team2={fixture.team2} {followedId}>
														{#snippet control(side)}<strong
																>{(side === 1 ? fixture.score1 : fixture.score2) ?? '–'}</strong
															>{/snippet}
													</PadelCourt>
												{:else}
													<div>
														<span>{formatTeam(fixture.team1)}</span><strong
															>{fixture.score1 ?? '–'}</strong
														>
													</div>
													<div>
														<span>{formatTeam(fixture.team2)}</span><strong
															>{fixture.score2 ?? '–'}</strong
														>
													</div>
												{/if}
											</article>
										{/each}
										{#if !activeRound?.matches?.length}
											<div
												class="p-8 text-center text-xs font-semibold tracking-normal text-muted-foreground"
											>
												No active round yet
											</div>
										{/if}
									</div>
									{#if activeRound?.byes?.length}
										<div class="border-t border-border bg-muted/20 px-5 py-4">
											<h3 class="mb-2 text-xs font-semibold tracking-normal text-muted-foreground">
												{activeRound?.name === 'Semifinal' || activeRound?.name === 'Final'
													? 'Not in playoffs'
													: liveState.format === 'division' ||
														  liveState.format === 'team' ||
														  liveState.format === 'teamMexicano'
														? 'Resting teams'
														: 'Resting players'}
											</h3>
											<div class="flex flex-wrap gap-2">
												{#each activeRound.byes as bye (bye.id)}
													<span
														class="rounded-full border px-3 py-1 text-xs font-semibold {String(bye.id) ===
														followedId
															? 'border-accent bg-accent/15 text-accent-ink'
															: 'border-border bg-card text-foreground'}"
													>
														{bye.name}
													</span>
												{/each}
											</div>
										</div>
									{/if}
								</section>

								{#if liveState.format === 'division' && !liveState.hideLeaderboard}
									<PlayoffStandings state={liveState} />
								{/if}

								{#if upcomingRounds.length && !liveState.completedAt}
									<section class="border border-border bg-card p-5">
										<h2 class="mb-4 text-xs font-semibold tracking-normal text-muted-foreground">
											Upcoming
										</h2>
										<div class="grid gap-3 md:grid-cols-2">
											{#each upcomingRounds.slice(0, 4) as round (round.number)}
												<div class="border border-border bg-muted/40 p-4">
													<div class="mb-2 flex items-center justify-between gap-2">
														<span class="text-sm font-semibold text-foreground">
															{round.name || `Round ${round.number}`}
														</span>
														<span class="text-xs font-semibold text-muted-foreground">
															{round.matches.length} {round.matches.length === 1 ? 'match' : 'matches'}
														</span>
													</div>
													<ul class="space-y-1.5 text-xs text-muted-foreground">
														{#each round.matches as m, mIdx (`${m.court}-${mIdx}`)}
															{@const mDiv =
																liveState.format === 'division'
																	? (m.team1[0] as any)?.division || 'A'
																	: null}
															<li class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
																<span class="font-semibold text-accent-ink"
																	>{getCourtName(m.court, mDiv)}</span
																>
																<span class="min-w-0 break-words text-foreground">
																	{formatTeam(m.team1)} vs {formatTeam(m.team2)}
																</span>
															</li>
														{/each}
													</ul>
												</div>
											{/each}
										</div>
									</section>
								{/if}
							{/if}

							{#if standingsHiddenNote}
								<p class="border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
									Standings are currently hidden by the organizer.
								</p>
							{/if}
						</div>

						{#if showStandings}
							<aside aria-label="Standings" class="h-fit border border-border bg-card">
								<div class="border-b border-border p-5">
									<h2 class="font-display text-2xl font-semibold tracking-normal text-foreground">
										{groupStage ? 'Group stage standings' : 'Standings'}
									</h2>
									<p class="text-xs font-semibold tracking-normal text-muted-foreground">
										{standings.length} active · {rankingLabels[
											criteria as keyof typeof rankingLabels
										]}
									</p>
								</div>
								<div class="divide-y divide-border">
									{#each standings as player, index (player.id ?? index)}
										{#if liveState.format === 'division' && (!index || player.division !== standings[index - 1].division)}
											<h3 class="px-4 py-2 text-sm font-semibold">
												Division {player.division || 'A'}
											</h3>
										{/if}
										<div
											class:bg-muted={String(player.id) === followedId}
											class="grid grid-cols-[44px_1fr_auto] items-center gap-3 p-4"
										>
											<span
												class="flex h-8 w-8 items-center justify-center rounded-lg bg-foreground text-xs font-semibold text-background"
												>{player.currentRank}</span
											>
											<span class="min-w-0 text-xs font-semibold break-words text-foreground">
												{player.name}
											</span>
											<span class="text-sm font-semibold text-accent-ink tabular-nums">
												{standingMetric(player, criteria)}
											</span>
										</div>
									{/each}
								</div>
							</aside>
						{/if}
					</div>
				{/snippet}
			</PlayerScoreReport>
		{/if}
	</div>
</div>

<style>
	.live {
		background: var(--ball);
		color: var(--ball-ink);
	}
	.spectator-match {
		padding: 1rem 1.25rem;
	}
	.spectator-match h3 {
		font-size: 0.83rem;
		font-weight: 650;
		color: var(--accent-ink);
		margin-bottom: 0.4rem;
	}
	.spectator-match:not(.court-card) > div {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		border-top: 1px solid var(--border);
		font-weight: 650;
	}
	.spectator-match strong {
		font: 700 2.25rem/1.3 var(--font-display);
		font-variant-numeric: tabular-nums;
	}
	.court-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		gap: 1rem;
		padding: 1rem;
	}
	.spectator-match.court-card {
		padding: 0;
		min-width: 0;
		scroll-margin-top: 6rem;
	}
	.court-card h3 {
		font-size: 1rem;
		color: var(--foreground);
	}
</style>
