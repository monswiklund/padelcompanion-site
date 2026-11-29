<script lang="ts">
	import { page } from '$app/state';
	import TournamentNav from '$lib/components/tournament/TournamentNav.svelte';
	import HistorySection from '$lib/components/tournament/HistorySection.svelte';
	import TournamentConfig from '$lib/components/tournament/TournamentConfig.svelte';
	import PlayerList from '$lib/components/tournament/PlayerList.svelte';
	import PreferredPartners from '$lib/components/tournament/PreferredPartners.svelte';
	import HelpButton from '$lib/components/tournament/HelpButton.svelte';
	import { HELP_FIXED_PAIRS } from '$lib/tournament/content/help';
	import {
		buildBreadcrumbJsonLd,
		buildModeJsonLd,
		serializeJsonLd
	} from '$lib/seo/structuredData';
	import { setupStartError } from '$lib/tournament/booking';
	import BookingPreview from '$lib/components/tournament/BookingPreview.svelte';
	import TournamentActiveView from '$lib/components/tournament/TournamentActiveView.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Icons from '$lib/components/Icons.svelte';

	import { americanoLevel, DEFAULT_AMERICANO_LEVEL } from '$lib/tournament/scoring/americanoCore';
	import { tournament, type Player } from '$lib/stores/tournament.svelte';
	import {
		generateSchedule,
		startingTournament
	} from '$lib/tournament/ui/setup/scheduleGeneration';
	import { createId } from '$lib/shared/utils';
	import { fade } from 'svelte/transition';
	import { onMount } from 'svelte';

	const tsState = $derived(tournament.state);
	const isLocked = $derived(tsState.isLocked);
	const playerCount = $derived(tsState.players.length);
	const isTeam = $derived(tsState.format === 'team' || tsState.format === 'teamMexicano');
	const minPlayers = $derived(isTeam ? 2 : 4);
	const setupError = $derived(setupStartError(tsState));
	const isReadyToGenerate = $derived(!setupError);
	const displayedTournamentName = $derived(
		isAutoSetupName(tsState.tournamentName) || !tsState.tournamentName
			? getSetupTitle(tsState.format)
			: tsState.tournamentName
	);

	let activeStep = $state<1 | 2 | 3>(1);

	$effect(() => {
		if (isLocked) {
			activeStep = 3;
		} else if (activeStep === 3) {
			activeStep = 1;
		}
	});

	function handleConfigChange(key: any, value: any) {
		if (key === 'format') {
			const shouldSyncName = !tsState.tournamentName || isAutoSetupName(tsState.tournamentName);
			tournament.updateField(key, value);
			if (shouldSyncName) {
				tournament.updateField('tournamentName', getSetupTitle(value));
			}
			return;
		}
		tournament.updateField(key, value);
	}

	function getSetupTitle(format: string): string {
		switch (format) {
			case 'mexicano':
				return 'Mexicano Setup';
			case 'team':
				return 'Team Americano Setup';
			case 'teamMexicano':
				return 'Team Mexicano Setup';
			case 'americano':
			default:
				return 'Americano Setup';
		}
	}

	function isAutoSetupName(name: string): boolean {
		return [
			'americano setup',
			'mexicano setup',
			'team americano setup',
			'team mexicano setup',
			'team setup'
		].includes(name.trim().toLowerCase());
	}

	// PlayerList callbacks
	function handleAddPlayer(name: string) {
		tournament.addPlayer({ id: createId(), name, lockedCourt: null });
	}

	// Remove player by relative index
	function handleRemovePlayer(index: number) {
		const player = tsState.players[index];
		if (player) tournament.removePlayer(player.id);
	}

	function handleClearPlayers() {
		tournament.clearPlayers();
	}

	function handleImportPlayers(text: string) {
		const names = text
			.split('\n')
			.map((n) => n.trim())
			.filter(Boolean);
		const existingNames = new Set(tsState.players.map((p) => p.name.toLowerCase()));
		names.forEach((name) => {
			if (!existingNames.has(name.toLowerCase())) {
				tournament.addPlayer({ id: createId(), name, lockedCourt: null });
				existingNames.add(name.toLowerCase());
			}
		});
	}

	function handleReorderPlayers(from: number, to: number) {
		const players = [...tsState.players];
		const [moved] = players.splice(from, 1);
		players.splice(to, 0, moved);
		tournament.updateField('players', players);
	}

	// PreferredPartners callbacks
	function handleAddPair(p1Id: string | number, p2Id: string | number) {
		const pairs = [
			...tsState.preferredPartners,
			{
				id: createId(),
				player1Id: String(p1Id),
				player2Id: String(p2Id)
			}
		];
		tournament.updateField('preferredPartners', pairs);
	}

	function handleRemovePair(pairId: string) {
		const pairs = tsState.preferredPartners.filter((p) => p.id !== pairId);
		tournament.updateField('preferredPartners', pairs);
	}

	async function handleGenerate() {
		await generateSchedule();
	}

	const generatorStructuredData = [
		buildBreadcrumbJsonLd([
			{ name: 'Home', url: 'https://padelcompanion.se/' },
			{ name: 'Tournament Engine', url: 'https://padelcompanion.se/tournament/' },
			{ name: 'Americano & Mexicano Generator', url: 'https://padelcompanion.se/tournament/generator/' }
		]),
		buildModeJsonLd({
			name: 'Padel Americano & Mexicano Tournament Generator',
			description:
				'Create Americano, Team Americano, Mexicano, and Team Mexicano padel tournaments with configurable courts, skill balancing, scoring modes, and live QR scoreboards.',
			url: 'https://padelcompanion.se/tournament/generator/',
			featureList: [
				'Americano full partner rotation and Team Americano round-robin',
				'Mexicano and Team Mexicano dynamic standings-based matchmaking',
				'Optional 1-10 skill level balancing and fixed partner pairs',
				'1 to 16 courts with fair automatic sit-out rotation',
				'Total Points, Race To, and Timed scoring with live QR sharing'
			]
		})
	];

	let setupReady = $state(false);
	onMount(() => {
		const saved = localStorage.getItem('tournament-state');
		let activeFormat: any = 'americano';
		if (saved) {
			try {
				const parsed = JSON.parse(saved);
				if (['americano', 'mexicano', 'team', 'teamMexicano'].includes(parsed.format)) {
					activeFormat = parsed.format;
				}
			} catch {
				activeFormat = 'americano';
			}
		}
		tournament.initForFormat(activeFormat);
		const requested = page.url.searchParams.get('format');
		const requestedCourts = Number(page.url.searchParams.get('courts'));
		const requestedBooking = Number(page.url.searchParams.get('booking'));
		const requestedScoring = page.url.searchParams.get('scoring');
		const requestedBalance = page.url.searchParams.get('balance');
		const requestedRepeats = page.url.searchParams.get('repeats');
		const requestedPairing = page.url.searchParams.get('pairing');
		const requestedStrict = page.url.searchParams.get('strict');
		const hasLandingParams =
			requested !== null ||
			page.url.searchParams.has('courts') ||
			page.url.searchParams.has('booking') ||
			page.url.searchParams.has('players') ||
			requestedScoring !== null ||
			requestedBalance !== null ||
			requestedRepeats !== null ||
			requestedPairing !== null ||
			requestedStrict !== null;

		if (
			requested === 'americano' ||
			requested === 'mexicano' ||
			requested === 'team' ||
			requested === 'teamMexicano'
		) {
			if (!tournament.state.isLocked) handleConfigChange('format', requested);
		}
		if (!tournament.state.isLocked) {
			if (
				Number.isSafeInteger(requestedCourts) &&
				requestedCourts >= 1 &&
				requestedCourts <= 16
			) {
				handleConfigChange('courts', requestedCourts);
			}
			if (
				Number.isSafeInteger(requestedBooking) &&
				requestedBooking >= 30 &&
				requestedBooking <= 360
			) {
				handleConfigChange('bookingMinutes', requestedBooking);
			}
			if (
				requestedScoring === 'total' ||
				requestedScoring === 'race' ||
				requestedScoring === 'time'
			) {
				const presets: Record<'total' | 'race' | 'time', number> = {
					total: 24,
					race: 14,
					time: 11
				};
				handleConfigChange('scoringMode', requestedScoring);
				handleConfigChange('pointsPerMatch', presets[requestedScoring]);
			}
			if (
				tournament.state.format === 'americano' &&
				(requestedBalance === '1' || requestedBalance === '0')
			) {
				handleConfigChange('balanceByLevel', requestedBalance === '1');
			}
			if (tournament.state.format === 'mexicano' || tournament.state.format === 'teamMexicano') {
				const parsedRepeats = Number(requestedRepeats);
				if (
					requestedRepeats !== null &&
					Number.isSafeInteger(parsedRepeats) &&
					[0, 1, 2, 3, 99].includes(parsedRepeats)
				) {
					handleConfigChange('maxRepeats', parsedRepeats);
				}
				if (
					requestedPairing === 'optimal' ||
					requestedPairing === 'oneTwo' ||
					requestedPairing === 'oneThree' ||
					requestedPairing === 'oneFour'
				) {
					handleConfigChange('pairingStrategy', requestedPairing);
				}
				if (
					tournament.state.pairingStrategy !== 'optimal' &&
					(requestedStrict === '1' || requestedStrict === '0')
				) {
					handleConfigChange('strictStrategy', requestedStrict === '1');
				}
			}
		}
		if (hasLandingParams) {
			const url = new URL(page.url);
			url.searchParams.delete('format');
			url.searchParams.delete('courts');
			url.searchParams.delete('booking');
			url.searchParams.delete('players');
			url.searchParams.delete('scoring');
			url.searchParams.delete('balance');
			url.searchParams.delete('repeats');
			url.searchParams.delete('pairing');
			url.searchParams.delete('strict');
			window.history.replaceState(window.history.state, '', url);
		}
		if (!tournament.state.tournamentName || isAutoSetupName(tournament.state.tournamentName)) {
			tournament.updateField('tournamentName', getSetupTitle(tournament.state.format));
		}
		setupReady = true;
		window.scrollTo({ top: 0, behavior: 'instant' });
	});
</script>

<svelte:head>
	<title>Americano &amp; Mexicano Padel Generator | Padel Companion</title>
	<meta
		name="description"
		content="Free Americano, Team Americano, Mexicano, and Team Mexicano padel tournament generator. Configure courts, skill balancing, scoring, and share live QR standings."
	/>
	<link rel="canonical" href="https://padelcompanion.se/tournament/generator/" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Padel Companion" />
	<meta property="og:locale" content="en_US" />
	<meta property="og:url" content="https://padelcompanion.se/tournament/generator/" />
	<meta property="og:title" content="Americano &amp; Mexicano Padel Generator | Padel Companion" />
	<meta
		property="og:description"
		content="Generate Americano, Team Americano, Mexicano, and Team Mexicano padel schedules with live scoring, fair court rotation, and QR sharing."
	/>
	<meta property="og:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta property="og:image:alt" content="Padel Companion app icon" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Americano &amp; Mexicano Padel Generator | Padel Companion" />
	<meta
		name="twitter:description"
		content="Generate Americano, Team Americano, Mexicano, and Team Mexicano padel schedules in your browser with live QR standings."
	/>
	<meta name="twitter:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta name="twitter:image:alt" content="Padel Companion app icon" />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html '<script type="application/ld+json">' + serializeJsonLd(generatorStructuredData) + '<' + '/script>'}
</svelte:head>

<div class="relative min-h-[70dvh] bg-background pb-12 font-sans text-foreground">
	<TournamentNav />

	<div class="page-shell page-content relative z-10">
		{#if isLocked}
			<div transition:fade={{ duration: 180 }}>
				<TournamentActiveView />
			</div>
		{:else}
			<div transition:fade={{ duration: 220 }} class="mx-auto max-w-4xl">
				<header
					class="mb-8 grid gap-6 border-b border-border pb-7 lg:grid-cols-[1fr_auto] lg:items-end"
				>
					<div>
						<h1 class="section-heading">{displayedTournamentName}</h1>
						{#if tsState.tournamentNotes}
							<p class="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
								{tsState.tournamentNotes}
							</p>
						{:else}
							<p class="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
								Set the format, add the {isTeam ? 'teams' : 'players'}, then start the first round
								on court.
							</p>
						{/if}
					</div>
					<div class="grid grid-cols-3 overflow-hidden rounded-xl border border-border bg-muted/40">
						<div class="border-r border-border p-3 sm:min-w-24">
							<span class="data-label block text-muted-foreground"
								>{isTeam ? 'Teams' : 'Players'}</span
							>
							{#key playerCount}
								<strong class="data-value setup-count-pop mt-1 block text-xl">{playerCount}</strong>
							{/key}
						</div>
						<div class="border-r border-border p-3 sm:min-w-24">
							<span class="data-label block text-muted-foreground">Courts</span>
							{#key tsState.courts}
								<strong class="data-value setup-count-pop mt-1 block text-xl"
									>{tsState.courts}</strong
								>
							{/key}
						</div>
						<div
							class="p-3 transition-colors duration-200 sm:min-w-24 {isReadyToGenerate
								? 'bg-mint/70'
								: ''}"
						>
							<span class="data-label block text-muted-foreground">Status</span>
							<strong
								class="data-value mt-1 inline-flex items-center gap-1.5 text-sm {isReadyToGenerate
									? 'text-success'
									: 'text-warning-ink'}"
							>
								{#if isReadyToGenerate}
									<span class="setup-ready-dot" aria-hidden="true"></span>
								{/if}
								{isReadyToGenerate
									? 'Ready'
									: playerCount < minPlayers
										? isTeam
											? 'Add teams'
											: 'Add players'
										: 'Check setup'}
							</strong>
						</div>
					</div>
				</header>

				<div inert={!setupReady} aria-busy={!setupReady}>
					<GlassCard
						variant="premium"
						padding="none"
						class="relative w-full overflow-hidden border-border "
					>
						<div class="grid grid-cols-3 border-b border-border p-2" aria-label="Setup steps">
							<button
								type="button"
								onclick={() => (activeStep = 1)}
								aria-pressed={activeStep === 1}
								class="min-h-12 px-2 text-sm font-semibold {activeStep === 1
									? 'bg-lavender text-foreground'
									: 'text-muted-foreground hover:bg-muted'}">1. Settings</button
							>
							<button
								type="button"
								onclick={() => (activeStep = 2)}
								aria-pressed={activeStep === 2}
								class="min-h-12 px-2 text-sm font-semibold {activeStep === 2
									? 'bg-lavender text-foreground'
									: 'text-muted-foreground hover:bg-muted'}"
								>2. {isTeam ? 'Teams' : 'Players'}</button
							>
							<span
								class="flex min-h-12 items-center justify-center px-2 text-sm text-muted-foreground"
								>3. Schedule</span
							>
						</div>

						<div class="flex min-h-[24rem] flex-col justify-between gap-8 p-5 sm:p-8">
							{#if activeStep === 1}
								<div in:fade={{ duration: 160 }} class="space-y-6">
									<div class="flex flex-col gap-2">
										<label
											for="t-name"
											class="text-xs font-semibold tracking-normal text-muted-foreground"
										>
											Tournament Name
										</label>
										<input
											type="text"
											id="t-name"
											enterkeyhint="done"
											value={isAutoSetupName(tsState.tournamentName)
												? ''
												: tsState.tournamentName || ''}
											oninput={(e) =>
												tournament.updateField(
													'tournamentName',
													(e.currentTarget as HTMLInputElement).value
												)}
											class="control-field min-h-12 w-full border border-border bg-background px-4 py-3 text-base text-foreground transition-colors placeholder:text-muted-foreground focus:border-accent focus:outline-none"
											placeholder={getSetupTitle(tsState.format)}
										/>
									</div>

									<TournamentConfig
										config={{
											format: tsState.format as any,
											courts: tsState.courts,
											balanceByLevel: tsState.balanceByLevel,
											scoringMode: tsState.scoringMode,
											pointsPerMatch: tsState.pointsPerMatch,
											maxRepeats: tsState.maxRepeats,
											pairingStrategy: tsState.pairingStrategy,
											courtFormat: tsState.courtFormat,
											customCourtNames: tsState.customCourtNames,
											strictStrategy: tsState.strictStrategy ?? false
										}}
										{playerCount}
										onChange={handleConfigChange}
									/>
								</div>
							{:else if activeStep === 2}
								<div in:fade={{ duration: 160 }} class="space-y-6">
									{#snippet levelControl(player: Player)}
										<select
											aria-label={`Skill level for ${player.name}`}
											value={americanoLevel(player)}
											onchange={(event) => {
												const skill = Number(event.currentTarget.value);
												tournament.updateField(
													'players',
													tsState.players.map((p) => (p.id === player.id ? { ...p, skill } : p))
												);
											}}
											class="min-h-11 rounded border border-border bg-card px-1 text-sm text-foreground"
										>
											{#each Array.from({ length: 10 }, (_, i) => i + 1) as level}
												<option value={level}>{level}</option>
											{/each}
										</select>
									{/snippet}
									{#if tsState.format === 'americano' && tsState.balanceByLevel}
										<p class="text-sm text-muted-foreground">
											Set each player’s skill level from 1 (beginner) to 10 (pro). Unrated players
											use {DEFAULT_AMERICANO_LEVEL}. Levels stay on this device when you share a
											live link.
										</p>
									{/if}
									<PlayerList
										renderActions={tsState.format === 'americano' && tsState.balanceByLevel
											? levelControl
											: undefined}
										items={tsState.players}
										onAdd={handleAddPlayer}
										onRemove={handleRemovePlayer}
										onClear={handleClearPlayers}
										onImport={handleImportPlayers}
										onReorder={handleReorderPlayers}
										title={isTeam ? 'Teams' : 'Players'}
										singularTitle={isTeam ? 'Team' : 'Player'}
									/>

									{#if tsState.format === 'mexicano'}
										<div class="border-t border-border pt-6">
											<div class="mb-2 flex items-center gap-1">
												<span class="text-xs font-semibold tracking-normal text-muted-foreground"
													>Preferred Partners</span
												>
												<HelpButton
													compact
													title={HELP_FIXED_PAIRS.title}
													content={HELP_FIXED_PAIRS.content}
												/>
											</div>
											<PreferredPartners
												pairs={tsState.preferredPartners}
												players={tsState.players}
												onAddPair={handleAddPair}
												onRemovePair={handleRemovePair}
											/>
										</div>
									{/if}
								</div>
							{/if}

							<div class="mt-4 border-t border-border pt-5">
								<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
									<span class="data-label text-muted-foreground">Your schedule</span>
									{#if isReadyToGenerate}<span class="data-label text-success">Lineup complete</span
										>{/if}
								</div>
								{#if playerCount >= minPlayers && Number.isSafeInteger(tsState.courts) && tsState.courts > 0}<BookingPreview
										{setupError}
									/>{:else}<p role="status" class="mb-3 text-sm font-semibold text-warning-ink">
										{setupError}
									</p>{/if}
								<Button
									variant={isReadyToGenerate ? 'shiny' : 'secondary'}
									size="lg"
									onclick={handleGenerate}
									disabled={!isReadyToGenerate || $startingTournament}
									aria-busy={$startingTournament}
									fullWidth
									class="justify-between px-5"
								>
									{$startingTournament ? 'Starting tournament…' : 'Generate Match Schedule'}
									<span aria-hidden="true"><Icons name="arrow-right" size={16} /></span>
								</Button>
							</div>
						</div>
					</GlassCard>
				</div>

				<div class="w-full pt-12">
					<HistorySection />
				</div>
			</div>
		{/if}
	</div>
</div>

<style>
	.setup-ready-dot {
		width: 0.45rem;
		height: 0.45rem;
		border-radius: 50%;
		background: currentColor;
		flex-shrink: 0;
	}
	@media (prefers-reduced-motion: no-preference) {
		.setup-count-pop {
			animation: setup-snap 220ms cubic-bezier(0.16, 1, 0.3, 1);
		}
	}
	@keyframes setup-snap {
		0% {
			transform: scale(0.88);
		}
		60% {
			transform: scale(1.08);
		}
		100% {
			transform: scale(1);
		}
	}
</style>
