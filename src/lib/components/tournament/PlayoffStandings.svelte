<script lang="ts">
	import Icons from '$lib/components/Icons.svelte';
	import { tournament } from '$lib/stores/tournament.svelte';
	import GlassCard from '../ui/GlassCard.svelte';
	import { fade } from 'svelte/transition';
	import { rankedStandings } from '$lib/tournament/scoring/playerStats';
	import { cn } from '$lib/shared/utils';
	import {
		getPlayoffDivisionId,
		hasPlayoffWinner,
		hasValidPlayoffSources
	} from '$lib/tournament/scoring/playoffGenerator';

	let { state }: { state?: typeof tournament.state } = $props();
	const ts = $derived(state ?? tournament.state);
	const schedule = $derived(ts.schedule);
	const format = $derived(ts.format);
	const players = $derived(ts.players);
	const league = $derived(rankedStandings(ts));

	const semifinalMatches = $derived(
		schedule.filter((r) => r.name === 'Semifinal').flatMap((r) => r.matches)
	);
	const finalMatches = $derived(
		schedule.filter((r) => r.name === 'Final').flatMap((r) => r.matches)
	);

	function divisionId(player: (typeof players)[number]) {
		return getPlayoffDivisionId(player, ts.divisions || []);
	}

	const divisionsList = $derived(
		Array.from(
			new Map(
				players.map((player) => {
					const id = divisionId(player);
					return [
						id,
						{
							id,
							name:
								ts.divisions?.find((division) => division.id === id)?.name || player.division || id
						}
					];
				})
			).values()
		).sort((a, b) => a.name.localeCompare(b.name))
	);

	function getWinner(m: any) {
		return (m.score1 || 0) > (m.score2 || 0) ? m.team1 : m.team2;
	}

	function getLoser(m: any) {
		return (m.score1 || 0) > (m.score2 || 0) ? m.team2 : m.team1;
	}

	function isCompleted(m: any) {
		return hasPlayoffWinner(m);
	}

	const divColors: Record<string, string> = {
		A: 'border-accent/25',
		B: 'border-success/25',
		C: 'border-border'
	};
</script>

{#if format === 'division' && semifinalMatches.length > 0}
	<div class="animate-fade-in mb-24 space-y-12 font-sans select-none">
		<div class="flex flex-col items-center gap-2 px-2 text-center">
			<h3 class="font-display text-3xl font-semibold tracking-normal text-foreground">
				Champions arena
			</h3>
			<p class="text-xs font-semibold tracking-normal text-muted-foreground">
				Final placements & podium
			</p>
		</div>

		<div class="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
			{#each divisionsList as div}
				{@const divSemis = semifinalMatches.filter((m) => {
					const p1 = players.find((p) => p.id === m.team1[0]?.id);
					return p1 && divisionId(p1) === div.id;
				})}

				{@const divFinal = finalMatches.find((m) => {
					const p1 = players.find((p) => p.id === m.team1[0]?.id);
					return p1 && divisionId(p1) === div.id;
				})}

				{@const sourcesValid = !divFinal || hasValidPlayoffSources(divFinal, divSemis)}
				{@const finalCompleted = divFinal && sourcesValid && isCompleted(divFinal)}
				{@const gold = finalCompleted ? getWinner(divFinal) : null}
				{@const silver = finalCompleted ? getLoser(divFinal) : null}

				{@const semiLosers = divSemis.filter(isCompleted).map(getLoser)}
				{@const playoffPlacements = (() => {
					let third = null;
					let fourth = null;
					if (semiLosers.length > 0) {
						const sortedByLeague = [...semiLosers].sort((a, b) => {
							const rankA = league.find((p) => p.id === a[0].id)?.currentRank || 999;
							const rankB = league.find((p) => p.id === b[0].id)?.currentRank || 999;
							return rankA - rankB;
						});
						third = sortedByLeague[0];
						fourth = sortedByLeague[1];
					}
					return { third, fourth };
				})()}

				<GlassCard
					variant="premium"
					padding="none"
					class={cn('overflow-hidden ring-1 ring-border', divColors[div.name])}
				>
					<div
						class="flex items-center justify-between border-b border-border bg-foreground/5 p-6 font-display"
					>
						<span class="text-xs font-semibold tracking-normal text-muted-foreground"
							>DIVISION {div.name}</span
						>
						{#if finalCompleted}
							<span
								class="rounded-lg border border-success/20 bg-success/10 px-3 py-1 text-xs font-semibold tracking-normal text-success"
							>
								FINALIZED
							</span>
						{/if}
					</div>

					<div class="space-y-8 p-8">
						{#if !sourcesValid}
							<p class="text-sm font-semibold text-warning-ink">
								Semifinal result needs correction
							</p>
						{/if}
						<!-- Gold -->
						<div class="flex items-center gap-6" in:fade={{ delay: 100 }}>
							<div class="relative">
								<div
									class="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-border bg-warning"
								>
									<span class="text-3xl"
										><Icons name="medal" size={24} class="text-warning-ink" /><span class="sr-only"
											>First place</span
										></span
									>
								</div>
								<div
									class="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-lg border-4 border-background bg-warning"
								>
									<span class="text-xs font-semibold text-black">1</span>
								</div>
							</div>
							<div class="min-w-0 font-display">
								<p
									class="mb-2 text-xs leading-normal font-semibold tracking-normal text-warning-ink/70"
								>
									CHAMPION
								</p>
								<h4
									class={cn(
										'truncate text-xl font-semibold tracking-normal text-foreground',
										!gold && 'text-foreground/10'
									)}
								>
									{gold ? gold.map((p: any) => p.name).join(' / ') : 'TBD'}
								</h4>
							</div>
						</div>

						<!-- Silver -->
						<div class="flex items-center gap-6" in:fade={{ delay: 200 }}>
							<div class="relative">
								<div
									class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-foreground/20 bg-foreground/10"
								>
									<span class="text-2xl"
										><Icons name="medal" size={24} class="text-muted-foreground" /><span
											class="sr-only">Second place</span
										></span
									>
								</div>
								<div
									class="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-md border-2 border-background bg-foreground"
								>
									<span class="text-xs font-semibold text-black">2</span>
								</div>
							</div>
							<div class="min-w-0 font-display">
								<p
									class="mb-1 text-xs leading-normal font-semibold tracking-normal text-muted-foreground"
								>
									RUNNER UP
								</p>
								<h4
									class={cn(
										'truncate text-base font-semibold tracking-normal text-foreground/90',
										!silver && 'text-foreground/10'
									)}
								>
									{silver ? silver.map((p: any) => p.name).join(' / ') : 'TBD'}
								</h4>
							</div>
						</div>

						<!-- Third Place -->
						<div class="flex items-center gap-6" in:fade={{ delay: 300 }}>
							<div class="relative">
								<div
									class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-peach"
								>
									<span class="text-2xl"
										><Icons name="medal" size={24} class="text-accent-ink" /><span class="sr-only"
											>Third place</span
										></span
									>
								</div>
								<div
									class="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-md border-2 border-background bg-peach"
								>
									<span class="text-xs font-semibold text-black">3</span>
								</div>
							</div>
							<div class="min-w-0 font-display">
								<p
									class="mb-1 text-xs leading-normal font-semibold tracking-normal text-warning-ink/70"
								>
									THIRD PLACE
								</p>
								<h4
									class={cn(
										'truncate text-base font-semibold tracking-normal text-foreground/80',
										!playoffPlacements.third && 'text-foreground/10'
									)}
								>
									{playoffPlacements.third
										? playoffPlacements.third.map((p: any) => p.name).join(' / ')
										: 'TBD'}
								</h4>
							</div>
						</div>

						<!-- Fourth Place -->
						<div class="flex items-center gap-6 opacity-40 grayscale" in:fade={{ delay: 400 }}>
							<div
								class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-foreground/5"
							>
								<span class="text-xs font-semibold text-muted-foreground">4</span>
							</div>
							<div class="min-w-0 font-display">
								<p
									class="mb-1 text-xs leading-normal font-semibold tracking-normal text-muted-foreground"
								>
									FOURTH PLACE
								</p>
								<h4 class="truncate text-sm font-semibold tracking-normal text-foreground/60">
									{playoffPlacements.fourth
										? playoffPlacements.fourth.map((p: any) => p.name).join(' / ')
										: 'TBD'}
								</h4>
							</div>
						</div>
					</div>
				</GlassCard>
			{/each}
		</div>
	</div>
{/if}
