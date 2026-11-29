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

	const { state }: { state?: typeof tournament.state } = $props();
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

	const divisionsList = $derived.by(() => {
		const counts = new Map<string, number>();
		const byId = new Map<string, { id: string; name: string; order: number }>();

		for (const player of players) {
			const id = divisionId(player);
			counts.set(id, (counts.get(id) ?? 0) + 1);
			if (!byId.has(id)) {
				const divConfig = ts.divisions?.find((division) => division.id === id);
				byId.set(id, {
					id,
					name: divConfig?.name || player.division || id,
					order: divConfig?.order ?? Number.MAX_SAFE_INTEGER
				});
			}
		}

		return Array.from(byId.values())
			.filter((div) => {
				if ((counts.get(div.id) ?? 0) < 4) return false;
				return semifinalMatches.some((m) => {
					const p1 = players.find((p) => String(p.id) === String(m.team1[0]?.id));
					return p1 && divisionId(p1) === div.id;
				});
			})
			.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
	});

	function getWinner(m: { score1?: number | null; score2?: number | null; team1: any[]; team2: any[] }) {
		return (m.score1 || 0) > (m.score2 || 0) ? m.team1 : m.team2;
	}

	function getLoser(m: { score1?: number | null; score2?: number | null; team1: any[]; team2: any[] }) {
		return (m.score1 || 0) > (m.score2 || 0) ? m.team2 : m.team1;
	}

	function isCompleted(m: { score1?: number | null; score2?: number | null }) {
		return hasPlayoffWinner({
			score1: m.score1 ?? undefined,
			score2: m.score2 ?? undefined
		});
	}

	const divColors: Record<string, string> = {
		A: 'border-accent/25',
		B: 'border-success/25',
		C: 'border-border'
	};
</script>

{#if format === 'division' && divisionsList.length > 0}
	<div class="animate-fade-in mb-24 space-y-12 font-sans select-none">
		<div class="flex flex-col items-center gap-2 px-2 text-center">
			<h3 class="font-display text-3xl font-semibold tracking-normal text-foreground">
				Division podium
			</h3>
			<p class="text-xs font-semibold tracking-normal text-muted-foreground">
				Final placements
			</p>
		</div>

		<div class="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
			{#each divisionsList as div (div.id)}
				{@const divSemis = semifinalMatches.filter((m) => {
					const p1 = players.find((p) => String(p.id) === String(m.team1[0]?.id));
					return p1 && divisionId(p1) === div.id;
				})}

				{@const divFinal = finalMatches.find((m) => {
					const p1 = players.find((p) => String(p.id) === String(m.team1[0]?.id));
					return p1 && divisionId(p1) === div.id;
				})}

				{@const sourcesValid = !divFinal || hasValidPlayoffSources(divFinal, divSemis)}
				{@const finalCompleted = Boolean(divFinal && sourcesValid && isCompleted(divFinal))}
				{@const gold = finalCompleted && divFinal ? getWinner(divFinal) : null}
				{@const silver = finalCompleted && divFinal ? getLoser(divFinal) : null}

				{@const allSemisCompleted = divSemis.length >= 2 && divSemis.every(isCompleted)}
				{@const playoffPlacements = (() => {
					let third = null;
					let fourth = null;
					if (allSemisCompleted) {
						const semiLosers = divSemis.map(getLoser);
						const sortedByLeague = [...semiLosers].sort((a, b) => {
							const rankA = league.find((p) => String(p.id) === String(a[0]?.id))?.currentRank ?? 999;
							const rankB = league.find((p) => String(p.id) === String(b[0]?.id))?.currentRank ?? 999;
							return rankA - rankB;
						});
						third = sortedByLeague[0] ?? null;
						fourth = sortedByLeague[1] ?? null;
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
									class="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-border bg-warning text-warning-foreground"
								>
									<span class="text-3xl"
										><Icons name="medal" size={24} class="text-warning-ink" /><span class="sr-only"
											>First place</span
										></span
									>
								</div>
								<div
									class="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-lg border-4 border-background bg-warning text-warning-foreground"
								>
									<span class="text-xs font-semibold">1</span>
								</div>
							</div>
							<div class="min-w-0 font-display">
								<p class="mb-2 text-xs leading-normal font-semibold tracking-normal text-warning-ink">
									CHAMPION
								</p>
								<h4
									class={cn(
										'text-xl font-semibold tracking-normal break-words',
										gold ? 'text-foreground' : 'text-muted-foreground'
									)}
								>
									{gold ? gold.map((p: { name: string }) => p.name).join(' / ') : 'TBD'}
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
									class="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-md border-2 border-background bg-foreground text-background"
								>
									<span class="text-xs font-semibold">2</span>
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
										'text-base font-semibold tracking-normal break-words',
										silver ? 'text-foreground/90' : 'text-muted-foreground'
									)}
								>
									{silver ? silver.map((p: { name: string }) => p.name).join(' / ') : 'TBD'}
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
									class="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-md border-2 border-background bg-peach text-foreground"
								>
									<span class="text-xs font-semibold">3</span>
								</div>
							</div>
							<div class="min-w-0 font-display">
								<p class="mb-1 text-xs leading-normal font-semibold tracking-normal text-warning-ink">
									THIRD PLACE
								</p>
								<h4
									class={cn(
										'text-base font-semibold tracking-normal break-words',
										playoffPlacements.third ? 'text-foreground/85' : 'text-muted-foreground'
									)}
								>
									{playoffPlacements.third
										? playoffPlacements.third.map((p: { name: string }) => p.name).join(' / ')
										: 'TBD'}
								</h4>
							</div>
						</div>

						<!-- Fourth Place -->
						<div class="flex items-center gap-6" in:fade={{ delay: 400 }}>
							<div
								class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground"
							>
								<span class="text-xs font-semibold">4</span>
							</div>
							<div class="min-w-0 font-display">
								<p
									class="mb-1 text-xs leading-normal font-semibold tracking-normal text-muted-foreground"
								>
									FOURTH PLACE
								</p>
								<h4 class="text-sm font-semibold tracking-normal break-words text-muted-foreground">
									{playoffPlacements.fourth
										? playoffPlacements.fourth.map((p: { name: string }) => p.name).join(' / ')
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
