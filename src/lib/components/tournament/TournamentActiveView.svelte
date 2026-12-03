<script lang="ts">
	import { activeTournamentName, tournamentFormatNames } from '$lib/tournament/navigation';
	import { renderSVG } from 'uqr';
	import QrCode from '@lucide/svelte/icons/qr-code';
	import UserPlus from '@lucide/svelte/icons/user-round-plus';
	import CourtViewSwitch from './CourtViewSwitch.svelte';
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
	import { endTournament } from '$lib/tournament/ui/setup/scheduleGeneration';
	import {
		canReport,
		currentReportingMatches,
		reportError
	} from '$lib/tournament/scoring/playerReports';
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
	import { rankedStandings } from '$lib/tournament/scoring/playerStats';
	import type { WCSideState } from '$lib/tournament/winnersCourt/winnersCourtCore';
	import { getCourtDisplayName } from '$lib/tournament/courtNames';

	let courtView = $state(false);
	const ts = $derived(tournament.state);
	const canUndo = $derived(tournament.canUndo);
	const tournamentName = $derived(ts.tournamentName);
	const format = $derived(ts.format);
	const courts = $derived(
		ts.format === 'division'
			? (ts.divisions || []).reduce((sum, division) => sum + Math.max(1, division.courts ?? 0), 0)
			: ts.format === 'winners-court'
				? Object.values<WCSideState>(ts.winnersCourt?.sides ?? {}).reduce(
						(sum, pool) => sum + (pool?.courts?.length ?? 0),
						0
					) || ts.courts
				: ts.courts
	);
	const scoringMode = $derived(ts.scoringMode);

	let isSyncing = $state(false);
	let isAutoSyncing = $state(false);
	let lastAutoSyncPayload = '';
	let autoSyncSeq = 0;
	let activeAutoSyncController: AbortController | null = null;
	let activeAutoSyncPromise: Promise<void> | null = null;
	let autoSyncRetryCount = 0;
	const MAX_AUTO_SYNC_RETRIES = 2;
	let appliedReportCount = $state(0);
	let lastAppliedReportLabel = $state('');
	let recentlyReportedMatches = $state<Record<string, string>>({});
	let cloudLink = $state<TournamentCloudLink | null>(null);
	let historyPlayer = $state<{ id: string; name: string } | null>(null);

	const podiumWinners = $derived.by(() => {
		if (
			!ts.completedAt ||
			format === 'bracket' ||
			format === 'winners-court' ||
			format === 'division' ||
			ts.leaderboard.length < 2
		) {
			return [];
		}
		return rankedStandings(ts).filter((player) => player.currentRank <= 3);
	});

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
	const gridCourts = $derived(
		format === 'winners-court'
			? Math.max(
					0,
					...Object.values<WCSideState>(ts.winnersCourt?.sides ?? {}).map(
						(pool) => pool.courts.length
					)
				)
			: courts
	);
	const columns = $derived(Math.min(ts.gridColumns, gridCourts, 4));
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

	const compactLeaderboard = $derived(rankedStandings(ts));
	const compactDivisionGroups = $derived.by(() => {
		if (format !== 'division') return [];
		const groups = new Map<
			string,
			{ id: string; name: string; order: number; players: typeof compactLeaderboard }
		>();
		for (const player of compactLeaderboard) {
			const pAny = player as { divisionId?: string; division?: string };
			const divConfig =
				ts.divisions?.find((d) => d.id === pAny.divisionId) ??
				ts.divisions?.find((d) => d.name === pAny.division);
			const key = divConfig?.id ?? pAny.divisionId ?? pAny.division ?? 'A';
			const name = divConfig?.name ?? pAny.division ?? key;
			const order = divConfig?.order ?? Number.MAX_SAFE_INTEGER;
			let group = groups.get(key);
			if (!group) {
				group = { id: key, name, order, players: [] };
				groups.set(key, group);
			}
			group.players.push(player);
		}
		return Array.from(groups.values()).sort(
			(a, b) => a.order - b.order || a.name.localeCompare(b.name)
		);
	});

	function handleReset() {
		showConfirmModal(
			'Reset Tournament',
			'This will clear all scores and rounds. Players will remain. Continue?',
			'Reset',
			() => {
				tournament.resetTournament();
				cloudLink = null;
				lastAutoSyncPayload = '';
				appliedReportCount = 0;
				lastAppliedReportLabel = '';
				showToast('Tournament reset');
			}
		);
	}

	function handleEnd() {
		endTournament(() => {
			launchConfetti();
			document.querySelector('.leaderboard-section')?.scrollIntoView({
				behavior: 'smooth',
				block: 'center'
			});
		});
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
			'',
			{
				initialValue: tournamentName || '',
				inputLabel: 'Tournament name',
				confirmText: 'Save'
			}
		);
	}

	let reportsDelayed = $state(false);
	$effect(() => {
		const code = cloudLink?.shareCode;
		const id = ts.tournamentId;
		if (!code || !id || ts.completedAt || ts.allowPlayerReports === false) return;
		let active = true;
		let timer: number;
		const applied = new Set<string>();
		const highlightTimers = new Map<string, number>();
		async function poll(code: string) {
			try {
				const reports = await CloudService.getReports(code);
				if (!active || ts.tournamentId !== id) return;
				reportsDelayed = false;
				for (const report of reports) {
					if (applied.has(report.key)) continue;
					const match = currentReportingMatches(ts).find((m) => m.key === report.key);
					if (!match || !canReport(match) || reportError(match, report)) continue;
					if (ts.format === 'bracket') {
						tournament.updateBracketResult(match.index, report.score1, report.score2);
					} else if (match.pool != null) {
						tournament.updateWinnersCourtResult(
							match.pool,
							match.index,
							report.score1 === 1 ? 1 : 2
						);
					} else {
						const roundIdx = ts.schedule.length - 1;
						const targetMatch = ts.schedule[roundIdx]?.matches[match.index];
						if (targetMatch) {
							tournament.updateMatchScore(roundIdx, match.index, {
								...targetMatch,
								score1: report.score1,
								score2: report.score2
							});
							const matchKey = `round-${roundIdx}-match-${match.index}`;
							recentlyReportedMatches = {
								...recentlyReportedMatches,
								[matchKey]: 'Reported live'
							};
							const prevTimer = highlightTimers.get(matchKey);
							if (prevTimer) window.clearTimeout(prevTimer);
							highlightTimers.set(
								matchKey,
								window.setTimeout(() => {
									const { [matchKey]: _, ...rest } = recentlyReportedMatches;
									recentlyReportedMatches = rest;
									highlightTimers.delete(matchKey);
								}, 2400)
							);
						}
					}
					applied.add(report.key);
					appliedReportCount += 1;
					const matchNames = `${match.team1.map((p) => p.name).join(' / ')} vs ${match.team2.map((p) => p.name).join(' / ')}`;
					const scoreLabel =
						match.pool != null
							? `Team ${report.score1 === 1 ? 1 : 2} won`
							: `${report.score1}–${report.score2}`;
					lastAppliedReportLabel = `${matchNames} (${scoreLabel})`;
					showToast('Player score applied', {
						type: 'info',
						detail: lastAppliedReportLabel
					});
				}
				for (const key of applied) if (!reports.some((r) => r.key === key)) applied.delete(key);
			} catch {
				if (active) reportsDelayed = true;
			}
			if (active) timer = window.setTimeout(() => poll(code), 4000);
		}
		void poll(code);
		return () => {
			active = false;
			window.clearTimeout(timer);
			for (const handle of highlightTimers.values()) window.clearTimeout(handle);
			highlightTimers.clear();
		};
	});

	const autoSyncPayload = $derived(
		JSON.stringify({
			players: ts.players,
			schedule: ts.schedule,
			leaderboard: ts.leaderboard,
			rankingCriteria: ts.rankingCriteria,
			hideLeaderboard: ts.hideLeaderboard,
			tiebreaker: ts.tiebreaker,
			currentRound: ts.currentRound,
			roundStartedAt: ts.roundStartedAt,
			timer: {
				duration: ts.timer.duration,
				isRunning: ts.timer.isRunning,
				status: ts.timer.status,
				endsAt: ts.timer.endsAt ?? null,
				remainingSeconds: ts.timer.isRunning ? null : ts.timer.remainingSeconds
			},
			divisions: ts.divisions,
			divisionCourtNames: ts.divisionCourtNames,
			customCourtNames: ts.customCourtNames,
			courtFormat: ts.courtFormat,
			allowPlayerReports: ts.allowPlayerReports ?? true,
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
		if (!id || !existingLink?.editToken || !ts.players.length || isSyncing) {
			isAutoSyncing = false;
			return;
		}

		if (payload === lastAutoSyncPayload) {
			isAutoSyncing = false;
			return;
		}

		const syncId = id;
		const syncLink = existingLink;
		const seq = ++autoSyncSeq;
		const controller = new AbortController();
		activeAutoSyncController?.abort();
		activeAutoSyncController = controller;
		const snapshotState = JSON.parse(JSON.stringify(ts));
		isAutoSyncing = true;
		let timeout: number | undefined;
		let retryTimer: number | undefined;

		const schedulePush = (delayMs: number) => {
			timeout = window.setTimeout(async () => {
				if (
					controller.signal.aborted ||
					seq !== autoSyncSeq ||
					!mounted ||
					ts.tournamentId !== syncId
				) {
					if (seq === autoSyncSeq) isAutoSyncing = false;
					return;
				}
				if (activeAutoSyncPromise) {
					await activeAutoSyncPromise.catch(() => {});
				}
				if (
					controller.signal.aborted ||
					seq !== autoSyncSeq ||
					!mounted ||
					ts.tournamentId !== syncId
				) {
					if (seq === autoSyncSeq) isAutoSyncing = false;
					return;
				}
				const run = (async () => {
					try {
						const summary = await CloudService.updateSession(
							syncLink.sessionId,
							syncLink.editToken || '',
							snapshotState
						);
						if (
							controller.signal.aborted ||
							seq !== autoSyncSeq ||
							!mounted ||
							ts.tournamentId !== syncId
						) {
							return;
						}
						const nextLink: TournamentCloudLink = {
							sessionId: summary.id,
							shareCode: summary.shareCode,
							editToken: summary.editToken ?? syncLink.editToken,
							updatedAt: summary.updatedAt
						};
						saveTournamentCloudLink(syncId, nextLink);
						lastAutoSyncPayload = payload;
						autoSyncRetryCount = 0;
						cloudLink = nextLink;
						isAutoSyncing = false;
					} catch {
						if (
							controller.signal.aborted ||
							seq !== autoSyncSeq ||
							!mounted ||
							ts.tournamentId !== syncId
						) {
							return;
						}
						if (autoSyncRetryCount < MAX_AUTO_SYNC_RETRIES) {
							autoSyncRetryCount += 1;
							retryTimer = window.setTimeout(() => {
								if (!controller.signal.aborted && seq === autoSyncSeq) {
									schedulePush(0);
								}
							}, 1500 * autoSyncRetryCount);
						} else {
							autoSyncRetryCount = 0;
							isAutoSyncing = false;
							showToast('Cloud auto-sync failed', 'error');
						}
					}
				})();
				activeAutoSyncPromise = run;
				await run.finally(() => {
					if (activeAutoSyncPromise === run) activeAutoSyncPromise = null;
				});
			}, delayMs);
		};

		schedulePush(1200);

		return () => {
			if (timeout !== undefined) window.clearTimeout(timeout);
			if (retryTimer !== undefined) window.clearTimeout(retryTimer);
			controller.abort();
			if (activeAutoSyncController === controller) {
				activeAutoSyncController = null;
			}
			isAutoSyncing = false;
		};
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
					const added = tournament.addLatePlayer({
						id: createId(),
						name: name.trim(),
						lockedCourt: null
					});
					if (!added) {
						showToast('Could not add entrant. Use a unique name during an active round.', 'error');
						return;
					}
					showToast(`${name.trim()} added to tournament`);
				};

				if (format === 'americano' || format === 'team') {
					showConfirmModal(
						'Switch to Mexicano?',
						'Adding a player mid-tournament requires switching to Mexicano (Dynamic) pairings. Continue?',
						'Switch & Add',
						proceed
					);
				} else {
					proceed();
				}
			},
			format === 'winners-court'
				? 'They will join the queue for the next rotation.'
				: 'They enter the rotation for the next round with 0 points.',
			{
				inputLabel: isTeamMode ? 'Team name' : 'Player name',
				confirmText: 'Add'
			}
		);
	}

	async function handleCloudSync(copyLink = true) {
		if (!CloudService.isConfigured()) {
			showToast('Cloud sync API is not configured', 'error');
			return;
		}

		if (!ts.players.length) {
			showToast('Add players before sharing a tournament', 'warning');
			return;
		}

		autoSyncSeq += 1;
		activeAutoSyncController?.abort();
		isSyncing = true;
		try {
			if (activeAutoSyncPromise) {
				await activeAutoSyncPromise.catch(() => {});
			}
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
				editToken: summary.editToken ?? existingLink?.editToken,
				updatedAt: summary.updatedAt
			});
			if (!mounted || ts.tournamentId !== id) return;
			lastAutoSyncPayload = payload;
			autoSyncRetryCount = 0;
			cloudLink = getTournamentCloudLink(id);

			if (!copyLink) return;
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

	let qrDialog: HTMLDialogElement;
	let qrTrigger: HTMLButtonElement;
	let qrUrl = $state('');
	const qrImage = $derived(
		qrUrl
			? 'data:image/svg+xml;charset=utf-8,' +
					encodeURIComponent(renderSVG(qrUrl, { border: 4, ecc: 'M' }))
			: ''
	);
	async function openQr() {
		if (!cloudLink) await handleCloudSync(false);
		if (!mounted || !cloudLink) return;
		qrUrl = buildTournamentShareUrl(cloudLink.shareCode) + '#follow-me';
		qrDialog.showModal();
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

{#snippet matchControls()}
	<section id="tournament-tools" aria-label="Tournament controls">
		<div class="match-control-bar">
			<div class="clock-sharing">
				{#if !ts.completedAt}<MatchTimer />{/if}
				<div class="share-actions">
					{#if appliedReportCount > 0 && !ts.completedAt}
						<span
							title={lastAppliedReportLabel}
							class="inline-flex min-h-11 items-center rounded-md border border-border bg-mint px-2.5 text-xs font-semibold text-foreground"
						>
							{appliedReportCount} {appliedReportCount === 1 ? 'report' : 'reports'} applied
						</span>
					{/if}
					{#if !ts.completedAt}
						<button
							type="button"
							class="control-button control-ghost min-h-11 px-2.5 text-xs font-semibold"
							aria-pressed={ts.allowPlayerReports !== false}
							onclick={() =>
								tournament.updateField(
									'allowPlayerReports',
									ts.allowPlayerReports === false
								)}
							title="Allow or pause player score reporting"
						>
							Reports: {ts.allowPlayerReports !== false ? 'On' : 'Off'}
						</button>
					{/if}
					<button
						type="button"
						class="match-tool qr-trigger"
						disabled={isSyncing}
						bind:this={qrTrigger}
						onclick={openQr}
						title="Show QR code"
						aria-label="Show QR code"><QrCode size={19} /></button
					>
					<button
						type="button"
						class="control-button control-secondary"
						onclick={() => handleCloudSync()}
						disabled={isSyncing}
						aria-label="Share link"
					>
						{isSyncing ? 'Syncing…' : isAutoSyncing ? 'Saving…' : 'Share link'}
					</button>
				</div>
			</div>
			<div class="match-actions">
				<button
					type="button"
					class="match-tool"
					onclick={handleUndo}
					disabled={!canUndo}
					title="Undo last action"
					aria-label="Undo last action"><Icons name="undo" size={18} />Undo</button
				>
				{#if tournament.canAddLatePlayer}
					<button
						type="button"
						class="match-tool"
						onclick={handleAddLatePlayer}
						title="Add late player"
						aria-label="Add late player"><UserPlus size={18} />Add player</button
					>
				{/if}
				<button
					type="button"
					class="match-tool"
					popovertarget="display-preferences"
					aria-haspopup="dialog"
					title="Display preferences"
					aria-label="Display preferences"
				>
					<Icons name="settings" size={18} />Display
				</button>
				{#if !ts.completedAt}
					<button
						type="button"
						class="match-tool"
						onclick={handleEnd}
						title="Finish tournament"
						aria-label="Finish tournament"><Icons name="trophy" size={18} />Finish</button
					>
				{/if}
				<button
					type="button"
					class="match-tool reset-tool"
					onclick={handleReset}
					title="Reset tournament"
					aria-label="Reset tournament"><Icons name="refresh" size={18} />Reset</button
				>
			</div>
		</div>
	</section>
{/snippet}

{#if reportsDelayed && cloudLink && !ts.completedAt}
	<p role="status" class="bg-muted p-2 text-center text-sm">
		Player reports are delayed. Reconnecting…
	</p>
{/if}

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
			<span class:live={!ts.completedAt}
				>{#if !ts.completedAt}<i class="live-dot" aria-hidden="true"></i>{/if}{ts.completedAt
					? 'Tournament completed'
					: 'Live'}</span
			><span
				><span>{formatLabel}</span>{#if format !== 'bracket'} · {courts}
					{courts === 1 ? 'court' : 'courts'}{/if}{#if format !== 'winners-court' && format !== 'bracket'} · {scoringLabel}{/if}</span
			>
		</div>
		<h1 class="section-heading">
			<button type="button" class="min-h-11" onclick={handleRename} title="Rename tournament"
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
	{#if ts.completedAt && podiumWinners.length > 0}
		<section
			class="final-podium"
			class:podium-trio={podiumWinners.length === 3 &&
				podiumWinners.every((p, i) => p.currentRank === i + 1)}
			aria-label="Final podium"
		>
			{#each podiumWinners as winner (winner.id)}
				{@const place = winner.currentRank}
				<article
					class="podium-step"
					class:first={place === 1}
					class:second={place === 2}
					class:third={place === 3}
				>
					<div class="podium-rank">
						{#if place === 1}<Icons name="trophy" size={16} />{/if}
						<span>#{place}</span>
					</div>
					<strong class="podium-name">{winner.name}</strong>
					<span class="podium-meta">{winner.points} pts · {winner.wins} wins</span>
				</article>
			{/each}
		</section>
	{/if}
	<!-- Main View Area -->
	<div
		id="current-matches"
		class="space-y-8"
		style:--match-scale={ts.textSize / 100}
		style:--match-columns={columns > 0
			? `repeat(${columns}, minmax(0, 1fr))`
			: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))'}
	>
		<CourtViewSwitch bind:courtView />
		{#if format === 'bracket'}
			<div transition:fade={{ duration: 600 }}>
				<BracketView {courtView} />
				{@render matchControls()}
			</div>
		{:else if format === 'winners-court'}
			<div transition:fade={{ duration: 600 }}>
				<WinnersCourtView {courtView} />
				{@render matchControls()}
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
					<div class="relative w-full" in:fade={{ duration: 240 }}>
						<Schedule {courtView} {matchControls} reportedMatches={recentlyReportedMatches} />
					</div>

					<!-- Playoff Standings (Horizontal bar if active) -->
					{#if isDivision && !ts.hideLeaderboard}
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
									{#each activeByes as p, bIdx (p.id)}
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

							{#if ts.hideLeaderboard}
								<div
									class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2.5 text-xs"
								>
									<span class="font-semibold text-muted-foreground">
										Standings are hidden for spectators
									</span>
									<button
										type="button"
										class="control-button control-secondary min-h-11 px-3 text-xs font-semibold"
										onclick={() => tournament.updateField('hideLeaderboard', false)}
									>
										Show standings
									</button>
								</div>
							{/if}

							<div class="space-y-5">
								{#each compactDivisionGroups as divGroup (divGroup.id)}
									<div class="space-y-2">
										<h4 class="text-xs font-semibold tracking-normal text-muted-foreground">
											Division {divGroup.name}
										</h4>
										<div class="overflow-x-auto pr-1">
											<table class="w-full">
												<thead>
													<tr
														class="border-b border-border text-left text-xs font-semibold tracking-normal text-muted-foreground"
													>
														<th scope="col" class="w-12 py-2 text-center">Rank</th>
														<th scope="col" class="py-2">Team</th>
														<th scope="col" class="w-14 py-2 text-right text-accent-ink">MP</th>
														<th scope="col" class="w-12 py-2 text-right">W</th>
													</tr>
												</thead>
												<tbody>
													{#each divGroup.players as player, idx (player.id)}
														{@const rank = ts.hideLeaderboard ? idx + 1 : player.currentRank}
														<tr
															class="group/row border-b border-border transition-all last:border-b-0 hover:bg-foreground/[0.04]"
														>
															<td class="py-2 text-center">
																<span
																	class={cn(
																		'inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold',
																		!ts.hideLeaderboard && rank === 1
																			? 'bg-mint text-foreground shadow-sm shadow-foreground/5'
																			: !ts.hideLeaderboard && rank === 2
																				? 'bg-foreground/20 text-foreground'
																				: !ts.hideLeaderboard && rank === 3
																					? 'bg-foreground/10 text-foreground/80'
																					: 'bg-foreground/[0.03] text-muted-foreground'
																	)}
																>
																	{ts.hideLeaderboard ? '–' : rank}
																</span>
															</td>
															<td class="max-w-[180px] py-1">
																<button
																	type="button"
																	onclick={() =>
																		(historyPlayer = { id: player.id, name: player.name })}
																	class="min-h-11 w-full cursor-pointer text-left text-xs font-semibold tracking-normal break-words text-foreground transition-colors hover:text-accent-ink group-hover/row:text-accent-ink"
																>
																	{player.name}
																</button>
															</td>
															<td
																class="py-2 text-right text-xs font-semibold text-accent-ink tabular-nums"
															>
																{ts.hideLeaderboard ? '–' : (player.matchPoints ?? 0)}
															</td>
															<td
																class="py-2 text-right text-xs font-semibold text-muted-foreground tabular-nums"
															>
																{ts.hideLeaderboard ? '–' : player.wins}
															</td>
														</tr>
													{/each}
												</tbody>
											</table>
										</div>
									</div>
								{/each}
							</div>

							<div
								class="flex items-center justify-between border-t border-border pt-3 text-xs font-semibold tracking-normal"
							>
								<span class="text-muted-foreground">{compactLeaderboard.length} Teams Active</span
								>
								<a
									href="#leaderboard-full"
									class="inline-flex min-h-11 cursor-pointer items-center gap-1 text-accent-ink transition-colors hover:text-foreground"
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
									{#each upcomingRounds as round (round.number)}
										<div class="space-y-2">
											<div class="flex items-center justify-between border-b border-border pb-1">
												<span class="text-xs font-semibold tracking-normal text-muted-foreground"
													>{round.name || `Round ${round.number}`}</span
												>
												<span class="text-xs font-semibold tracking-normal text-accent-ink">
													{getEstimatedRoundStartRelativeLabel(ts, round.number - 1)}
												</span>
											</div>

											<div class="space-y-0 divide-y divide-border/5">
												{#each round.matches as match, mIdx (`${round.number}-${match.court}-${mIdx}`)}
													{@const matchDivision =
														format === 'division' ? (match.team1[0] as any)?.division || 'A' : null}
													<div class="flex items-center justify-between gap-3 py-2.5">
														<div
															class="flex min-w-[70px] shrink-0 items-center gap-1.5 text-xs font-semibold tracking-normal text-muted-foreground"
														>
															<span>{getCourtName(match.court, matchDivision)}</span>
															{#if matchDivision}
																<span class="text-accent-ink">({matchDivision})</span>
															{/if}
														</div>

														<div
															class="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs font-bold tracking-normal text-foreground/85"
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

	<dialog
		id="display-preferences"
		popover="auto"
		aria-labelledby="display-title"
		class="fixed inset-0 m-auto h-fit max-h-[85dvh] w-[min(22rem,calc(100%-2rem))] overflow-y-auto rounded-lg border border-border bg-popover p-5 text-popover-foreground shadow-lg"
	>
		<div class="mb-4 flex items-center justify-between">
			<h2 id="display-title" class="font-display text-xl font-semibold">Display preferences</h2>
			<button
				type="button"
				popovertarget="display-preferences"
				popovertargetaction="hide"
				class="grid size-11 place-items-center"
				aria-label="Close display preferences"
				title="Close display preferences"><Icons name="x" size={18} /></button
			>
		</div>
		{#if format !== 'bracket' && gridCourts > 1}
			<fieldset class="mb-5 hidden sm:block">
				<legend class="mb-2 font-semibold">Courts per row</legend>
				<div class="flex flex-wrap gap-1">
					{#each [0, 1, 2, 3, 4].slice(0, gridCourts + 1) as num (num)}
						<button
							type="button"
							class="control-button control-secondary min-h-11 min-w-11"
							aria-pressed={columns === num}
							onclick={() => tournament.updateField('gridColumns', num)}
							>{num === 0 ? 'Auto' : num}</button
						>
					{/each}
				</div>
			</fieldset>
		{/if}
		<label for="match-text-size" class="flex justify-between font-semibold"
			>Match text size
			<span aria-hidden="true">{ts.textSize}%</span></label
		>
		<input
			id="match-text-size"
			type="range"
			min="50"
			max="350"
			step="10"
			value={ts.textSize}
			aria-valuetext={ts.textSize + '%'}
			oninput={(event) => tournament.updateField('textSize', event.currentTarget.valueAsNumber)}
			class="h-11 w-full accent-primary"
		/>
	</dialog>
	<dialog
		bind:this={qrDialog}
		onclose={() => qrTrigger?.focus({ preventScroll: true })}
		aria-labelledby="follow-qr-title"
		class="m-auto max-h-[90dvh] w-[min(24rem,92vw)] overflow-auto rounded-xl border border-border bg-card p-5 text-foreground backdrop:bg-black/65"
	>
		<h2 id="follow-qr-title" class="text-xl font-semibold">Scan to follow your matches</h2>
		<p class="my-2 text-sm">
			Choose your name or team to follow your court and report your result.
		</p>
		{#if qrImage}<img
				src={qrImage}
				alt="QR code to open Follow me"
				class="mx-auto my-4 block aspect-square w-full max-w-[min(18rem,45dvh)]"
			/>{/if}
		<div class="flex flex-wrap items-center justify-between gap-2">
			<a
				class="inline-flex min-h-11 items-center underline"
				href={qrUrl}
				target="_blank"
				rel="noreferrer">Open Follow me</a
			>
			<form method="dialog">
				<button type="submit" class="control-button control-secondary min-h-11 px-4">Close</button>
			</form>
		</div>
	</dialog>
</div>

<style>
	#current-matches :global(.padel-court) {
		font-size: calc(1rem * var(--match-scale));
		container-type: inline-size;
		aspect-ratio: auto;
	}
	#current-matches :global(.court-half) {
		min-height: 50cqi;
	}
	#display-preferences::backdrop {
		background: #0004;
	}
	#display-preferences button[aria-pressed='true'] {
		background: var(--primary);
		color: var(--primary-foreground);
	}
	@media (min-width: 640px) {
		#current-matches :global(.match-grid) {
			grid-template-columns: var(--match-columns);
		}
	}

	#tournament-tools {
		container-type: inline-size;
		scroll-margin-top: 5rem;
	}
	.match-control-bar {
		border: 1px solid var(--border);
		border-radius: var(--control-radius);
		background: var(--card);
	}
	.clock-sharing,
	.share-actions,
	.match-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
	}
	.clock-sharing {
		padding: 0.375rem 0.5rem;
		justify-content: space-between;
		gap: 0.25rem;
	}
	.share-actions {
		margin-inline-start: auto;
		gap: 0.25rem;
	}
	.share-actions .control-button {
		padding: 0.5rem 0.75rem;
		min-height: 44px;
	}
	.match-actions {
		border-top: 1px solid var(--border);
		padding: 0.25rem;
	}
	.match-control-bar :global(.match-tool) {
		display: inline-flex;
		flex: 1 0 auto;
		min-width: 44px;
		white-space: nowrap;
		min-height: 48px;
		align-items: center;
		justify-content: center;
		flex-direction: column;
		gap: 0.125rem;
		padding: 0.25rem;
		border-radius: var(--control-radius);
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--muted-foreground);
	}
	.match-control-bar :global(.match-tool:not(:disabled):hover),
	.match-control-bar :global(.match-tool[data-state='open']) {
		background: var(--muted);
		color: var(--foreground);
	}
	.match-control-bar :global(.match-tool:disabled) {
		opacity: 0.45;
	}
	.match-control-bar :global(.match-tool:focus-visible) {
		outline: 2px solid var(--ring);
		outline-offset: -2px;
	}
	.match-control-bar .qr-trigger {
		min-width: 44px;
		flex: none;
		color: var(--accent-ink);
	}
	.match-control-bar .reset-tool:hover:not(:disabled) {
		color: var(--destructive);
	}
	@container (min-width: 44rem) {
		.match-control-bar {
			display: flex;
			align-items: center;
		}
		.clock-sharing {
			flex: 1;
		}
		.match-actions {
			border-top: 0;
			border-inline-start: 1px solid var(--border);
		}
		.match-actions :global(.match-tool) {
			min-width: 3.5rem;
			padding-inline: 0.625rem;
		}
	}

	:global(html:has(dialog:modal)) {
		overflow: hidden;
		scroll-behavior: auto;
	}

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
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		background: var(--ball);
		color: var(--ball-ink);
		padding: 0.15rem 0.5rem;
		border-radius: 0.15rem;
	}
	.live-dot {
		width: 0.42rem;
		height: 0.42rem;
		border-radius: 50%;
		background: currentColor;
	}
	@media (prefers-reduced-motion: no-preference) {
		.live-dot {
			animation: active-live-pulse 2.2s ease-in-out infinite;
		}
	}
	@keyframes active-live-pulse {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.4;
		}
	}
	.final-podium {
		display: grid;
		gap: 0.75rem;
		margin-bottom: 1.5rem;
		grid-template-columns: 1fr;
	}
	@media (min-width: 640px) {
		.final-podium {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			align-items: end;
		}
	}
	.podium-step {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: 1rem 1.1rem;
		border-radius: 0.75rem;
		border: 1px solid var(--border);
		background: var(--card);
	}
	.podium-step.first {
		border-color: var(--primary);
		background: var(--mint);
	}
	@media (min-width: 640px) {
		.podium-trio .second {
			order: 1;
		}
		.podium-step.first {
			padding-block: 1.25rem;
		}
		.podium-trio .first {
			order: 2;
		}
		.podium-trio .third {
			order: 3;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.podium-step {
			animation: podium-rise 320ms cubic-bezier(0.16, 1, 0.3, 1) both;
		}
		.podium-step.third {
			animation-delay: 0ms;
		}
		.podium-step.second {
			animation-delay: 100ms;
		}
		.podium-step.first {
			animation-delay: 200ms;
		}
	}
	@keyframes podium-rise {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
	.podium-rank {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		font-family: var(--font-display);
		font-size: 1rem;
		font-weight: 700;
		color: var(--accent-ink);
	}
	.podium-name {
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--foreground);
		overflow-wrap: anywhere;
	}
	.podium-meta {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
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
