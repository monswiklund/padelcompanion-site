<script lang="ts">
	import Icons from '$lib/components/Icons.svelte';
	import PlayerMatchHistory from './PlayerMatchHistory.svelte';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { tournament } from '$lib/stores/tournament.svelte';
	import {
		rankedStandings,
		rankingValue,
		rankingLabels
	} from '$lib/tournament/scoring/playerStats';
	import { copyLeaderboardToClipboard } from '$lib/tournament/ui/setup/exportShare';
	import { showToast, cn } from '$lib/shared/utils';

	const ts = $derived(tournament.state);
	const leaderboard = $derived(ts.leaderboard);
	const rankingCriteria = $derived(ts.rankingCriteria);
	const metricMode = $derived<'avgPoints' | 'pointRatio' | 'winRatio'>(
		rankingCriteria === 'avgPoints'
			? 'avgPoints'
			: rankingCriteria === 'pointRatio'
				? 'pointRatio'
				: 'winRatio'
	);
	const hideLeaderboard = $derived(ts.hideLeaderboard);
	const showPositionChanges = $derived(ts.showPositionChanges);
	const leaderboardColumns = $derived(ts.leaderboardColumns);
	const format = $derived(ts.format);

	const isDivision = $derived(format === 'division');
	const isPlayoffs = $derived(leaderboard.length > 0 && ts.schedule.some((r) => !!r.name));
	const tiebreakerLabel = $derived(
		ts.tiebreaker === 'most_won'
			? 'Most points won'
			: ts.tiebreaker === 'shared'
				? 'Shared rank'
				: 'Point difference'
	);
	const criteriaTabs = [
		{ id: 'points', label: 'Points' },
		{ id: 'avgPoints', label: 'Avg pts' },
		{ id: 'wins', label: 'Wins' },
		{ id: 'winRatio', label: 'Win%' },
		{ id: 'pointRatio', label: 'Pts%' }
	] as const;

	let searchQuery = $state('');
	let isExpanded = $state(false);
	let isSmallScreen = $state(false);
	let prefersReducedMotion = $state(false);

	// Match History Modal State
	let historyPlayer = $state<{ id: string; name: string } | null>(null);

	// Resize Listener
	import { onMount, onDestroy } from 'svelte';
	function handleResize() {
		isSmallScreen = window.innerWidth < 800;
	}
	onMount(() => {
		prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		handleResize();
		window.addEventListener('resize', handleResize);
	});
	onDestroy(() => {
		if (typeof window !== 'undefined') {
			window.removeEventListener('resize', handleResize);
		}
	});

	// Effective columns considering screen size
	const effectiveColumns = $derived(isSmallScreen ? 1 : leaderboardColumns || 1);

	// Sort and process standings
	const processedLeaderboard = $derived.by(() => {
		let list = rankedStandings(ts);

		if (searchQuery.trim()) {
			const query = searchQuery.toLowerCase().trim();
			list = list.filter((p) => p.name.toLowerCase().includes(query));
		}

		return list;
	});

	const visibleLeaderboard = $derived.by(() => {
		if (
			isDivision ||
			isExpanded ||
			searchQuery.trim() ||
			processedLeaderboard.length <= 12 ||
			effectiveColumns > 1
		) {
			return processedLeaderboard;
		}
		return processedLeaderboard.slice(0, 10);
	});

	const divisionGroups = $derived.by(() => {
		if (!isDivision) return [];
		const groups = new Map<
			string,
			{ id: string; name: string; order: number; players: typeof processedLeaderboard }
		>();
		for (const player of processedLeaderboard) {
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

	const totalCount = $derived(processedLeaderboard.length);

	function getColumnData() {
		const cols = Math.max(1, effectiveColumns);
		if (cols === 1 || searchQuery) return [visibleLeaderboard];

		const perCol = Math.ceil(visibleLeaderboard.length / cols);
		const result = [];
		for (let i = 0; i < cols; i++) {
			result.push(visibleLeaderboard.slice(i * perCol, (i + 1) * perCol));
		}
		return result;
	}

	const columnData = $derived(getColumnData());

	function formatMetricCell(player: (typeof processedLeaderboard)[number]) {
		if (hideLeaderboard || !player.played) return '-';
		if (metricMode === 'avgPoints') {
			return ((player.points ?? 0) / player.played).toFixed(1);
		}
		return `${Math.round(rankingValue(player, metricMode) * 100)}%`;
	}

	function getRankClass(rank: number) {
		if (hideLeaderboard) return '';
		if (rank === 1) return 'bg-mint/40';
		if (rank === 2) return 'bg-muted';
		if (rank === 3) return 'bg-peach/40';
		return '';
	}

	async function handleShare() {
		const success = await copyLeaderboardToClipboard(ts);
		if (success) {
			showToast('Leaderboard copied to clipboard!', 'success');
		} else {
			showToast('Failed to copy leaderboard', 'error');
		}
	}

	function handlePrint() {
		window.print();
	}
</script>

<div class="leaderboard-section relative z-10 rounded-card border border-border bg-card/40">
	{#if historyPlayer}
		<PlayerMatchHistory
			playerId={historyPlayer.id}
			playerName={historyPlayer.name}
			isOpen={!!historyPlayer}
			onClose={() => (historyPlayer = null)}
		/>
	{/if}

	<div class="overflow-hidden rounded-card">
		<!-- Header with controls -->
		<div class="space-y-4 border-b border-border p-4 sm:p-6">
			<div class="flex flex-col items-start justify-between gap-4 xl:flex-row">
				<div class="space-y-2">
					<h3 class="text-2xl leading-tight font-semibold text-foreground">
						{isPlayoffs ? 'Group Stage Standings' : 'Live Standings'}
					</h3>
					<div class="flex items-center gap-4">
						<div class="h-px w-10 bg-border"></div>
						<p class="text-xs font-semibold tracking-normal text-muted-foreground">
							{hideLeaderboard
								? 'Scores are hidden — use the eye button to reveal them.'
								: 'Updated after each round'}
						</p>
					</div>
				</div>

				<div class="flex w-full flex-wrap items-center gap-3 xl:w-auto">
					<!-- Ranking Criteria / Division Tiebreaker -->
					{#if isDivision}
						<div
							class="flex min-h-[44px] items-center rounded-xl border border-border bg-secondary px-3.5 py-2 text-xs font-semibold text-muted-foreground"
						>
							Tiebreaker: <span class="ml-1 text-foreground">{tiebreakerLabel}</span>
						</div>
					{:else}
						<div
							class="flex w-full flex-wrap gap-1 rounded-xl border border-border bg-secondary p-1 sm:w-auto"
							role="group"
							aria-label="Ranking criteria"
						>
							{#each criteriaTabs as tab (tab.id)}
								<button
									type="button"
									aria-pressed={rankingCriteria === tab.id}
									onclick={() => tournament.updateField('rankingCriteria', tab.id)}
									style="min-width: 44px;"
									class={cn(
										'min-h-[44px] flex-1 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap tracking-normal transition-all',
										rankingCriteria === tab.id
											? 'bg-mint text-foreground shadow-sm shadow-foreground/5'
											: 'text-muted-foreground hover:text-foreground'
									)}
								>
									{tab.label}
								</button>
							{/each}
						</div>
					{/if}

					<!-- Toggles -->
					<div class="flex shrink-0 rounded-xl border border-border bg-foreground/5 p-1">
						<button
							type="button"
							class={cn(
								'flex h-[44px] w-[44px] items-center justify-center rounded-lg p-3 transition-all',
								!hideLeaderboard
									? 'bg-accent text-accent-foreground'
									: 'text-muted-foreground hover:text-foreground'
							)}
							onclick={() => tournament.updateField('hideLeaderboard', !hideLeaderboard)}
							title="Toggle Scores"
							aria-label="Toggle scores"
							aria-pressed={!hideLeaderboard}
						>
							<Icons name="eye" size={16} />
						</button>
						<button
							type="button"
							class={cn(
								'flex h-[44px] w-[44px] items-center justify-center rounded-lg p-3 transition-all',
								showPositionChanges
									? 'bg-accent text-accent-foreground'
									: 'text-muted-foreground hover:text-foreground'
							)}
							onclick={() => tournament.updateField('showPositionChanges', !showPositionChanges)}
							title="Toggle Rank History"
							aria-label="Toggle rank history"
							aria-pressed={showPositionChanges}
						>
							<Icons name="history" size={16} />
						</button>
					</div>
				</div>
			</div>

			<!-- Search Bar -->
			<div class="group relative">
				<div
					class="absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-foreground"
				>
					<Icons name="search" size={20} />
				</div>
				<input
					type="search"
					enterkeyhint="search"
					aria-label={isDivision ? 'Search teams...' : 'Search players...'}
					class="control-field control-search w-full rounded-xl border border-border bg-secondary py-3.5 pr-12 pl-12 text-base font-semibold tracking-normal text-foreground transition-all placeholder:text-muted-foreground focus:border-accent focus:bg-secondary/80 focus:outline-none"
					placeholder={isDivision ? 'Search teams...' : 'Search players...'}
					bind:value={searchQuery}
				/>
				{#if searchQuery}
					<button
						type="button"
						aria-label="Clear search"
						class="control-button control-ghost control-icon absolute top-1/2 right-2 flex h-[44px] w-[44px] -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground"
						onclick={() => (searchQuery = '')}
					>
						<Icons name="x" size={18} />
					</button>
				{/if}
			</div>
		</div>

		<!-- Table Body -->
		{#if isDivision}
			<!-- Division Layout -->
			<div
				class="p-4 md:p-8 {effectiveColumns === 1
					? 'space-y-12'
					: `grid gap-8 ${effectiveColumns === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}"
			>
				{#each divisionGroups as division (division.id)}
					<div class="min-w-0 space-y-6">
						<h4 class="pl-2 font-display text-sm font-semibold tracking-normal text-foreground">
							Division {division.name}
						</h4>
						<div
							class="overflow-x-auto rounded-card border border-border bg-foreground/[0.02]"
							role="region"
							aria-label={`Division ${division.name} standings`}
						>
							<table class="w-full min-w-[26rem]">
								<thead>
									<tr class="border-b border-border bg-foreground/[0.03]">
										<th
											scope="col"
											class="w-12 px-2 py-4 text-center text-xs font-semibold tracking-normal text-muted-foreground"
											>Rank</th
										>
										<th
											scope="col"
											class="min-w-[8rem] px-2 py-4 text-left text-xs font-semibold tracking-normal text-muted-foreground"
											>Team</th
										>
										<th
											scope="col"
											class="w-10 px-1.5 py-4 text-center text-xs font-semibold tracking-normal text-muted-foreground"
											>P</th
										>
										<th
											scope="col"
											class="w-10 px-1.5 py-4 text-center text-xs font-semibold tracking-normal text-muted-foreground"
											>W</th
										>
										<th
											scope="col"
											class="w-12 px-1.5 py-4 text-center text-xs font-semibold tracking-normal text-muted-foreground"
											>+/-</th
										>
										<th
											scope="col"
											class="w-12 px-1.5 py-4 text-center text-xs font-semibold tracking-normal text-muted-foreground"
											>Pts</th
										>
										<th
											scope="col"
											class="w-12 px-2 py-4 text-center text-xs font-semibold tracking-normal text-accent-ink"
											>MP</th
										>
									</tr>
								</thead>
								<tbody>
									{#each division.players as player, idx (player.id)}
										{@const mp = (player as { matchPoints?: number }).matchPoints ?? 0}
										{@const diff = (player.points ?? 0) - (player.pointsLost ?? 0)}
										{@const rank = hideLeaderboard ? idx + 1 : player.currentRank}
										<tr
											animate:flip={{ duration: prefersReducedMotion ? 0 : 280, easing: cubicOut }}
											class="group/row border-b border-border transition-colors last:border-b-0 hover:bg-foreground/[0.05]"
										>
											<td class="px-2 py-3 text-center">
												<span
													class={cn(
														'inline-flex h-8 w-8 items-center justify-center rounded-xl text-xs font-semibold transition-all',
														!hideLeaderboard && rank === 1
															? 'bg-mint text-foreground shadow-sm shadow-foreground/5'
															: 'bg-secondary text-muted-foreground'
													)}
												>
													{hideLeaderboard ? '–' : rank}
												</span>
											</td>
											<td class="px-2 py-2">
												<button
													type="button"
													onclick={() => (historyPlayer = { id: player.id, name: player.name })}
													class="min-h-11 w-full cursor-pointer text-left text-xs font-semibold tracking-normal break-words text-foreground transition-all hover:text-accent-ink group-hover/row:text-accent-ink"
												>
													{player.name}
												</button>
											</td>
											<td class="px-1.5 py-3 text-center text-xs font-semibold text-muted-foreground tabular-nums"
												>{player.played}</td
											>
											<td class="px-1.5 py-3 text-center text-xs font-semibold text-muted-foreground tabular-nums"
												>{hideLeaderboard ? '–' : player.wins}</td
											>
											<td class="px-1.5 py-3 text-center text-xs font-semibold text-muted-foreground tabular-nums"
												>{hideLeaderboard ? '–' : diff > 0 ? `+${diff}` : diff}</td
											>
											<td class="px-1.5 py-3 text-center text-xs font-semibold text-muted-foreground tabular-nums"
												>{hideLeaderboard ? '–' : (player.points ?? 0)}</td
											>
											<td class="px-2 py-3 text-center text-xs font-semibold text-accent-ink tabular-nums"
												>{hideLeaderboard ? '–' : mp}</td
											>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<!-- Standard Layout -->
			<div
				class="grid gap-0 p-0 {effectiveColumns === 1
					? 'grid-cols-1'
					: effectiveColumns === 2
						? 'grid-cols-2'
						: 'grid-cols-3'}"
			>
				{#each columnData as dataSlice, sliceIdx (sliceIdx)}
					<div
						class="overflow-x-auto border-r border-border last:border-r-0"
						role="region"
						aria-label={columnData.length > 1 ? `Standings column ${sliceIdx + 1}` : 'Standings'}
					>
						<table class="w-full min-w-[24rem]">
							<thead>
								<tr class="border-b border-border bg-foreground/[0.03]">
									<th
										scope="col"
										class="w-16 px-2 py-4 text-center text-xs font-semibold tracking-normal text-muted-foreground sm:w-20"
										>Rank</th
									>
									<th
										scope="col"
										class="min-w-[7.5rem] px-2 py-4 text-left text-xs font-semibold tracking-normal text-muted-foreground"
										>Player</th
									>
									<th
										scope="col"
										class="w-14 px-2 py-4 text-center text-xs font-semibold tracking-normal text-accent-ink sm:w-20"
										>Points</th
									>
									<th
										scope="col"
										class="w-12 px-2 py-4 text-center text-xs font-semibold tracking-normal text-muted-foreground sm:w-16"
										>Wins</th
									>
									<th
										scope="col"
										class="w-16 px-2 py-4 text-center text-xs font-semibold tracking-normal text-muted-foreground sm:w-20"
										>{metricMode === 'avgPoints' ? 'Avg pts' : rankingLabels[metricMode]}</th
									>
									<th
										scope="col"
										class="w-14 px-2 py-4 text-center text-xs font-semibold tracking-normal text-muted-foreground sm:w-16"
										>Played</th
									>
								</tr>
							</thead>
							<tbody>
								{#each dataSlice as player (player.id)}
									{@const rank = player.currentRank}
									{@const prevRank = player.previousRank || rank}
									{@const rankChange = prevRank - rank}
									{@const rankClass = getRankClass(rank)}

									<tr
										animate:flip={{ duration: prefersReducedMotion ? 0 : 280, easing: cubicOut }}
										class={cn(
											'group/row relative overflow-hidden border-b border-border transition-colors last:border-b-0 hover:bg-foreground/[0.06]',
											rankClass
										)}
									>
										<td class="px-2 py-3 text-center">
											<div class="flex items-center justify-center gap-2">
												<span
													class={cn(
														'inline-flex h-9 w-9 items-center justify-center rounded-lg text-[13px] font-semibold transition-all sm:h-10 sm:w-10',
														!hideLeaderboard && rank === 1
															? 'bg-mint text-foreground shadow-sm'
															: !hideLeaderboard && rank === 2
																? 'bg-foreground/20 text-foreground'
																: !hideLeaderboard && rank === 3
																	? 'bg-foreground/10 text-foreground/80'
																	: 'bg-secondary text-muted-foreground'
													)}
												>
													{!hideLeaderboard ? rank : '-'}
												</span>
												{#if !hideLeaderboard && showPositionChanges && rankChange !== 0}
													<span
														class={cn(
															'text-xs font-semibold',
															rankChange > 0 ? 'text-success' : 'text-destructive'
														)}
													>
														<span class="sr-only">{rankChange > 0 ? 'Up' : 'Down'} </span><Icons
															name={rankChange > 0 ? 'chevron-up' : 'chevron-down'}
															size={16}
															class="inline-block align-middle"
														/>{Math.abs(rankChange)}
													</span>
												{/if}
											</div>
										</td>
										<td class="px-2 py-2">
											<button
												type="button"
												onclick={() => (historyPlayer = { id: player.id, name: player.name })}
												class="min-h-11 w-full cursor-pointer text-left text-xs font-semibold tracking-normal break-words text-foreground transition-colors hover:text-accent-ink group-hover/row:text-accent-ink"
											>
												{player.name}
											</button>
										</td>
										<td class="px-2 py-3 text-center text-[13px] font-semibold text-foreground tabular-nums"
											>{!hideLeaderboard ? player.points : '-'}</td
										>
										<td class="px-2 py-3 text-center text-[13px] font-semibold text-muted-foreground tabular-nums"
											>{!hideLeaderboard ? player.wins : '-'}</td
										>
										<td class="px-2 py-3 text-center text-[13px] font-semibold text-muted-foreground tabular-nums">
											{formatMetricCell(player)}
										</td>
										<td class="px-2 py-3 text-center text-[13px] font-semibold text-muted-foreground tabular-nums"
											>{player.played}</td
										>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/each}
			</div>
		{/if}

		<!-- Footer -->
		<div
			class="flex flex-col items-center justify-between gap-4 border-t border-border bg-muted/40 p-4 sm:flex-row sm:p-6"
		>
			<div class="flex items-center gap-10">
				<div class="flex flex-col gap-1">
					<span class="text-xs font-semibold tracking-normal text-muted-foreground"
						>{isDivision ? 'Teams' : 'Players'}</span
					>
					<span class="font-display text-2xl leading-none font-semibold text-foreground"
						>{totalCount} Active</span
					>
				</div>
				{#if !isDivision && !isExpanded && totalCount > 10 && effectiveColumns === 1}
					<button
						type="button"
						class="control-button control-secondary min-h-[44px] rounded-xl border border-border bg-foreground/5 px-5 py-3 text-xs font-semibold tracking-normal text-foreground transition-all hover:bg-foreground/10 active:scale-95"
						onclick={() => (isExpanded = true)}
					>
						Show All (+{totalCount - 10})
					</button>
				{/if}
			</div>

			<div class="flex gap-2">
				<button
					type="button"
					class="control-button control-ghost min-h-[44px] px-4 py-3 text-xs font-semibold tracking-normal text-muted-foreground transition-all hover:text-foreground"
					onclick={handleShare}
				>
					Share Results
				</button>
				<button
					type="button"
					class="control-button control-primary min-h-[44px] rounded-xl bg-foreground px-4 py-3 text-xs font-semibold tracking-normal text-background shadow-sm transition-all active:scale-95"
					onclick={handlePrint}
				>
					Print Data
				</button>
			</div>
		</div>
	</div>
</div>
