<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Pencil, Check } from '@lucide/svelte';
	import PadelCourt from './PadelCourt.svelte';
	import { CloudService } from '$lib/tournament/sync/cloud';
	import {
		canReport,
		reportError,
		type ReportingMatch,
		type ScoreReport
	} from '$lib/tournament/scoring/playerReports';

	const {
		code,
		playerId,
		match,
		courtView,
		children
	}: {
		code?: string | null;
		playerId: string;
		match?: ReportingMatch | null;
		courtView: boolean;
		children: Snippet<[Snippet]>;
	} = $props();
	const identity = $derived(JSON.stringify([code, playerId, match?.key]));
	let values = $state(['', '']);
	let winner = $state(0);
	let sending = $state(false);
	let error = $state('');
	let receipt = $state<ScoreReport | null>(null);
	const names = $derived(
		[match?.team1 ?? [], match?.team2 ?? []].map((team) => team.map((p) => p.name).join(' / '))
	);
	const ownSide = $derived(match?.team1.some((p) => String(p.id) === playerId) ? 1 : 2);
	const recorded = $derived(match && !canReport(match) ? match : receipt);

	let previousIdentity: string;
	$effect.pre(() => {
		if (previousIdentity === identity) return;
		previousIdentity = identity;
		values = ['', ''];
		winner = 0;
		error = '';
		sending = false;
		receipt = null;
	});

	$effect(() => {
		if (match && !canReport(match)) receipt = null;
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!match || !code || sending || recorded) return;
		if (match.pool != null && !winner) {
			error = 'Choose which team won the match.';
			return;
		}
		const target = identity;
		const [score1, score2] =
			match.pool != null
				? [Number(winner === 1), Number(winner === 2)]
				: values.map((v) => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN));
		const report = { key: match.key, playerId, score1, score2 };
		const invalid = reportError(match, report);
		if (invalid) {
			error = invalid;
			return;
		}
		error = '';
		sending = true;
		try {
			await CloudService.reportScore(code, report);
			if (target === identity) receipt = report;
		} catch (e) {
			if (target === identity)
				error = e instanceof Error ? e.message : 'Could not confirm the result. Try again.';
		} finally {
			if (target === identity) sending = false;
		}
	}

	function enter(i: number, value: string) {
		values[i] = value;
		error = '';
		if (match?.rules.scoringMode === 'total') {
			if (value.trim() === '') {
				values[1 - i] = '';
			} else if (/^\d+$/.test(value) && Number(value) <= match.rules.pointsPerMatch) {
				values[1 - i] = String(match.rules.pointsPerMatch - Number(value));
			}
		}
	}

	function handleBlur(i: number) {
		const value = values[i].trim();
		if (
			match?.rules.scoringMode === 'race' &&
			/^\d+$/.test(value) &&
			Number(value) < match.rules.pointsPerMatch &&
			values[1 - i].trim() === ''
		) {
			values[1 - i] = String(match.rules.pointsPerMatch);
		}
	}
</script>

{#snippet rules()}
	{#if match && match.pool == null && match.rules.scoringMode !== 'time'}
		<p class="report-note text-sm">
			{match.rules.scoringMode === 'total' ? 'Total points' : 'First to'}
			{match.rules.pointsPerMatch}
		</p>
	{/if}
{/snippet}

{#snippet reportForm()}
	{#if match}
		<div class={courtView ? 'min-w-0' : 'mt-3 min-w-0 border-t border-border pt-3'}>
			{#if recorded}
				{#if courtView}
					<PadelCourt team1={match.team1} team2={match.team2} followedId={playerId}>
						{#snippet control(side)}
							{#if playerId}<span class="team-role"
									>{side === ownSide ? 'Your team' : 'Opponents'}</span
								>{/if}
							<strong
								>{match.pool != null
									? (side === 1 ? recorded.score1 : recorded.score2) === 1
										? 'Won'
										: '–'
									: ((side === 1 ? recorded.score1 : recorded.score2) ?? '–')}</strong
							>
						{/snippet}
					</PadelCourt>
				{/if}
				<p role="status" class="receipt text-sm font-semibold">
					{#if recorded.score1 != null && recorded.score2 != null}<Check
							size={18}
							aria-hidden="true"
						/>{/if}
					{#if recorded.score1 == null || recorded.score2 == null}
						The organizer is entering the result.
					{:else if match.pool != null}
						Reported winner · {names[recorded.score1 === 1 ? 0 : 1]}
					{:else}
						Reported result · {names[0]} {recorded.score1} – {recorded.score2} {names[1]}
					{/if}
				</p>
				<p class="report-note text-sm">Ask the organizer for a correction.</p>
			{:else}
				<form onsubmit={submit} novalidate aria-label="Report your result" class="space-y-3">
					<fieldset
						disabled={sending}
						class="min-w-0"
						class:space-y-2={!courtView || match.pool != null}
					>
						<legend class="font-semibold" class:mb-2={courtView}
							>{match.pool != null ? 'Who won your match?' : 'Report your result'}</legend
						>
						{#if !courtView}{@render rules()}{/if}
						{#snippet scoreControl(side: 1 | 2)}
							{@const i = side - 1}
							{#if match?.pool != null}
								<label class="flex min-h-11 items-center gap-2">
									<input
										type="radio"
										name="winner"
										bind:group={winner}
										value={side}
										onchange={() => (error = '')}
										aria-label={names[i] + ' won'}
									/>
									{courtView ? (winner === side ? 'Selected' : 'Choose winner') : names[i]}
								</label>
							{:else}
								<div class:court-entry={courtView}>
									{#if courtView}<span class="team-role"
											>{side === ownSide ? 'Your team' : 'Opponents'}</span
										>{/if}
									<div class:entry-box={courtView} class:filled={values[i] !== ''}>
										<input
											aria-label={names[i] + ' score'}
											aria-invalid={Boolean(error)}
											aria-describedby={error ? 'report-error' : undefined}
											inputmode="numeric"
											placeholder="Score"
											value={values[i]}
											onfocus={(e) => e.currentTarget.select()}
											oninput={(e) => enter(i, e.currentTarget.value)}
											onblur={() => handleBlur(i)}
											class="score-input min-h-11 w-16 shrink-0 rounded border border-border bg-background px-2 text-center text-base"
										/>
										{#if courtView}<Pencil size={13} aria-hidden="true" />{/if}
									</div>
								</div>
							{/if}
						{/snippet}
						{#if courtView}
							<PadelCourt
								team1={match.team1}
								team2={match.team2}
								followedId={playerId}
								control={scoreControl}
							/>
						{:else}
							{#each [1, 2] as side (side)}
								<div class="flex min-h-11 items-center justify-between gap-3">
									{#if match.pool == null}<span class="min-w-0 break-words">{names[side - 1]}</span
										>{/if}
									{@render scoreControl(side === 1 ? 1 : 2)}
								</div>
							{/each}
						{/if}
					</fieldset>
					{#if error}<p id="report-error" role="alert" class="text-sm font-semibold text-destructive">
							{error}
						</p>{/if}
					<div class="report-actions">
						<div class="report-note text-sm">
							{#if courtView}{@render rules()}{/if}
							{#if !sending && (values.some(Boolean) || winner)}<span class="font-semibold"
									>Not submitted</span
								>{/if}
						</div>
						<button type="submit" disabled={sending} class="control-button control-primary min-h-11 px-4"
							>{sending ? 'Sending…' : 'Submit result'}</button
						>
					</div>
				</form>
			{/if}
		</div>
	{/if}
{/snippet}
{@render children(reportForm)}

<style>
	.team-role {
		display: block;
		width: fit-content;
		margin: 0 auto 0.2rem;
		padding: 0.15rem 0.45rem;
		border-radius: 0.25rem;
		background: #173969;
		color: white;
		font: 650 0.75rem/1.25 var(--font-sans);
	}
	.court-entry {
		width: min(6.25rem, 100%);
		margin-inline: auto;
	}
	.entry-box {
		position: relative;
		background: white;
		color: #183e73;
		border: 2px solid #b4c9eb;
		border-radius: 0.55rem;
	}
	.entry-box.filled {
		border-color: #183e73;
	}
	.entry-box:focus-within {
		outline: 3px solid var(--ball);
		outline-offset: 2px;
	}
	.entry-box :global(svg) {
		position: absolute;
		right: 0.45rem;
		top: 50%;
		transform: translateY(-50%);
		pointer-events: none;
	}
	.entry-box input.score-input {
		display: block;
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		min-height: 3rem;
		padding: 0.2rem 1.25rem 0.2rem 0.25rem;
		background: transparent;
		color: #142441;
		border: 0;
		border-radius: 0.4rem;
		outline: 0;
		font: 700 2rem/1 var(--font-display);
	}
	.entry-box input.score-input:placeholder-shown {
		font: 600 1rem/1.2 var(--font-sans);
	}
	.entry-box input::placeholder {
		color: #465b77;
		font: 600 1rem var(--font-sans);
		opacity: 1;
	}
	.report-note {
		color: var(--muted-foreground);
	}
	.report-actions {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.4rem 0.7rem;
	}
	.receipt {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		margin-block: 0.6rem 0.2rem;
		color: var(--success);
	}
	.receipt :global(svg) {
		flex-shrink: 0;
	}
</style>
