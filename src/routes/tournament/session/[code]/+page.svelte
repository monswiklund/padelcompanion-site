<script lang="ts">
	import BracketView from '$lib/components/tournament/BracketView.svelte';
	import WinnersCourtView from '$lib/components/tournament/WinnersCourtView.svelte';
	import { createId } from '$lib/shared/utils';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { tournament } from '$lib/stores/tournament.svelte';
	import { CloudService } from '$lib/tournament/sync/cloud';
	import { getTournamentRoute } from '$lib/tournament/navigation';
	import { getCourtDisplayName } from '$lib/tournament/courtNames';
	import Button from '$lib/components/ui/Button.svelte';
	import { onDestroy, onMount } from 'svelte';
	import { fade } from 'svelte/transition';

	const POLL_MS = 4000;
	const shareCode = $derived($page.params.code);

	let status = $state<'loading' | 'ready' | 'error'>('loading');
	let errorMessage = $state('');
	let liveState = $state<any>(null);
	let lastUpdated = $state('');
	let pollId: number | null = null;

	const activeRound = $derived(liveState?.schedule?.[liveState.schedule.length - 1] ?? null);
	const upcomingRounds = $derived(
		(liveState?.allRounds ?? []).slice(liveState?.schedule?.length ?? 0)
	);
	const standings = $derived(
		[...(liveState?.leaderboard ?? [])].sort((a, b) => {
			if ((b.points ?? 0) !== (a.points ?? 0)) return (b.points ?? 0) - (a.points ?? 0);
			if ((b.wins ?? 0) !== (a.wins ?? 0)) return (b.wins ?? 0) - (a.wins ?? 0);
			return (b.points ?? 0) - (b.pointsLost ?? 0) - ((a.points ?? 0) - (a.pointsLost ?? 0));
		})
	);

	onMount(() => {
		loadLiveSnapshot(false);
		pollId = window.setInterval(() => loadLiveSnapshot(true), POLL_MS);
	});

	onDestroy(() => {
		if (pollId) window.clearInterval(pollId);
	});

	async function loadLiveSnapshot(silent: boolean) {
		const code = shareCode?.trim().toUpperCase();
		if (!code) {
			status = 'error';
			errorMessage = 'Missing tournament code.';
			return;
		}

		try {
			const snapshot = await CloudService.getSession(code);
			liveState = CloudService.restoreState(snapshot);
			lastUpdated = new Date(snapshot.exportedAt || Date.now()).toLocaleTimeString([], {
				hour: '2-digit',
				minute: '2-digit',
				second: '2-digit'
			});
			status = 'ready';
			errorMessage = '';
		} catch (error) {
			if (!silent) status = 'error';
			errorMessage = error instanceof Error ? error.message : 'Failed to load tournament';
		}
	}

	function getCourtName(court: number, division?: string | null) {
		return getCourtDisplayName(liveState, court, division);
	}

	function formatTeam(players: Array<{ name: string }> = []) {
		return players.map((player) => player.name).join(' / ');
	}

	function openEditableCopy() {
		if (!liveState) return;
		tournament.setState({ ...liveState, tournamentId: createId() });
		goto(getTournamentRoute(liveState));
	}
</script>

<svelte:head>
	<title>Live Tournament | Padel Companion</title>
</svelte:head>

<div class="min-h-dvh bg-background px-4 py-8 text-foreground sm:px-6 lg:px-8 lg:py-12">
	<div class="mx-auto max-w-6xl" in:fade>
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
				<div class="broadcast-panel w-full max-w-md p-8 text-center">
					<div class="space-y-2">
						<h1 class="font-display text-3xl font-semibold tracking-normal text-foreground">
							Sync failed
						</h1>
						<p class="text-xs font-semibold tracking-normal text-destructive">
							{errorMessage}
						</p>
					</div>
					<div class="mt-8">
						<Button variant="secondary" onclick={() => goto('/tournament/history')} fullWidth>
							Back to history
						</Button>
					</div>
				</div>
			</div>
		{:else if liveState}
			<header
				class="mb-8 flex flex-col gap-5 border-b border-border pb-6 md:flex-row md:items-end md:justify-between"
			>
				<div class="space-y-2">
					<div class="status-chip" class:live={!liveState.completedAt}>
						{liveState.completedAt ? 'Completed tournament' : 'Live spectator'}
					</div>
					<h1 class="section-heading max-w-[14ch]">
						{liveState.tournamentName || 'Arena session'}
					</h1>
					<p class="text-xs font-semibold tracking-normal text-muted-foreground">
						Code {shareCode?.toUpperCase()} · Updated {lastUpdated}
					</p>
				</div>
				<button
					type="button"
					class="control-button control-secondary data-label min-h-12 border border-border bg-card px-5 py-3 text-muted-foreground transition-colors hover:border-foreground hover:bg-muted hover:text-foreground"
					onclick={openEditableCopy}
				>
					Open editable copy
				</button>
			</header>

			<div class="grid gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.8fr)]">
				<div class="min-w-0 space-y-8">
					{#if liveState.format === 'bracket'}
						<BracketView state={liveState} readOnly />
					{:else if liveState.format === 'winners-court'}
						<WinnersCourtView state={liveState} readOnly />
					{:else}
						<section class="border border-border bg-card">
							<div class="border-b border-border p-5">
								<h2 class="font-display text-3xl font-semibold tracking-normal text-foreground">
									{activeRound?.name || `Round ${activeRound?.number ?? 1}`}
								</h2>
								<p class="text-xs font-semibold tracking-normal text-muted-foreground">
									{activeRound?.completed ? 'Completed' : 'Now playing'}
								</p>
							</div>
							<div class="divide-y divide-border">
								{#each activeRound?.matches ?? [] as match}
									{@const matchDivision =
										liveState.format === 'division'
											? (match.team1[0] as any)?.division || 'A'
											: null}
									<article class="spectator-match">
										<h3>{getCourtName(match.court, matchDivision)}</h3>
										<div>
											<span>{formatTeam(match.team1)}</span><strong>{match.score1 ?? '–'}</strong>
										</div>
										<div>
											<span>{formatTeam(match.team2)}</span><strong>{match.score2 ?? '–'}</strong>
										</div>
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
						</section>

						{#if upcomingRounds.length}
							<section class="border border-border bg-card p-5">
								<h2 class="mb-4 text-xs font-semibold tracking-normal text-muted-foreground">
									Upcoming
								</h2>
								<div class="grid gap-3 md:grid-cols-2">
									{#each upcomingRounds.slice(0, 4) as round}
										<div class="border border-border bg-muted/40 p-4">
											<div class="mb-2 text-sm font-semibold text-foreground">
												{round.name || `Round ${round.number}`}
											</div>
											<div class="text-xs font-semibold text-muted-foreground">
												{round.matches.length} matches
											</div>
										</div>
									{/each}
								</div>
							</section>
						{/if}
					{/if}
				</div>

				<aside class="h-fit border border-border bg-card">
					<div class="border-b border-border p-5">
						<h2 class="font-display text-2xl font-semibold tracking-normal text-foreground">
							Standings
						</h2>
						<p class="text-xs font-semibold tracking-normal text-muted-foreground">
							{standings.length} active
						</p>
					</div>
					<div class="divide-y divide-border">
						{#each standings.slice(0, 12) as player, index}
							<div class="grid grid-cols-[44px_1fr_auto] items-center gap-3 p-4">
								<span
									class="flex h-8 w-8 items-center justify-center rounded-lg bg-foreground text-xs font-semibold text-background"
									>{index + 1}</span
								>
								<span class="min-w-0 text-xs font-semibold break-words text-foreground">
									{player.name}
								</span>
								<span class="text-sm font-semibold text-accent-ink tabular-nums">
									{player.points ?? 0}
								</span>
							</div>
						{/each}
					</div>
				</aside>
			</div>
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
	.spectator-match div {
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
</style>
