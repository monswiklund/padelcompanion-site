<script lang="ts">
	import { onMount } from 'svelte';
	import { StorageService } from '$lib/shared/storage';

	let { courtView = $bindable(false) }: { courtView?: boolean } = $props();
	const key = 'match-court-view';
	onMount(() => {
		courtView = StorageService.getItem<boolean>(key, false) === true;
	});
	function select(value: boolean) {
		courtView = value;
		StorageService.setItem(key, value);
	}
</script>

<div role="group" aria-label="Match view" class="view-switch">
	{#each ['Minimal', 'Court view'] as label, i}
		<button
			type="button"
			aria-pressed={courtView === Boolean(i)}
			onclick={() => select(Boolean(i))}
		>
			<svg
				aria-hidden="true"
				viewBox="0 0 24 16"
				fill="none"
				stroke="currentColor"
				stroke-width="1.6"
			>
				{#if i}<rect x="1" y="1" width="22" height="14" rx="1" /><path
						d="M12 1v14M5 1v14M19 1v14M5 8h14"
					/>
				{:else}<path d="M2 4h15m2 0h3M2 12h15m2 0h3" />{/if}
			</svg>{label}
		</button>
	{/each}
</div>

<style>
	.view-switch {
		display: inline-flex;
		width: fit-content;
		max-width: 100%;
		padding: 3px;
		gap: 2px;
		border: 1px solid var(--border);
		border-radius: 0.55rem;
		background: var(--card);
	}
	button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.45rem;
		min-height: 44px;
		padding: 0.35rem 0.8rem;
		border-radius: 0.35rem;
		font-size: 0.875rem;
		font-weight: 650;
		cursor: pointer;
	}
	button[aria-pressed='true'] {
		background: var(--foreground);
		color: var(--background);
	}
	button[aria-pressed='false']:hover {
		background: var(--muted);
	}
	svg {
		width: 1.25rem;
	}
</style>
