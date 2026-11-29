<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '$lib/shared/utils';

	type Variant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'shiny' | 'glass';
	type Size = 'sm' | 'md' | 'lg';

	interface Props {
		href?: string;
		variant?: Variant;
		size?: Size;
		type?: 'button' | 'submit' | 'reset';
		disabled?: boolean;
		'aria-busy'?: boolean;
		onclick?: (e: MouseEvent) => void;
		class?: string;
		children: Snippet;
		target?: string;
		rel?: string;
		fullWidth?: boolean;
	}

	const {
		href,
		variant = 'primary',
		size = 'md',
		type = 'button',
		disabled = false,
		'aria-busy': busy,
		onclick,
		class: klass = '',
		children,
		target,
		rel,
		fullWidth = false
	}: Props = $props();

	const base =
		'control-button relative inline-flex items-center justify-center gap-2 cursor-pointer select-none';

	const variants: Record<Variant, string> = {
		primary: 'control-primary',
		secondary: 'control-secondary',
		accent: 'control-primary',
		ghost: 'control-ghost',
		shiny: 'control-primary',
		glass: 'control-secondary'
	};

	const sizes: Record<Size, string> = {
		sm: 'control-sm',
		md: 'control-md',
		lg: 'control-lg'
	};

	const cls = $derived(cn(base, variants[variant], sizes[size], fullWidth && 'w-full', klass));
</script>

{#if href}
	<a {href} class={cls} {target} {rel}>
		{@render children()}
	</a>
{:else}
	<button {type} {disabled} aria-busy={busy} {onclick} class={cls}>
		{@render children()}
	</button>
{/if}
