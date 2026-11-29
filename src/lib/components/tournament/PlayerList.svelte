<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { onMount, type Snippet } from 'svelte';
	import { StorageService } from '$lib/shared/storage';
	import { cn, showToast } from '$lib/shared/utils';
	import Icons from '../Icons.svelte';
	import { fade, slide, scale } from 'svelte/transition';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { showConfirmModal } from '$lib/tournament/core/modals';
	import Button from '../ui/Button.svelte';

	export type ViewMode = 'list' | 'grid';

	interface Props {
		title?: string;
		singularTitle?: string;
		items: any[];
		onAdd: (name: string) => void;
		onRemove: (index: number) => void;
		onClear?: () => void;
		onImport?: (text: string) => void;
		importTitle?: string;
		importPlaceholder?: string;
		onReorder?: (fromIndex: number, toIndex: number) => void;
		renderActions?: Snippet<[any, number]>;
		hintText?: Snippet;
		maxItems?: number;
		showViewToggle?: boolean;
		defaultView?: ViewMode;
		showDivisions?: boolean;
		onCycleDivision?: (item: any, index: number) => void;
	}

	const {
		title = 'Players',
		singularTitle = 'Player',
		items,
		onAdd,
		onRemove,
		onClear,
		onImport,
		importTitle = 'Import names',
		importPlaceholder = 'Anna\nLisa\nMaja',
		onReorder,
		renderActions,
		hintText,
		maxItems = 128,
		showViewToggle = true,
		defaultView = 'list',
		showDivisions = false,
		onCycleDivision
	}: Props = $props();

	let inputValue = $state('');
	// svelte-ignore state_referenced_locally
	let viewMode = $state<ViewMode>(defaultView);
	let showAll = $state(false);
	let dragIndex = $state<number | null>(null);
	let isImportOpen = $state(false);
	let importValue = $state('');

	let prefersReducedMotion = $state(false);

	onMount(() => {
		prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		viewMode = (StorageService.getItem('player_list_view', defaultView) as ViewMode) || defaultView;
	});

	function handleAdd() {
		const name = inputValue.trim();
		if (!name) return;
		if (items.length >= maxItems) {
			showToast(`Maximum ${maxItems} ${title.toLowerCase()} reached.`, 'warning');
			return;
		}
		if (items.some((item) => item.name.trim().toLowerCase() === name.toLowerCase())) {
			showToast(`${name} is already in the list.`, 'warning');
			return;
		}
		onAdd(name);
		inputValue = '';
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			e.preventDefault();
			handleAdd();
		}
	}

	function toggleView(mode: ViewMode) {
		viewMode = mode;
		StorageService.setItem('player_list_view', mode);
	}

	function submitImport() {
		const text = importValue.trim();
		if (!text || !onImport) return;
		onImport(text);
		importValue = '';
		isImportOpen = false;
	}

	function closeImport() {
		isImportOpen = false;
		importValue = '';
	}

	// Drag and drop handlers
	function handleDragStart(index: number) {
		dragIndex = index;
	}

	function handleDragOver(e: DragEvent) {
		e.preventDefault();
	}

	function handleDrop(index: number) {
		if (dragIndex === null || dragIndex === index) return;
		if (onReorder) onReorder(dragIndex, index);
		dragIndex = null;
	}

	function handleDragEnd() {
		dragIndex = null;
	}

	const DIVISION_CLASSES: Record<string, string> = {
		A: 'text-destructive bg-peach border-border',
		B: 'text-foreground bg-lavender border-border',
		C: 'text-success bg-mint/10 border-success/20',
		D: 'text-warning-ink bg-warning border-border',
		E: 'text-foreground bg-lavender border-border'
	};

	const displayItems = $derived(showAll ? items : items.slice(0, 16));
	const hasMore = $derived(items.length > 16);
</script>

<div class="relative z-10 space-y-4 font-sans select-none">
	<!-- Header -->
	<div class="flex items-center justify-between border-b border-border pb-3">
		<div class="flex items-center gap-3">
			<h3 class="font-display text-sm font-semibold tracking-tight text-foreground">
				{title}
			</h3>
			<div class="group relative">
				<span
					class="border border-border bg-muted px-2 py-0.5 text-xs font-semibold tracking-normal text-foreground transition-colors group-hover:border-accent group-hover:bg-accent group-hover:text-accent-foreground"
				>
					{items.length} ACTIVE
				</span>
			</div>
		</div>

		<div class="flex items-center gap-2">
			{#if onImport}
				<button
					type="button"
					class="control-button control-secondary min-h-12 cursor-pointer border border-border bg-card px-3 text-xs font-semibold tracking-normal text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
					onclick={() => (isImportOpen = true)}
				>
					Import
				</button>
			{/if}
			{#if onClear && items.length > 0}
				<button
					type="button"
					class="control-button control-danger min-h-12 cursor-pointer border border-destructive/30 bg-destructive/5 px-3 text-xs font-semibold tracking-normal text-destructive/70 transition-colors hover:bg-destructive/10 hover:text-destructive"
					onclick={() => {
						showConfirmModal(
							`Clear ${title}`,
							`Remove all ${title.toLowerCase()} from this session?`,
							'Clear All',
							() => {
								if (onClear) onClear();
							},
							true
						);
					}}
				>
					Clear
				</button>
			{/if}
		</div>
	</div>

	<!-- Input Row -->
	<div class="group relative">
		<input
			type="text"
			enterkeyhint="done"
			aria-label={`${singularTitle} name`}
			class="control-field control-entry min-h-12 w-full border border-border bg-card py-3 pr-16 pl-4 text-base font-semibold tracking-wide text-foreground transition-colors placeholder:text-muted-foreground focus:border-accent focus:outline-none"
			placeholder={`ADD ${singularTitle.toUpperCase()} NAME...`}
			bind:value={inputValue}
			onkeydown={handleKeyDown}
			disabled={items.length >= maxItems}
		/>
		<div class="absolute top-1 right-1 bottom-1">
			<Button
				variant="shiny"
				size="sm"
				onclick={handleAdd}
				disabled={!inputValue.trim() || items.length >= maxItems}
				class="h-full rounded-lg px-3.5 text-xs tracking-normal"
			>
				ADD
			</Button>
		</div>
	</div>

	<!-- View Toggle -->
	{#if showViewToggle && items.length > 0}
		<div class="flex items-center justify-end gap-2">
			<span class="text-xs font-semibold tracking-normal text-muted-foreground">Display Mode</span>
			<div class="flex rounded-lg border border-border bg-foreground/5 p-0.5">
				<button
					type="button"
					aria-label="List View"
					class={cn(
						'flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-md p-1 transition-all',
						viewMode === 'list'
							? 'bg-mint text-foreground'
							: 'text-muted-foreground hover:text-foreground'
					)}
					onclick={() => toggleView('list')}
				>
					<Icons name="list" size={16} />
				</button>
				<button
					type="button"
					aria-label="Grid View"
					class={cn(
						'flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-md p-1 transition-all',
						viewMode === 'grid'
							? 'bg-mint text-foreground'
							: 'text-muted-foreground hover:text-foreground'
					)}
					onclick={() => toggleView('grid')}
				>
					<Icons name="grid" size={16} />
				</button>
			</div>
		</div>
	{/if}

	<!-- Items List -->
	<ul
		class={cn(
			'w-full overflow-hidden transition-all duration-300',
			viewMode === 'grid'
				? 'grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3'
				: 'flex flex-col divide-y divide-border border border-border bg-card'
		)}
	>
		{#each displayItems as item, idx (item.id || idx)}
			<li
				animate:flip={{ duration: prefersReducedMotion ? 0 : 220, easing: cubicOut }}
				transition:slide={{ duration: prefersReducedMotion ? 0 : 220 }}
				class={cn(
					'group/item relative flex items-center gap-2 overflow-hidden transition-all duration-300',
					viewMode === 'grid'
						? 'border border-border bg-card px-3 py-1.5 hover:border-foreground hover:bg-muted'
						: 'border-l border-transparent bg-transparent py-2.5 pr-4 pl-3.5 hover:border-l-accent hover:bg-muted',
					dragIndex === idx
						? viewMode === 'grid'
							? 'border-accent opacity-30'
							: 'bg-accent/10 opacity-30'
						: ''
				)}
				draggable={!!onReorder}
				ondragstart={() => handleDragStart(idx)}
				ondragover={handleDragOver}
				ondrop={() => handleDrop(idx)}
				ondragend={handleDragEnd}
			>
				{#if onReorder}
					<span
						aria-hidden="true"
						class="cursor-move text-xs font-semibold tracking-normal text-foreground/20 transition-colors select-none group-hover/item:text-accent-ink"
					>
						<Icons name="grip" size={16} />
					</span>
				{/if}

				<span
					class="w-4 text-xs font-semibold text-muted-foreground transition-colors group-hover/item:text-foreground/60"
				>
					{(idx + 1).toString().padStart(2, '0')}
				</span>

				<div class="mr-2 flex min-w-0 flex-1 items-center gap-2">
					<span class="min-w-0 text-xs font-semibold tracking-normal break-words text-foreground">
						{item.name}
					</span>
					{#if showDivisions}
						<button
							type="button"
							onclick={() => onCycleDivision && onCycleDivision(item, idx)}
							class="control-button control-icon inline-flex h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded border px-1.5 text-xs font-semibold transition-all hover:scale-105 active:scale-95 {DIVISION_CLASSES[
								item.division || 'A'
							] || 'border-white/5 bg-foreground/5 text-foreground/60'}"
							title={`Cycle division for ${item.name} (currently ${item.division || 'A'})`}
							aria-label="Cycle division"
						>
							{item.division || 'A'}
						</button>
					{/if}
				</div>

				{#if renderActions}
					<div class="flex shrink-0 items-center gap-1.5">
						{@render renderActions(item, idx)}
					</div>
				{/if}

				{#if onReorder}
					<div class="flex shrink-0 items-center">
						<button
							type="button"
							aria-label={`Move ${item.name} up`}
							disabled={idx === 0}
							onclick={() => onReorder(idx, idx - 1)}
							class="control-button control-ghost control-icon flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
						>
							<Icons name="chevron-up" size={14} />
						</button>
						<button
							type="button"
							aria-label={`Move ${item.name} down`}
							disabled={idx === items.length - 1}
							onclick={() => onReorder(idx, idx + 1)}
							class="control-button control-ghost control-icon flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
						>
							<Icons name="chevron-down" size={14} />
						</button>
					</div>
				{/if}

				<button
					type="button"
					class="control-button control-danger control-icon flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-md border border-transparent text-muted-foreground transition-all hover:border-destructive/10 hover:bg-destructive/10 hover:text-destructive"
					aria-label={`Remove ${item.name}`}
					onclick={() => onRemove(idx)}
				>
					<Icons name="trash" size={11} />
				</button>

				<div
					class="pointer-events-none absolute inset-0 bg-gradient-to-r from-foreground/[0.01] to-transparent opacity-0 transition-opacity group-hover/item:opacity-100"
				></div>
			</li>
		{/each}
	</ul>

	<!-- Show More/Less -->
	{#if hasMore}
		<button
			type="button"
			class="control-button control-secondary mt-3 min-h-[44px] w-full cursor-pointer rounded-lg border border-border bg-foreground/5 py-2.5 text-center text-xs font-semibold tracking-normal text-muted-foreground transition-all hover:bg-foreground/10 hover:text-foreground"
			onclick={() => (showAll = !showAll)}
		>
			{showAll ? `COLLAPSE ${title.toUpperCase()} LIST` : `EXPAND LIST (+${items.length - 16} MORE)`}
		</button>
	{/if}

	<!-- Hint -->
	{#if hintText}
		<div class="mt-4 rounded-xl border border-border bg-foreground/5 p-3">
			<div class="mb-1 text-xs font-semibold tracking-normal text-accent-ink">Pro Tip</div>
			<div class="text-xs leading-relaxed text-muted-foreground">
				{@render hintText()}
			</div>
		</div>
	{/if}
</div>

<!-- Batch Import Modal -->
<Dialog.Root open={isImportOpen} onOpenChange={(v) => !v && closeImport()}>
	<Dialog.Portal>
		<Dialog.Overlay forceMount>
			{#snippet child({ props, open: isModalOpen })}
				{#if isModalOpen}
					<div
						{...props}
						transition:fade={{ duration: 200 }}
						class="fixed inset-0 z-[800] bg-background/80 backdrop-blur-md"
					></div>
				{/if}
			{/snippet}
		</Dialog.Overlay>
		<Dialog.Content forceMount>
			{#snippet child({ props, open: isModalOpen })}
				{#if isModalOpen}
					<div
						{...props}
						transition:scale={{ duration: 220, start: 0.97, opacity: 0 }}
						class="fixed top-1/2 left-1/2 z-[801] max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-card rounded-xl border border-border bg-popover p-6 shadow-lg md:p-8"
					>
						<Dialog.Title
							class="mb-2 font-display text-2xl font-semibold tracking-normal text-foreground"
						>
							{importTitle}
						</Dialog.Title>
						<p class="mb-6 text-xs font-semibold tracking-normal text-muted-foreground">
							Fast batch entry
						</p>

						<div class="mb-6 space-y-4">
							<label for="batch-import-input" class="sr-only">{importTitle}</label>
							<textarea
								id="batch-import-input"
								aria-label={importTitle}
								class="control-field min-h-[300px] w-full resize-none rounded-xl border border-border bg-foreground/[0.03] p-5 text-base font-semibold tracking-normal text-foreground transition-all placeholder:text-muted-foreground focus:border-accent focus:outline-none md:p-6"
								placeholder={importPlaceholder}
								bind:value={importValue}
							></textarea>
							<p class="text-center text-xs tracking-normal text-muted-foreground">
								Tip: Paste from WhatsApp, Excel or Notes. One name per line.
							</p>
						</div>

						<div class="flex items-center gap-4">
							<Button variant="ghost" size="lg" onclick={closeImport} class="flex-1">Cancel</Button>
							<Button
								variant="shiny"
								size="lg"
								onclick={submitImport}
								disabled={!importValue.trim()}
								class="flex-[2]"
							>
								START IMPORT
							</Button>
						</div>
					</div>
				{/if}
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
