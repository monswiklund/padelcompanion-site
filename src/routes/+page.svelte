<script lang="ts">
	import { onMount } from 'svelte';
	import { renderSVG } from 'uqr';
	import Icons from '$lib/components/Icons.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import CourtsidePreview from '$lib/components/landing/CourtsidePreview.svelte';
	import AppShowcaseVisual from '$lib/components/landing/AppShowcaseVisual.svelte';
	import FormatRulesExplorer from '$lib/components/landing/FormatRulesExplorer.svelte';
	import { getResumableTournament } from '$lib/tournament/navigation';
	import { buildHomeJsonLd, serializeJsonLd } from '$lib/seo/structuredData';
	import QrCodeIcon from '@lucide/svelte/icons/qr-code';
	import ClockIcon from '@lucide/svelte/icons/clock';
	import MonitorIcon from '@lucide/svelte/icons/monitor';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import CheckIcon from '@lucide/svelte/icons/check';
	import SmartphoneIcon from '@lucide/svelte/icons/smartphone';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import ArrowUpRightIcon from '@lucide/svelte/icons/arrow-up-right';

	let resume = $state<ReturnType<typeof getResumableTournament>>(null);
	let showCookieBanner = $state(false);

	const appStoreUrl = 'https://apps.apple.com/se/app/padel-companion/id6755152442';
	const appStoreQr =
		'data:image/svg+xml;charset=utf-8,' +
		encodeURIComponent(renderSVG(appStoreUrl, { border: 2, ecc: 'M' }));

	const formats = [
		{
			id: 'americano',
			name: 'Americano',
			summary:
				'Rotate partners and opponents evenly across fixed rounds so every point counts toward the individual table.',
			meta: '4–32 players · Solo or Fixed Teams',
			href: '/tournament/generator/?format=americano',
			featured: true
		},
		{
			id: 'mexicano',
			name: 'Mexicano',
			summary:
				'Dynamic pairings match adjacent players on the standings after each round for tighter games and dramatic finishes.',
			meta: '4–32 players · Balanced by score',
			href: '/tournament/generator/?format=mexicano',
			featured: true
		},
		{
			id: 'winners-court',
			name: 'Winners Court',
			summary:
				'Win to move up toward court 1, split partners or stay teamed, and keep late arrivals rotating smoothly.',
			meta: 'Live court ladder · Up & down flow',
			href: '/tournament/winners-court',
			featured: false
		},
		{
			id: 'division',
			name: 'Division & Playoffs',
			summary:
				'Split groups into seeded divisions, play through group fixtures and settle the night with semifinals and finals.',
			meta: 'Multi-group leagues + finals',
			href: '/tournament/division',
			featured: false
		},
		{
			id: 'bracket',
			name: 'Knockout Bracket',
			summary:
				'Seed players or pairs straight into single, dual or double elimination draws with automatic progression.',
			meta: 'Single, dual & double elim',
			href: '/tournament/bracket',
			featured: false
		}
	] as const;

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
	<title
		>Padel Companion | Free Padel Tournament Generator — Americano, Mexicano, Winners Court</title
	>
	<meta
		name="description"
		content="Free browser padel tournament generator for Americano, Mexicano, Winners Court, Division &amp; Bracket formats with live QR scoreboards, offline mode, and iPhone &amp; Apple Watch app."
	/>
	<link rel="canonical" href="https://padelcompanion.se/" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Padel Companion" />
	<meta property="og:locale" content="en_US" />
	<meta property="og:url" content="https://padelcompanion.se/" />
	<meta
		property="og:title"
		content="Padel Companion | Free Padel Tournament Generator — Americano, Mexicano, Winners Court"
	/>
	<meta
		property="og:description"
		content="Draw fair rounds for Americano, Mexicano, Winners Court, Division &amp; Bracket tournaments in your browser with live QR scoreboards, offline support, plus the iPhone &amp; Apple Watch app."
	/>
	<meta property="og:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta property="og:image:alt" content="Padel Companion app icon" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta
		name="twitter:title"
		content="Padel Companion | Free Padel Tournament Generator — Americano, Mexicano, Winners Court"
	/>
	<meta
		name="twitter:description"
		content="Run Americano, Mexicano, Winners Court, Division &amp; Bracket padel tournaments in your browser with live QR scoreboards, offline support, and iPhone &amp; Apple Watch app."
	/>
	<meta name="twitter:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta name="twitter:image:alt" content="Padel Companion app icon" />
	{@html '<script type="application/ld+json">' + serializeJsonLd(buildHomeJsonLd()) + '<' + '/script>'}
</svelte:head>

<div class="landing">
	<!-- 1. HERO: Direct utility + interactive courtside preview -->
	<section class="page-shell hero" aria-labelledby="hero-title">
		<div class="hero-copy">
			<h1 id="hero-title" class="display-heading">
				Run your padel<br /><em>matchday.</em>
			</h1>
			<p class="hero-lede">
				Draw fair rounds, call the courts and share a live scoreboard from any browser — plus a
				dedicated iPhone &amp; Apple Watch app for every match in between.
			</p>

			<div class="hero-actions">
				<Button href={resume?.href ?? '/tournament/generator'} size="lg">
					<span>{resume ? `Continue ${resume.name}` : 'Create a tournament'}</span>
					<Icons name="arrow-right" size={18} />
				</Button>
				{#if resume}
					<span class="resume-status">
						{resume.detail && resume.detail !== resume.name ? resume.detail : 'In progress'}
					</span>
				{/if}
				<Button href="#app" variant="secondary" size="lg">
					<SmartphoneIcon size={17} aria-hidden="true" />
					<span>iPhone &amp; Watch app</span>
				</Button>
			</div>

			<div class="hero-meta-row">
				<span>Free web generator · No account needed · Works offline</span>
				<a href="#formats" class="jump-link">See all 5 formats</a>
			</div>
		</div>

		<div class="hero-preview">
			<CourtsidePreview />
		</div>
	</section>

	<!-- 2. FORMATS: Asymmetric 2 + 3 showcase for all 5 engines -->
	<section id="formats" class="page-shell section-space" aria-labelledby="formats-title">
		<div class="section-intro">
			<h2 id="formats-title" class="section-heading">Pick a format and play.</h2>
			<p class="max-w-lg text-base leading-7 text-muted-foreground">
				Social rotations, rank-matched Mexicano, court ladders or knockout brackets — every engine
				opens ready for your court booking.
			</p>
		</div>

		<div class="formats-grid">
			{#each formats as format (format.id)}
				<a href={format.href} class="format-tile group" class:featured={format.featured}>
					<div class="format-top">
						<h3 class="format-name">{format.name}</h3>
						<span class="format-diagram" aria-hidden="true">
							{#if format.id === 'americano'}
								<svg viewBox="0 0 40 24" width="40" height="24" fill="none" class="diagram-rot">
									<circle cx="11" cy="12" r="7" stroke="currentColor" stroke-width="1.6" />
									<circle cx="29" cy="12" r="7" stroke="currentColor" stroke-width="1.6" />
									<path
										d="M17 7.5c2-2 4-2 6 0M23 16.5c-2 2-4 2-6 0"
										stroke="currentColor"
										stroke-width="1.6"
										stroke-linecap="round"
									/>
								</svg>
							{:else if format.id === 'mexicano'}
								<svg viewBox="0 0 40 24" width="40" height="24" fill="none">
									<rect class="bar bar-1" x="4" y="13" width="6" height="8" rx="1.2" stroke="currentColor" stroke-width="1.6" />
									<rect class="bar bar-2" x="17" y="8" width="6" height="13" rx="1.2" stroke="currentColor" stroke-width="1.6" />
									<rect class="bar bar-3" x="30" y="3" width="6" height="18" rx="1.2" stroke="currentColor" stroke-width="1.6" />
								</svg>
							{:else if format.id === 'winners-court'}
								<svg viewBox="0 0 40 24" width="40" height="24" fill="none">
									<path
										class="arrow-up"
										d="M11 18V6m0 0-4 4m4-4 4 4"
										stroke="currentColor"
										stroke-width="1.6"
										stroke-linecap="round"
										stroke-linejoin="round"
									/>
									<path
										class="arrow-down"
										d="M29 6v12m0 0-4-4m4 4 4-4"
										stroke="currentColor"
										stroke-width="1.6"
										stroke-linecap="round"
										stroke-linejoin="round"
									/>
								</svg>
							{:else if format.id === 'division'}
								<svg viewBox="0 0 40 24" width="40" height="24" fill="none">
									<rect x="4" y="4" width="12" height="7" rx="1.5" stroke="currentColor" stroke-width="1.6" />
									<rect x="4" y="13" width="12" height="7" rx="1.5" stroke="currentColor" stroke-width="1.6" />
									<path class="branch-path" d="M16 7.5h6v9h-6M22 12h5" stroke="currentColor" stroke-width="1.6" />
									<rect class="final-node" x="27" y="8" width="9" height="8" rx="1.5" stroke="currentColor" stroke-width="1.6" />
								</svg>
							{:else}
								<svg viewBox="0 0 40 24" width="40" height="24" fill="none">
									<path
										class="branch-path"
										d="M4 6h9v12H4M13 12h9"
										stroke="currentColor"
										stroke-width="1.6"
										stroke-linecap="round"
										stroke-linejoin="round"
									/>
									<path
										class="final-node"
										d="M22 8h10v8H22M32 12h4"
										stroke="currentColor"
										stroke-width="1.6"
										stroke-linecap="round"
										stroke-linejoin="round"
									/>
								</svg>
							{/if}
						</span>
					</div>

					<p class="format-desc">{format.summary}</p>

					<div class="format-foot">
						<span class="format-meta">{format.meta}</span>
						<span class="format-go">
							<span>Open</span>
							<ArrowRightIcon
								size={15}
								class="transition-transform group-hover:translate-x-1"
								aria-hidden="true"
							/>
						</span>
					</div>
				</a>
			{/each}
		</div>
	</section>

	<!-- 3. BUILT FOR THE HALL: Editorial photo + hairline feature list -->
	<section
		id="how-it-works"
		class="border-y border-border bg-muted/40"
		aria-labelledby="sideline-title"
	>
		<div class="page-shell section-space">
			<div class="hall-grid">
				<div class="hall-editorial">
					<h2 id="sideline-title" class="section-heading">Built for the sideline, not a spreadsheet.</h2>
					<p class="mt-4 max-w-md text-base leading-7 text-muted-foreground">
						Designed around real club bookings, changing court rosters and noisy courts where players
						just want to see who is up next.
					</p>
					<figure class="photo-frame">
						<img
							src="/assets/matchday-court.webp"
							alt="Padel players rallying on an outdoor blue padel court"
							width="1200"
							height="800"
							loading="lazy"
						/>
						<figcaption>Illustrative matchday photo</figcaption>
					</figure>
				</div>

				<ul class="hall-list">
					<li>
						<span class="hall-icon" aria-hidden="true"><QrCodeIcon size={20} /></span>
						<div>
							<h3>Share once, let players report scores</h3>
							<p>
								Open a live session link or display the QR code. Players check upcoming matches on their
								own phones and submit finished court results for you to confirm.
							</p>
						</div>
					</li>
					<li>
						<span class="hall-icon" aria-hidden="true"><ClockIcon size={20} /></span>
						<div>
							<h3>Planned around your exact court booking</h3>
							<p>
								Set your courts, match duration and total booking time up front. The scheduler balances
								court coverage and rest rotations automatically.
							</p>
						</div>
					</li>
					<li>
						<span class="hall-icon" aria-hidden="true"><MonitorIcon size={20} /></span>
						<div>
							<h3>Court view &amp; club TV scaling</h3>
							<p>
								Toggle between quick list entry and visual blue courts, and scale match text up to
								350% so every player across the lounge can read the draw.
							</p>
						</div>
					</li>
					<li>
						<span class="hall-icon" aria-hidden="true"><WifiOffIcon size={20} /></span>
						<div>
							<h3>Offline-safe local storage</h3>
							<p>
								Every draw, score edit and timer state persists locally in your browser right away,
								protecting your tournament even if hall Wi-Fi drops.
							</p>
						</div>
					</li>
				</ul>
			</div>
			<FormatRulesExplorer />
		</div>
	</section>

	<!-- 4. APP SPOTLIGHT: High-conversion iPhone & Apple Watch showcase -->
	<section id="app" class="page-shell section-space" aria-labelledby="app-title">
		<div class="app-spotlight">
			<div class="app-copy">
				<div class="app-lockup">
					<img
						src="/assets/app-icon.jpeg"
						alt="Padel Companion iOS app icon"
						width="48"
						height="48"
						class="app-icon"
					/>
					<div>
						<strong>Padel Companion</strong>
						<span>iPhone &amp; Apple Watch</span>
					</div>
				</div>

				<h2 id="app-title" class="section-heading text-white">
					Keep score on your wrist. Track every match.
				</h2>

				<p class="app-description">
					Use the free web generator when organizing group tournaments. Between tournament nights, the
					companion app gives you one-tap Apple Watch scoring and a clean personal match log on
					iPhone.
				</p>

				<ul class="app-benefits">
					<li>
						<CheckIcon size={16} class="benefit-check" aria-hidden="true" />
						<span>Score points, games and sets on Apple Watch without grabbing your phone.</span>
					</li>
					<li>
						<CheckIcon size={16} class="benefit-check" aria-hidden="true" />
						<span>Sync every regular match to iPhone with win rate, streaks and partner history.</span>
					</li>
					<li>
						<CheckIcon size={16} class="benefit-check" aria-hidden="true" />
						<span>Separate from the browser tournament engine — built for everyday play.</span>
					</li>
				</ul>

				<div class="app-cta-row">
					<a href={appStoreUrl} target="_blank" rel="noopener noreferrer" class="app-store-btn">
						<span>Download on the App Store</span>
						<ArrowUpRightIcon size={17} aria-hidden="true" />
					</a>
					<a href="/support/#android-interest" class="android-link">Android beta access</a>
				</div>

				<div class="desktop-qr">
					<div class="desktop-qr-box">
						<img
							src={appStoreQr}
							alt="QR code to download Padel Companion on the App Store"
							width="84"
							height="84"
						/>
					</div>
					<div>
						<strong>Scan with your iPhone</strong>
						<p>Opens Padel Companion directly in the App Store.</p>
					</div>
				</div>
			</div>

			<div class="app-visual">
				<AppShowcaseVisual />
			</div>
		</div>
	</section>

	<!-- 5. CLOSING BAND: Direct action or rules lookup -->
	<section class="page-shell pb-16" aria-labelledby="closing-title">
		<div class="closing-band">
			<div>
				<h2 id="closing-title" class="section-heading">Ready for tonight’s session?</h2>
				<p class="mt-2 max-w-xl text-base text-muted-foreground">
					Paste your player list, pick a format and step onto court with a full draw in under a
					minute.
				</p>
			</div>
			<div class="closing-actions">
				<Button href={resume?.href ?? '/tournament/generator'} size="lg">
					<span>{resume ? `Resume ${resume.name}` : 'Open tournament generator'}</span>
					<Icons name="arrow-right" size={18} />
				</Button>
				<a href="/support" class="closing-link">Read format rules &amp; FAQ</a>
			</div>
		</div>
	</section>

	{#if showCookieBanner}
		<aside aria-label="Local storage notice" class="storage-notice">
			<p class="text-sm leading-6 text-muted-foreground">
				We use local storage to remember your tournaments, theme and privacy choice.
				<a href="/privacy" class="underline underline-offset-4">Details</a>
			</p>
			<Button variant="secondary" onclick={acceptStorage}>Understood</Button>
		</aside>
	{/if}
</div>

<style>
	.landing {
		overflow-x: clip;
	}

	/* 1. Hero */
	.hero {
		display: grid;
		gap: 2.5rem;
		align-items: center;
		padding-block: clamp(2.5rem, 5vw, 4.5rem);
	}

	.hero-copy {
		min-width: 0;
	}

	.hero .display-heading {
		font-size: clamp(3.15rem, 6.2vw, 5.5rem);
		line-height: 0.9;
		text-transform: uppercase;
		letter-spacing: -0.03em;
	}

	.hero em {
		font-style: normal;
		color: var(--accent-ink);
	}

	.hero-lede {
		max-width: 42ch;
		margin-top: 1.35rem;
		font-size: clamp(1rem, 1.45vw, 1.15rem);
		line-height: 1.6;
		color: var(--muted-foreground);
	}

	.hero-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem 1rem;
		margin-top: 1.65rem;
	}

	.hero-actions :global(.control-button) {
		max-width: 100%;
		overflow-wrap: anywhere;
	}

	.resume-status {
		font-size: 0.875rem;
		font-weight: 650;
		color: var(--accent-ink);
	}

	.hero-meta-row {
		margin-top: 1.15rem;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.25rem;
		font-size: 0.84rem;
		color: var(--muted-foreground);
	}

	.jump-link {
		font-weight: 650;
		color: var(--foreground);
		text-decoration: underline;
		text-underline-offset: 0.25em;
	}

	.jump-link:hover {
		color: var(--accent-ink);
	}

	.hero-preview {
		min-width: 0;
	}

	@media (min-width: 960px) {
		.hero {
			grid-template-columns: 0.88fr 1.12fr;
			gap: clamp(2.25rem, 4.5vw, 4.5rem);
		}
	}

	/* 2. Formats */
	.section-intro {
		display: grid;
		gap: 1rem;
		align-items: end;
		margin-bottom: 2.25rem;
	}

	@media (min-width: 768px) {
		.section-intro {
			grid-template-columns: 1fr 1fr;
			gap: 2rem;
		}
	}

	.formats-grid {
		display: grid;
		gap: 1rem;
		grid-template-columns: 1fr;
	}

	@media (min-width: 640px) {
		.formats-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 1024px) {
		.formats-grid {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
		.format-tile {
			grid-column: span 2;
		}
		.format-tile.featured {
			grid-column: span 3;
		}
	}

	.format-tile {
		display: flex;
		flex-direction: column;
		min-width: 0;
		padding: 1.35rem 1.4rem;
		border: 1px solid var(--border);
		border-radius: 1rem;
		background: var(--card);
		transition:
			border-color 180ms ease,
			background-color 180ms ease,
			box-shadow 220ms cubic-bezier(0.16, 1, 0.3, 1),
			transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
	}

	.format-tile.featured {
		padding: 1.65rem 1.65rem;
	}

	.format-tile:hover,
	.format-tile:focus-visible {
		border-color: var(--primary);
		box-shadow: 0 12px 26px color-mix(in srgb, var(--foreground) 8%, transparent);
	}

	@media (prefers-reduced-motion: no-preference) {
		.format-tile:hover,
		.format-tile:focus-visible {
			transform: translateY(-2px);
		}
		.format-diagram svg,
		.format-diagram :global(rect),
		.format-diagram :global(path) {
			transform-box: fill-box;
			transform-origin: center;
			transition: transform 260ms cubic-bezier(0.16, 1, 0.3, 1);
		}
		.format-diagram .bar {
			transform-origin: bottom;
		}
		.format-tile:hover .diagram-rot,
		.format-tile:focus-visible .diagram-rot {
			transform: rotate(22deg);
		}
		.format-tile:hover .bar-1,
		.format-tile:focus-visible .bar-1 {
			transform: scaleY(1.3);
		}
		.format-tile:hover .bar-2,
		.format-tile:focus-visible .bar-2 {
			transform: scaleY(0.8);
		}
		.format-tile:hover .bar-3,
		.format-tile:focus-visible .bar-3 {
			transform: scaleY(1.06);
		}
		.format-tile:hover .arrow-up,
		.format-tile:focus-visible .arrow-up {
			transform: translateY(-2.5px);
		}
		.format-tile:hover .arrow-down,
		.format-tile:focus-visible .arrow-down {
			transform: translateY(2.5px);
		}
		.format-tile:hover .final-node,
		.format-tile:focus-visible .final-node {
			transform: scale(1.1);
		}
	}

	.format-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.format-name {
		font-size: 1.25rem;
		font-weight: 700;
		color: var(--foreground);
	}

	.format-tile.featured .format-name {
		font-size: 1.4rem;
	}

	.format-tile:hover .format-name {
		color: var(--accent-ink);
	}

	.format-diagram {
		color: var(--accent-ink);
		opacity: 0.9;
		flex-shrink: 0;
	}

	.format-desc {
		margin-top: 0.75rem;
		flex: 1;
		font-size: 0.9375rem;
		line-height: 1.6;
		color: var(--muted-foreground);
	}

	.format-foot {
		margin-top: 1.25rem;
		padding-top: 0.9rem;
		border-top: 1px solid var(--border);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		font-size: 0.8rem;
	}

	.format-meta {
		color: var(--muted-foreground);
		font-weight: 500;
	}

	.format-go {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		font-weight: 700;
		color: var(--accent-ink);
	}

	/* 3. Built for the hall */
	.hall-grid {
		display: grid;
		gap: 2.5rem;
		align-items: start;
	}

	@media (min-width: 960px) {
		.hall-grid {
			grid-template-columns: 0.92fr 1.08fr;
			gap: 4rem;
		}
	}

	.photo-frame {
		margin-top: 1.75rem;
		border: 1px solid var(--border);
		border-radius: 1rem;
		overflow: hidden;
		background: var(--card);
	}

	.photo-frame img {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 10;
		object-fit: cover;
		object-position: center 46%;
	}

	@media (prefers-reduced-motion: no-preference) {
		@supports (animation-timeline: view()) {
			.photo-frame img {
				animation: photo-settle linear both;
				animation-timeline: view();
				animation-range: entry 0% cover 45%;
			}
		}
	}

	@keyframes photo-settle {
		from {
			transform: scale(1.06);
		}
		to {
			transform: scale(1);
		}
	}

	.photo-frame figcaption {
		padding: 0.55rem 0.9rem;
		font-size: 0.75rem;
		color: var(--muted-foreground);
		border-top: 1px solid var(--border);
	}

	.hall-list {
		border-top: 1px solid var(--border);
	}

	.hall-list li {
		display: grid;
		grid-template-columns: 2.5rem minmax(0, 1fr);
		gap: 1rem;
		align-items: start;
		padding-block: 1.35rem;
		border-bottom: 1px solid var(--border);
	}

	.hall-icon {
		display: inline-grid;
		place-items: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 0.6rem;
		background: var(--card);
		border: 1px solid var(--border);
		color: var(--accent-ink);
	}

	.hall-list h3 {
		font-size: 1.05rem;
		font-weight: 650;
		color: var(--foreground);
	}

	.hall-list p {
		margin-top: 0.35rem;
		font-size: 0.9375rem;
		line-height: 1.65;
		color: var(--muted-foreground);
		max-width: 58ch;
	}

	/* 4. App Spotlight */
	.app-spotlight {
		display: grid;
		gap: 2.5rem;
		align-items: center;
		padding: clamp(1.5rem, 4vw, 3.25rem);
		border-radius: 1.5rem;
		background: #12151d;
		border: 1px solid #2a3142;
		color: #f3f4f6;
	}

	@media (min-width: 960px) {
		.app-spotlight {
			grid-template-columns: 1.06fr 0.94fr;
			gap: 3rem;
		}
	}

	.app-copy {
		min-width: 0;
	}

	.app-lockup {
		display: inline-flex;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 1.5rem;
	}

	.app-icon {
		width: 3rem;
		height: 3rem;
		border-radius: 0.75rem;
		object-fit: cover;
		border: 1px solid #353d52;
	}

	.app-lockup strong {
		display: block;
		font-size: 0.95rem;
		font-weight: 700;
		color: #ffffff;
	}

	.app-lockup span {
		display: block;
		font-size: 0.8rem;
		color: #9bb8ff;
		font-weight: 550;
	}

	.app-description {
		margin-top: 1rem;
		max-width: 52ch;
		font-size: 1rem;
		line-height: 1.65;
		color: #c2cde0;
	}

	.app-benefits {
		margin-top: 1.35rem;
		display: grid;
		gap: 0.65rem;
	}

	.app-benefits li {
		display: flex;
		align-items: flex-start;
		gap: 0.65rem;
		font-size: 0.92rem;
		line-height: 1.5;
		color: #e4eaf5;
	}

	.app-benefits :global(.benefit-check) {
		color: #6ee7a8;
		flex-shrink: 0;
		margin-top: 0.2rem;
	}

	.app-cta-row {
		margin-top: 1.75rem;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.85rem 1.25rem;
	}

	.app-store-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.65rem;
		min-height: 3rem;
		padding: 0.7rem 1.35rem;
		border-radius: var(--control-radius);
		background: #2b67f0;
		border: 1px solid #4880ff;
		color: #ffffff;
		font-size: 0.92rem;
		font-weight: 700;
		transition: background-color 150ms ease;
	}

	.app-store-btn:hover {
		background: #1f56d8;
	}

	.android-link {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		font-size: 0.88rem;
		font-weight: 600;
		color: #c2cde0;
		text-decoration: underline;
		text-underline-offset: 0.28em;
	}

	.android-link:hover {
		color: #ffffff;
	}

	.desktop-qr {
		display: none;
	}

	@media (min-width: 768px) {
		.desktop-qr {
			margin-top: 1.75rem;
			padding-top: 1.35rem;
			border-top: 1px solid #262d3d;
			display: flex;
			align-items: center;
			gap: 1rem;
		}
	}

	.desktop-qr-box {
		padding: 0.4rem;
		border-radius: 0.6rem;
		background: #ffffff;
		flex-shrink: 0;
	}

	.desktop-qr-box img {
		display: block;
		width: 5.25rem;
		height: 5.25rem;
	}

	.desktop-qr strong {
		display: block;
		font-size: 0.9rem;
		color: #ffffff;
	}

	.desktop-qr p {
		margin-top: 0.2rem;
		font-size: 0.82rem;
		color: #b4c0d4;
	}

	.app-visual {
		min-width: 0;
	}

	/* 5. Closing band */
	.closing-band {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		padding-top: 2.75rem;
		border-top: 1px solid var(--border);
	}

	@media (min-width: 768px) {
		.closing-band {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
		}
	}

	.closing-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.85rem 1.25rem;
		flex-shrink: 0;
	}

	.closing-link {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--foreground);
		text-decoration: underline;
		text-underline-offset: 0.25em;
	}

	.closing-link:hover {
		color: var(--accent-ink);
	}

	/* Local storage banner */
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
</style>
