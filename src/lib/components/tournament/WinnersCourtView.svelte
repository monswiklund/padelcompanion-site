<script lang="ts">
	import PadelCourt from './PadelCourt.svelte';
	import type { Snippet } from 'svelte';
	import type { ReportingMatch } from '$lib/tournament/scoring/playerReports';
	import { tournament } from '$lib/stores/tournament.svelte';
	import { getCourtDisplayName } from '$lib/tournament/courtNames';
	import { cn, showToast } from '$lib/shared/utils';
	import { fade } from 'svelte/transition';

	const {
		state: externalState,
		readOnly = false,
		courtView = false,
		followedId,
		reportMatch,
		reportForm
	}: {
		state?: typeof tournament.state;
		readOnly?: boolean;
		courtView?: boolean;
		followedId?: string;
		reportMatch?: ReportingMatch | null;
		reportForm?: Snippet;
	} = $props();
	const ts = $derived(externalState ?? tournament.state);
	const disabled = $derived(readOnly || !!ts.completedAt);
	const winnersCourt = $derived(ts.winnersCourt);
	const sides = $derived(winnersCourt?.sides || {});
	const poolIds = $derived(Object.keys(sides).sort());

	function handleResult(side: string, courtIdx: number, winner: 1 | 2) {
		const current = sides[side]?.courts[courtIdx]?.winner ?? null;
		const next: 1 | 2 | null = current === winner ? null : winner;
		tournament.updateWinnersCourtResult(side, courtIdx, next);
	}

	function handleAdvance(side: string) {
		const previous = sides[side].round;
		const error = tournament.advanceWinnersCourt(side);
		if (error) showToast(error, 'error');
		else if (sides[side].round > previous) {
			showToast(`Round ${sides[side].round} is ready`, {
				type: 'success',
				detail: poolIds.length > 1 ? `Pool ${side} · Round ${previous} complete` : `Round ${previous} complete`
			});
		}
	}

	function remainingCourts(side: string) {
		return sides[side]?.courts.filter((c: { winner: number | null }) => c.winner === null).length ?? 0;
	}

	function isSideComplete(side: string) {
		return remainingCourts(side) === 0;
	}

	function movementHint(cIdx: number, totalCourts: number, hasQueue: boolean) {
		if (cIdx === 0) {
			return totalCourts > 1 || hasQueue ? 'Winners stay ↑ · Losers ↓' : 'Winners stay';
		}
		if (cIdx === totalCourts - 1 && hasQueue) {
			return 'Winners ↑ · Losers → standby';
		}
		if (cIdx === totalCourts - 1) {
			return 'Winners ↑ · Losers stay';
		}
		return 'Winners ↑ · Losers ↓';
	}

	function isFollowedTeam(team: { id?: string | number }[]) {
		return Boolean(followedId && team.some((p) => String(p.id) === followedId));
	}
</script>

<div class="animate-fade-in space-y-10 pb-20 font-sans select-none md:space-y-12">
	{#each poolIds as side (side)}
		{@const sideState = sides[side]}
		{@const remaining = remainingCourts(side)}
		<div class="space-y-6" transition:fade={{ duration: 250 }}>
			<!-- Pool Header -->
			<div class="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
				<div class="flex items-center gap-4">
					{#if poolIds.length > 1}
						<div
							class="flex h-10 w-10 items-center justify-center rounded-md bg-foreground text-xl font-semibold text-background shadow-sm"
						>
							{side}
						</div>
					{/if}
					<div class="space-y-0.5">
						<div class="flex flex-wrap items-center gap-2">
							<h3
								class="font-display text-lg leading-none font-semibold tracking-normal text-foreground md:text-xl"
							>
								Round {sideState.round}
							</h3>
							{#if winnersCourt?.twist}
								<span
									class="inline-flex items-center rounded-md border border-border bg-mint px-2.5 py-0.5 text-xs font-semibold text-foreground"
								>
									Twist · split partners
								</span>
							{/if}
						</div>
						<p class="text-xs font-semibold tracking-normal text-muted-foreground">
							Winners move up, losers move down
						</p>
					</div>
				</div>

				{#if !disabled}
					<span
						class={cn(
							'inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-semibold',
							remaining === 0
								? 'border-success/25 bg-success/10 text-success'
								: 'border-border bg-muted text-muted-foreground'
						)}
					>
						{remaining === 0
							? 'All courts decided'
							: `${remaining} ${remaining === 1 ? 'court' : 'courts'} remaining`}
					</span>
				{/if}
			</div>

			<!-- Courts Grid -->
			<div class="match-grid grid grid-cols-1 gap-6 md:gap-8 lg:grid-cols-2 xl:grid-cols-3">
				{#each sideState.courts as court, cIdx (court.id)}
					{@const isTopCourt = cIdx === 0}
					<div
						id={courtView && reportMatch?.pool === side && reportMatch?.index === cIdx
							? 'my-match'
							: undefined}
						class={cn(
							'flex flex-col space-y-2 rounded-md border border-t-[3px] p-4',
							isTopCourt
								? 'border-border border-t-primary bg-card ring-1 ring-primary/20'
								: 'border-border border-t-accent bg-card'
						)}
					>
						<div
							class="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-semibold tracking-normal text-muted-foreground"
						>
							<span class="flex flex-wrap items-center gap-2">
								<span class="text-foreground">{getCourtDisplayName(ts, court.id)}</span>
								{#if isTopCourt}
									<span
										class="rounded bg-mint px-2 py-0.5 text-[11px] font-semibold text-foreground"
									>
										Winners Court
									</span>
								{/if}
							</span>
							{#if court.winner}
								<span class="flex items-center gap-1.5 tracking-normal text-success">
									<span class="h-1.5 w-1.5 rounded-full bg-success"></span>
									Winner selected
								</span>
							{:else}
								<span>{movementHint(cIdx, sideState.courts.length, sideState.queue.length > 0)}</span>
							{/if}
						</div>

						{#if courtView && reportForm && reportMatch?.pool === side && reportMatch?.index === cIdx}
							{@render reportForm()}
						{:else if courtView}
							<PadelCourt team1={court.team1} team2={court.team2} {followedId}>
								{#snippet control(n)}
									{#if disabled}<strong>{court.winner === n ? 'Won' : '–'}</strong>
									{:else}<button
											type="button"
											aria-label={'Team ' + n + ' won'}
											aria-pressed={court.winner === n}
											onclick={() => handleResult(side, cIdx, n)}>Won</button
										>{/if}
								{/snippet}
							</PadelCourt>
						{:else}
							<div
								class="grid grid-cols-1 items-stretch gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-3"
							>
								<!-- Team 1 -->
								<button
									type="button"
									class={cn(
										'group/team relative flex min-h-11 w-full cursor-pointer flex-col justify-center overflow-hidden rounded-md border p-3 text-left transition-all sm:text-right',
										court.winner === 1
											? 'border-foreground bg-mint text-foreground shadow-sm'
											: isFollowedTeam(court.team1)
												? 'border-primary bg-accent-light/40 text-foreground hover:border-foreground/40'
												: 'border-border bg-foreground/[0.03] text-foreground/85 hover:border-foreground/25 hover:bg-foreground/[0.06]'
									)}
									{disabled}
									aria-pressed={court.winner === 1}
									onclick={() => handleResult(side, cIdx, 1)}
								>
									<span
										class={cn(
											'mb-1 text-xs font-semibold tracking-normal',
											court.winner === 1 ? 'text-accent-ink' : 'text-muted-foreground'
										)}>Team 1</span
									>
									<span
										class="match-name block w-full text-sm font-bold tracking-normal break-words"
									>
										{#each court.team1 as player, pIdx (player.id)}
											{#if pIdx > 0} / {/if}
											<span
												class={followedId && String(player.id) === followedId
													? 'underline decoration-2 underline-offset-2'
													: ''}>{player.name}</span
											>
										{/each}
									</span>
								</button>

								<!-- VS Divider (Middle) -->
								<div class="flex items-center justify-center px-1 py-0.5">
									<span class="text-xs font-semibold tracking-normal text-muted-foreground">VS</span
									>
								</div>

								<!-- Team 2 -->
								<button
									type="button"
									class={cn(
										'group/team relative flex min-h-11 w-full cursor-pointer flex-col justify-center overflow-hidden rounded-md border p-3 text-left transition-all',
										court.winner === 2
											? 'border-foreground bg-mint text-foreground shadow-sm'
											: isFollowedTeam(court.team2)
												? 'border-primary bg-accent-light/40 text-foreground hover:border-foreground/40'
												: 'border-border bg-foreground/[0.03] text-foreground/85 hover:border-foreground/25 hover:bg-foreground/[0.06]'
									)}
									{disabled}
									aria-pressed={court.winner === 2}
									onclick={() => handleResult(side, cIdx, 2)}
								>
									<span
										class={cn(
											'mb-1 text-xs font-semibold tracking-normal',
											court.winner === 2 ? 'text-accent-ink' : 'text-muted-foreground'
										)}>Team 2</span
									>
									<span
										class="match-name block w-full text-left text-sm font-bold tracking-normal break-words"
									>
										{#each court.team2 as player, pIdx (player.id)}
											{#if pIdx > 0} / {/if}
											<span
												class={followedId && String(player.id) === followedId
													? 'underline decoration-2 underline-offset-2'
													: ''}>{player.name}</span
											>
										{/each}
									</span>
								</button>
							</div>
						{/if}
					</div>
				{/each}

				<!-- Queue Section -->
				{#if sideState.queue.length > 0}
					<div class="flex flex-col items-center justify-center space-y-3 py-6 text-center">
						<div class="space-y-0.5">
							<h4 class="text-xs font-semibold tracking-normal text-muted-foreground">
								STANDBY POOL
							</h4>
							<p class="text-xs tracking-normal text-muted-foreground">Next round rotation</p>
						</div>
						<div
							class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-bold tracking-normal text-muted-foreground"
						>
							{#each sideState.queue as p, qIdx (p.id)}
								{#if qIdx > 0}
									<span class="text-muted-foreground">•</span>
								{/if}
								<span
									class={followedId && String(p.id) === followedId
										? 'rounded bg-ball px-2 py-0.5 text-ball-ink'
										: ''}
								>
									{p.name}
								</span>
							{/each}
						</div>
					</div>
				{/if}
			</div>

			{#if !disabled}
				<div class="pt-2">
					<button
						type="button"
						disabled={!isSideComplete(side)}
						class={cn(
							'control-button control-primary min-h-12 w-full rounded-xl px-5 py-3 font-display text-sm font-semibold tracking-normal shadow-sm transition-all',
							isSideComplete(side)
								? 'cursor-pointer bg-foreground text-background active:scale-[0.99]'
								: 'cursor-not-allowed border border-border bg-muted text-muted-foreground opacity-80'
						)}
						onclick={() => handleAdvance(side)}
					>
						{#if isSideComplete(side)}
							ADVANCE TO ROUND {sideState.round + 1}
						{:else}
							ADVANCE TO ROUND {sideState.round + 1} · Select winner on {remaining} more {remaining === 1
								? 'court'
								: 'courts'}
						{/if}
					</button>
				</div>
			{/if}

			{#if sideState.history?.length > 0}
				<details class="rounded-lg border border-border bg-card/60 p-4">
					<summary
						class="flex min-h-11 cursor-pointer items-center justify-between text-xs font-semibold text-foreground"
					>
						<span>Past rounds ({sideState.history.length})</span>
					</summary>
					<div class="mt-3 space-y-4 border-t border-border pt-3">
						{#each [...sideState.history].reverse() as hist (hist.round)}
							<div class="space-y-2">
								<h4 class="text-xs font-semibold text-muted-foreground">Round {hist.round}</h4>
								<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
									{#each hist.courts as hCourt (hCourt.id)}
										<div class="rounded-md border border-border bg-background/60 p-3 text-xs">
											<div class="mb-1 flex items-center justify-between font-semibold">
												<span>{getCourtDisplayName(ts, hCourt.id)}</span>
												<span class="text-success"
													>{hCourt.winner === 1
														? 'Team 1 won'
														: hCourt.winner === 2
															? 'Team 2 won'
															: 'No result'}</span
												>
											</div>
											<p class={hCourt.winner === 1 ? 'font-bold text-foreground' : 'text-muted-foreground'}>
												{hCourt.team1.map((p: { name: string }) => p.name).join(' / ')}
											</p>
											<p class={hCourt.winner === 2 ? 'font-bold text-foreground' : 'text-muted-foreground'}>
												{hCourt.team2.map((p: { name: string }) => p.name).join(' / ')}
											</p>
										</div>
									{/each}
								</div>
							</div>
						{/each}
					</div>
				</details>
			{/if}
		</div>
	{/each}
</div>

<style>
	.match-name {
		font-size: calc(0.875rem * var(--match-scale, 1));
		line-height: 1.25;
	}
</style>
