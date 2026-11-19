<script lang="ts">
	import { activeTournamentName, tournamentFormatNames } from '$lib/tournament/navigation';
	import { Popover, Slider } from 'bits-ui';
	import Schedule from './Schedule.svelte';
	import Leaderboard from './Leaderboard.svelte';
	import PlayoffStandings from './PlayoffStandings.svelte';
	import BracketView from './BracketView.svelte';
	import WinnersCourtView from './WinnersCourtView.svelte';
	import MatchTimer from './MatchTimer.svelte';
	import Icons from '$lib/components/Icons.svelte';
	import PlayerMatchHistory from './PlayerMatchHistory.svelte';

	import { tournament } from '$lib/stores/tournament.svelte';
	import { showConfirmModal, showInputModal } from '$lib/tournament/core/modals';
	import { showToast, cn } from '$lib/shared/utils';
	import { launchConfetti } from '$lib/tournament/confetti';
	import { saveToHistory } from '$lib/tournament/history/repository';
	import { CloudService } from '$lib/tournament/sync/cloud';
	import {
		saveTournamentCloudLink,
		getTournamentCloudLink,
		recoverLegacyCloudLink,
		type TournamentCloudLink
	} from '$lib/tournament/sync/sessionLink';
	import { buildTournamentShareUrl } from '$lib/tournament/navigation';
	import { createId } from '$lib/shared/utils';
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { getEstimatedRoundStartRelativeLabel } from '$lib/tournament/ui/components/scheduleTiming';
	import { getCourtDisplayName } from '$lib/tournament/courtNames';

	const ts = $derived(tournament.state);
	const canUndo = $derived(tournament.canUndo);
	const tournamentName = $derived(ts.tournamentName);
	const format = $derived(ts.format);
	const courts = $derived(
		ts.format === 'division'
			? (ts.divisions || []).reduce((sum, division) => sum + Math.max(1, division.courts ?? 0), 0)
			: ts.courts
	);
	const scoringMode = $derived(ts.scoringMode);

	let showSettings = $state(false);
	let isSyncing = $state(false);
	let isAutoSyncing = $state(false);
	let lastAutoSyncPayload = '';
	let cloudLink = $state<TournamentCloudLink | null>(null);
	let historyPlayer = $state<{ id: string; name: string } | null>(null);

	let mounted = false;
	let recovery: Promise<void> | undefined;

	function loadCloudLink(): Promise<void> {
		if (ts.tournamentId) {
			cloudLink = getTournamentCloudLink(ts.tournamentId);
			return Promise.resolve();
		}
		const startedAt = ts.sessionStartedAt;
		recovery ??= recoverLegacyCloudLink(ts.tournamentName, startedAt)
			.then((link) => {
				// Route initialization can reload the same saved tournament during recovery.
				if (!mounted || ts.sessionStartedAt !== startedAt || !ts.isLocked || ts.tournamentId)
					return;
				const id = link?.sessionId || createId();
				if (link) saveTournamentCloudLink(id, link);
				tournament.updateField('tournamentId', id);
				cloudLink = link;
			})
			.finally(() => {
				recovery = undefined;
			});
		return recovery;
	}

	onMount(() => {
		mounted = true;
		function reconnect() {
			void loadCloudLink().catch(() => {
				if (mounted)
					showToast(
						'Could not reconnect to the shared tournament. Try Share link when online.',
						'error'
					);
			});
		}
		reconnect();
		window.addEventListener('online', reconnect);
		window.scrollTo({ top: 0, behavior: 'smooth' });
		return () => {
			mounted = false;
			window.removeEventListener('online', reconnect);
		};
	});

	// Derivations for the Live Sidebar
	const activeRound = $derived(ts.schedule[ts.schedule.length - 1]);
	const activeByes = $derived(activeRound?.byes || []);

	const allRounds = $derived(ts.allRounds);
	const mergedRounds = $derived.by(() => {
		const rounds = (allRounds || []).map((round, index) =>
			ts.schedule[index] ? ts.schedule[index] : round
		);
		return rounds;
	});

	const upcomingRounds = $derived(mergedRounds.slice(ts.schedule.length));
	const hasDesktopPreview = $derived(upcomingRounds.some((round) => round.matches.length > 0));

	function getCourtName(courtNum: number, division?: string | null) {
		return getCourtDisplayName(ts, courtNum, division);
	}

	const compactLeaderboard = $derived.by(() => {
		return [...ts.leaderboard]
			.sort((a, b) => {
				if (b.points !== a.points) return b.points - a.points;
				if (b.wins !== a.wins) return b.wins - a.wins;
				return b.points - (b.pointsLost || 0) - (a.points - (a.pointsLost || 0));
			})
			.map((p, idx) => ({
				...p,
				rank: idx + 1
			}));
	});

	function handleReset() {
		showConfirmModal(
			'Reset Tournament',
			'This will clear all scores and rounds. Players will remain. Continue?',
			'Reset',
			() => {
				tournament.snapshot();
				tournament.updateField('completedAt', null);
				tournament.updateField('tournamentId', undefined);
				tournament.updateField('schedule', []);
				tournament.updateField('currentRound', 0);
				tournament.updateField('leaderboard', []);
				tournament.updateField('allRounds', null);
				tournament.updateField('isLocked', false);
				tournament.updateField('hideLeaderboard', true);
				tournament.updateField('manualByes', []);
				tournament.updateField('winnersCourt', null);
				tournament.updateField('bracket', null);
				tournament.save();
				showToast('Tournament reset');
			}
		);
	}

	function handleEnd() {
		showConfirmModal(
			'Finish Tournament',
			'Are you sure you want to finish the tournament? This will reveal the final standings and save it to history!',
			'Finish & Celebrate',
			() => {
				tournament.snapshot();
				tournament.updateField('hideLeaderboard', false);
				tournament.updateField('showPositionChanges', false);
				tournament.updateField('completedAt', Date.now());
				tournament.updateField('roundStartedAt', null);
				tournament.updateTimer({ isRunning: false, status: 'paused' });

				saveToHistory(ts as any);
				launchConfetti();

				const el = document.querySelector('.leaderboard-section');
				if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });

				showToast('Tournament Finished & Saved!');
			}
		);
	}

	function handleUndo() {
		if (canUndo) {
			tournament.undo();
			showToast('Undo successful');
		}
	}

	function handleRename() {
		showInputModal(
			'Rename Tournament',
			'Enter new tournament name:',
			(newName) => {
				if (newName && newName.trim()) {
					tournament.updateField('tournamentName', newName.trim());
					showToast('Tournament renamed');
				}
			},
			tournamentName || 'Unnamed Tournament'
		);
	}

	const autoSyncPayload = $derived(
		JSON.stringify({
			players: ts.players,
			schedule: ts.schedule,
			leaderboard: ts.leaderboard,
			currentRound: ts.currentRound,
			roundStartedAt: ts.roundStartedAt,
			timer: ts.timer,
			winnersCourt: ts.winnersCourt,
			bracket: ts.bracket,
			tournamentName: ts.tournamentName,
			tournamentNotes: ts.tournamentNotes,
			format: ts.format,
			completedAt: ts.completedAt
		})
	);

	$effect(() => {
		const existingLink = cloudLink;
		const id = ts.tournamentId;
		const payload = autoSyncPayload;
		if (!id || !existingLink?.editToken || !ts.players.length || isSyncing) return;

		if (payload === lastAutoSyncPayload) return;

		isAutoSyncing = true;
		const timeout = window.setTimeout(async () => {
			try {
				const summary = await CloudService.updateSession(
					existingLink.sessionId,
					existingLink.editToken || '',
					ts as any
				);
				saveTournamentCloudLink(id, {
					sessionId: summary.id,
					shareCode: summary.shareCode,
					editToken: summary.editToken,
					updatedAt: summary.updatedAt
				});
				if (!mounted || ts.tournamentId !== id) return;
				lastAutoSyncPayload = payload;
			} catch {
				showToast('Cloud auto-sync failed', 'error');
			} finally {
				isAutoSyncing = false;
			}
		}, 1200);

		return () => window.clearTimeout(timeout);
	});

	function handleAddLatePlayer() {
		const isTeamMode = format.startsWith('team');
		const entityName = isTeamMode ? 'team' : 'player';

		showInputModal(
			isTeamMode ? 'Add Late Team' : 'Add Late Player',
			`Enter new ${entityName} name:`,
			(name) => {
				if (!name || !name.trim()) return;

				const proceed = () => {
					tournament.addLatePlayer({ id: createId(), name: name.trim(), lockedCourt: null });
					showToast(`${name.trim()} added to tournament`);
				};

				if (format === 'americano' || format === 'team') {
					showConfirmModal(
						'Switch to Mexicano?',
						'Adding a player mid-tournament requires switching to Mexicano (Dynamic) pairings. Continue?',
						'Switch & Add',
						() => {
							tournament.updateField('format', format === 'team' ? 'teamMexicano' : 'mexicano');
							tournament.updateField('allRounds', null);
							proceed();
						}
					);
				} else {
					proceed();
				}
			},
			`They will join with 0 points and start playing from the next round.`
		);
	}

	async function handleCloudSync() {
		if (!CloudService.isConfigured()) {
			showToast('Cloud sync API is not configured', 'error');
			return;
		}

		if (!ts.players.length) {
			showToast('Add players before sharing a tournament', 'warning');
			return;
		}

		isSyncing = true;
		try {
			await loadCloudLink();
			const id = ts.tournamentId;
			if (!mounted || !id) return;
			const payload = autoSyncPayload;
			const existingLink = getTournamentCloudLink(id);
			const summary = existingLink
				? await CloudService.updateSession(
						existingLink.sessionId,
						existingLink.editToken || '',
						ts as any
					)
				: await CloudService.createSession(ts as any);

			saveTournamentCloudLink(id, {
				sessionId: summary.id,
				shareCode: summary.shareCode,
				editToken: summary.editToken,
				updatedAt: summary.updatedAt
			});
			if (!mounted || ts.tournamentId !== id) return;
			lastAutoSyncPayload = payload;
			cloudLink = getTournamentCloudLink(id);

			const shareUrl = buildTournamentShareUrl(summary.shareCode);
			try {
				await navigator.clipboard.writeText(shareUrl);
				showToast(`Cloud sync updated. Link copied for code: ${summary.shareCode}`, 'success');
			} catch {
				showToast(`Cloud sync updated. Share link ready for code: ${summary.shareCode}`, 'success');
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Failed to sync tournament';
			showToast(message, 'error');
		} finally {
			isSyncing = false;
		}
	}

	const scoringLabels: Record<string, string> = {
		total: 'Total Points',
		race: 'Race to Points',
		time: 'Time Based'
	};

	const formatLabel = $derived(tournamentFormatNames[format] || 'Tournament');
	const scoringLabel = $derived(scoringLabels[scoringMode] || 'Scoring');

	const isDivision = $derived(format === 'division');
</script>

<div class="animate-fade-in w-full font-sans">
	{#if historyPlayer}
		<PlayerMatchHistory
			playerId={historyPlayer.id}
			playerName={historyPlayer.name}
			isOpen={!!historyPlayer}
			onClose={() => (historyPlayer = null)}
		/>
	{/if}

	<header class="event-head">
		<div class="event-line">
			<span class:live={!ts.completedAt}>{ts.completedAt ? 'Tournament completed' : 'Live'}</span
			><span
				><span>{formatLabel}</span> · {courts}
				{courts === 1 ? 'court' : 'courts'} · {scoringLabel}</span
			>
		</div>
		<h1 class="section-heading">
			<button type="button" onclick={handleRename} title="Rename tournament"
				>{activeTournamentName(tournamentName, format)}</button
			>
		</h1>
		<nav aria-label="Matchday shortcuts">
			<a href="#current-matches">Matches</a>
			{#if format !== 'bracket' && format !== 'winners-court'}<a href="#leaderboard-full"
					>Standings</a
				>{/if}
			<a href="#tournament-tools">Sharing &amp; settings</a>
		</nav>
	</header>
	<!-- Main View Area -->
	<div id="current-matches" class="space-y-8">
		{#if format === 'bracket'}
			<div transition:fade={{ duration: 600 }}>
				<BracketView />
			</div>
		{:else if format === 'winners-court'}
			<div transition:fade={{ duration: 600 }}>
				<WinnersCourtView />
			</div>
		{:else}
			<!-- Widescreen Live Cockpit Layout Grid -->
			<div
				class={cn(
					'grid grid-cols-1 items-start gap-8',
					isDivision
						? 'lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)] xl:grid-cols-[minmax(0,1.8fr)_minmax(340px,1.2fr)]'
						: 'w-full'
				)}
			>
				<!-- Main Stage (Left Column) -->
				<div class="w-full min-w-0 space-y-12">
					<!-- Schedule Section -->
					<div class="relative w-full" in:fade={{ duration: 800 }}>
						<Schedule />
					</div>

					<!-- Playoff Standings (Horizontal bar if active) -->
					{#if !isDivision}
						<PlayoffStandings />
					{/if}
				</div>

				{#if isDivision}
					<!-- Live Dashboard Sidebar (Right Column) -->
					<aside class="h-fit w-full space-y-8 lg:sticky lg:top-8">
						<!-- Section 1: Resting Players Indicator -->
						{#if activeByes.length > 0}
							<div
								class="flex flex-col gap-3 rounded-xl border border-border bg-foreground/[0.02] p-5"
							>
								<div class="flex items-center gap-2">
									<Icons name="history" size={14} class="text-accent-ink" />
									<span class="text-xs font-semibold tracking-normal text-muted-foreground"
										>Resting Players</span
									>
								</div>
								<div
									class="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-semibold tracking-normal text-foreground"
								>
									{#each activeByes as p, bIdx}
										{#if bIdx > 0}
											<span class="text-muted-foreground select-none">•</span>
										{/if}
										<span class="rounded border border-border bg-foreground/[0.04] px-2.5 py-1"
											>{p.name}</span
										>
									{/each}
								</div>
							</div>
						{/if}

						<!-- Section 2: Compact Live Standings -->
						<div
							class="flex flex-col gap-5 rounded-xl border border-border bg-foreground/[0.02] p-6"
						>
							<div class="flex items-center justify-between border-b border-border pb-3">
								<div class="space-y-0.5">
									<h3 class="text-sm font-semibold tracking-normal text-foreground">
										Live Standings
									</h3>
									<p class="text-xs font-semibold tracking-normal text-muted-foreground">
										Real-time rank & score updates
									</p>
								</div>
								<Icons name="trophy" size={16} class="text-accent-ink" />
							</div>

							<div class="overflow-x-auto pr-1">
								<table class="w-full">
									<thead>
										<tr
											class="border-b border-border text-left text-xs font-semibold tracking-normal text-muted-foreground"
										>
											<th class="w-12 py-2 text-center">Rank</th>
											<th class="py-2">Player / Team</th>
											<th class="w-16 py-2 text-right text-accent-ink">Points</th>
											<th class="w-12 py-2 text-right">Wins</th>
										</tr>
									</thead>
									<tbody>
										{#each compactLeaderboard.slice(0, 8) as player}
											<tr
												class="group/row cursor-pointer border-b border-border transition-all last:border-b-0 hover:bg-foreground/[0.04]"
												onclick={() => (historyPlayer = { id: player.id, name: player.name })}
											>
												<td class="py-3 text-center">
													<span
														class={cn(
															'inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold',
															player.rank === 1
																? 'bg-mint text-foreground shadow-sm shadow-foreground/5'
																: player.rank === 2
																	? 'bg-foreground/20 text-foreground'
																	: player.rank === 3
																		? 'bg-foreground/10 text-foreground/60'
																		: 'bg-foreground/[0.03] text-muted-foreground'
														)}
													>
														{player.rank}
													</span>
												</td>
												<td
													class="max-w-[180px] py-3 text-xs font-semibold tracking-normal break-words text-foreground transition-colors group-hover/row:text-accent-ink"
												>
													{player.name}
												</td>
												<td
													class="py-3 text-right text-xs font-semibold text-accent-ink tabular-nums"
												>
													{player.points}
												</td>
												<td
													class="py-3 text-right text-xs font-semibold text-muted-foreground tabular-nums"
												>
													{player.wins}
												</td>
											</tr>
										{/each}
									</tbody>
								</table>
							</div>

							<div
								class="flex items-center justify-between border-t border-border pt-3 text-xs font-semibold tracking-normal"
							>
								<span class="text-muted-foreground">{compactLeaderboard.length} Players Active</span
								>
								<a
									href="#leaderboard-full"
									class="cursor-pointer text-accent-ink transition-colors hover:text-foreground"
									onclick={(e) => {
										e.preventDefault();
										const el = document.querySelector('.leaderboard-section');
										if (el) el.scrollIntoView({ behavior: 'smooth' });
									}}
								>
									View Full Standings <Icons name="arrow-right" size={16} />
								</a>
							</div>
						</div>

						<!-- Section 3: Upcoming Timeline -->
						{#if hasDesktopPreview}
							<div
								class="flex flex-col gap-5 rounded-xl border border-border bg-foreground/[0.02] p-6"
							>
								<div class="space-y-0.5 border-b border-border pb-3">
									<h3 class="text-sm font-semibold tracking-normal text-foreground">
										Upcoming Schedule
									</h3>
									<p class="text-xs font-semibold tracking-normal text-muted-foreground">
										Estimated Start times
									</p>
								</div>

								<div class="custom-scrollbar max-h-[460px] space-y-6 overflow-y-auto pr-1">
									{#each upcomingRounds as round}
										<div class="space-y-2">
											<div class="flex items-center justify-between border-b border-border pb-1">
												<span class="text-xs font-semibold tracking-normal text-foreground/60"
													>{round.name || `Round ${round.number}`}</span
												>
												<span class="text-xs font-semibold tracking-normal text-accent-ink">
													{getEstimatedRoundStartRelativeLabel(ts, round.number - 1)}
												</span>
											</div>

											<div class="space-y-0 divide-y divide-border/5">
												{#each round.matches as match}
													{@const matchDivision =
														format === 'division' ? (match.team1[0] as any)?.division || 'A' : null}
													<div class="flex items-center justify-between gap-3 py-2.5">
														<div
															class="flex min-w-[70px] shrink-0 items-center gap-1.5 text-xs font-semibold tracking-normal text-muted-foreground"
														>
															<span>{getCourtName(match.court, matchDivision)}</span>
															{#if matchDivision}
																<span class="text-accent/60">({matchDivision})</span>
															{/if}
														</div>

														<div
															class="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs font-bold tracking-normal text-foreground/75"
														>
															<span class="text-right break-words"
																>{match.team1.map((p) => p.name).join(' / ')}</span
															>
															<span
																class="px-0.5 text-xs font-normal text-muted-foreground select-none"
																>VS</span
															>
															<span class="text-left break-words"
																>{match.team2.map((p) => p.name).join(' / ')}</span
															>
														</div>
													</div>
												{/each}
											</div>
										</div>
									{/each}
								</div>
							</div>
						{/if}
					</aside>
				{/if}
			</div>

			<!-- Full Leaderboard Section (Anchored below) -->
			<div id="leaderboard-full" class="leaderboard-section">
				<Leaderboard />
			</div>
		{/if}
	</div>

	<!-- CONTROL CENTER (Static flow element below content) -->
	<div id="tournament-tools" class="mt-8 mb-4 flex w-full justify-center">
		<div class="w-full rounded-lg border border-border bg-card p-4">
			<h2 class="mb-3 text-lg font-bold">Tournament controls</h2>
			<div class="flex flex-wrap items-center justify-center gap-3">
				<!-- Action Group (Left) -->
				<div class="flex items-center gap-2">
					<button
						type="button"
						class={cn(
							'flex h-[44px] w-[44px] shrink-0 items-center justify-center border transition-colors',
							canUndo
								? 'border-border bg-muted text-foreground hover:bg-muted'
								: 'cursor-not-allowed border-border text-muted-foreground opacity-50'
						)}
						onclick={handleUndo}
						disabled={!canUndo}
						title="Rollback Action"
						aria-label="Undo last action"
					>
						<span class="sr-only">Undo last action</span>
						<Icons name="undo" size={20} />
					</button>

					<button
						type="button"
						class="control-button control-secondary control-icon flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center gap-3 border border-border bg-muted text-xs font-semibold tracking-normal text-foreground transition-colors hover:bg-white hover:text-foreground md:w-auto md:px-5"
						disabled={!!ts.completedAt}
						aria-label="Add late player"
						onclick={handleAddLatePlayer}
					>
						<Icons name="plus" size={20} />
						<span class="hidden md:inline">Late Entrant</span>
					</button>
				</div>

				<!-- System Timer (Center) -->
				<div class="shrink-0">
					{#if !ts.completedAt}<MatchTimer />{/if}
				</div>

				<!-- System Controls (Right) -->
				<div class="flex items-center gap-2">
					<Popover.Root bind:open={showSettings}>
						<Popover.Trigger
							class="control-button control-secondary control-icon flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center border border-border bg-muted text-foreground transition-colors hover:bg-muted data-[state=open]:bg-white data-[state=open]:text-foreground"
							title="Display Preferences"
							aria-label="Display preferences"
						>
							<Icons name="settings" size={20} />
						</Popover.Trigger>
						<Popover.Portal>
							<Popover.Content
								side="top"
								align="end"
								sideOffset={20}
								class="animate-in fade-in z-[500] max-h-[80dvh] w-[calc(100vw-2rem)] max-w-80 overflow-y-auto border border-foreground bg-popover p-6 text-popover-foreground shadow-lg duration-150"
							>
								<div class="space-y-10">
									<div class="space-y-6">
										<h4 class="text-xs font-semibold tracking-normal text-muted-foreground">
											Grid Configuration
										</h4>
										<div class="grid grid-cols-5 gap-2 border border-border bg-muted/40 p-2">
											{#each [0, 1, 2, 3, 4] as num}
												<button
													type="button"
													onclick={() => tournament.updateField('gridColumns', num)}
													class={cn(
														'h-[48px] cursor-pointer text-xs font-semibold transition-colors',
														ts.gridColumns === num
															? 'bg-mint text-foreground shadow-xl'
															: 'text-muted-foreground hover:text-foreground'
													)}
												>
													{num === 0 ? 'AUTO' : num}
												</button>
											{/each}
										</div>
									</div>

									<div class="space-y-6">
										<div class="flex items-center justify-between">
											<h4 class="text-xs font-semibold tracking-normal text-muted-foreground">
												Display Scale
											</h4>
											<span class="text-xs font-semibold tracking-normal text-foreground"
												>{ts.textSize}%</span
											>
										</div>
										<Slider.Root
											type="single"
											value={ts.textSize}
											onValueChange={(v) => tournament.updateField('textSize', v)}
											min={50}
											max={350}
											step={10}
											class="relative flex w-full touch-none items-center py-2 select-none"
										>
											<span
												class="relative h-1.5 w-full grow overflow-hidden rounded-full bg-foreground/10"
											>
												<Slider.Range class="absolute h-full bg-foreground" />
											</span>
											<Slider.Thumb
												index={0}
												class="block h-6 w-6 cursor-pointer rounded-full bg-foreground shadow-sm transition-transform outline-none active:scale-95"
											/>
										</Slider.Root>
									</div>
								</div>
							</Popover.Content>
						</Popover.Portal>
					</Popover.Root>

					<button
						type="button"
						onclick={handleCloudSync}
						disabled={isSyncing}
						class="control-button control-primary control-icon flex h-11 shrink-0 items-center gap-2 px-3 disabled:opacity-50"
						title="Share link"
						aria-label="Share link"
					>
						<Icons name="cloud" size={18} class="md:hidden" />
						<span>{isSyncing ? 'Syncing…' : isAutoSyncing ? 'Saving…' : 'Share link'}</span>
					</button>

					{#if !ts.completedAt}
						<button
							type="button"
							class="control-button control-secondary control-icon flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center border border-border bg-mint text-foreground transition-colors hover:border-white"
							onclick={handleEnd}
							title="Finalize Tournament"
							aria-label="Finish tournament"
						>
							<span class="sr-only">Finish tournament</span>
							<Icons name="trophy" size={24} />
						</button>
					{/if}

					<button
						type="button"
						class="control-button control-danger control-icon flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center border border-border bg-muted text-muted-foreground transition-colors hover:border-destructive hover:bg-destructive/15 hover:text-destructive"
						onclick={handleReset}
						title="System Reset"
						aria-label="Reset tournament"
					>
						<span class="sr-only">Reset tournament</span>
						<Icons name="refresh" size={20} />
					</button>
				</div>
			</div>
		</div>
	</div>
</div>

<style>
	.event-head {
		margin: 0 0 1.25rem;
		border-bottom: 1px solid var(--border);
	}
	.event-head h1 {
		margin: 0.35rem 0;
		line-height: 1;
	}
	.event-head h1 button {
		text-align: left;
		max-width: 100%;
		border-radius: 0.25rem;
	}
	.event-line,
	.event-head nav {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem 0.85rem;
	}
	.event-line {
		font-size: 0.78rem;
		font-weight: 600;
		color: var(--muted-foreground);
	}
	.event-line .live {
		background: var(--ball);
		color: var(--ball-ink);
		padding: 0.15rem 0.5rem;
		border-radius: 0.15rem;
	}
	.event-head nav {
		gap: 1.1rem;
	}
	.event-head nav a {
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		color: var(--accent-ink);
		font-size: 0.84rem;
		font-weight: 650;
		text-decoration: underline;
		text-underline-offset: 0.25em;
	}

	/* Custom scrollbar styling for high-density containers */
	.custom-scrollbar::-webkit-scrollbar {
		width: 4px;
		height: 4px;
	}
	.custom-scrollbar::-webkit-scrollbar-track {
		background: transparent;
	}
	.custom-scrollbar::-webkit-scrollbar-thumb {
		background: var(--border);
		border-radius: 10px;
	}
</style>
