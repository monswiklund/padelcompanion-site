<script lang="ts">
	import TournamentNav from '$lib/components/tournament/TournamentNav.svelte';
	import TournamentIdentity from '$lib/components/tournament/TournamentIdentity.svelte';
	import HistorySection from '$lib/components/tournament/HistorySection.svelte';
	import PlayerList from '$lib/components/tournament/PlayerList.svelte';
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

	let setupReady = $state(false);
	let activeStep = $state<1 | 2 | 3>(1);
	let showAdvanced = $state(false);

	$effect(() => {
		if (isLocked) {
			activeStep = 3;
		} else if (activeStep === 3) {
			activeStep = 1;
		}
	});

	function handleAddDivision() {
		const newDivs = [...divisions];
		const letter = String.fromCharCode(65 + newDivs.length);
		newDivs.push({
			id: createId(),
			name: letter,
			courts: 1,
			order: newDivs.length
		});
		tournament.updateField('divisions', newDivs);
	}

	function handleRemoveDivision(id: string) {
		tournament.updateField(
			'divisions',
			divisions.filter((d) => d.id !== id)
		);
	}

	function updateDivision(id: string, key: string, value: any) {
		const newDivs = divisions.map((d) => (d.id === id ? { ...d, [key]: value } : d));
		tournament.updateField('divisions', newDivs);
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

	function getDivisionTextColorClass(name: string) {
		const norm = (name || '').trim().toUpperCase();
		if (norm.startsWith('A')) return 'text-destructive';
		if (norm.startsWith('B')) return 'text-foreground';
		if (norm.startsWith('C')) return 'text-success';
		if (norm.startsWith('D')) return 'text-warning-ink';
		if (norm.startsWith('E')) return 'text-foreground';
		return 'text-accent-ink';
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
		names.forEach((name) => {
			const defaultDivision = getDefaultDivision();
			tournament.addPlayer({
				id: createId(),
				name,
				lockedCourt: null,
				divisionId: defaultDivision.id,
				division: defaultDivision.name
			});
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
					name: `Player ${nextNum}`,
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

	async function handleGenerate() {
		await generateSchedule();
	}

	onMount(() => {
		tournament.initForFormat('division');
		// Safeguard to ensure at least one division exists
		if (divisions.length === 0) {
			handleAddDivision();
		}
		setupReady = true;
		window.scrollTo({ top: 0, behavior: 'instant' });
	});
</script>

<svelte:head>
	<title>Division Tournament | Padel Companion</title>
	<meta
		name="description"
		content="Create division-based padel tournaments with court groups, schedules, and live standings."
	/>
	<link rel="canonical" href="https://padelcompanion.se/tournament/division/" />
	<meta property="og:type" content="website" />
	<meta property="og:url" content="https://padelcompanion.se/tournament/division/" />
	<meta property="og:title" content="Division Tournament | Padel Companion" />
	<meta property="og:description" content="Create division-based padel tournaments." />
	<meta property="og:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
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
						<p class="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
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
							Players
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
															class="mb-1 text-[7px] font-semibold tracking-normal text-muted-foreground"
															>COURTS</span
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
														class="control-button control-secondary control-icon flex h-[44px] w-[44px] cursor-pointer items-center justify-center border border-border bg-muted/30 text-muted-foreground transition-all hover:border-border hover:bg-peach hover:text-destructive"
														aria-label={`Remove division ${div.name}`}
														onclick={() => handleRemoveDivision(div.id)}
													>
														<Icons name="trash" class="h-3.5 w-3.5" />
													</button>
												</div>
											</div>
										{/each}
									</div>
								</div>

								<!-- Number of Players Slider -->
								<div class="flex flex-col gap-2 pt-2">
									<div
										class="flex items-center justify-between text-xs font-semibold tracking-normal text-muted-foreground"
									>
										<span>Number of Players</span>
										<div class="flex items-center gap-1.5">
											<input
												type="number"
												min="4"
												max="128"
												value={playerCount}
												oninput={(e) => {
													const val = parseInt((e.target as HTMLInputElement).value) || 4;
													const clamped = Math.min(128, Math.max(4, val));
													handleSliderChange(clamped);
												}}
												class="control-field h-[48px] w-14 [appearance:textfield] border border-border bg-background py-0.5 text-center text-base font-semibold text-accent-ink focus:border-accent focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
											/>
											<span class="text-xs font-semibold text-accent-ink">Players</span>
										</div>
									</div>
									<input
										type="range"
										min="4"
										max="64"
										step="1"
										value={playerCount}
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
										<h4
											class="mb-4 text-left text-xs font-semibold tracking-normal text-muted-foreground"
										>
											Advanced Settings
										</h4>

										<div class="grid grid-cols-1 gap-4 text-left sm:grid-cols-2">
											<!-- Scoring Mode -->
											<div class="flex flex-col gap-2">
												<span class="text-xs font-semibold tracking-normal text-muted-foreground"
													>Scoring Mode</span
												>
												<div class="relative">
													<select
														value={tsState.scoringMode || 'total'}
														onchange={(e) =>
															tournament.updateField(
																'scoringMode',
																(e.target as HTMLSelectElement).value
															)}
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
														class="control-button control-secondary control-icon flex h-[44px] w-[44px] cursor-pointer items-center justify-center border border-border bg-muted text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50"
														disabled={(tsState.pointsPerMatch ?? 24) <= 4}
														onclick={() =>
															tournament.updateField(
																'pointsPerMatch',
																(tsState.pointsPerMatch ?? 24) -
																	(tsState.scoringMode === 'time' ? 1 : 2)
															)}
													>
														−
													</button>
													<span class="text-xs font-semibold text-foreground"
														>{tsState.pointsPerMatch ?? 24}</span
													>
													<button
														type="button"
														class="control-button control-secondary control-icon flex h-[44px] w-[44px] cursor-pointer items-center justify-center border border-border bg-muted text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50"
														disabled={(tsState.pointsPerMatch ?? 24) >= 50}
														onclick={() =>
															tournament.updateField(
																'pointsPerMatch',
																(tsState.pointsPerMatch ?? 24) +
																	(tsState.scoringMode === 'time' ? 1 : 2)
															)}
													>
														+
													</button>
												</div>
											</div>

											<!-- Tiebreaker -->
											<div class="flex flex-col gap-2 sm:col-span-2">
												<span class="text-xs font-semibold tracking-normal text-muted-foreground"
													>Tiebreaker</span
												>
												<div class="relative">
													<select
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
									title="Players"
									singularTitle="Player"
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
										{#each divisions as d}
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
														{divPlayers.length === 1 ? 'Player' : 'Players'}
													</span>
												</div>

												<!-- Player Names -->
												<ul
													class="custom-scrollbar max-h-[160px] flex-1 space-y-1.5 overflow-y-auto pr-1"
												>
													{#each divPlayers as p, pIdx}
														<li
															class="flex items-center gap-2 truncate text-xs font-bold text-foreground"
														>
															<span class="text-xs font-semibold text-muted-foreground"
																>{(pIdx + 1).toString().padStart(2, '0')}</span
															>
															<span class="truncate">{p.name}</span>
														</li>
													{:else}
														<li class="text-xs font-bold text-muted-foreground italic">
															No players assigned
														</li>
													{/each}
												</ul>
											</div>
										{/each}
									</div>
								</div>
							</div>
						{/if}

						<!-- Large Action button at the bottom of the card content -->
						<div class="mt-4 w-full space-y-3">
							{#if isReadyToGenerate}<BookingPreview />{:else}<p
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
