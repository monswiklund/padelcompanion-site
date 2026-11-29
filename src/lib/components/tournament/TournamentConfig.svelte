<script lang="ts">
	import Icons from '$lib/components/Icons.svelte';
	import { Select, Switch } from 'bits-ui';
	import { fade } from 'svelte/transition';
	import HelpButton from './HelpButton.svelte';
	import {
		HELP_AMERICANO,
		HELP_COURT_NAMES,
		HELP_COURTS,
		HELP_MEXICANO,
		HELP_PAIRING_STYLE,
		HELP_REPEATS,
		HELP_SCORING,
		HELP_SKILL_BALANCE,
		HELP_STRICT_PATTERN,
		HELP_TEAM,
		HELP_TEAM_MEXICANO,
		HELP_TEAM_MODE,
		MODE_EXPLAINERS
	} from '$lib/tournament/content/help';

	export interface TournamentConfigState {
		format: 'americano' | 'mexicano' | 'team' | 'teamMexicano' | 'division';
		balanceByLevel?: boolean;
		courts: number;
		scoringMode: 'total' | 'race' | 'time';
		pointsPerMatch: number;
		maxRepeats: number;
		pairingStrategy: 'optimal' | 'oneTwo' | 'oneThree' | 'oneFour';
		strictStrategy: boolean;
		courtFormat: 'number' | 'court' | 'custom';
		customCourtNames: string[];
	}

	interface Props {
		config: TournamentConfigState;
		playerCount: number;
		onChange: (key: keyof TournamentConfigState, value: any) => void;
	}

	const { config, playerCount, onChange }: Props = $props();

	const CONFIG_OPTIONS = {
		format: [
			{
				value: 'americano',
				label: 'Americano',
				desc: 'Fixed rounds',
				help: HELP_AMERICANO
			},
			{
				value: 'mexicano',
				label: 'Mexicano',
				desc: 'Dynamic pairs',
				help: HELP_MEXICANO
			},
			{ value: 'team', label: 'Team', desc: 'Fixed teams', help: HELP_TEAM },
			{
				value: 'teamMexicano',
				label: 'Team Mex',
				desc: 'Dynamic teams',
				help: HELP_TEAM_MEXICANO
			}
		],
		scoringMode: [
			{ value: 'total', label: 'Total Points' },
			{ value: 'race', label: 'Race to' },
			{ value: 'time', label: 'Timed' }
		],
		maxRepeats: [
			{ value: 0, label: 'No repeats' },
			{ value: 1, label: 'Max 1x' },
			{ value: 2, label: 'Max 2x' },
			{ value: 3, label: 'Max 3x' },
			{ value: 99, label: 'Unlimited' }
		],
		pairingStrategy: [
			{ value: 'optimal', label: 'Optimal' },
			{ value: 'oneThree', label: '1&3 vs 2&4' },
			{ value: 'oneTwo', label: '1&2 vs 3&4' },
			{ value: 'oneFour', label: '1&4 vs 2&3' }
		],
		courtFormat: [
			{ value: 'number', label: 'Numbered (1)' },
			{ value: 'court', label: 'Court Label (Court 1)' },
			{ value: 'custom', label: 'Custom Names' }
		]
	};

	const isTeamMex = $derived(config.format === 'teamMexicano');
	const matchupPatterns = $derived(
		isTeamMex
			? [
					{ value: 'optimal', label: 'Optimal' },
					{ value: 'oneThree', label: '1 vs 3, 2 vs 4' },
					{ value: 'oneTwo', label: '1 vs 2, 3 vs 4' },
					{ value: 'oneFour', label: '1 vs 4, 2 vs 3' }
				]
			: CONFIG_OPTIONS.pairingStrategy
	);
	const isTeam = $derived(config.format === 'team' || isTeamMex);
	const baseFormat = $derived(
		isTeamMex ? 'mexicano' : config.format === 'team' ? 'americano' : config.format
	);
	const isMexicano = $derived(config.format === 'mexicano' || config.format === 'teamMexicano');
	const perCourt = $derived(isTeam ? 2 : 4);
	const neededForCourts = $derived(config.courts * perCourt);
	const maxPlayableCourts = $derived(Math.floor(playerCount / perCourt));
	const activeCourtsWhenStarting = $derived(
		playerCount >= perCourt ? Math.min(config.courts, maxPlayableCourts) : 0
	);
	const restingPerRound = $derived(
		activeCourtsWhenStarting > 0 ? playerCount - activeCourtsWhenStarting * perCourt : 0
	);
	const unitPlural = $derived(isTeam ? 'teams' : 'players');
	const unitSingular = $derived(isTeam ? 'team' : 'player');
	const activeExplainer = $derived(
		MODE_EXPLAINERS[
			(config.format in MODE_EXPLAINERS ? config.format : 'americano') as keyof typeof MODE_EXPLAINERS
		]
	);
	const pointStep = $derived(config.scoringMode === 'total' ? 2 : 1);

	function handleFormatChange(f: 'americano' | 'mexicano') {
		const nextFormat =
			f === 'mexicano'
				? isTeam
					? 'teamMexicano'
					: 'mexicano'
				: isTeam
					? 'team'
					: 'americano';
		onChange('format', nextFormat);
	}

	function toggleTeamMexicano() {
		onChange(
			'format',
			baseFormat === 'mexicano'
				? isTeam
					? 'mexicano'
					: 'teamMexicano'
				: isTeam
					? 'americano'
					: 'team'
		);
	}

	function handleNumberChange(
		key: keyof TournamentConfigState,
		val: number,
		min: number,
		max: number
	) {
		const clamped = Math.min(max, Math.max(min, val));
		onChange(key, clamped);
	}

	function getPointsLabel() {
		if (config.scoringMode === 'time') return 'Minutes';
		if (config.scoringMode === 'race') return 'Race to';
		return 'Total Points';
	}
</script>

<div class="space-y-6 font-sans select-none">
	<!-- Format Selector -->
	<div>
		<div class="mb-3 flex items-center gap-2">
			<h4 class="text-xs font-semibold tracking-normal text-muted-foreground">Format</h4>
			<HelpButton
				title={CONFIG_OPTIONS.format.find((o) => o.value === config.format)?.help.title || 'Format'}
				content={CONFIG_OPTIONS.format.find((o) => o.value === config.format)?.help.content || ''}
			/>
		</div>

		<div class="grid grid-cols-2 gap-2.5">
			{#each ['americano', 'mexicano'] as const as f (f)}
				{@const opt = CONFIG_OPTIONS.format.find((o) => o.value === f)!}
				{@const isActive = baseFormat === f}
				<button
					type="button"
					class="group relative min-h-16 overflow-hidden rounded-xl border px-4 py-3 text-left transition-colors {isActive
						? 'border-accent bg-accent text-accent-foreground'
						: 'border-border bg-card text-muted-foreground hover:border-foreground hover:text-foreground'}"
					aria-label={opt.label}
					aria-pressed={isActive}
					onclick={() => handleFormatChange(f)}
				>
					<div class="font-display text-sm font-bold tracking-tight">{opt.label}</div>
					<div
						class="mt-0.5 font-sans text-xs opacity-70 transition-opacity group-hover:opacity-100"
					>
						{opt.desc}
					</div>
				</button>
			{/each}
		</div>

		<!-- Mode Explainer Box -->
		{#key config.format}
			<div
				in:fade={{ duration: 150 }}
				class="mt-3 rounded-xl border border-accent/25 bg-accent/5 p-4 text-left"
			>
				<div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
					<h5 class="font-display text-base font-bold tracking-tight text-foreground">
						{activeExplainer.title}
					</h5>
					<span class="text-xs font-semibold text-accent-ink">
						Best for: {activeExplainer.bestFor}
					</span>
				</div>
				<p class="mt-1.5 text-xs leading-relaxed text-muted-foreground">
					{activeExplainer.summary}
				</p>
				<ul class="mt-2.5 space-y-1 text-xs leading-relaxed text-foreground/90">
					{#each activeExplainer.highlights as bullet (bullet)}
						<li class="flex items-start gap-2">
							<span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true"
							></span>
							<span>{bullet}</span>
						</li>
					{/each}
				</ul>
			</div>
		{/key}
	</div>

	<!-- Game Settings -->
	<div>
		<div class="mb-3 flex items-center gap-2">
			<h4 class="text-xs font-semibold tracking-normal text-muted-foreground">Game Settings</h4>
		</div>

		<div class="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6">
			{#if baseFormat === 'mexicano' || baseFormat === 'americano'}
				<div class="flex items-center justify-between border-b border-border py-1 pb-3">
					<div>
						<div class="flex items-center gap-1">
							<span class="text-sm font-bold text-foreground">Team Mode</span>
							<HelpButton compact title={HELP_TEAM_MODE.title} content={HELP_TEAM_MODE.content} />
						</div>
						<div class="text-xs text-muted-foreground">Fixed teams</div>
					</div>
					<Switch.Root
						checked={isTeam}
						onCheckedChange={toggleTeamMexicano}
						aria-label={baseFormat === 'mexicano' ? 'Team Mexicano' : 'Team Americano'}
						class="relative h-[44px] w-16 cursor-pointer rounded-full border transition-colors data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=unchecked]:border-border data-[state=unchecked]:bg-muted"
					>
						<Switch.Thumb
							class="absolute top-1.5 left-1.5 h-8 w-8 rounded-full bg-muted-foreground shadow-sm transition-transform duration-300 data-[state=checked]:translate-x-5 data-[state=checked]:bg-accent-foreground"
						/>
					</Switch.Root>
				</div>
			{/if}

			{#if config.format === 'americano'}
				<div class="flex items-center justify-between gap-3 border-b border-border pb-3">
					<div>
						<div class="flex items-center gap-1">
							<span class="text-sm font-bold text-foreground">Balance by skill level</span>
							<HelpButton
								compact
								title={HELP_SKILL_BALANCE.title}
								content={HELP_SKILL_BALANCE.content}
							/>
						</div>
						<p id="skill-balance-hint" class="text-xs text-muted-foreground">
							Set levels under Players for closer matches. Everyone still partners with everyone.
						</p>
					</div>
					<Switch.Root
						checked={config.balanceByLevel === true}
						onCheckedChange={(value) => onChange('balanceByLevel', value)}
						aria-label="Balance by skill level"
						aria-describedby="skill-balance-hint"
						class="relative h-[44px] w-16 shrink-0 cursor-pointer rounded-full border transition-colors data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=unchecked]:border-border data-[state=unchecked]:bg-muted"
					>
						<Switch.Thumb
							class="absolute top-1.5 left-1.5 h-8 w-8 rounded-full bg-muted-foreground shadow-sm transition-transform duration-300 data-[state=checked]:translate-x-5 data-[state=checked]:bg-accent-foreground"
						/>
					</Switch.Root>
				</div>
			{/if}

			<!-- Courts -->
			<div class="space-y-3 border-b border-border py-1 pb-3">
				<div class="flex items-center justify-between gap-3">
					<div>
						<div class="flex items-center gap-1">
							<span class="text-sm font-bold text-foreground">Courts</span>
							<HelpButton compact title={HELP_COURTS.title} content={HELP_COURTS.content} />
						</div>
						<div class="text-xs text-muted-foreground">
							Simultaneous courts ({playerCount}
							{unitPlural} ready)
						</div>
					</div>
					<div class="flex items-center overflow-hidden border border-border bg-card">
						<button
							type="button"
							class="control-button control-ghost control-icon flex h-[44px] w-[44px] shrink-0 items-center justify-center text-lg font-bold text-accent-ink transition-colors hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-30"
							aria-label="Decrease courts"
							disabled={config.courts <= 1}
							onclick={() => handleNumberChange('courts', config.courts - 1, 1, 16)}
						>
							−
						</button>
						<div class="data-value w-9 text-center text-sm font-bold text-foreground">
							{config.courts}
						</div>
						<button
							type="button"
							class="control-button control-ghost control-icon flex h-[44px] w-[44px] shrink-0 items-center justify-center text-lg font-bold text-accent-ink transition-colors hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-30"
							aria-label="Increase courts"
							disabled={config.courts >= 16}
							onclick={() => handleNumberChange('courts', config.courts + 1, 1, 16)}
						>
							+
						</button>
					</div>
				</div>

				<!-- Inline Court Capacity & Rotation Notice -->
				{#if playerCount === 0}
					<div
						role="status"
						class="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground"
					>
						<span
							aria-hidden="true"
							class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-foreground/10 font-sans text-[11px] font-bold text-foreground"
							>!</span
						>
						<p>
							No {unitPlural} added yet. {config.courts}
							{config.courts === 1 ? 'court needs' : 'courts need'} {neededForCourts}
							{unitPlural} ({perCourt} per court) for a full draw — add {unitPlural} in Step 2.
						</p>
					</div>
				{:else if config.courts > maxPlayableCourts}
					<div
						role="status"
						class="flex items-start gap-2.5 rounded-lg border border-warning-ink/35 bg-warning/50 px-3 py-2.5 text-xs leading-relaxed text-warning-foreground"
					>
						<span
							aria-hidden="true"
							class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-warning-ink font-sans text-[11px] font-bold text-background"
							>!</span
						>
						<p>
							{playerCount}
							{playerCount === 1 ? unitSingular : unitPlural} isn’t enough for {config.courts} full
							{config.courts === 1 ? 'court' : 'courts'} ({playerCount}/{neededForCourts} needed) —
							{#if maxPlayableCourts > 0}
								{maxPlayableCourts}
								{maxPlayableCourts === 1 ? 'court' : 'courts'} will be active{#if restingPerRound > 0},
									with {restingPerRound}
									{restingPerRound === 1 ? unitSingular : unitPlural} sitting out per round, rotated
									fairly by the algorithm{/if}.
							{:else}
								add at least {perCourt} {unitPlural} to fill 1 court.
							{/if}
						</p>
					</div>
				{:else if restingPerRound > 0}
					<div
						role="status"
						class="flex items-start gap-2.5 rounded-lg border border-accent/25 bg-accent/5 px-3 py-2.5 text-xs leading-relaxed text-foreground"
					>
						<span
							aria-hidden="true"
							class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent/15 font-sans text-[11px] font-bold text-accent-ink"
							>!</span
						>
						<p>
							{activeCourtsWhenStarting * perCourt} of {playerCount}
							{unitPlural} play each round on {activeCourtsWhenStarting}
							{activeCourtsWhenStarting === 1 ? 'court' : 'courts'}; {restingPerRound}
							{restingPerRound === 1 ? unitSingular : unitPlural} will sit out per round, rotated
							fairly by our algorithm to balance everyone’s playing time.
						</p>
					</div>
				{:else}
					<div
						role="status"
						class="flex items-start gap-2.5 rounded-lg border border-success/30 bg-mint/40 px-3 py-2.5 text-xs leading-relaxed text-foreground"
					>
						<span
							aria-hidden="true"
							class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-success/15 font-sans text-[11px] font-bold text-success"
							>!</span
						>
						<p>
							Exact fit: all {playerCount}
							{unitPlural} play every round across {config.courts}
							{config.courts === 1 ? 'court' : 'courts'} with no sit-outs.
						</p>
					</div>
				{/if}
			</div>

			<!-- Scoring Mode -->
			<div
				class="flex items-center justify-between border-b border-border py-1 pb-3 max-[400px]:flex-col max-[400px]:items-stretch max-[400px]:gap-3"
			>
				<div>
					<div class="flex items-center gap-1">
						<span id="scoring-mode-label" class="text-sm font-bold text-foreground">Scoring</span>
						<HelpButton compact title={HELP_SCORING.title} content={HELP_SCORING.content} />
					</div>
					<div class="text-xs text-muted-foreground">Win condition</div>
				</div>
				<Select.Root
					type="single"
					value={config.scoringMode}
					onValueChange={(v) => {
						const mode = v as any;
						onChange('scoringMode', mode);
						const presets: Record<string, number> = {
							total: 24,
							race: 14,
							time: 11
						};
						if (presets[mode]) {
							onChange('pointsPerMatch', presets[mode]);
						}
					}}
				>
					<Select.Trigger
						aria-labelledby="scoring-mode-label scoring-mode-value"
						class="control-field control-select flex min-h-12 min-w-[120px] cursor-pointer items-center justify-between border border-border bg-card px-3 py-2 font-sans text-xs font-bold text-foreground outline-none focus:border-accent focus:outline-none"
					>
						<span id="scoring-mode-value" class="min-w-0 truncate"
							>{CONFIG_OPTIONS.scoringMode.find((o) => o.value === config.scoringMode)?.label}</span
						>
						<span class="shrink-0 text-xs text-muted-foreground"
							><Icons name="chevron-down" size={16} /></span
						>
					</Select.Trigger>
					<Select.Portal>
						<Select.Content
							class="control-menu z-[1001] min-w-[140px] rounded-xl border border-border bg-popover p-1 font-sans text-sm text-popover-foreground shadow-lg"
							sideOffset={4}
						>
							<Select.Viewport>
								{#each CONFIG_OPTIONS.scoringMode as o (o.value)}
									<Select.Item
										value={o.value}
										label={o.label}
										class="control-option min-h-11 cursor-pointer px-3 py-2 text-foreground transition-colors outline-none data-[highlighted]:bg-muted"
									>
										{o.label}
									</Select.Item>
								{/each}
							</Select.Viewport>
						</Select.Content>
					</Select.Portal>
				</Select.Root>
			</div>

			<!-- Points stepper -->
			<div class="flex items-center justify-between py-1">
				<div>
					<span class="text-sm font-bold text-foreground">{getPointsLabel()}</span>
					<div class="text-xs text-muted-foreground">
						{config.scoringMode === 'time' ? 'Duration (min)' : 'Target score'}
					</div>
				</div>
				<div class="flex items-center overflow-hidden border border-border bg-card">
					<button
						type="button"
						aria-label={`Decrease ${getPointsLabel().toLowerCase()} (-)`}
						class="control-button control-ghost control-icon flex h-[44px] w-[44px] shrink-0 items-center justify-center text-lg font-bold text-accent-ink transition-colors hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-30"
						disabled={config.pointsPerMatch <= 4}
						onclick={() =>
							handleNumberChange('pointsPerMatch', config.pointsPerMatch - pointStep, 4, 64)}
					>
						−
					</button>
					<div class="data-value w-9 text-center text-sm font-bold text-foreground">
						{config.pointsPerMatch}
					</div>
					<button
						type="button"
						aria-label={`Increase ${getPointsLabel().toLowerCase()} (+)`}
						class="control-button control-ghost control-icon flex h-[44px] w-[44px] shrink-0 items-center justify-center text-lg font-bold text-accent-ink transition-colors hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-30"
						disabled={config.pointsPerMatch >= 64}
						onclick={() =>
							handleNumberChange('pointsPerMatch', config.pointsPerMatch + pointStep, 4, 64)}
					>
						+
					</button>
				</div>
			</div>
		</div>
	</div>

	<!-- Mexicano Settings -->
	{#if isMexicano}
		<div>
			<div class="mb-3 flex items-center gap-2">
				<h4 class="text-xs font-semibold tracking-normal text-muted-foreground">
					Advanced Matchup Logic
				</h4>
			</div>

			<div class="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6">
				<!-- Partner Repeats -->
				<div
					class="flex items-center justify-between border-b border-border py-1 pb-3 max-[400px]:flex-col max-[400px]:items-stretch max-[400px]:gap-3"
				>
					<div>
						<div class="flex items-center gap-1">
							<span id="max-repeats-label" class="text-sm font-bold text-foreground"
								>{isTeamMex ? 'Opponent Repeats' : 'Partner Repeats'}</span
							>
							<HelpButton compact title={HELP_REPEATS.title} content={HELP_REPEATS.content} />
						</div>
						<div class="text-xs text-muted-foreground">
							{isTeamMex
								? 'Prefer new opponents within the ranking group.'
								: 'Prefer new partners within the ranking group.'}
						</div>
					</div>
					<Select.Root
						type="single"
						value={config.maxRepeats.toString()}
						onValueChange={(v) => onChange('maxRepeats', parseInt(v))}
					>
						<Select.Trigger
							aria-labelledby="max-repeats-label max-repeats-value"
							class="control-field control-select flex min-h-12 min-w-[120px] cursor-pointer items-center justify-between border border-border bg-card px-3 py-2 font-sans text-xs font-bold text-foreground outline-none focus:border-accent focus:outline-none"
						>
							<span id="max-repeats-value" class="min-w-0 truncate"
								>{CONFIG_OPTIONS.maxRepeats.find((o) => o.value === config.maxRepeats)?.label}</span
							>
							<span class="shrink-0 text-xs text-muted-foreground"
								><Icons name="chevron-down" size={16} /></span
							>
						</Select.Trigger>
						<Select.Portal>
							<Select.Content
								class="control-menu z-[1001] min-w-[140px] rounded-xl border border-border bg-popover p-1 font-sans text-sm text-popover-foreground shadow-lg"
								sideOffset={4}
							>
								<Select.Viewport>
									{#each CONFIG_OPTIONS.maxRepeats as o (o.value)}
										<Select.Item
											value={o.value.toString()}
											label={o.label}
											class="control-option min-h-11 cursor-pointer px-3 py-2 text-foreground transition-colors outline-none data-[highlighted]:bg-muted"
										>
											{o.label}
										</Select.Item>
									{/each}
								</Select.Viewport>
							</Select.Content>
						</Select.Portal>
					</Select.Root>
				</div>

				<!-- Pairing Style -->
				<div
					class="flex items-center justify-between border-b border-border py-1 pb-3 max-[400px]:flex-col max-[400px]:items-stretch max-[400px]:gap-3"
				>
					<div>
						<div class="flex items-center gap-1">
							<span id="pairing-style-label" class="text-sm font-bold text-foreground"
								>Pairing Style</span
							>
							<HelpButton
								compact
								title={HELP_PAIRING_STYLE.title}
								content={HELP_PAIRING_STYLE.content}
							/>
						</div>
						<div class="text-xs text-muted-foreground">Matchup logic</div>
					</div>
					<Select.Root
						type="single"
						value={config.pairingStrategy}
						onValueChange={(v) => {
							onChange('pairingStrategy', v);
							if (v === 'optimal' && config.strictStrategy) {
								onChange('strictStrategy', false);
							}
						}}
					>
						<Select.Trigger
							aria-labelledby="pairing-style-label pairing-style-value"
							class="control-field control-select flex min-h-12 min-w-[120px] cursor-pointer items-center justify-between border border-border bg-card px-3 py-2 font-sans text-xs font-bold text-foreground outline-none focus:border-accent focus:outline-none"
						>
							<span id="pairing-style-value" class="min-w-0 truncate"
								>{matchupPatterns.find((o) => o.value === config.pairingStrategy)?.label}</span
							>
							<span class="shrink-0 text-xs text-muted-foreground"
								><Icons name="chevron-down" size={16} /></span
							>
						</Select.Trigger>
						<Select.Portal>
							<Select.Content
								class="control-menu z-[1001] min-w-[140px] rounded-xl border border-border bg-popover p-1 font-sans text-sm text-popover-foreground shadow-lg"
								sideOffset={4}
							>
								<Select.Viewport>
									{#each matchupPatterns as o (o.value)}
										<Select.Item
											value={o.value}
											label={o.label}
											class="control-option min-h-11 cursor-pointer px-3 py-2 text-foreground transition-colors outline-none data-[highlighted]:bg-muted"
										>
											{o.label}
										</Select.Item>
									{/each}
								</Select.Viewport>
							</Select.Content>
						</Select.Portal>
					</Select.Root>
				</div>

				<!-- Strict Pattern -->
				<div class="flex items-center justify-between py-1">
					<div>
						<div class="flex items-center gap-1">
							<span class="text-sm font-bold text-foreground">Strict Pattern</span>
							<HelpButton
								compact
								title={HELP_STRICT_PATTERN.title}
								content={HELP_STRICT_PATTERN.content}
							/>
						</div>
						<div class="text-xs text-muted-foreground">
							Use the chosen ranking pattern even when a matchup repeats.
						</div>
					</div>
					<Switch.Root
						checked={config.strictStrategy && config.pairingStrategy !== 'optimal'}
						disabled={config.pairingStrategy === 'optimal'}
						onCheckedChange={(v) => onChange('strictStrategy', v)}
						aria-label="Strict Pattern"
						class="relative h-[44px] w-16 cursor-pointer rounded-full border transition-colors data-[disabled]:cursor-not-allowed data-[disabled]:border-border data-[disabled]:bg-muted data-[disabled]:opacity-40 data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=unchecked]:border-border data-[state=unchecked]:bg-muted"
					>
						<Switch.Thumb
							class="absolute top-1.5 left-1.5 h-8 w-8 rounded-full bg-muted-foreground shadow-sm transition-transform duration-300 data-[state=checked]:translate-x-5 data-[state=checked]:bg-accent-foreground"
						/>
					</Switch.Root>
				</div>
			</div>
		</div>
	{/if}

	<!-- Court Display Settings -->
	<div>
		<div class="mb-3 flex items-center gap-2">
			<h4 class="text-xs font-semibold tracking-normal text-muted-foreground">Display</h4>
		</div>

		<div class="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6">
			<div
				class="flex items-center justify-between py-1 max-[400px]:flex-col max-[400px]:items-stretch max-[400px]:gap-3 {config.courtFormat ===
				'custom'
					? 'border-b border-border pb-3'
					: ''}"
			>
				<div>
					<div class="flex items-center gap-1">
						<span id="court-names-label" class="text-sm font-bold text-foreground">Court Names</span>
						<HelpButton
							compact
							title={HELP_COURT_NAMES.title}
							content={HELP_COURT_NAMES.content}
						/>
					</div>
					<div class="text-xs text-muted-foreground">Label format</div>
				</div>
				<Select.Root
					type="single"
					value={config.courtFormat}
					onValueChange={(v) => onChange('courtFormat', v as any)}
				>
					<Select.Trigger
						aria-labelledby="court-names-label court-names-value"
						class="control-field control-select flex min-h-12 min-w-[120px] cursor-pointer items-center justify-between border border-border bg-card px-3 py-2 font-sans text-xs font-bold text-foreground outline-none focus:border-accent focus:outline-none"
					>
						<span id="court-names-value" class="min-w-0 truncate"
							>{CONFIG_OPTIONS.courtFormat.find((o) => o.value === config.courtFormat)?.label}</span
						>
						<span class="shrink-0 text-xs text-muted-foreground"
							><Icons name="chevron-down" size={16} /></span
						>
					</Select.Trigger>
					<Select.Portal>
						<Select.Content
							class="control-menu z-[1001] min-w-[140px] rounded-xl border border-border bg-popover p-1 font-sans text-sm text-popover-foreground shadow-lg"
							sideOffset={4}
						>
							<Select.Viewport>
								{#each CONFIG_OPTIONS.courtFormat as o (o.value)}
									<Select.Item
										value={o.value}
										label={o.label}
										class="control-option min-h-11 cursor-pointer px-3 py-2 text-foreground transition-colors outline-none data-[highlighted]:bg-muted"
									>
										{o.label}
									</Select.Item>
								{/each}
							</Select.Viewport>
						</Select.Content>
					</Select.Portal>
				</Select.Root>
			</div>

			{#if config.courtFormat === 'custom'}
				<div class="space-y-2">
					<div class="flex items-center gap-1">
						<span class="text-xs font-semibold tracking-normal text-muted-foreground"
							>Custom Court Names</span
						>
						<HelpButton
							compact
							title={HELP_COURT_NAMES.title}
							content={HELP_COURT_NAMES.content}
						/>
					</div>
					<div class="grid grid-cols-2 gap-2">
						{#each Array.from({ length: config.courts }, (_, i) => i) as i (i)}
							<input
								type="text"
								aria-label={`Custom name for court ${i + 1}`}
								class="control-field min-h-12 border border-border bg-card px-3.5 py-2.5 font-sans text-base text-foreground transition-colors placeholder:text-muted-foreground focus:border-accent focus:outline-none"
								placeholder={`Court ${i + 1}...`}
								value={config.customCourtNames[i] || ''}
								oninput={(e) => {
									const newNames = [...config.customCourtNames];
									newNames[i] = (e.target as HTMLInputElement).value;
									onChange('customCourtNames', newNames);
								}}
							/>
						{/each}
					</div>
				</div>
			{/if}
		</div>
	</div>
</div>
