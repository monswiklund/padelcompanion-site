<script lang="ts">
	import PadelCourt from './PadelCourt.svelte';
	import type { Snippet } from 'svelte';
	import type { ReportingMatch } from '$lib/tournament/scoring/playerReports';
	import { tournament } from '$lib/stores/tournament.svelte';
	import { cn } from '$lib/shared/utils';
	import { fade } from 'svelte/transition';
	import { getRoundName } from '$lib/tournament/bracket/bracketGeneration';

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
	const bracket = $derived(ts.bracket);
	const matches = $derived(bracket?.matches || []);
	const numRounds = $derived(bracket?.numRounds || 0);

	const rounds = $derived.by(() => {
		const r = [];
		for (let i = 1; i <= numRounds; i++) {
			r.push({
				number: i,
				name: getRoundName(i, numRounds),
				matches: matches.filter((m) => m.round === i)
			});
		}
		return r;
	});

	function handleResult(matchId: number, score1: number | null, score2: number | null) {
		tournament.updateBracketResult(matchId, score1, score2);
	}

	function getMatchWinner(match: any) {
		if (match.score1 == null || match.score2 == null || match.score1 === match.score2) return null;
		return match.score1 > match.score2 ? 1 : 2;
	}
</script>

{#snippet score(match: any, side: 1 | 2, label: string)}
	<input
		type="number"
		disabled={disabled || match.team1Id == null || match.team2Id == null}
		inputmode="numeric"
		min="0"
		enterkeyhint="done"
		aria-label={label}
		class="control-score h-11 w-11 [appearance:textfield] border border-border bg-muted text-center text-base font-semibold text-foreground transition-colors outline-none focus:border-accent focus:bg-accent/10 [::-webkit-inner-spin-button]:appearance-none [::-webkit-outer-spin-button]:appearance-none"
		value={(side === 1 ? match.score1 : match.score2) ?? ''}
		placeholder="–"
		oninput={(e) => {
			const value = e.currentTarget.value;
			const n = value === '' ? null : Number(value);
			handleResult(
				match.id,
				side === 1 ? n : (match.score1 ?? null),
				side === 2 ? n : (match.score2 ?? null)
			);
		}}
	/>
{/snippet}

<div class="custom-scrollbar animate-fade-in overflow-x-auto pb-6 font-sans select-none">
	<div class="inline-flex min-w-full items-stretch gap-8 p-4">
		{#each rounds as round, rIdx}
			<div
				class="bracket-column flex shrink-0 flex-col gap-6"
				transition:fade={{ duration: 250, delay: rIdx * 60 }}
			>
				<!-- Round Header -->
				<div class="flex flex-col items-center gap-2">
					<h3
						class="font-display text-xl leading-none font-semibold tracking-normal text-foreground"
					>
						{round.name}
					</h3>
					<div
						class="h-0.5 w-8 rounded-full bg-foreground/20 transition-colors group-hover:bg-accent group-hover:text-accent-foreground"
					></div>
				</div>

				<!-- Matches Column with vertical alignment centering -->
				<div class="flex flex-1 flex-col justify-around gap-5 py-4">
					{#each round.matches as match, mIdx (match.id)}
						{@const winner = getMatchWinner(match)}
						{@const ownMatch = courtView && reportForm && reportMatch?.index === match.id}
						<div class="group relative" id={ownMatch ? 'my-match' : undefined}>
							{#if ownMatch && reportForm}{@render reportForm()}
							{:else if courtView}
								<PadelCourt
									team1={[{ name: match.team1Name || 'TBD' }]}
									team2={[{ name: match.team2Name || 'TBD' }]}
								>
									{#snippet control(side)}
										{#if disabled}<strong
												>{(side === 1 ? match.score1 : match.score2) ?? '–'}</strong
											>
										{:else}{@render score(
												match,
												side,
												round.name + ' match ' + (mIdx + 1) + ' team ' + side + ' score'
											)}{/if}
									{/snippet}
								</PadelCourt>
							{:else}
								<div
									class="relative z-30 overflow-hidden rounded-md border border-t-[3px] border-border border-t-accent bg-card"
								>
									<!-- Team 1 -->
									<div
										class={cn(
											'flex items-center justify-between gap-3 border-b border-border p-4 transition-all',
											winner === 1 ? 'bg-mint' : 'bg-transparent'
										)}
									>
										<div class="flex min-w-0 items-center gap-3">
											<span
												class={cn(
													'match-name text-sm leading-snug font-bold tracking-normal break-words',
													winner === 1 ? 'text-accent-ink' : 'text-foreground'
												)}
											>
												{match.team1Name || 'TBD'}
											</span>
										</div>
										{@render score(match, 1, round.name + ' match ' + (mIdx + 1) + ' team 1 score')}
									</div>

									<!-- Team 2 -->
									<div
										class={cn(
											'flex items-center justify-between gap-3 p-4 transition-colors',
											winner === 2 && 'bg-mint'
										)}
									>
										<span
											class={cn(
												'match-name min-w-0 text-sm font-bold break-words',
												winner === 2 ? 'text-accent-ink' : 'text-foreground'
											)}
										>
											{match.team2Name || 'TBD'}
										</span>
										{@render score(match, 2, round.name + ' match ' + (mIdx + 1) + ' team 2 score')}
									</div>
								</div>
							{/if}
							<!-- Tree Connector Bracket Lines -->
							{#if rIdx < rounds.length - 1}
								<div
									class="absolute top-1/2 -right-4 z-10 h-[2px] w-4 bg-border transition-colors group-hover:bg-accent/30"
								></div>
								<div
									class={cn(
										'absolute -right-4 z-10 w-[2px] bg-border transition-colors group-hover:bg-accent/30',
										mIdx % 2 === 0 ? 'top-1/2 bottom-0' : 'top-0 bottom-1/2'
									)}
								></div>
								{#if mIdx % 2 === 0}
									<div
										class="absolute -right-8 z-10 h-[2px] w-4 bg-border transition-colors group-hover:bg-accent/30"
										style="top: calc(50% + 1.25rem)"
									></div>
								{/if}
							{/if}
						</div>
					{/each}
				</div>
			</div>
		{/each}
	</div>
</div>

<style>
	.bracket-column {
		width: max(16rem, calc(12rem * var(--match-scale, 1)));
	}
	.match-name {
		font-size: calc(0.875rem * var(--match-scale, 1));
		line-height: 1.25;
	}
	.control-score {
		font-size: calc(1.75rem * var(--match-scale, 1));
		width: max(3rem, 2em);
		height: max(3rem, 1.3em);
		flex-shrink: 0;
	}
	.custom-scrollbar::-webkit-scrollbar {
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
