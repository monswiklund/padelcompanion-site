<script lang="ts">
	import type { Snippet } from 'svelte';
	type Entrant = { name: string; id?: string | number };
	const {
		team1,
		team2,
		followedId,
		winner = null,
		control
	}: {
		team1: Entrant[];
		team2: Entrant[];
		followedId?: string;
		winner?: 1 | 2 | null;
		control: Snippet<[1 | 2]>;
	} = $props();
</script>

<div class="padel-court">
	<svg aria-hidden="true" focusable="false" viewBox="0 0 400 200" preserveAspectRatio="none">
		<rect width="400" height="200" rx="5" fill="#173e84" />
		<rect x="8" y="8" width="384" height="184" fill="#20539a" stroke="#c0dbf1" stroke-width="2" />
		<path d="M66 8v184m268-184v184M66 100h268" fill="none" stroke="#d0e5f7" stroke-width="1.5" />
		<path d="M200 5v190" stroke="#112b50" stroke-width="5" />
		<path d="M200 5v190" stroke="#f8f9ff" stroke-width="1.6" stroke-dasharray="3 2" />
		<path d="M196 5h8m-8 190h8" stroke="#f8f9ff" stroke-width="3" />
	</svg>
	{#each [1, 2] as n (n)}
		{@const team = n === 1 ? team1 : team2}
		<div class="court-half">
			{#each team as player, i (player.id ?? i)}
				<span
					class="player"
					class:followed={followedId && String(player.id) === followedId}
					class:second={i > 0}>{player.name}</span
				>
			{/each}
			<div class="score" class:winning-score={winner === n}>{@render control(n === 1 ? 1 : 2)}</div>
		</div>
	{/each}
</div>

<style>
	.padel-court {
		isolation: isolate;
		position: relative;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		width: 100%;
		min-height: 10.25rem;
		aspect-ratio: 2 / 1;
		border-radius: 0.35rem;
		background: #173e84;
		color: #fff;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		z-index: -1;
	}
	.court-half {
		display: flex;
		flex-flow: column;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		min-width: 0;
		padding: 0.8rem 0.6rem;
	}
	.player {
		max-width: 100%;
		padding: 0.12rem 0.42rem;
		border-radius: 3px;
		background: #183e73;
		color: white;
		text-align: center;
		overflow-wrap: anywhere;
		font-size: 0.85em;
		font-weight: 650;
		line-height: 1.25;
	}
	.player.followed {
		background: var(--ball);
		color: var(--ball-ink);
	}
	.player.second {
		order: 2;
	}
	.score {
		max-width: 100%;
		order: 1;
	}
	.score.winning-score :global(input:not([type='radio'])),
	.score.winning-score :global(strong) {
		box-shadow: 0 0 0 2px var(--ball);
	}
	.score :global(input:not([type='radio'])),
	.score :global(strong),
	.score :global(button),
	.score :global(label) {
		min-width: 2.9rem;
		min-height: 2.75rem;
		padding: 0.15rem 0.5rem;
		border-radius: 0.35rem;
		text-align: center;
		font: 700 calc(1.8rem * var(--match-scale, 1))/1 var(--font-display);
		font-variant-numeric: tabular-nums;
	}
	.score :global(input:not([type='radio'])),
	.score :global(strong),
	.score :global(button) {
		display: inline-grid;
		place-items: center;
	}
	.score :global(label) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.45rem;
	}
	.score :global(input:not([type='radio'])),
	.score :global(button),
	.score :global(label) {
		background: white;
		color: #142441;
		border: 1px solid #b5c9e3;
	}
	.score :global(input:not([type='radio'])) {
		width: max(3.25rem, 1.8em);
		max-width: 100%;
		height: max(2.75rem, 1.3em);
		cursor: text;
	}
	.score :global(strong) {
		color: white;
		background: #173969;
	}
	.score :global(button),
	.score :global(label) {
		font: 650 calc(0.84rem * var(--match-scale, 1))/1.1 var(--font-sans);
		cursor: pointer;
	}
	.score :global(button[aria-pressed='true']),
	.score :global(label:has(:checked)) {
		background: var(--ball);
		color: var(--ball-ink);
	}
	.score :global(:focus-visible),
	.score :global(label:focus-within) {
		outline: 3px solid #def54a;
		outline-offset: 2px;
	}
</style>
