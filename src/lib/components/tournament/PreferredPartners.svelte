<script lang="ts">
	import Icons from '$lib/components/Icons.svelte';
	import { Select } from 'bits-ui';
	import { showToast } from '$lib/shared/utils';

	interface Pair {
		id: string;
		player1Id: string | number;
		player2Id: string | number;
	}

	interface Player {
		id: string | number;
		name: string;
	}

	interface Props {
		pairs: Pair[];
		players: Player[];
		onAddPair: (p1Id: string | number, p2Id: string | number) => void;
		onRemovePair: (pairId: string) => void;
	}

	const { pairs, players, onAddPair, onRemovePair }: Props = $props();

	let isAdding = $state(false);
	let p1 = $state<string | number>('');
	let p2 = $state<string | number>('');

	function getAvailablePlayers(currentSelection: string | number | null) {
		const pairedIds = new Set<string>();
		pairs.forEach((p) => {
			pairedIds.add(String(p.player1Id));
			pairedIds.add(String(p.player2Id));
		});

		return players.filter((p) => !pairedIds.has(String(p.id)) || String(p.id) === currentSelection);
	}

	const unpaired = $derived(getAvailablePlayers(null));

	function handleAdd() {
		if (p1 && p2 && p1 !== p2) {
			onAddPair(p1, p2);
			showToast('Partner pair added', 'success');
			p1 = '';
			p2 = '';
			isAdding = false;
		}
	}

	function getPlayerName(id: string | number) {
		return players.find((p) => String(p.id) === String(id))?.name || 'Unknown';
	}
</script>

<div class="mt-4 border-t border-border pt-4 font-sans select-none">
	{#if !isAdding && pairs.length === 0}
		<div class="text-center">
			<button
				type="button"
				onclick={() => (isAdding = true)}
				class="control-button control-secondary inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-foreground/5 px-4 py-2 text-xs font-semibold tracking-normal text-foreground transition-all duration-200 hover:border-accent hover:text-accent-ink"
			>
				<Icons name="plus" size={16} /> Add Fixed Pair
			</button>
		</div>
	{/if}

	{#if isAdding || pairs.length > 0}
		<div class="rounded-xl border border-border bg-card/40 p-4 shadow-sm">
			<div class="mb-4 flex items-center justify-between">
				<h4 class="text-xs font-semibold tracking-normal text-muted-foreground">Fixed Pairs</h4>
				{#if !isAdding}
					<button
						type="button"
						onclick={() => (isAdding = true)}
						class="control-button control-primary hover:text-accent-dark rounded-xl border border-accent/10 bg-accent/5 px-3.5 py-1.5 text-xs font-bold text-accent-ink transition-all hover:border-accent/20 hover:bg-accent/10"
					>
						Add Pair
					</button>
				{/if}
			</div>

			<!-- List -->
			{#if pairs.length > 0}
				{#if unpaired.length === 1}
					<p class="text-sm text-muted-foreground">
						{unpaired[0].name} has no free partner and cannot play. Add another player or remove a fixed
						pair so everyone can rotate.
					</p>
				{/if}
				<ul class="mb-4 space-y-2">
					{#each pairs as pair (pair.id)}
						<li
							class="flex items-center justify-between rounded-xl border border-border bg-background/40 p-2.5 px-4"
						>
							<span class="font-display text-sm font-bold text-accent-ink">
								{getPlayerName(pair.player1Id)} & {getPlayerName(pair.player2Id)}
							</span>
							<button
								type="button"
								class="flex h-11 w-11 shrink-0 items-center justify-center text-lg font-bold text-muted-foreground transition-colors hover:text-destructive"
								aria-label={`Remove pair ${getPlayerName(pair.player1Id)} and ${getPlayerName(pair.player2Id)}`}
								onclick={() => {
									onRemovePair(pair.id);
									showToast('Partner pair removed', 'info');
								}}
							>
								<Icons name="x" size={16} />
							</button>
						</li>
					{/each}
				</ul>
			{/if}

			<!-- Add Form -->
			{#if isAdding}
				<div class="animate-fade-in space-y-3 rounded-xl border border-border bg-background/40 p-4">
					<div class="flex flex-col items-center gap-2 sm:flex-row">
						<Select.Root type="single" value={p1?.toString()} onValueChange={(v) => (p1 = v)}>
							<Select.Trigger
								aria-label={p1 ? `Select Player 1: ${getPlayerName(p1)}` : 'Select Player 1'}
								class="control-field control-select flex w-full cursor-pointer items-center justify-between rounded-xl border border-border bg-background/60 p-3.5 font-sans text-xs font-bold text-foreground outline-none focus:border-accent focus:outline-none sm:flex-1"
							>
								{p1 ? getPlayerName(p1) : 'Select Player 1...'}
								<span class="ml-2 text-xs text-muted-foreground"
									><Icons name="chevron-down" size={16} /></span
								>
							</Select.Trigger>
							<Select.Portal>
								<Select.Content
									class="control-menu z-[1001] w-[var(--bits-select-anchor-width)] max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-1 font-sans text-sm [overflow-wrap:anywhere] shadow-md"
									sideOffset={4}
								>
									<Select.Viewport>
										{#each getAvailablePlayers(p1).filter((p) => String(p.id) !== p2) as p (p.id)}
											<Select.Item
												value={p.id.toString()}
												label={p.name}
												class="control-option cursor-pointer rounded-lg px-3 py-2 text-foreground transition-colors outline-none data-[highlighted]:bg-foreground/10"
											>
												{p.name}
											</Select.Item>
										{/each}
									</Select.Viewport>
								</Select.Content>
							</Select.Portal>
						</Select.Root>
						<span class="font-display font-semibold text-muted-foreground">&</span>
						<Select.Root type="single" value={p2?.toString()} onValueChange={(v) => (p2 = v)}>
							<Select.Trigger
								aria-label={p2 ? `Select Player 2: ${getPlayerName(p2)}` : 'Select Player 2'}
								class="control-field control-select flex w-full cursor-pointer items-center justify-between rounded-xl border border-border bg-background/60 p-3.5 font-sans text-xs font-bold text-foreground outline-none focus:border-accent focus:outline-none sm:flex-1"
							>
								{p2 ? getPlayerName(p2) : 'Select Player 2...'}
								<span class="ml-2 text-xs text-muted-foreground"
									><Icons name="chevron-down" size={16} /></span
								>
							</Select.Trigger>
							<Select.Portal>
								<Select.Content
									class="control-menu z-[1001] w-[var(--bits-select-anchor-width)] max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-1 font-sans text-sm [overflow-wrap:anywhere] shadow-md"
									sideOffset={4}
								>
									<Select.Viewport>
										{#each getAvailablePlayers(p2).filter((p) => String(p.id) !== p1) as p (p.id)}
											<Select.Item
												value={p.id.toString()}
												label={p.name}
												class="control-option cursor-pointer rounded-lg px-3 py-2 text-foreground transition-colors outline-none data-[highlighted]:bg-foreground/10"
											>
												{p.name}
											</Select.Item>
										{/each}
									</Select.Viewport>
								</Select.Content>
							</Select.Portal>
						</Select.Root>
					</div>
					<div class="flex justify-end gap-2.5 pt-2">
						<button
							type="button"
							onclick={() => (isAdding = false)}
							class="control-button control-ghost min-h-11 px-4 py-2 text-xs font-semibold tracking-normal text-muted-foreground transition-colors hover:text-foreground"
						>
							Cancel
						</button>
						<button
							type="button"
							disabled={!p1 || !p2}
							onclick={handleAdd}
							class="control-button control-primary hover:bg-accent-dark rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold tracking-normal text-accent-foreground shadow-md shadow-accent/15 transition-all disabled:pointer-events-none disabled:opacity-50"
						>
							Confirm Pair
						</button>
					</div>
				</div>
			{/if}
		</div>
	{/if}
</div>
