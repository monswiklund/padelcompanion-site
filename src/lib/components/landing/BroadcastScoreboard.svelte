<figure class="board" aria-label="Illustrative tournament preview">
	<div class="court-photo">
		<img src="/assets/matchday-court.webp" alt="" width="1200" height="800" fetchpriority="high" />
		<span class="live"><i aria-hidden="true"></i> In progress</span>
	</div>
	<div class="scoreboard">
		<div class="board-head">
			<h2>Friday with friends</h2>
			<span>Court 2</span>
		</div>
		<div class="team"><span>Alex &amp; Mika</span><strong>17</strong></div>
		<div class="team"><span>Sam &amp; Noor</span><strong>13</strong></div>
		<div class="board-foot"><span>Americano · Round 3 of 7</span><span>Race to 24</span></div>
	</div>
	<figcaption>Sample match</figcaption>
</figure>

<style>
	.board {
		position: relative;
		isolation: isolate;
		background: var(--court-blue);
		color: var(--court-white);
		border-radius: 0.55rem;
		overflow: hidden;
	}
	.court-photo {
		position: relative;
		height: clamp(9rem, 16vw, 13rem);
		background: var(--court-blue);
	}
	.court-photo img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center 46%;
	}
	.live {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		position: absolute;
		top: 1rem;
		left: 1rem;
		border-radius: 0.2rem;
		background: var(--ball);
		color: var(--ball-ink);
		padding: 0.3rem 0.6rem;
		font-size: 0.72rem;
		font-weight: 750;
	}
	.live i {
		width: 0.45rem;
		height: 0.45rem;
		border-radius: 50%;
		background: currentColor;
	}
	.scoreboard {
		padding: 1rem clamp(1rem, 3vw, 2rem) 0.85rem;
	}
	.board-head,
	.team,
	.board-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	.board-head {
		border-bottom: 1px solid #ffffff68;
		padding-bottom: 0.65rem;
	}
	.board-head h2 {
		font-weight: 650;
		font-size: 1rem;
	}
	.board-head > span,
	.board-foot,
	figcaption {
		font-size: 0.75rem;
	}
	.team {
		line-height: 1.02;
		border-bottom: 1px solid #ffffff45;
		padding: 0.24rem 0 0.38rem;
	}
	.team span,
	.team strong {
		font-family: var(--font-display);
		font-weight: 700;
		text-transform: uppercase;
	}
	.team span {
		font-size: clamp(1.8rem, 3.4vw, 3rem);
	}
	.team strong {
		font-size: clamp(2.8rem, 4.5vw, 4.1rem);
		font-variant-numeric: tabular-nums;
	}
	.board-foot {
		padding-top: 0.75rem;
	}
	figcaption {
		position: absolute;
		top: 1rem;
		right: 1rem;
		padding: 0.25rem 0.5rem;
		color: white;
		background: #10213be6;
		border-radius: 0.2rem;
	}
</style>
