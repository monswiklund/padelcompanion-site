<script lang="ts">
	import { onDestroy } from 'svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import RotateCcwIcon from '@lucide/svelte/icons/rotate-ccw';

	const scoreSequence = ['0', '15', '30', '40'] as const;
	let youPoints = $state(2); // 30
	let oppPoints = $state(1); // 15
	let youGames = $state(4);
	let oppGames = $state(3);
	let setNumber = $state(2);
	let server = $state<'you' | 'opp'>('you');
	let syncing = $state(false);
	let syncLabel = $state('Synced from Watch');
	let syncPulseKey = $state(0);
	let syncTimer: number | undefined;

	const recentMatches = [
		{ id: 1, partner: 'Alex M.', score: '6–4, 6–3' },
		{ id: 2, partner: 'Sam K.', score: '7–5, 6–2' },
		{ id: 3, partner: 'Noor S.', score: '4–6, 6–3, 10–7' }
	];

	function triggerSync(label: string) {
		syncing = true;
		syncLabel = 'Syncing from Watch…';
		syncPulseKey += 1;
		if (syncTimer) window.clearTimeout(syncTimer);
		syncTimer = window.setTimeout(() => {
			syncing = false;
			syncLabel = label;
		}, 450);
	}

	function awardPoint(side: 'you' | 'opp') {
		let wonGame = false;
		if (side === 'you') {
			if (youPoints < 3) {
				youPoints += 1;
			} else {
				youGames += 1;
				youPoints = 0;
				oppPoints = 0;
				wonGame = true;
				server = server === 'you' ? 'opp' : 'you';
				if (youGames >= 6) {
					setNumber = setNumber === 2 ? 1 : 2;
					youGames = 0;
					oppGames = 0;
				}
			}
		} else if (oppPoints < 3) {
			oppPoints += 1;
		} else {
			oppGames += 1;
			youPoints = 0;
			oppPoints = 0;
			wonGame = true;
			server = server === 'you' ? 'opp' : 'you';
			if (oppGames >= 6) {
				setNumber = setNumber === 2 ? 1 : 2;
				youGames = 0;
				oppGames = 0;
			}
		}

		triggerSync(wonGame ? 'Game logged · Synced' : 'Synced just now');
	}

	function resetScore() {
		youPoints = 2;
		oppPoints = 1;
		youGames = 4;
		oppGames = 3;
		setNumber = 2;
		server = 'you';
		syncing = false;
		syncLabel = 'Synced from Watch';
		if (syncTimer) window.clearTimeout(syncTimer);
	}

	onDestroy(() => {
		if (syncTimer) window.clearTimeout(syncTimer);
	});
</script>

<figure class="duo" aria-label="Illustrative Apple Watch and iPhone app preview">
	<div class="devices">
		<!-- Apple Watch -->
		<div class="watch-shell">
			<div class="watch-strap top" aria-hidden="true"></div>
			<div class="watch-case">
				<div class="crown" aria-hidden="true"></div>
				<div class="side-button" aria-hidden="true"></div>
				<div class="watch-screen">
					<div class="watch-bar">
						<span>Set {setNumber}</span>
						{#key `${youGames}-${oppGames}`}
							<strong class="num-snap">{youGames}–{oppGames}</strong>
						{/key}
					</div>

					<div class="watch-grid">
						<button
							type="button"
							class="watch-btn you"
							onclick={() => awardPoint('you')}
							aria-label="Add point for You on Apple Watch"
						>
							<span class="team-tag">
								<i class:serving={server === 'you'} aria-hidden="true"></i>
								YOU
							</span>
							{#key youPoints}
								<strong class="num-snap">{scoreSequence[youPoints]}</strong>
							{/key}
						</button>

						<button
							type="button"
							class="watch-btn opp"
							onclick={() => awardPoint('opp')}
							aria-label="Add point for Opponent on Apple Watch"
						>
							<span class="team-tag">
								<i class:serving={server === 'opp'} aria-hidden="true"></i>
								OPP
							</span>
							{#key oppPoints}
								<strong class="num-snap">{scoreSequence[oppPoints]}</strong>
							{/key}
						</button>
					</div>

					<button type="button" class="watch-reset" onclick={resetScore}>
						<RotateCcwIcon size={11} aria-hidden="true" />
						<span>Reset</span>
					</button>
				</div>
			</div>
			<div class="watch-strap bottom" aria-hidden="true"></div>
		</div>

		<!-- Sync bridge indicator on wider screens -->
		<div class="sync-bridge" aria-hidden="true">
			<span class="sync-track">
				{#key syncPulseKey}
					<i class="sync-packet" class:active={syncPulseKey > 0}></i>
				{/key}
			</span>
		</div>

		<!-- iPhone companion card -->
		<div class="phone-shell">
			<div class="phone-notch" aria-hidden="true"></div>
			<div class="phone-head">
				<img
					src="/assets/app-icon.jpeg"
					alt=""
					width="32"
					height="32"
					class="phone-app-icon"
				/>
				<div class="phone-id">
					<strong>Padel Companion</strong>
					<span class="sync-status" class:syncing>
						{#if syncing}
							<RefreshCwIcon size={11} class="spin-icon" aria-hidden="true" />
						{:else}
							<CheckIcon size={11} aria-hidden="true" />
						{/if}
						{syncLabel}
					</span>
				</div>
			</div>

			<!-- Live match card updated directly from the Watch -->
			<div class="live-match-card" class:flashing={syncing} aria-live="polite">
				<div class="live-match-top">
					<span class="live-pill">Live Watch Match</span>
					<span class="live-set">Set {setNumber} · {youGames}–{oppGames}</span>
				</div>
				<div class="live-match-score">
					<span>You vs Opponent</span>
					<strong>{scoreSequence[youPoints]} – {scoreSequence[oppPoints]}</strong>
				</div>
			</div>

			<dl class="phone-stats">
				<div>
					<dt>Win rate</dt>
					<dd>68%</dd>
				</div>
				<div>
					<dt>Record</dt>
					<dd>14W–6L</dd>
				</div>
				<div>
					<dt>Streak</dt>
					<dd>4W</dd>
				</div>
			</dl>

			<ul class="phone-matches" aria-label="Sample match history">
				{#each recentMatches as match (match.id)}
					<li>
						<div class="match-partner">
							<span class="win-pill">W</span>
							<span>w/ {match.partner}</span>
						</div>
						<strong class="match-score">{match.score}</strong>
					</li>
				{/each}
			</ul>
		</div>
	</div>

	<figcaption class="duo-caption">
		Illustrative app preview · Tap score on the Watch to sync live to iPhone
	</figcaption>
</figure>

<style>
	.duo {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
		min-width: 0;
	}

	.devices {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1.35rem;
		width: 100%;
		max-width: 30rem;
	}

	@media (min-width: 540px) {
		.devices {
			flex-direction: row;
			align-items: center;
			justify-content: center;
			gap: 0.75rem;
		}
	}

	/* Apple Watch construction */
	.watch-shell {
		display: flex;
		flex-direction: column;
		align-items: center;
		flex-shrink: 0;
	}

	.watch-strap {
		width: 5.5rem;
		height: 1.35rem;
		background: linear-gradient(180deg, #1b1f29 0%, #242936 100%);
		border-inline: 1px solid #32394a;
	}

	.watch-strap.top {
		border-radius: 0.75rem 0.75rem 0 0;
		border-top: 1px solid #32394a;
	}

	.watch-strap.bottom {
		border-radius: 0 0 0.75rem 0.75rem;
		border-bottom: 1px solid #32394a;
	}

	.watch-case {
		position: relative;
		width: 11.25rem;
		padding: 0.55rem;
		border-radius: 2.35rem;
		background: #232834;
		border: 2px solid #41495c;
		box-shadow: 0 18px 36px rgba(0, 0, 0, 0.45);
	}

	.crown {
		position: absolute;
		right: -0.35rem;
		top: 2.3rem;
		width: 0.35rem;
		height: 1.5rem;
		border-radius: 0.2rem;
		background: #4e586e;
	}

	.side-button {
		position: absolute;
		right: -0.25rem;
		top: 4.5rem;
		width: 0.25rem;
		height: 2.1rem;
		border-radius: 0.15rem;
		background: #3d4558;
	}

	.watch-screen {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		padding: 0.8rem 0.7rem 0.65rem;
		border-radius: 1.85rem;
		background: #07080b;
		color: #ffffff;
	}

	.watch-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-inline: 0.2rem;
		font-size: 0.72rem;
		color: #a9b4c9;
		font-variant-numeric: tabular-nums;
	}

	.watch-bar strong {
		color: #ffffff;
		font-weight: 700;
	}

	.watch-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.45rem;
	}

	.watch-btn {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.2rem;
		min-height: 4.25rem;
		padding: 0.35rem;
		border-radius: 0.9rem;
		transition: transform 120ms ease;
	}

	.watch-btn:active {
		transform: scale(0.94);
	}

	.watch-btn.you {
		background: #2b67f0;
		color: #ffffff;
	}

	.watch-btn.opp {
		background: #1b202b;
		color: #f3f4f6;
		border: 1px solid #303748;
	}

	.team-tag {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		font-size: 0.62rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		opacity: 0.9;
	}

	.team-tag i {
		width: 0.35rem;
		height: 0.35rem;
		border-radius: 50%;
		background: transparent;
	}

	.team-tag i.serving {
		background: #def54a;
	}

	.watch-btn strong {
		font: 700 1.7rem/1 var(--font-display);
		font-variant-numeric: tabular-nums;
	}

	@media (prefers-reduced-motion: no-preference) {
		.num-snap {
			animation: watch-pop 220ms cubic-bezier(0.16, 1, 0.3, 1);
		}
	}

	@keyframes watch-pop {
		0% {
			transform: scale(0.84);
		}
		60% {
			transform: scale(1.1);
		}
		100% {
			transform: scale(1);
		}
	}

	.watch-reset {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		min-height: 1.75rem;
		font-size: 0.68rem;
		color: #9ea9be;
		border-radius: 0.5rem;
	}

	.watch-reset:hover {
		color: #ffffff;
	}

	/* Sync connector between Watch & iPhone */
	.sync-bridge {
		display: none;
	}

	@media (min-width: 540px) {
		.sync-bridge {
			display: flex;
			align-items: center;
			width: 1.5rem;
			flex-shrink: 0;
		}
	}

	.sync-track {
		position: relative;
		width: 100%;
		height: 2px;
		background: #2f374a;
		border-radius: 999px;
		overflow: hidden;
	}

	.sync-packet {
		position: absolute;
		top: -2px;
		left: 0;
		width: 8px;
		height: 6px;
		border-radius: 999px;
		background: #38bdf8;
		opacity: 0;
	}

	@media (prefers-reduced-motion: no-preference) {
		.sync-packet.active {
			animation: sync-send 450ms ease-out forwards;
		}
	}

	@keyframes sync-send {
		0% {
			opacity: 1;
			transform: translateX(-4px);
		}
		100% {
			opacity: 0;
			transform: translateX(24px);
		}
	}

	/* iPhone Companion frame */
	.phone-shell {
		width: 100%;
		max-width: 16rem;
		padding: 0.75rem 0.9rem 0.95rem;
		border-radius: 1.75rem;
		background: #171b24;
		border: 2px solid #2e3545;
		color: #f3f4f6;
		box-shadow: 0 16px 34px rgba(0, 0, 0, 0.35);
	}

	.phone-notch {
		width: 4.25rem;
		height: 0.75rem;
		margin: 0 auto 0.65rem;
		border-radius: 999px;
		background: #0a0c11;
	}

	.phone-head {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding-bottom: 0.6rem;
		border-bottom: 1px solid #2a3140;
	}

	.phone-app-icon {
		width: 2rem;
		height: 2rem;
		border-radius: 0.5rem;
		object-fit: cover;
		flex-shrink: 0;
	}

	.phone-id {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.phone-id strong {
		font-size: 0.82rem;
		font-weight: 650;
		color: #ffffff;
		line-height: 1.2;
	}

	.sync-status {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		font-size: 0.68rem;
		color: #6ee7a8;
		font-weight: 600;
		transition: color 150ms ease;
	}

	.sync-status.syncing {
		color: #38bdf8;
	}

	@media (prefers-reduced-motion: no-preference) {
		.phone-head :global(.spin-icon) {
			animation: spin 650ms linear infinite;
		}
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	.live-match-card {
		margin-top: 0.65rem;
		padding: 0.5rem 0.6rem;
		border-radius: 0.6rem;
		background: #1d2638;
		border: 1px solid #304778;
		transition:
			border-color 200ms ease,
			background-color 200ms ease;
	}

	.live-match-card.flashing {
		border-color: #38bdf8;
		background: #1f2e4a;
	}

	.live-match-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
		font-size: 0.64rem;
	}

	.live-pill {
		font-weight: 700;
		color: #7cc4ff;
	}

	.live-set {
		color: #c2cde0;
		font-variant-numeric: tabular-nums;
	}

	.live-match-score {
		margin-top: 0.2rem;
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.4rem;
	}

	.live-match-score span {
		font-size: 0.72rem;
		color: #e4eaf5;
		font-weight: 550;
	}

	.live-match-score strong {
		font: 700 1.15rem/1 var(--font-display);
		color: #ffffff;
		font-variant-numeric: tabular-nums;
	}

	.phone-stats {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.4rem;
		margin: 0.6rem 0;
		padding: 0.5rem 0.4rem;
		border-radius: 0.65rem;
		background: #10131a;
		border: 1px solid #252b39;
		text-align: center;
	}

	.phone-stats dt {
		font-size: 0.62rem;
		color: #9ba5ba;
	}

	.phone-stats dd {
		margin-top: 0.12rem;
		font: 700 0.92rem/1.1 var(--font-display);
		color: #ffffff;
		font-variant-numeric: tabular-nums;
	}

	.phone-matches {
		display: grid;
		gap: 0.4rem;
	}

	.phone-matches li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.4rem 0.55rem;
		border-radius: 0.5rem;
		background: #121620;
		border: 1px solid #242a38;
		font-size: 0.72rem;
	}

	.match-partner {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		color: #d6deed;
		min-width: 0;
	}

	.win-pill {
		display: inline-grid;
		place-items: center;
		width: 1.1rem;
		height: 1.1rem;
		border-radius: 0.25rem;
		background: #1f4d36;
		color: #8bf0b8;
		font-size: 0.62rem;
		font-weight: 700;
		flex-shrink: 0;
	}

	.match-score {
		font-family: var(--font-display);
		font-size: 0.85rem;
		color: #ffffff;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.duo-caption {
		font-size: 0.75rem;
		color: #a9b5cc;
		text-align: center;
	}
</style>
