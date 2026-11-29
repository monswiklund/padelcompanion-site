<script lang="ts">
	import './layout.css';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import Header from '$lib/components/Header.svelte';
	import Snackbar from '$lib/components/Snackbar.svelte';
	import Footer from '$lib/components/Footer.svelte';
	import { activeModal, type ModalState } from '$lib/tournament/core/modals';
	import { fade, scale } from 'svelte/transition';
	import { Dialog } from 'bits-ui';

	const { children } = $props();
	const tvMode = $derived(
		browser && page.route.id === '/tournament/session' && page.url.searchParams.get('view') === 'tv'
	);
	let modalVal = $state('');
	let open = $state(false);
	let modal = $state<ModalState | null>(null);

	activeModal.subscribe((value) => {
		modal = value;
		open = Boolean(value?.isOpen);
		if (value?.type === 'input') modalVal = value.initialValue ?? '';
	});

	function handleOpenChange(value: boolean) {
		open = value;
		if (!value) modal?.onDismiss?.();
	}

	function handleConfirm() {
		if (!modal?.onConfirm) return;
		if (modal.type === 'input') modal.onConfirm(modalVal);
		else modal.onConfirm();
	}

	function focusOnMount(node: HTMLInputElement) {
		queueMicrotask(() => node.focus());
	}
</script>

<a class="skip-link" href="#main-content">Skip to content</a>

<div class="flex min-h-dvh flex-col bg-background text-foreground">
	{#if !tvMode}<Header />{/if}
	<main id="main-content" class={tvMode ? 'flex-1' : 'flex-1 pt-[4.5rem]'}>
		{@render children()}
	</main>
	{#if !tvMode}<Footer />{/if}
</div>

<Snackbar />

<Dialog.Root {open} onOpenChange={handleOpenChange}>
	<Dialog.Portal>
		<Dialog.Overlay forceMount>
			{#snippet child({ props, open: isOpen })}
				{#if isOpen}
					<div
						{...props}
						transition:fade={{ duration: 160 }}
						class="fixed inset-0 z-[800] bg-black/35"
					></div>
				{/if}
			{/snippet}
		</Dialog.Overlay>

		<Dialog.Content forceMount>
			{#snippet child({ props, open: isOpen })}
				{#if isOpen}
					<div
						{...props}
						transition:scale={{ duration: 180, start: 0.97 }}
						class="broadcast-panel fixed top-1/2 left-1/2 z-[801] max-h-[min(90dvh,720px)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain p-6 select-none md:p-8"
					>
						<div class="mb-5 flex items-start justify-between gap-4 border-b border-border pb-4">
							<div>
								<Dialog.Title class="font-display text-3xl font-bold text-foreground ">
									{modal?.title}
								</Dialog.Title>
							</div>
						</div>

						{#if modal?.description}
							<Dialog.Description class="mb-4 text-sm leading-relaxed text-muted-foreground">
								{modal.description}
							</Dialog.Description>
						{/if}

						{#if modal?.message}
							<div
								class="mb-6 space-y-2 text-sm leading-relaxed text-muted-foreground md:text-base"
							>
								{modal.message}
							</div>
						{/if}

						{#if modal?.type === 'input'}
							<label class="mb-6 block">
								<span class="data-label mb-2 block text-muted-foreground"
									>{modal.inputLabel || 'Value'}</span
								>
								<input
									type="text"
									enterkeyhint="done"
									bind:value={modalVal}
									placeholder={modal.placeholder || 'Enter value...'}
									class="control-field min-h-12 w-full border border-border bg-background px-4 text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none"
									onkeydown={(event) =>
										event.key === 'Enter' && !event.isComposing && handleConfirm()}
									use:focusOnMount
								/>
							</label>
						{/if}

						{#if modal?.type === 'standings' && modal.standings}
							<div
								class="custom-scrollbar mb-6 max-h-[460px] overflow-y-auto border-y border-border"
							>
								{#each modal.standings as player (`${player.currentRank}-${player.name}`)}
									<div
										class="grid grid-cols-[2.5rem_1fr_auto] items-center gap-3 border-b border-border p-3 last:border-b-0 {player.currentRank <=
										3
											? 'bg-warning/15'
											: ''}"
									>
										<div class="data-value text-center text-lg font-bold">{player.currentRank}</div>
										<div class="font-display text-xl font-bold text-foreground">
											{player.name}
										</div>
										<div class="data-label text-muted-foreground">
											{player.points} pts · {player.played} games
										</div>
									</div>
								{/each}
							</div>
						{/if}

						<div class="mt-2 flex flex-wrap justify-end gap-2 border-t border-border pt-5">
							{#if modal?.type === 'confirm'}
								{#if modal.secondaryText && modal.onSecondary}
									<button
										type="button"
										class="control-button control-secondary min-h-12 border border-border bg-transparent px-5 font-bold text-foreground hover:bg-muted"
										onclick={() => modal?.onSecondary?.()}
									>
										{modal.secondaryText}
									</button>
								{/if}
								<Dialog.Close
									type="button"
									class="control-button control-ghost min-h-12 border border-transparent px-5 font-bold text-muted-foreground hover:bg-muted hover:text-foreground"
								>
									Cancel
								</Dialog.Close>
								<button
									type="button"
									class="control-button min-h-12 px-5 font-bold {modal.isDanger
										? 'control-danger-solid'
										: 'control-primary'}"
									onclick={handleConfirm}
								>
									{modal.confirmText || 'Confirm'}
								</button>
							{:else if modal?.type === 'input'}
								<Dialog.Close
									type="button"
									class="control-button control-ghost min-h-12 border border-transparent px-5 font-bold text-muted-foreground hover:bg-muted"
								>
									Cancel
								</Dialog.Close>
								<button
									type="button"
									class="control-button control-primary min-h-12 bg-accent px-5 font-bold text-accent-foreground"
									onclick={handleConfirm}
								>
									{modal.confirmText || 'Add'}
								</button>
							{:else if modal?.type === 'alert' || modal?.type === 'info' || modal?.type === 'standings'}
								<Dialog.Close
									type="button"
									class="control-button control-primary min-h-12 bg-accent px-6 font-bold text-accent-foreground"
								>
									{modal.type === 'standings' ? 'Done' : 'OK'}
								</Dialog.Close>
							{/if}
						</div>
					</div>
				{/if}
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
