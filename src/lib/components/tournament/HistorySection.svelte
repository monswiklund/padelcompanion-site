<script lang="ts">
	const { standalone = false }: { standalone?: boolean } = $props();
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { getHistory, deleteFromHistory } from '$lib/tournament/history/repository';
	import {
		importTournamentData,
		downloadTournamentData
	} from '$lib/tournament/ui/setup/exportShare';
	import { createId, showToast } from '$lib/shared/utils';
	import { showConfirmModal } from '$lib/tournament/core/modals';
	import { CloudService } from '$lib/tournament/sync/cloud';
	import { getTournamentRoute, tournamentFormatNames } from '$lib/tournament/navigation';
	import { tournament } from '$lib/stores/tournament.svelte';
	import Icons from '../Icons.svelte';
	import { fade, scale } from 'svelte/transition';
	import { Dialog } from 'bits-ui';
	import GlassCard from '../ui/GlassCard.svelte';
	import Button from '../ui/Button.svelte';

	interface HistoryItem {
		id: string;
		savedAt: string;
		summary: {
			name: string;
			notes: string;
			format: string;
			winner: string;
			playerCount: number;
			roundCount: number;
		};
		data: any;
	}

	let history = $state<HistoryItem[]>([]);
	let search = $state('');
	let isOpenByCode = $state(false);
	let shareCode = $state('');
	let isLoadingCode = $state(false);

	onMount(() => {
		loadHistory();
	});

	function loadHistory() {
		history = getHistory() as HistoryItem[];
	}

	function handleLoad(item: HistoryItem) {
		showConfirmModal(
			'Restore Tournament',
			`Switch to "${item.summary.name || 'Untitled'}"? Current progress will be overwritten.`,
			'Restore',
			() => {
				tournament.setState({ ...item.data, tournamentId: createId() });
				showToast('Tournament restored', 'success');
				const targetRoute = getTournamentRoute(item.data);
				goto(targetRoute);
			}
		);
	}

	function applyImportedState(data: any, successMessage: string) {
		tournament.setState({ ...data, tournamentId: createId() });
		showToast(successMessage, 'success');
		goto(getTournamentRoute(data));
	}

	async function handleLoadByCode() {
		const code = shareCode.trim();
		if (!code) {
			showToast('Enter a share code', 'warning');
			return;
		}

		isLoadingCode = true;
		try {
			const snapshot = await CloudService.getSession(code);
			const restoredState = CloudService.restoreState(snapshot);
			applyImportedState(restoredState, 'Tournament synced from cloud');
			isOpenByCode = false;
			shareCode = '';
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Failed to load tournament';
			showToast(message, 'error');
		} finally {
			isLoadingCode = false;
		}
	}

	async function handleImportFile(event: Event) {
		const target = event.target as HTMLInputElement;
		const file = target.files?.[0];
		target.value = '';
		if (!file) return;

		try {
			const text = await file.text();
			const restoredState = importTournamentData(text);
			applyImportedState(restoredState, 'Tournament imported');
		} catch {
			const message = 'The file is not a valid tournament export.';
			showToast(message, 'error');
		}
	}

	function handleDelete(id: string, name: string) {
		showConfirmModal(
			'Delete entry',
			`Permanently remove "${name || 'this tournament'}" from history?`,
			'Delete Permanently',
			() => {
				deleteFromHistory(id);
				loadHistory();
				showToast('Removed from history', 'success');
			},
			true
		);
	}

	const filteredHistory = $derived(
		history.filter((item) => {
			const query = search.toLowerCase();
			return (
				(item.summary.name || '').toLowerCase().includes(query) ||
				(item.summary.winner || '').toLowerCase().includes(query) ||
				(item.summary.format || '').toLowerCase().includes(query)
			);
		})
	);
</script>

<section class="animate-fade-in relative z-20 text-left">
	<!-- Header -->
	<div
		class="mb-10 flex flex-col justify-between gap-6 border-b border-border pb-8 sm:flex-row sm:items-end"
	>
		<div class="space-y-1">
			<svelte:element this={standalone ? 'h1' : 'h2'} class="section-heading"
				>Tournament History</svelte:element
			>
			<p class="text-xs font-semibold tracking-normal text-muted-foreground">
				{history.length} saved {history.length === 1 ? 'tournament' : 'tournaments'} on this device
			</p>
		</div>

		<div class="group relative w-full sm:w-80">
			<label for="history-search" class="sr-only">Search tournament history</label>
			<div
				class="absolute top-1/2 left-4 flex -translate-y-1/2 items-center justify-center text-muted-foreground transition-colors group-focus-within:text-accent-ink"
			>
				<Icons name="search" size={18} />
			</div>
			<input
				id="history-search"
				type="search"
				enterkeyhint="search"
				placeholder="Search sessions..."
				class="control-field control-search min-h-12 w-full border border-border bg-card py-3.5 pr-4 pl-12 text-base font-semibold tracking-wide text-foreground transition-colors placeholder:text-muted-foreground focus:border-accent focus:outline-none"
				bind:value={search}
			/>
		</div>
	</div>

	<!-- Cloud & Import Row -->
	<div class="mb-10 flex flex-wrap gap-4">
		<Button
			variant="primary"
			size="sm"
			onclick={() => (isOpenByCode = true)}
			class="px-6 py-2.5 text-xs font-semibold tracking-normal "
		>
			<div class="flex items-center gap-2">
				<Icons name="cloud" size={14} />
				Sync from cloud
			</div>
		</Button>

		<label
			class="control-button control-secondary control-upload inline-flex cursor-pointer items-center justify-center"
		>
			<input type="file" accept="application/json" class="sr-only" onchange={handleImportFile} />
			<span class="inline-flex items-center gap-2">
				<Icons name="upload" size={14} />
				Import JSON
			</span>
		</label>
	</div>

	{#if history.length === 0}
		<GlassCard
			variant="premium"
			padding="lg"
			class="relative overflow-hidden border border-border py-20 text-center"
		>
			<div class="mb-6 flex justify-center opacity-25">
				<Icons name="history" size={48} class="text-accent-ink" />
			</div>
			<p
				class="mx-auto max-w-sm text-sm leading-relaxed font-semibold tracking-normal text-muted-foreground"
			>
				No local history detected. Sync from cloud or import a backup to get started.
			</p>
		</GlassCard>
	{:else}
		<!-- Table Container inside GlassCard -->
		<GlassCard variant="premium" padding="none" class="overflow-hidden border border-border">
			<div class="overflow-x-auto">
				<table class="w-full border-collapse">
					<thead>
						<tr class="border-b border-border bg-card/10">
							<th
								class="px-6 py-4 text-left text-xs font-semibold tracking-normal text-muted-foreground"
							>
								Date
							</th>
							<th
								class="px-6 py-4 text-left text-xs font-semibold tracking-normal text-muted-foreground"
							>
								Tournament
							</th>
							<th
								class="hidden px-6 py-4 text-left text-xs font-semibold tracking-normal text-muted-foreground sm:table-cell"
							>
								Format
							</th>
							<th
								class="hidden px-6 py-4 text-left text-xs font-semibold tracking-normal text-muted-foreground md:table-cell"
							>
								Winner
							</th>
							<th
								class="px-6 py-4 text-right text-xs font-semibold tracking-normal text-muted-foreground"
							>
								Actions
							</th>
						</tr>
					</thead>
					<tbody>
						{#each filteredHistory as item (item.id)}
							{@const isTeamFormat = ['team', 'teamMexicano', 'division'].includes(
								item.summary.format
							)}
							{@const formatLabel =
								tournamentFormatNames[item.summary.format as keyof typeof tournamentFormatNames] ||
								item.summary.format}
							<tr
								class="group/row border-b border-border transition-all last:border-b-0 hover:bg-card/20"
							>
								<td class="px-6 py-5 text-xs font-semibold tracking-normal text-muted-foreground">
									{new Date(item.savedAt).toLocaleDateString()}
								</td>
								<td class="px-6 py-5">
									<div class="text-xs font-semibold tracking-normal text-foreground">
										{item.summary.name || 'UNTITLED SESSION'}
									</div>
									<div class="mt-1 text-xs tracking-normal text-muted-foreground">
										{item.summary.playerCount}
										{isTeamFormat
											? item.summary.playerCount === 1
												? 'Team'
												: 'Teams'
											: item.summary.playerCount === 1
												? 'Player'
												: 'Players'} · {item.summary.roundCount}
										{item.summary.roundCount === 1 ? 'Round' : 'Rounds'}
									</div>
								</td>
								<td class="hidden px-6 py-5 sm:table-cell">
									<span
										class="border border-accent/30 bg-accent/10 px-2.5 py-1 text-xs font-semibold tracking-normal text-accent-ink"
									>
										{formatLabel}
									</span>
								</td>
								<td class="hidden px-6 py-5 md:table-cell">
									{#if item.summary.winner}
										<div
											class="flex items-center gap-2 text-xs font-semibold tracking-normal text-accent-ink"
										>
											<Icons name="award" size={14} />
											{item.summary.winner}
										</div>
									{:else}
										<span class="text-xs font-semibold tracking-normal text-muted-foreground"
											>Ongoing</span
										>
									{/if}
								</td>
								<td class="px-6 py-5 text-right">
									<div class="flex items-center justify-end gap-2">
										<button
											type="button"
											onclick={() => handleLoad(item)}
											class="control-button control-secondary min-h-12 cursor-pointer border border-border bg-card px-4 py-2 text-xs font-semibold tracking-normal text-foreground transition-colors hover:border-accent hover:bg-accent hover:text-accent-foreground"
										>
											Restore
										</button>
										<button
											type="button"
											onclick={() =>
												downloadTournamentData(
													`${item.summary.name || 'tournament'}.json`,
													item.data
												)}
											class="control-button control-secondary control-icon min-h-12 min-w-12 cursor-pointer border border-border bg-card p-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
											aria-label="Download JSON"
											title="Download JSON"
										>
											<Icons name="download" size={12} />
										</button>
										<button
											type="button"
											onclick={() => handleDelete(item.id, item.summary.name)}
											class="control-button control-danger control-icon min-h-12 min-w-12 cursor-pointer border border-border bg-card p-2.5 text-muted-foreground transition-colors hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
											aria-label="Delete"
											title="Delete"
										>
											<Icons name="trash" size={12} />
										</button>
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			{#if filteredHistory.length === 0}
				<div class="py-16 text-center text-xs font-semibold tracking-normal text-muted-foreground">
					No results found for "{search}"
				</div>
			{/if}
		</GlassCard>
	{/if}
</section>

<!-- Open with Code Modal -->
<Dialog.Root
	open={isOpenByCode}
	onOpenChange={(v) => !v && !isLoadingCode && (isOpenByCode = false)}
>
	<Dialog.Portal>
		<Dialog.Overlay forceMount>
			{#snippet child({ props, open: isModalOpen })}
				{#if isModalOpen}
					<div
						{...props}
						transition:fade={{ duration: 250 }}
						class="fixed inset-0 z-[800] bg-black/70"
					></div>
				{/if}
			{/snippet}
		</Dialog.Overlay>
		<Dialog.Content forceMount>
			{#snippet child({ props, open: isModalOpen })}
				{#if isModalOpen}
					<div
						{...props}
						transition:scale={{ duration: 300, start: 0.95, opacity: 0 }}
						class="broadcast-panel fixed top-1/2 left-1/2 z-[801] max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain p-6 text-left"
					>
						<Dialog.Title
							class="mb-1 font-display text-2xl font-semibold tracking-normal text-foreground "
						>
							Cloud Sync
						</Dialog.Title>
						<p class="mb-6 text-xs font-semibold tracking-normal text-muted-foreground">
							Restore Session via Code
						</p>

						<div class="mb-8 space-y-4">
							<p class="text-xs leading-relaxed font-semibold text-muted-foreground">
								Enter the unique share code from your other device to continue the session here.
							</p>
							<div class="group relative">
								<label for="cloud-share-code" class="sr-only">Share code</label>
								<input
									id="cloud-share-code"
									type="text"
									enterkeyhint="done"
									autocorrect="off"
									autocapitalize="characters"
									spellcheck="false"
									placeholder="Code..."
									class="control-field w-full border border-border bg-background px-4 py-4 text-center text-xl font-semibold tracking-normal text-accent-ink transition-colors placeholder:text-muted-foreground focus:border-accent focus:outline-none"
									bind:value={shareCode}
									oninput={() => (shareCode = shareCode.toUpperCase())}
									onkeydown={(e) => {
										if (
											e.key === 'Enter' &&
											!e.isComposing &&
											shareCode.trim() &&
											!isLoadingCode
										) {
											e.preventDefault();
											void handleLoadByCode();
										}
									}}
								/>
							</div>
						</div>

						<div class="flex items-center gap-3">
							<button
								type="button"
								disabled={isLoadingCode}
								onclick={() => (isOpenByCode = false)}
								class="control-button control-ghost min-h-12 flex-1 cursor-pointer py-3 text-xs font-semibold tracking-normal text-muted-foreground transition-colors hover:text-foreground"
							>
								Cancel
							</button>
							<Button
								variant="primary"
								size="md"
								onclick={handleLoadByCode}
								disabled={isLoadingCode || !shareCode.trim()}
								class="flex-[2] py-3"
							>
								{isLoadingCode ? 'Syncing...' : 'Restore Session'}
							</Button>
						</div>
					</div>
				{/if}
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
