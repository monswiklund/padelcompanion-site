<script lang="ts">
	import { page } from '$app/state';
	import TournamentNav from '$lib/components/tournament/TournamentNav.svelte';
	import HistorySection from '$lib/components/tournament/HistorySection.svelte';
	import PlayerList from '$lib/components/tournament/PlayerList.svelte';
	import HelpButton from '$lib/components/tournament/HelpButton.svelte';
	import {
		HELP_SCORING,
		HELP_TIEBREAKER,
		MODE_EXPLAINERS
	} from '$lib/tournament/content/help';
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

	import { tournament } from '$lib/stores/tournament.svelte';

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
	const setupError = $derived(setupStartError(tsState));
	const isReadyToGenerate = $derived(!setupError);

	// Division specific logic
	const divisions = $derived(tsState.divisions || []);
	const divisionSummaries = $derived(
		divisions.map((d) => {
			const count = tsState.players.filter(
				(p) => p.divisionId === d.id || (!p.divisionId && (p.division || 'A') === d.name)
			).length;
			return { id: d.id, name: d.name, count, courts: d.courts };
		})
	);
	const oddDivisions = $derived(divisionSummaries.filter((d) => d.count > 2 && d.count % 2 !== 0));
	const noPlayoffDivisions = $derived(
		divisionSummaries.filter((d) => d.count >= 2 && d.count < 4)
	);
	const divisionExplainer = MODE_EXPLAINERS.division;
	const divisionStructuredData = [
		buildBreadcrumbJsonLd([
			{ name: 'Home', url: 'https://padelcompanion.se/' },
			{ name: 'Tournament Engine', url: 'https://padelcompanion.se/tournament/' },
			{ name: 'Division & Playoffs', url: 'https://padelcompanion.se/tournament/division/' }
		]),
		buildModeJsonLd({
			name: 'Padel Division & Playoffs Tournament Generator',
			description:
				'Organize division-based padel leagues with independent courts, round-robin schedules, tiebreakers, and Top 4 playoff brackets.',
			url: 'https://padelcompanion.se/tournament/division/',
			featureList: [
				'Multi-division skill groups with independent court assignments',
				'Complete round-robin league fixtures (3 pts win, 1 pt draw)',
				'Automatic Top 4 semifinals and finals per division',
				'Configurable tiebreakers and live QR league standings'
			]
		})
	];
	const pointStep = $derived(tsState.scoringMode === 'total' ? 2 : 1);
	const currentPoints = $derived(tsState.pointsPerMatch ?? 24);

	let setupReady = $state(false);
	let activeStep = $state<1 | 2 | 3>(1);

	$effect(() => {
		if (isLocked) {
			activeStep = 3;
		} else if (activeStep === 3) {
			activeStep = 1;
		}
	});

	function handleAddDivision() {
		tournament.addDivision();
	}

	function handleRemoveDivision(id: string) {
		if (divisions.length <= 1) return;
		tournament.removeDivision(id);
	}

	function updateDivision(id: string, key: 'name' | 'courts', value: string | number) {
		tournament.updateDivision(id, key, value);
	}

	function getDivisionColorClass(name: string) {
		const norm = (name || '').trim().toUpperCase();
		if (norm.startsWith('A')) return 'bg-peach border-border text-destructive';
		if (norm.startsWith('B')) return 'bg-lavender border-border text-foreground';
		if (norm.startsWith('C')) return 'bg-mint/10 border-success/30 text-success';
		if (norm.startsWith('D')) return 'bg-warning border-border text-warning-ink';
		if (norm.startsWith('E')) return 'bg-lavender border-border text-foreground';

		const colors = [
			'bg-peach border-border text-destructive',
			'bg-lavender border-border text-foreground',
			'bg-mint/10 border-success/30 text-success',
			'bg-warning border-border text-warning-ink',
			'bg-lavender border-border text-foreground'
		];
		const code = norm.charCodeAt(0) || 65;
		return colors[code % colors.length];
	}

	function getDefaultDivision() {
		return divisions[0] || { id: 'div-A', name: 'A' };
	}

	function handleCycleDivision(player: any, index: number) {
		if (divisions.length <= 1) return;

		const currentIndex = divisions.findIndex(
			(d) => d.id === player.divisionId || d.name === (player.division || 'A')
		);
		const nextIndex = ((currentIndex >= 0 ? currentIndex : 0) + 1) % divisions.length;
		const nextDivision = divisions[nextIndex];

		const newPlayers = [...tsState.players];
		newPlayers[index] = {
			...newPlayers[index],
			divisionId: nextDivision.id,
			division: nextDivision.name
		};
		tournament.updateField('players', newPlayers);
	}

	// PlayerList callbacks
	function handleAddPlayer(name: string) {
		const defaultDivision = getDefaultDivision();
		tournament.addPlayer({
			id: createId(),
			name,
			lockedCourt: null,
			divisionId: defaultDivision.id,
			division: defaultDivision.name
		});
	}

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
		const existingNames = new Set(tsState.players.map((p) => p.name.trim().toLowerCase()));
		const defaultDivision = getDefaultDivision();
		names.forEach((name) => {
			if (!existingNames.has(name.toLowerCase())) {
				tournament.addPlayer({
					id: createId(),
					name,
					lockedCourt: null,
					divisionId: defaultDivision.id,
					division: defaultDivision.name
				});
				existingNames.add(name.toLowerCase());
			}
		});
	}

	function handleSliderChange(val: number) {
		const currentCount = tsState.players.length;
		if (val > currentCount) {
			const diff = val - currentCount;
			for (let i = 0; i < diff; i++) {
				const nextNum = currentCount + i + 1;
				const defaultDivision = getDefaultDivision();
				tournament.addPlayer({
					id: createId(),
					name: `Team ${nextNum}`,
					lockedCourt: null,
					divisionId: defaultDivision.id,
					division: defaultDivision.name
				});
			}
		} else if (val < currentCount) {
			const diff = currentCount - val;
			for (let i = 0; i < diff; i++) {
				const lastPlayer = tsState.players[tsState.players.length - 1];
				if (lastPlayer) {
					tournament.removePlayer(lastPlayer.id);
				}
			}
		}
	}

	function commitTeamCount(input: HTMLInputElement) {
		const parsed = Number.parseInt(input.value, 10);
		if (!Number.isFinite(parsed)) {
			input.value = String(playerCount);
			return;
		}
		const clamped = Math.min(128, Math.max(4, parsed));
		input.value = String(clamped);
		handleSliderChange(clamped);
	}

	async function handleGenerate() {
		await generateSchedule();
	}

	onMount(() => {
		tournament.initForFormat('division');
		// Safeguard to ensure at least one division exists
		if ((tournament.state.divisions || []).length === 0) {
			handleAddDivision();
		}
		const requestedScoring = page.url.searchParams.get('scoring');
		const requestedTiebreaker = page.url.searchParams.get('tiebreaker');
		const hasLandingParams = requestedScoring !== null || requestedTiebreaker !== null;

		if (!tournament.state.isLocked) {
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
				tournament.updateField('scoringMode', requestedScoring);
				tournament.updateField('pointsPerMatch', presets[requestedScoring]);
			}
			if (
				requestedTiebreaker === 'difference' ||
				requestedTiebreaker === 'most_won' ||
				requestedTiebreaker === 'shared'
			) {
				tournament.updateField('tiebreaker', requestedTiebreaker);
			}
		}
		if (hasLandingParams) {
			const url = new URL(page.url);
			url.searchParams.delete('scoring');
			url.searchParams.delete('tiebreaker');
			window.history.replaceState(window.history.state, '', url);
		}
		setupReady = true;
		window.scrollTo({ top: 0, behavior: 'instant' });
	});
</script>

<svelte:head>
	<title>Division &amp; Playoffs Padel Tournament | Padel Companion</title>
	<meta
		name="description"
		content="Create division-based padel league tournaments with multiple skill groups, court assignments, tiebreakers, Top 4 playoffs, and live QR standings."
	/>
	<link rel="canonical" href="https://padelcompanion.se/tournament/division/" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Padel Companion" />
	<meta property="og:locale" content="en_US" />
	<meta property="og:url" content="https://padelcompanion.se/tournament/division/" />
	<meta property="og:title" content="Division &amp; Playoffs Padel Tournament | Padel Companion" />
	<meta
		property="og:description"
		content="Run division-based padel leagues with round-robin schedules, tiebreakers, and Top 4 playoffs."
	/>
	<meta property="og:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta property="og:image:alt" content="Padel Companion app icon" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Division &amp; Playoffs Padel Tournament | Padel Companion" />
	<meta
		name="twitter:description"
		content="Create padel division leagues with round-robin groups, tiebreakers, and Top 4 playoffs in your browser."
	/>
	<meta name="twitter:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta name="twitter:image:alt" content="Padel Companion app icon" />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html '<script type="application/ld+json">' + serializeJsonLd(divisionStructuredData) + '<' + '/script>'}
</svelte:head>

<div class="relative min-h-[70dvh] bg-background pb-12 font-sans text-foreground">
	<TournamentNav />

	<div class="page-shell page-content relative z-10">
		{#if isLocked}
			<div transition:fade={{ duration: 180 }}>
				<TournamentActiveView />
			</div>
		{:else}
			<div
				inert={!setupReady}
				aria-busy={!setupReady}
				transition:fade={{ duration: 220 }}
				class="mx-auto max-w-4xl space-y-4"
			>
				<div class="mb-7 border-b border-border pb-6">
					<span class="status-chip mb-4 border-success bg-mint text-success">Tournament setup</span>
					<h1 class="section-heading">
						{tsState.tournamentName || 'Division setup'}
					</h1>
					{#if tsState.tournamentNotes}
						<p class="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
							{tsState.tournamentNotes}
						</p>
					{/if}
				</div>

				<GlassCard variant="premium" padding="none" class="relative w-full overflow-hidden border ">
					<!-- Tabs Header -->
					<div aria-label="Setup steps" class="flex border-b border-border bg-card p-2">
						<button
							type="button"
							aria-pressed={activeStep === 1}
							onclick={() => (activeStep = 1)}
							class="flex-1 cursor-pointer border-b-2 py-4 text-center text-xs font-semibold tracking-normal transition-all select-none
								{activeStep === 1
								? 'border-accent bg-warning/10 text-accent-ink'
								: 'border-transparent text-muted-foreground hover:text-foreground'}"
						>
							<span class="mr-1.5 opacity-50">1.</span>
							Settings
						</button>
						<button
							type="button"
							aria-pressed={activeStep === 2}
							onclick={() => (activeStep = 2)}
							class="flex-1 cursor-pointer border-b-2 py-4 text-center text-xs font-semibold tracking-normal transition-all select-none
								{activeStep === 2
								? 'border-accent bg-warning/10 text-accent-ink'
								: 'border-transparent text-muted-foreground hover:text-foreground'}"
						>
							<span class="mr-1.5 opacity-50">2.</span>
							Teams
						</button>
						<button
							type="button"
							disabled
							class="flex-1 cursor-not-allowed border-b-2 border-transparent py-4 text-center text-xs font-semibold tracking-normal text-muted-foreground transition-all select-none"
						>
							<span class="mr-1.5 opacity-30">3.</span>
							Match Schedule
						</button>
					</div>

					<!-- Tab Content area -->
					<div class="flex min-h-[380px] flex-col justify-between gap-8 p-6 md:p-8">
						{#if activeStep === 1}
							<div in:fade={{ duration: 180 }} class="space-y-6 text-left">
								<!-- Tournament Name Field -->
								<div class="flex flex-col gap-2">
									<label
										for="t-name"
										class="text-xs font-semibold tracking-normal text-muted-foreground"
										>Tournament Name</label
									>
									<input
										type="text"
										id="t-name"
										value={tsState.tournamentName || ''}
										oninput={(e) =>
											tournament.updateField(
												'tournamentName',
												(e.target as HTMLInputElement).value
											)}
										class="control-field min-h-[48px] w-full border border-border bg-background px-4 py-3 text-base text-foreground transition-colors placeholder:text-muted-foreground focus:border-accent focus:outline-none"
										placeholder="Enter tournament name..."
									/>
								</div>

								<!-- Mode Explainer Box -->
								<div class="rounded-xl border border-accent/25 bg-accent/5 p-4 text-left">
									<div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
										<h5 class="font-display text-base font-bold tracking-tight text-foreground">
											{divisionExplainer.title}
										</h5>
										<span class="text-xs font-semibold text-accent-ink">
											Best for: {divisionExplainer.bestFor}
										</span>
									</div>
									<p class="mt-1.5 text-xs leading-relaxed text-muted-foreground">
										{divisionExplainer.summary}
									</p>
									<ul class="mt-2.5 space-y-1 text-xs leading-relaxed text-foreground/90">
										{#each divisionExplainer.highlights as bullet (bullet)}
											<li class="flex items-start gap-2">
												<span
													class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
													aria-hidden="true"
												></span>
												<span>{bullet}</span>
											</li>
										{/each}
									</ul>
								</div>

								<!-- Divisions list -->
								<div class="space-y-3">
									<div class="flex items-center justify-between">
										<span class="text-xs font-semibold tracking-normal text-muted-foreground"
											>Division List</span
										>
										<button
											type="button"
											onclick={handleAddDivision}
											class="control-button control-primary min-h-[44px] cursor-pointer border border-accent/20 bg-accent/5 px-3 text-xs font-semibold text-accent-ink transition-all hover:bg-accent/10"
										>
											<Icons name="plus" size={16} /> Add Division
										</button>
									</div>

									<div class="grid gap-2.5">
										{#each divisions as div (div.id)}
											<div
												class="flex flex-col gap-3 rounded-card border border-border bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between"
											>
												<div class="flex min-w-0 flex-1 items-center gap-3">
													<div
														class="flex h-[44px] w-[44px] shrink-0 items-center justify-center border text-xs font-semibold {getDivisionColorClass(
															div.name
														)}"
													>
														{div.name}
													</div>
													<input
														type="text"
														enterkeyhint="done"
														aria-label={`Division ${div.order + 1} name`}
														class="control-inline min-h-[48px] min-w-0 flex-1 border-none bg-transparent py-1 text-base font-semibold text-foreground focus:ring-0 focus:outline-none"
														value={div.name}
														oninput={(e) =>
															updateDivision(
																div.id,
																'name',
																(e.target as HTMLInputElement).value.toUpperCase()
															)}
													/>
												</div>

												<div class="flex items-center gap-3">
													<div class="flex flex-col items-end">
														<span
															class="mb-1 text-xs font-semibold tracking-normal text-muted-foreground"
															>Courts</span
														>
														<div
															class="flex min-h-[48px] items-center overflow-hidden rounded-card border border-border bg-background"
														>
															<button
																type="button"
																class="flex h-[48px] w-[44px] cursor-pointer items-center justify-center border-r border-border text-xs font-semibold text-muted-foreground transition-all select-none hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
																aria-label={`Decrease courts for division ${div.name}`}
																disabled={div.courts <= 1}
																onclick={() =>
																	updateDivision(div.id, 'courts', Math.max(1, div.courts - 1))}
															>
																−
															</button>
															<span class="w-8 text-center text-xs font-semibold text-foreground"
																>{div.courts}</span
															>
															<button
																type="button"
																class="flex h-[48px] w-[44px] cursor-pointer items-center justify-center border-l border-border text-xs font-semibold text-muted-foreground transition-all select-none hover:bg-muted hover:text-foreground"
																aria-label={`Increase courts for division ${div.name}`}
																onclick={() => updateDivision(div.id, 'courts', div.courts + 1)}
															>
																+
															</button>
														</div>
													</div>
													<button
														type="button"
														disabled={divisions.length <= 1}
														class="control-button control-secondary control-icon flex h-[44px] w-[44px] cursor-pointer items-center justify-center border border-border bg-muted/30 text-muted-foreground transition-all hover:border-border hover:bg-peach hover:text-destructive disabled:cursor-not-allowed disabled:opacity-30"
														aria-label={`Remove division ${div.name}`}
														onclick={() => handleRemoveDivision(div.id)}
													>
														<Icons name="trash" class="h-3.5 w-3.5" />
													</button>
												</div>
											</div>
										{/each}
									</div>

									{#if oddDivisions.length > 0 || noPlayoffDivisions.length > 0}
										<div
											role="status"
											class="mt-3 space-y-1.5 rounded-lg border border-warning-ink/35 bg-warning/50 px-3 py-2.5 text-xs leading-relaxed text-warning-foreground"
										>
											{#if oddDivisions.length > 0}
												<div class="flex items-start gap-2.5">
													<span
														aria-hidden="true"
														class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-warning-ink font-sans text-[11px] font-bold text-background"
														>!</span
													>
													<p>
														{oddDivisions.length === 1 ? 'Division' : 'Divisions'}
														{oddDivisions.map((d) => d.name).join(', ')}
														{oddDivisions.length === 1 ? 'has' : 'have'} an odd team count — 1 team rests
														per round via fair rotation.
													</p>
												</div>
											{/if}
											{#if noPlayoffDivisions.length > 0}
												<div class="flex items-start gap-2.5">
													<span
														aria-hidden="true"
														class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-warning-ink font-sans text-[11px] font-bold text-background"
														>!</span
													>
													<p>
														{noPlayoffDivisions.length === 1 ? 'Division' : 'Divisions'}
														{noPlayoffDivisions.map((d) => d.name).join(', ')}
														{noPlayoffDivisions.length === 1 ? 'has' : 'have'} fewer than 4 teams, so
														4-team playoffs won’t run there.
													</p>
												</div>
											{/if}
										</div>
									{/if}
								</div>

								<!-- Number of Teams Slider -->
								<div class="flex flex-col gap-2 pt-2">
									<div
										class="flex items-center justify-between text-xs font-semibold tracking-normal text-muted-foreground"
									>
										<label for="div-team-count">Number of Teams</label>
										<div class="flex items-center gap-1.5">
											<input
												id="div-team-count"
												type="number"
												min="4"
												max="128"
												inputmode="numeric"
												value={playerCount}
												onchange={(e) => commitTeamCount(e.currentTarget)}
												onblur={(e) => commitTeamCount(e.currentTarget)}
												onkeydown={(e) => {
													if (e.key === 'Enter' && !e.isComposing) {
														commitTeamCount(e.currentTarget);
													}
												}}
												class="control-field h-[48px] w-14 [appearance:textfield] border border-border bg-background py-0.5 text-center text-base font-semibold text-accent-ink focus:border-accent focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
											/>
											<span class="text-xs font-semibold text-accent-ink">Teams</span>
										</div>
									</div>
									<input
										type="range"
										aria-label="Number of Teams slider"
										min="4"
										max="64"
										step="1"
										value={Math.min(64, Math.max(4, playerCount))}
										oninput={(e) => {
											const val = parseInt((e.target as HTMLInputElement).value);
											handleSliderChange(val);
										}}
										class="h-12 w-full cursor-pointer"
									/>
									<div class="flex justify-between text-xs font-bold text-muted-foreground">
										<span>4</span>
										<span>16</span>
										<span>32</span>
										<span>48</span>
										<span>64</span>
									</div>

									<!-- Advanced Settings -->
									<div class="mt-6 border-t border-border pt-6">
										<div class="mb-4 flex items-center gap-2">
											<h4 class="text-left text-xs font-semibold tracking-normal text-muted-foreground">
												Advanced Settings
											</h4>
										</div>

										<div class="grid grid-cols-1 gap-4 text-left sm:grid-cols-2">
											<!-- Scoring Mode -->
											<div class="flex flex-col gap-2">
												<div class="flex items-center gap-1">
													<label
														for="div-scoring-mode"
														class="text-xs font-semibold tracking-normal text-muted-foreground"
														>Scoring Mode</label
													>
													<HelpButton
														compact
														title={HELP_SCORING.title}
														content={HELP_SCORING.content}
													/>
												</div>
												<div class="relative">
													<select
														id="div-scoring-mode"
														value={tsState.scoringMode || 'total'}
														onchange={(e) => {
															const mode = (e.target as HTMLSelectElement).value as
																| 'total'
																| 'race'
																| 'time';
															tournament.updateField('scoringMode', mode);
															const presets: Record<string, number> = {
																total: 24,
																race: 14,
																time: 11
															};
															if (presets[mode]) {
																tournament.updateField('pointsPerMatch', presets[mode]);
															}
														}}
														class="control-field min-h-[48px] w-full cursor-pointer appearance-none border border-border bg-background px-4 py-2.5 text-base text-foreground focus:border-accent focus:outline-none"
													>
														<option value="total">Total Points</option>
														<option value="race">Race to</option>
														<option value="time">Timed</option>
													</select>
													<div
														class="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xs text-muted-foreground"
													>
														<Icons name="chevron-down" size={16} />
													</div>
												</div>
											</div>

											<!-- Points / Minutes -->
											<div class="flex flex-col gap-2">
												<span class="text-xs font-semibold tracking-normal text-muted-foreground">
													{tsState.scoringMode === 'time'
														? 'Minutes'
														: tsState.scoringMode === 'race'
															? 'Race to'
															: 'Total Points'}
												</span>
												<div
													class="flex min-h-[48px] items-center justify-between rounded-card border border-border bg-muted/40 px-2 py-1.5"
												>
													<button
														type="button"
														aria-label="Decrease target points (-)"
														class="control-button control-secondary control-icon flex h-[44px] w-[44px] cursor-pointer items-center justify-center border border-border bg-muted text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50"
														disabled={currentPoints <= 4}
														onclick={() =>
															tournament.updateField(
																'pointsPerMatch',
																Math.max(4, currentPoints - pointStep)
															)}
													>
														−
													</button>
													<span class="text-xs font-semibold text-foreground">{currentPoints}</span>
													<button
														type="button"
														aria-label="Increase target points (+)"
														class="control-button control-secondary control-icon flex h-[44px] w-[44px] cursor-pointer items-center justify-center border border-border bg-muted text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50"
														disabled={currentPoints >= 64}
														onclick={() =>
															tournament.updateField(
																'pointsPerMatch',
																Math.min(64, currentPoints + pointStep)
															)}
													>
														+
													</button>
												</div>
											</div>

											<!-- Tiebreaker -->
											<div class="flex flex-col gap-2 sm:col-span-2">
												<div class="flex items-center gap-1">
													<label
														for="div-tiebreaker"
														class="text-xs font-semibold tracking-normal text-muted-foreground"
														>Tiebreaker</label
													>
													<HelpButton
														compact
														title={HELP_TIEBREAKER.title}
														content={HELP_TIEBREAKER.content}
													/>
												</div>
												<div class="relative">
													<select
														id="div-tiebreaker"
														value={tsState.tiebreaker || 'difference'}
														onchange={(e) =>
															tournament.updateField(
																'tiebreaker',
																(e.target as HTMLSelectElement).value
															)}
														class="control-field min-h-[48px] w-full cursor-pointer appearance-none border border-border bg-background px-4 py-2.5 text-base text-foreground focus:border-accent focus:outline-none"
													>
														<option value="difference">Game Difference</option>
														<option value="most_won">Most Games Won</option>
														<option value="shared">Shared (Equal)</option>
													</select>
													<div
														class="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xs text-muted-foreground"
													>
														<Icons name="chevron-down" size={16} />
													</div>
												</div>
											</div>
										</div>
									</div>
								</div>
							</div>
						{:else if activeStep === 2}
							<div in:fade={{ duration: 180 }} class="space-y-6">
								<PlayerList
									items={tsState.players}
									onAdd={handleAddPlayer}
									onRemove={handleRemovePlayer}
									onClear={handleClearPlayers}
									onImport={handleImportPlayers}
									title="Teams"
									singularTitle="Team"
									showDivisions={true}
									onCycleDivision={handleCycleDivision}
								/>

								<!-- Division Group Summary Grid -->
								<div class="mt-6 border-t border-border pt-6">
									<h4
										class="mb-4 text-left text-xs font-semibold tracking-normal text-muted-foreground"
									>
										Division Group Summary
									</h4>

									<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
										{#each divisions as d (d.id)}
											{@const divPlayers = tsState.players.filter(
												(p) =>
													p.divisionId === d.id || (!p.divisionId && (p.division || 'A') === d.name)
											)}
											<div
												class="flex flex-col space-y-3 rounded-card border border-border bg-muted/30 p-4 text-left"
											>
												<!-- Division Badge Header -->
												<div class="flex items-center justify-between border-b border-border pb-2">
													<span
														class="inline-flex h-6 items-center justify-center border px-2.5 text-xs font-semibold {getDivisionColorClass(
															d.name
														)}"
													>
														Division {d.name}
													</span>
													<span class="text-xs font-semibold text-muted-foreground">
														{divPlayers.length}
														{divPlayers.length === 1 ? 'Team' : 'Teams'}
													</span>
												</div>

												<!-- Team Names -->
												<ul
													class="custom-scrollbar max-h-[160px] flex-1 space-y-1.5 overflow-y-auto pr-1"
												>
													{#each divPlayers as p, pIdx (p.id)}
														<li class="flex items-start gap-2 text-xs font-bold text-foreground">
															<span class="shrink-0 text-xs font-semibold text-muted-foreground"
																>{(pIdx + 1).toString().padStart(2, '0')}</span
															>
															<span class="min-w-0 break-words">{p.name}</span>
														</li>
													{:else}
														<li class="text-xs font-bold text-muted-foreground italic">
															No teams assigned
														</li>
													{/each}
												</ul>
											</div>
										{/each}
									</div>

									{#if oddDivisions.length > 0 || noPlayoffDivisions.length > 0}
										<div
											role="status"
											class="mt-3 space-y-1.5 rounded-lg border border-warning-ink/35 bg-warning/50 px-3 py-2.5 text-xs leading-relaxed text-warning-foreground"
										>
											{#if oddDivisions.length > 0}
												<div class="flex items-start gap-2.5">
													<span
														aria-hidden="true"
														class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-warning-ink font-sans text-[11px] font-bold text-background"
														>!</span
													>
													<p>
														{oddDivisions.length === 1 ? 'Division' : 'Divisions'}
														{oddDivisions.map((d) => d.name).join(', ')}
														{oddDivisions.length === 1 ? 'has' : 'have'} an odd team count — 1 team rests
														per round via fair rotation.
													</p>
												</div>
											{/if}
											{#if noPlayoffDivisions.length > 0}
												<div class="flex items-start gap-2.5">
													<span
														aria-hidden="true"
														class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-warning-ink font-sans text-[11px] font-bold text-background"
														>!</span
													>
													<p>
														{noPlayoffDivisions.length === 1 ? 'Division' : 'Divisions'}
														{noPlayoffDivisions.map((d) => d.name).join(', ')}
														{noPlayoffDivisions.length === 1 ? 'has' : 'have'} fewer than 4 teams, so
														4-team playoffs won’t run there.
													</p>
												</div>
											{/if}
										</div>
									{/if}
								</div>
							</div>
						{/if}

						<!-- Large Action button at the bottom of the card content -->
						<div class="mt-4 w-full space-y-3">
							{#if playerCount >= 2}<BookingPreview {setupError} />{:else}<p
									role="status"
									class="text-sm font-semibold text-warning-ink"
								>
									{setupError}
								</p>{/if}
							<Button
								variant={isReadyToGenerate ? 'shiny' : 'accent'}
								size="lg"
								onclick={handleGenerate}
								disabled={!isReadyToGenerate || $startingTournament}
								aria-busy={$startingTournament}
								fullWidth
								class="justify-between py-3.5 text-xs font-semibold tracking-normal  disabled:cursor-not-allowed disabled:opacity-50"
							>
								{$startingTournament ? 'Starting tournament…' : 'Generate Division Schedule'}
							</Button>
						</div>
					</div>
				</GlassCard>

				<div class="w-full pt-12">
					<HistorySection />
				</div>
			</div>
		{/if}
	</div>
</div>
