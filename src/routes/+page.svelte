<script lang="ts">
	import Icons from '$lib/components/Icons.svelte';
	import { onMount } from 'svelte';
	import { getResumableTournament } from '$lib/tournament/navigation';
	import Button from '$lib/components/ui/Button.svelte';
	import BroadcastScoreboard from '$lib/components/landing/BroadcastScoreboard.svelte';
	let resume = $state<ReturnType<typeof getResumableTournament>>(null);
	let showCookieBanner = $state(false);
	const formats = [
		{
			name: 'Americano',
			description:
				'Rotate partners and opponents. Every point counts toward your individual standing.',
			href: '/tournament/generator/?format=americano'
		},
		{
			name: 'Mexicano',
			description: 'Pairings follow the standings, bringing players of similar results together.',
			href: '/tournament/generator/?format=mexicano'
		},
		{
			name: 'Winners Court',
			description: 'Win and move up a court. Lose and move down. Keep the whole group playing.',
			href: '/tournament/winners-court'
		},
		{
			name: 'Division & bracket',
			description: 'Organize division play or follow a knockout bracket all the way to the final.',
			href: '/tournament/division'
		}
	];
	onMount(() => {
		const refresh = () => {
			resume = getResumableTournament();
		};
		refresh();
		showCookieBanner = !localStorage.getItem('padelcompanion-cookies');
		window.addEventListener('storage', refresh);
		window.addEventListener('pageshow', refresh);
		return () => {
			window.removeEventListener('storage', refresh);
			window.removeEventListener('pageshow', refresh);
		};
	});
	function acceptStorage() {
		localStorage.setItem('padelcompanion-cookies', 'accepted');
		showCookieBanner = false;
	}
</script>

<svelte:head>
	<title>Padel Companion | Free Padel Tournament Generator</title>
	<meta
		name="description"
		content="Create and run Americano, Mexicano, Winners Court, division, and bracket padel tournaments in your browser. Free and no account required."
	/>
	<link rel="canonical" href="https://padelcompanion.se/" />
	<meta property="og:title" content="Padel Companion | More time for padel" />
	<meta
		property="og:description"
		content="Create rounds, record results and follow the standings. A free tournament generator, no account needed."
	/>
</svelte:head>
<div>
	<section class="page-shell hero" aria-labelledby="hero-title">
		<div class="hero-copy">
			<p class="hero-meta">Padel tournament generator</p>
			<h1 id="hero-title" class="display-heading">Your padel<br /><em>matchday.</em></h1>
			<p class="hero-lede">
				Draw the rounds, call the courts and keep score. Run your whole tournament from the
				sideline.
			</p>
			<div class="hero-actions">
				<Button href={resume?.href ?? '/tournament/generator'} size="lg">
					<span>{resume ? `Continue ${resume.name}` : 'Create a tournament'}</span><Icons
						name="arrow-right"
						size={18}
					/>
				</Button>
				{#if resume}
					<span class="resume-detail"
						>{resume.detail && resume.detail !== resume.name ? resume.detail : 'In progress'}</span
					>
				{:else}
					<a href="#formats">Explore formats</a>
				{/if}
			</div>
			<p class="hero-foot">Free to use <span aria-hidden="true">/</span> No account needed</p>
		</div>
		<div class="hero-preview"><BroadcastScoreboard /></div>
	</section>
	<section id="how-it-works" class="border-y border-border bg-muted/45">
		<div class="page-shell section-space">
			<div class="section-intro">
				<h2 class="section-heading">From lineup to first serve.</h2>
				<p class="max-w-md text-base leading-7 text-muted-foreground">
					A simple flow that gives everyone a court, a partner and a next match.
				</p>
			</div>
			<ol class="workflow">
				<li>
					<span class="step-dot bg-mint">1</span>
					<h3>Make it your game</h3>
					<p>Choose your format, courts and scoring. Set the pace for your group.</p>
				</li>
				<li>
					<span class="step-dot bg-lavender">2</span>
					<h3>Bring everyone in</h3>
					<p>Add players or teams, paste a list of names and arrange your lineup.</p>
				</li>
				<li>
					<span class="step-dot bg-peach">3</span>
					<h3>Let the rounds begin</h3>
					<p>Generate the schedule, enter scores and follow the standings as you play.</p>
				</li>
			</ol>
		</div>
	</section>
	<section id="formats" class="page-shell section-space">
		<div class="section-intro">
			<h2 class="section-heading">Choose your format.</h2>
			<p class="max-w-md text-base leading-7 text-secondary-foreground">
				A relaxed social session or a competitive final. There’s a format for both.
			</p>
		</div>
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
			{#each formats as format}
				<a href={format.href} class="format-card group">
					<h3 class="text-xl font-semibold">{format.name}</h3>
					<p class="mt-3 text-base leading-6 text-secondary-foreground">{format.description}</p>
					<span
						class="mt-6 flex items-center justify-between text-sm font-semibold text-accent-ink"
					>
						<span class="underline underline-offset-4">Explore format</span>
						<span aria-hidden="true" class="transition-transform group-hover:translate-x-1"
							><Icons name="arrow-right" size={16} /></span
						></span
					></a
				>
			{/each}
		</div>
		<p class="mt-5 text-sm text-secondary-foreground">
			Prefer a knockout? <a
				href="/tournament/bracket"
				class="text-accent-ink underline underline-offset-4">Create a bracket</a
			>.
		</p>
	</section>
	<section class="page-shell pb-16" id="app">
		<div class="app-section bg-lavender">
			<div>
				<h2 class="section-heading">A companion<br />beyond the tournament.</h2>
				<p class="mt-5 max-w-lg text-base leading-7 text-muted-foreground">
					Track a game from your watch, sync it to your phone and keep your personal match history.
					The companion app is a separate experience from the free web generator.
				</p>
				<div class="mt-7 flex flex-wrap gap-3">
					<Button
						href="https://apps.apple.com/se/app/padel-companion/id6755152442"
						target="_blank"
						rel="noopener noreferrer"
						variant="secondary"
						>Download for iPhone <Icons name="arrow-up-right" size={16} /></Button
					><a
						class="flex min-h-12 items-center px-3 text-sm font-medium underline underline-offset-4"
						href="/support/#android-interest">Android beta access</a
					>
				</div>
			</div>
			<div class="app-score" aria-label="Illustrative watch score">
				<p class="mb-4 text-sm text-muted-foreground">Your match, a glance away.</p>
				<div class="watch">
					<span class="text-xs">Padel Companion</span>
					<div class="watch-score">
						<span class="bg-mint">30</span><span class="bg-peach">15</span>
					</div>
					<span class="text-xs text-muted-foreground">Illustrative score</span>
				</div>
			</div>
		</div>
	</section>
	{#if showCookieBanner}
		<aside aria-label="Local storage notice" class="storage-notice">
			<p class="text-sm leading-6 text-muted-foreground">
				We use local storage to remember your tournaments, theme and privacy choice. <a
					href="/privacy"
					class="underline underline-offset-4">Details</a
				>
			</p>
			<Button variant="secondary" onclick={acceptStorage}>Understood</Button>
		</aside>
	{/if}
</div>

<style>
	.hero {
		display: grid;
		gap: 3rem;
		align-items: center;
		padding-block: clamp(3rem, 6vw, 5.5rem);
	}
	.hero-preview {
		min-width: 0;
	}
	.section-intro {
		display: grid;
		align-items: end;
		gap: 1.5rem;
		margin-bottom: 2.5rem;
	}
	.workflow {
		display: grid;
		gap: 2rem;
	}
	.workflow li {
		min-width: 0;
	}
	.step-dot {
		display: grid;
		width: 2.5rem;
		height: 2.5rem;
		place-items: center;
		border-radius: 50%;
		font-size: 0.875rem;
		font-weight: 600;
	}
	.workflow h3 {
		margin-top: 1.25rem;
		font-size: 1.25rem;
		font-weight: 600;
	}
	.workflow p {
		margin-top: 0.75rem;
		max-width: 32ch;
		font-size: 0.9375rem;
		line-height: 1.7;
		color: var(--muted-foreground);
	}
	.format-card {
		display: flex;
		flex-direction: column;
		padding: 1.25rem 0;
		border-top: 1px solid var(--border);
	}
	.format-card p {
		flex: 1;
	}
	.format-card:hover h3,
	.format-card:focus-visible h3 {
		color: var(--accent-ink);
	}
	.app-section {
		display: grid;
		gap: 2.5rem;
		padding: var(--panel-padding);
		border-radius: 1.5rem;
		align-items: center;
	}
	.app-score {
		text-align: center;
	}
	.watch {
		display: inline-flex;
		width: 13rem;
		aspect-ratio: 1;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		padding: 1rem;
		border: 6px solid var(--border);
		background: var(--card);
		border-radius: 3rem;
	}
	.watch-score {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
		width: 100%;
		font-size: 2.5rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.watch-score span {
		padding: 0.5rem;
		border-radius: 0.75rem;
	}
	.storage-notice {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 1rem;
		padding: 1rem var(--page-gutter);
		border-top: 1px solid var(--border);
		background: var(--card);
	}
	.hero-copy {
		min-width: 0;
	}
	.hero-meta,
	.hero-foot {
		font-size: 0.8rem;
		font-weight: 650;
		letter-spacing: 0.04em;
	}
	.hero-meta {
		margin-bottom: 1.25rem;
		text-transform: uppercase;
		color: var(--accent-ink);
	}
	.hero .display-heading {
		line-height: 0.87;
		text-transform: uppercase;
	}
	.hero em {
		font-style: normal;
		color: var(--accent-ink);
	}
	.hero-lede {
		max-width: 35ch;
		margin-top: 1.5rem;
		font-size: clamp(1rem, 1.6vw, 1.22rem);
		line-height: 1.52;
	}
	.hero-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1rem;
		margin-top: 1.65rem;
	}
	.hero-actions :global(.control-button) {
		max-width: 100%;
		gap: 1.25rem;
		text-align: left;
		overflow-wrap: anywhere;
	}
	.hero-actions :global(svg) {
		flex-shrink: 0;
	}
	.hero-actions > a,
	.resume-detail {
		font-size: 0.88rem;
		font-weight: 650;
	}
	.hero-actions > a {
		text-decoration: underline;
		text-underline-offset: 0.3em;
	}
	.hero-foot {
		color: var(--muted-foreground);
		font-weight: 450;
		letter-spacing: 0;
		margin-top: 0.85rem;
	}
	.hero-foot span {
		padding-inline: 0.45rem;
		color: var(--border);
	}
	@media (max-width: 767px) {
		.hero {
			padding-block: 2rem 2.5rem;
			gap: 1.6rem;
		}
		.hero-actions {
			gap: 0.5rem 1rem;
		}
		.hero-actions :global(.control-lg) {
			padding-inline: 1.1rem;
		}
	}
	@media (min-width: 768px) {
		.hero {
			grid-template-columns: 0.88fr 1.12fr;
			gap: clamp(2rem, 5vw, 5rem);
		}
		.section-intro {
			grid-template-columns: 1fr 1fr;
		}
		.workflow {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 3rem;
		}
		.app-section {
			grid-template-columns: 1.3fr 0.7fr;
			padding: 3rem;
		}
	}
</style>
