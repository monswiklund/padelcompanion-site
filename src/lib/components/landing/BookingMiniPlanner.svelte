<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';

	let players = $state<8 | 12 | 16>(8);
	let courts = $state<2 | 3 | 4>(2);
	let booking = $state<60 | 90 | 120>(90);

	const plan = $derived.by(() => {
		const roundMins = 15;
		const rounds = Math.max(1, Math.floor(booking / roundMins));
		const activeCourts = Math.min(courts, Math.floor(players / 4));
		const playingPerRound = activeCourts * 4;
		const restingPerRound = players - playingPerRound;
		const minMatches = Math.floor((rounds * playingPerRound) / players);
		const maxMatches = Math.ceil((rounds * playingPerRound) / players);
		const matchLabel =
			minMatches === maxMatches ? `${minMatches} matches / player` : `${minMatches}–${maxMatches} matches / player`;

		const generatorHref = `/tournament/generator/?format=americano&courts=${courts}&booking=${booking}&players=${players}`;

		return {
			rounds,
			roundMins,
			activeCourts,
			restingPerRound,
			matchLabel,
			generatorHref
		};
	});
</script>

<div class="planner" aria-label="Court booking planner">
	<div class="planner-controls">
		<div class="control-group">
			<span class="group-label">Players</span>
			<div class="pill-row" role="group" aria-label="Number of players">
				{#each [8, 12, 16] as n (n)}
					<button
						type="button"
						class:active={players === n}
						onclick={() => (players = n as 8 | 12 | 16)}
					>
						{n}
					</button>
				{/each}
			</div>
		</div>

		<div class="control-group">
			<span class="group-label">Courts</span>
			<div class="pill-row" role="group" aria-label="Number of courts">
				{#each [2, 3, 4] as c (c)}
					<button
						type="button"
						class:active={courts === c}
						onclick={() => (courts = c as 2 | 3 | 4)}
					>
						{c}
					</button>
				{/each}
			</div>
		</div>

		<div class="control-group">
			<span class="group-label">Booking</span>
			<div class="pill-row" role="group" aria-label="Booking length">
				{#each [60, 90, 120] as b (b)}
					<button
						type="button"
						class:active={booking === b}
						onclick={() => (booking = b as 60 | 90 | 120)}
					>
						{b}m
					</button>
				{/each}
			</div>
		</div>
	</div>

	<div class="planner-summary">
		<div class="summary-facts">
			<strong>{plan.rounds} rounds · {plan.roundMins} min each</strong>
			<span>
				{plan.activeCourts} active {plan.activeCourts === 1 ? 'court' : 'courts'} ·
				{plan.restingPerRound === 0
					? 'Zero rest — everyone plays every round'
					: `${plan.restingPerRound} resting per round`}
				· {plan.matchLabel}
			</span>
		</div>

		<a href={plan.generatorHref} class="planner-cta">
			<span>Open {players}p · {courts} courts</span>
			<ArrowRightIcon size={16} aria-hidden="true" />
		</a>
	</div>
</div>

<style>
	.planner {
		margin-top: 2.5rem;
		padding: 1.25rem 1.4rem;
		border-radius: 1rem;
		border: 1px solid var(--border);
		background: var(--card);
		display: grid;
		gap: 1.25rem;
	}

	@media (min-width: 960px) {
		.planner {
			grid-template-columns: auto minmax(0, 1fr);
			align-items: center;
			gap: 2rem;
		}
	}

	.planner-controls {
		display: flex;
		flex-wrap: wrap;
		gap: 0.9rem 1.25rem;
		align-items: center;
	}

	.control-group {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}

	.group-label {
		font-size: 0.72rem;
		font-weight: 650;
		color: var(--muted-foreground);
	}

	.pill-row {
		display: inline-flex;
		padding: 0.2rem;
		gap: 0.2rem;
		border-radius: 0.55rem;
		border: 1px solid var(--border);
		background: var(--muted);
	}

	.pill-row button {
		min-width: 2.75rem;
		min-height: 2.4rem;
		padding: 0.25rem 0.6rem;
		border-radius: 0.4rem;
		font-size: 0.82rem;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		color: var(--muted-foreground);
		transition:
			background-color 150ms ease,
			color 150ms ease;
	}

	.pill-row button:hover {
		color: var(--foreground);
	}

	.pill-row button.active {
		background: var(--primary);
		color: var(--primary-foreground);
	}

	.planner-summary {
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
		min-width: 0;
	}

	@media (min-width: 640px) {
		.planner-summary {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
			gap: 1.25rem;
		}
	}

	.summary-facts {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		min-width: 0;
	}

	.summary-facts strong {
		font-family: var(--font-display);
		font-size: 1.35rem;
		line-height: 1.1;
		color: var(--foreground);
		font-variant-numeric: tabular-nums;
	}

	.summary-facts span {
		font-size: 0.84rem;
		line-height: 1.45;
		color: var(--muted-foreground);
	}

	.planner-cta {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 2.85rem;
		padding: 0.6rem 1.1rem;
		border-radius: var(--control-radius);
		background: var(--primary);
		color: var(--primary-foreground);
		font-size: 0.86rem;
		font-weight: 700;
		white-space: nowrap;
		flex-shrink: 0;
		transition: background-color 150ms ease;
	}

	.planner-cta:hover {
		background: var(--accent-dark);
	}
</style>
