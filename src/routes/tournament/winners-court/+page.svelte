<script lang="ts">
	import TournamentNav from '$lib/components/tournament/TournamentNav.svelte';
	import TournamentIdentity from '$lib/components/tournament/TournamentIdentity.svelte';
	import PlayerList from '$lib/components/tournament/PlayerList.svelte';
	import { setupStartError } from '$lib/tournament/booking';
	import BookingPreview from '$lib/components/tournament/BookingPreview.svelte';
	import TournamentActiveView from '$lib/components/tournament/TournamentActiveView.svelte';
	import HistorySection from '$lib/components/tournament/HistorySection.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Icons from '$lib/components/Icons.svelte';
	import { Switch } from 'bits-ui';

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

	let setupReady = $state(false);
	let activeStep = $state<1 | 2 | 3>(1);
	const twist = $derived(tsState.winnersCourt?.twist ?? true);

	$effect(() => {
		if (isLocked) {
			activeStep = 3;
		} else if (activeStep === 3) {
			activeStep = 1;
		}
	});

	function handleAddPlayer(name: string) {
		tournament.addPlayer({ id: createId(), name, lockedCourt: null });
	}

	function handleRemovePlayer(index: number) {
		const player = tsState.players[index];
		if (player) tournament.removePlayer(player.id);
	}

	// Dynamic list adjustment logic
	function handleSliderChange(val: number) {
		const currentCount = tsState.players.length;
		if (val > currentCount) {
			const diff = val - currentCount;
			for (let i = 0; i < diff; i++) {
				const nextNum = currentCount + i + 1;
				tournament.addPlayer({
					id: createId(),
					name: `Player ${nextNum}`,
					lockedCourt: null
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

	function handleClearPlayers() {
		tournament.clearPlayers();
	}

	function handleImportPlayers(text: string) {
		const names = text
			.split('\n')
			.map((n) => n.trim())
			.filter(Boolean);
		names.forEach((name) => {
			tournament.addPlayer({ id: createId(), name, lockedCourt: null });
		});
	}

	async function handleGenerate() {
		tournament.updateField('winnersCourt', { sides: {}, twist });
		await generateSchedule();
	}

	onMount(() => {
		tournament.initForFormat('winners-court');
		setupReady = true;
		window.scrollTo({ top: 0, behavior: 'instant' });
	});
</script>

<svelte:head>
	<title>Winners Court Tournament | Padel Companion</title>
	<meta
		name="description"
		content="Create Winners Court padel tournaments with court movement, live scoring, and standings."
	/>
	<link rel="canonical" href="https://padelcompanion.se/tournament/winners-court/" />
	<meta property="og:type" content="website" />
	<meta property="og:url" content="https://padelcompanion.se/tournament/winners-court/" />
	<meta property="og:title" content="Winners Court Tournament | Padel Companion" />
	<meta property="og:description" content="Create Winners Court padel tournaments." />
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
						{tsState.tournamentName || 'WINNERS COURT'}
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

								<!-- Options Grid -->
								<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
									<!-- Twist Mode toggle -->
									<div class="flex flex-col gap-2">
										<span class="text-xs font-semibold tracking-normal text-muted-foreground"
											>Twist Mode</span
										>
										<div
											class="flex items-center justify-between rounded-card border border-border bg-muted/40 px-4 py-2.5"
										>
											<span class="text-xs font-bold text-foreground">Split Partners</span>
											<Switch.Root
												aria-label="Split partners after each round"
												checked={twist}
												onCheckedChange={(v) =>
													tournament.updateField('winnersCourt', { sides: {}, twist: v })}
												class="relative h-[44px] w-[44px] cursor-pointer rounded-full border border-white/15 transition-all data-[state=checked]:bg-accent data-[state=unchecked]:bg-muted"
											>
												<Switch.Thumb
													class="absolute top-1/2 left-1 h-5 w-5 -translate-y-1/2 rounded-full bg-white transition-transform duration-200 data-[state=checked]:translate-x-[14px] data-[state=checked]:bg-black"
												/>
											</Switch.Root>
										</div>
										<p class="text-xs text-muted-foreground">
											{twist
												? 'Players change partners each round.'
												: 'Partners stay together whenever both are playing.'} When courts are full, players
											with fewer matches play first.
										</p>
									</div>

									<!-- Active Courts (Calculated display) -->
									<div class="flex flex-col gap-2">
										<span class="text-xs font-semibold tracking-normal text-muted-foreground"
											>Active Courts</span
										>
										<div
											class="flex min-h-[48px] items-center justify-between rounded-card border border-border bg-muted/40 px-2 py-2.5"
										>
											<span class="text-xs font-bold text-foreground">Courts Needed</span>
											<span class="text-xs font-semibold text-accent-ink"
												>{Math.floor(playerCount / 4)} Courts</span
											>
										</div>
									</div>
								</div>

								<!-- Number of Players Slider (multiple of 4 for Winners Court) -->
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
													const rounded = Math.min(128, Math.max(4, Math.round(val / 4) * 4));
													handleSliderChange(rounded);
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
										step="4"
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
								</div>

								<!-- Advanced Settings -->
								<div class="mt-6 border-t border-border pt-6">
									<h4
										class="mb-4 text-left text-xs font-semibold tracking-normal text-muted-foreground"
									>
										Advanced Settings
									</h4>

									<div class="grid grid-cols-1 gap-4 text-left sm:grid-cols-2">
										<!-- Court Labels -->
										<div class="flex flex-col gap-2 sm:col-span-2">
											<span class="text-xs font-semibold tracking-normal text-muted-foreground"
												>Court Labels</span
											>
											<div class="relative">
												<select
													value={tsState.courtFormat || 'court'}
													onchange={(e) =>
														tournament.updateField(
															'courtFormat',
															(e.target as HTMLSelectElement).value
														)}
													class="control-field min-h-[48px] w-full cursor-pointer appearance-none border border-border bg-background px-4 py-2.5 text-base text-foreground focus:border-accent focus:outline-none"
												>
													<option value="number">Numbered (1)</option>
													<option value="court">Court Label (Court 1)</option>
													<option value="custom">Custom Names</option>
												</select>
												<div
													class="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xs text-muted-foreground"
												>
													<Icons name="chevron-down" size={16} />
												</div>
											</div>
										</div>
									</div>

									<!-- Custom Court Names (Conditional) -->
									{#if tsState.courtFormat === 'custom'}
										<div
											class="mt-4 space-y-3 rounded-card border border-border bg-muted/30 p-4 text-left"
										>
											<span class="text-xs font-semibold tracking-normal text-muted-foreground"
												>Custom Court Names</span
											>
											<div class="grid grid-cols-2 gap-2">
												{#each Array.from({ length: Math.max(1, Math.floor(playerCount / 4)) }, (_, i) => i) as i}
													<input
														type="text"
														enterkeyhint="done"
														class="control-field border border-border bg-background px-3 py-2 text-base text-foreground transition-colors focus:border-accent focus:outline-none"
														placeholder={`Court ${i + 1}`}
														value={tsState.customCourtNames?.[i] || ''}
														oninput={(e) => {
															const newNames = [...(tsState.customCourtNames || [])];
															newNames[i] = (e.target as HTMLInputElement).value;
															tournament.updateField('customCourtNames', newNames);
														}}
													/>
												{/each}
											</div>
										</div>
									{/if}
								</div>

								<!-- Info Card banner -->
								<div
									class="flex gap-3 rounded-card border border-accent/20 bg-accent/5 p-4 text-accent-ink"
								>
									<Icons name="info" class="mt-0.5 h-4 w-4 shrink-0" />
									<p class="text-xs leading-relaxed font-bold tracking-normal">
										Winners Court is a dynamic format where the winners of each match move to a
										"higher" court, and losers move to a "lower" court.
									</p>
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
								/>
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
								{$startingTournament ? 'Starting tournament…' : 'Start Winners Court'}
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
