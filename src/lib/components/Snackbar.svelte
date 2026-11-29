<script lang="ts">
	import Icons from './Icons.svelte';
	import { notification } from '$lib/shared/utils';

	const icons = {
		success: 'check',
		error: 'warning',
		warning: 'warning',
		info: 'info',
		default: 'info'
	} as const;
	let hovered = $state(false);
	let focused = $state(false);

	$effect(() => {
		const item = $notification;
		if (!item || item.duration <= 0 || hovered || focused) return;
		const timer = setTimeout(() => notification.set(null), item.duration);
		return () => clearTimeout(timer);
	});

	function dismiss() {
		notification.set(null);
		hovered = false;
		focused = false;
	}
</script>

<svelte:window
	onkeydown={(event) => {
		if (
			event.key === 'Escape' &&
			$notification?.dismissible &&
			!document.querySelector('dialog[open], [role="dialog"]')
		)
			dismiss();
	}}
/>

<div class="snackbar-position">
	{#each ['status', 'alert'] as role}
		<div {role} aria-atomic="true">
			{#if $notification && role === ($notification.type === 'error' ? 'alert' : 'status')}
				<div
					class="toast"
					role="group"
					class:warning={$notification.type === 'warning'}
					class:error={$notification.type === 'error'}
					onpointerenter={(event) => (hovered = event.pointerType === 'mouse')}
					onpointerleave={() => (hovered = false)}
					onfocusin={() => (focused = true)}
					onfocusout={() => (focused = false)}
				>
					<span class="toast-icon"><Icons name={icons[$notification.type]} size={18} /></span>
					<div class="copy">
						<strong>{$notification.message}</strong>
						{#if $notification.detail}<span>{$notification.detail}</span>{/if}
					</div>
					{#if $notification.dismissible}
						<button
							type="button"
							aria-label="Close notification"
							title="Close notification"
							onclick={dismiss}><Icons name="x" size={18} /></button
						>
					{/if}
				</div>
			{/if}
		</div>
	{/each}
</div>

<style>
	.snackbar-position {
		position: fixed;
		z-index: 600;
		inset-block-start: calc(4.5rem + 0.5rem + env(safe-area-inset-top));
		inset-inline: 0;
		width: min(32rem, calc(100% - 1.5rem));
		margin-inline: auto;
		pointer-events: none;
	}
	.toast {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.5rem 0.5rem 0.5rem 1rem;
		min-height: 3.5rem;
		border-radius: var(--control-radius);
		background: var(--primary);
		color: var(--primary-foreground);
		box-shadow: 0 3px 12px #0002;
		pointer-events: auto;
	}
	.toast.warning {
		background: var(--warning);
		color: var(--warning-foreground);
	}
	.toast.error {
		background: var(--destructive);
		color: var(--destructive-foreground);
	}
	.toast-icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		border: 1.5px solid currentColor;
		border-radius: 50%;
	}
	.copy {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.copy strong,
	.copy span {
		display: block;
	}
	.copy strong {
		font-size: 1rem;
		line-height: 1.3;
	}
	.copy span {
		font-size: 0.875rem;
		margin-top: 0.125rem;
	}
	button {
		display: grid;
		place-items: center;
		min-width: 44px;
		min-height: 44px;
		border-radius: var(--control-radius);
	}
	button:hover {
		background: color-mix(in srgb, currentColor 10%, transparent);
	}
	button:focus-visible {
		outline: 2px solid currentColor;
	}
</style>
