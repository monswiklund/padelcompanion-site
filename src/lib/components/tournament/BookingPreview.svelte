<script lang="ts">
	import { tournament } from '$lib/stores/tournament.svelte';
	import { bookingDuration, bookingPlan, matchGoalFeedback } from '$lib/tournament/booking';
	import { divisionBuffer } from '$lib/tournament/ui/components/scheduleTiming';

	const { setupError = '' }: { setupError?: string } = $props();
	let invalidGoal = $state(false);
	const ts = $derived(tournament.state);
	const plan = $derived(bookingPlan(ts));
	const duration = $derived(bookingDuration(ts));
	const booking = $derived(ts.bookingMinutes ?? 0);
	const buffer = $derived(divisionBuffer(ts.format, plan.rounds));
	const required = $derived(plan.rounds * duration + buffer);
	const fitting = $derived(plan.fitting);
	const average = $derived((fitting * plan.slots) / plan.count);
	const min = $derived(Math.min(...plan.counts.map((p) => p.min)));
	const max = $derived(Math.max(...plan.counts.map((p) => p.max)));
	function range(low: number, high: number) {
		return low === high ? String(low) : low + '–' + high;
	}
	function positiveInteger(input: HTMLInputElement) {
		const n = input.valueAsNumber;
		return Number.isSafeInteger(n) && n > 0 ? n : null;
	}
</script>

<section
	aria-label="Booking preview"
	class="my-4 space-y-3 rounded-xl border border-border bg-muted/40 p-4"
>
	<h3 class="text-base font-semibold">Booking preview</h3>
	{#if !plan.dynamic}
		<p>
			<strong>{range(min, max)} {max === 1 ? 'match' : 'matches'} per {plan.unit}</strong> · {plan.rounds}
			rounds
		</p>
		{#if ts.format === 'americano' || ts.format === 'team'}
			<p class="text-sm text-muted-foreground">
				{plan.count}
				{plan.unit}s · {plan.courts}
				{plan.courts === 1 ? 'court' : 'courts'} · {plan.rounds === min
					? 'No rest rounds'
					: range(plan.rounds - max, plan.rounds - min) + ' rest rounds per ' + plan.unit}
			</p>
		{/if}
		{#if min !== max}
			<details>
				<summary class="cursor-pointer py-2 text-sm font-semibold">Matches by {plan.unit}</summary>
				<ul class="divide-y divide-border text-sm">
					{#each plan.counts as p (p.name)}<li class="flex justify-between gap-3 py-1">
							<span class="min-w-0 break-words">{p.name}</span><span>{range(p.min, p.max)}</span>
						</li>{/each}
				</ul>
			</details>
		{/if}
	{:else}
		<p>
			{plan.slots} of {plan.count}
			{plan.unit}s play each round on {plan.courts}
			{plan.courts === 1 ? 'court' : 'courts'}.
		</p>
	{/if}
	{#if ts.format !== 'division' && ts.format !== 'winners-court' && plan.courts < ts.courts}
		<p class="text-sm text-warning-ink">
			This roster can use {plan.courts} of the {ts.courts} selected courts at once.
		</p>
	{/if}
	{#if plan.note}<p class="text-xs text-muted-foreground">{plan.note}</p>{/if}
	<div class="grid gap-3 sm:grid-cols-2">
		<label class="grid gap-1 text-sm"
			>Booking length (min)
			<input
				class="control-field min-h-11 w-full bg-background px-3 text-base"
				type="number"
				min="1"
				step="1"
				inputmode="numeric"
				placeholder="Enter minutes"
				value={ts.bookingMinutes ?? ''}
				oninput={(e) => tournament.updateField('bookingMinutes', positiveInteger(e.currentTarget))}
			/>
		</label>
		{#if ts.scoringMode === 'time'}
			<p class="self-end py-2 text-sm">Timed round · {duration} min, back to back</p>
		{:else}
			<label class="grid gap-1 text-sm"
				>Minutes per round
				<input
					class="control-field min-h-11 w-full bg-background px-3 text-base"
					type="number"
					min="1"
					step="1"
					inputmode="numeric"
					value={ts.matchDuration === undefined ? 15 : (ts.matchDuration ?? '')}
					oninput={(e) => tournament.updateField('matchDuration', positiveInteger(e.currentTarget))}
				/>
			</label>
		{/if}
		{#if ts.format === 'bracket'}
			<label class="grid gap-1 text-sm"
				>Available courts
				<input
					class="control-field min-h-11 w-full bg-background px-3 text-base"
					type="number"
					min="1"
					max={Math.floor(plan.count / 2)}
					value={plan.courts}
					onchange={(e) =>
						tournament.updateField(
							'courts',
							Math.min(positiveInteger(e.currentTarget) ?? 1, Math.floor(plan.count / 2))
						)}
				/>
			</label>
		{/if}
		<label class="grid gap-1 text-sm">
			Minimum matches per {plan.unit} (optional)
			<input
				class="control-field min-h-11 w-full bg-background px-3 text-base"
				type="number"
				min="1"
				step="1"
				inputmode="numeric"
				placeholder="No target"
				value={ts.minimumMatches ?? ''}
				aria-invalid={invalidGoal}
				aria-describedby={invalidGoal ? 'match-goal-error' : undefined}
				oninput={(e) => {
					const input = e.currentTarget;
					invalidGoal = !input.validity.valid;
					tournament.updateField('minimumMatches', positiveInteger(input));
				}}
			/>
		</label>
		{#if invalidGoal}<p id="match-goal-error" role="alert" class="text-sm font-semibold text-destructive sm:col-span-2">
				Enter a whole number of at least 1, or leave the target empty.
			</p>{/if}
	</div>
	{#if ts.scoringMode !== 'time'}<p class="text-xs text-muted-foreground">
			Allow for play and court changes in each round.
		</p>{/if}
	{#if buffer}<p class="text-xs text-muted-foreground">Includes {buffer} min of warm-up.</p>{/if}
	<p aria-live="polite" class="text-sm font-semibold">
		{#if duration <= 0}Enter minutes per round to estimate playing time.
		{:else if plan.bookedCounts.length}
			{fitting} full rounds fit · {plan.dynamic ||
			ts.format === 'bracket' ||
			ts.format === 'division'
				? 'estimated'
				: 'scheduled'}
			{range(
				Math.min(...plan.bookedCounts.map((p) => p.min)),
				Math.max(...plan.bookedCounts.map((p) => p.max))
			)} matches per {plan.unit} within the booking.
			{#if !plan.dynamic}Full draw: {required} min. Over booking by {required - booking} min.{/if}
		{:else if plan.dynamic && booking > 0}
			{fitting} full rounds fit · about {range(Math.floor(average), Math.ceil(average))} matches per {plan.unit}
			with even rotation.
		{:else if plan.dynamic}Enter your booking length to estimate matches per {plan.unit}.
		{:else}
			Estimated time: {required} min.
			{#if booking > 0}
				{#if required > booking}Over booking by {required - booking} min.
				{:else if required === booking}Fits exactly.
				{:else}Fits with {booking - required} min to spare.{/if}
			{/if}
		{/if}
	</p>
	{#if plan.bookedCounts.length}
		<details>
			<summary class="cursor-pointer py-2 text-sm font-semibold">Matches within the booking</summary
			>
			<ul class="divide-y divide-border text-sm">
				{#each plan.bookedCounts as p (p.name)}
					<li class="flex justify-between gap-3 py-1">
						<span class="min-w-0 break-words">{p.name}</span><span>{range(p.min, p.max)}</span>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
	{#if setupError}
		<p role="status" class="font-semibold break-words text-warning-ink">{setupError}</p>
	{:else if ts.minimumMatches && !invalidGoal}
		<p role="status" class="text-sm font-semibold">
			{matchGoalFeedback(plan, ts.minimumMatches)}
		</p>
	{/if}
</section>
