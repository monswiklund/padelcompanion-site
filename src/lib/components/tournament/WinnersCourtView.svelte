<script lang="ts">
	import PadelCourt from './PadelCourt.svelte';
	import type { Snippet } from 'svelte';
	import type { ReportingMatch } from '$lib/tournament/scoring/playerReports';
	import { tournament } from '$lib/stores/tournament.svelte';
	import { cn, showToast } from '$lib/shared/utils';
	import { fade, scale } from 'svelte/transition';

	let {
		state: externalState,
		readOnly = false,
		courtView = false,
		reportMatch,
		reportForm
	}: {
		state?: typeof tournament.state;
		readOnly?: boolean;
		courtView?: boolean;
		reportMatch?: ReportingMatch | null;
		reportForm?: Snippet;
	} = $props();
	const ts = $derived(externalState ?? tournament.state);
	const disabled = $derived(readOnly || !!ts.completedAt);
	const winnersCourt = $derived(ts.winnersCourt);
	const sides = $derived(winnersCourt?.sides || {});
	const poolIds = $derived(Object.keys(sides).sort());

	function handleResult(side: string, courtIdx: number, winner: 1 | 2) {
		tournament.updateWinnersCourtResult(side, courtIdx, winner);
	}

	function handleAdvance(side: string) {
		const previous = sides[side].round;
		const error = tournament.advanceWinnersCourt(side);
		if (error) showToast(error, 'error');
		else if (sides[side].round > previous) {
			showToast(`Round ${sides[side].round} is ready`, {
				type: 'success',
				detail: `Pool ${side} · Round ${previous} complete`
			});
		}
	}

	function isSideComplete(side: string) {
		return sides[side]?.courts.every((c: any) => c.winner !== null);
	}
</script>

<div class="animate-fade-in space-y-10 pb-20 font-sans select-none md:space-y-12">
	{#each poolIds as side}
		{@const sideState = sides[side]}
		<div class="space-y-6" transition:fade={{ duration: 250 }}>
			<!-- Pool Header -->
			<div class="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
				<div class="flex items-center gap-4">
					<div
						class="flex h-10 w-10 items-center justify-center rounded-md bg-foreground text-xl font-semibold text-background shadow-sm"
					>
						{side}
					</div>
					<div class="space-y-0.5">
						<h3
							class="font-display text-lg leading-none font-semibold tracking-normal text-foreground md:text-xl"
						>
							Round {sideState.round}
						</h3>
						<p class="text-xs font-semibold tracking-normal text-muted-foreground">
							Winners move up, losers move down
						</p>
					</div>
				</div>

				{#if !disabled && isSideComplete(side)}
					<div in:scale={{ duration: 250 }}>
						<button
							type="button"
							class="control-button control-primary min-h-11 cursor-pointer rounded-md bg-foreground px-4 py-2 font-display text-xs font-semibold tracking-normal text-background shadow-sm transition-all active:scale-95"
							onclick={() => handleAdvance(side)}
						>
							ADVANCE TO ROUND {sideState.round + 1}
						</button>
					</div>
				{/if}
			</div>

			<!-- Courts Grid -->
			<div class="grid grid-cols-1 gap-6 md:gap-8 lg:grid-cols-2 xl:grid-cols-3">
				{#each sideState.courts as court, cIdx}
					<div
						id={courtView && reportMatch?.pool === side && reportMatch?.index === cIdx
							? 'my-match'
							: undefined}
						class="flex flex-col space-y-2 rounded-md border border-t-[3px] border-border border-t-accent bg-card p-4"
					>
						<div
							class="flex items-center justify-between px-1 text-xs font-semibold tracking-normal text-muted-foreground"
						>
							<span>Court {court.id}</span>
							{#if court.winner}
								<span class="flex items-center gap-1.5 tracking-normal text-success">
									<div class="h-1 w-1 rounded-full bg-mint"></div>
									Winner selected
								</span>
							{/if}
						</div>

						{#if courtView && reportForm && reportMatch?.pool === side && reportMatch?.index === cIdx}
							{@render reportForm()}
						{:else if courtView}
							<PadelCourt team1={court.team1} team2={court.team2}>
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
							<div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
								<!-- Team 1 -->
								<button
									class={cn(
										'group/team relative flex w-full cursor-pointer flex-col justify-center overflow-hidden rounded-md border p-3 text-right transition-all',
										court.winner === 1
											? 'border-foreground bg-mint text-foreground shadow-sm'
											: 'border-border bg-foreground/[0.03] text-foreground/75 hover:border-foreground/25 hover:bg-foreground/[0.06]'
									)}
									{disabled}
									aria-pressed={court.winner === 1}
									onclick={() => handleResult(side, cIdx, 1)}
								>
									<span
										class={cn(
											'mb-1 text-xs font-semibold tracking-normal ',
											court.winner === 1 ? 'text-accent-ink' : 'text-muted-foreground'
										)}>Team 1</span
									>
									<span class="block w-full text-sm font-bold tracking-normal break-words">
										{court.team1.map((p: any) => p.name).join(' / ')}
									</span>
								</button>

								<!-- VS Divider (Middle) -->
								<div class="flex items-center justify-center px-1">
									<span class="text-xs font-semibold tracking-normal text-muted-foreground">VS</span
									>
								</div>

								<!-- Team 2 -->
								<button
									class={cn(
										'group/team relative flex w-full cursor-pointer flex-col justify-center overflow-hidden rounded-md border p-3 text-left transition-all',
										court.winner === 2
											? 'border-foreground bg-mint text-foreground shadow-sm'
											: 'border-border bg-foreground/[0.03] text-foreground/75 hover:border-foreground/25 hover:bg-foreground/[0.06]'
									)}
									{disabled}
									aria-pressed={court.winner === 2}
									onclick={() => handleResult(side, cIdx, 2)}
								>
									<span
										class={cn(
											'mb-1 text-xs font-semibold tracking-normal ',
											court.winner === 2 ? 'text-accent-ink' : 'text-muted-foreground'
										)}>Team 2</span
									>
									<span
										class="block w-full text-left text-sm font-bold tracking-normal break-words"
									>
										{court.team2.map((p: any) => p.name).join(' / ')}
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
							{#each sideState.queue as p, qIdx}
								{#if qIdx > 0}
									<span class="text-muted-foreground">•</span>
								{/if}
								<span>{p.name}</span>
							{/each}
						</div>
					</div>
				{/if}
			</div>
		</div>
	{/each}
</div>
