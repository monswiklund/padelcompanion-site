<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '$lib/shared/utils';

	interface Props {
		children: Snippet;
		variant?: 'default' | 'hover' | 'active' | 'premium';
		padding?: 'none' | 'sm' | 'md' | 'lg';
		withNoise?: boolean;
		class?: string;
		[key: string]: any;
	}

	const {
		children,
		variant = 'default',
		padding = 'md',
		withNoise = false,
		class: klass = '',
		...props
	}: Props = $props();

	const variants = {
		default: 'broadcast-panel',
		premium: 'broadcast-panel',
		hover: 'broadcast-panel hover-lift hover:border-foreground',
		active: 'rounded-2xl border border-accent bg-mint '
	};

	const paddingClasses = {
		none: 'p-0',
		sm: 'p-4',
		md: 'p-6 md:p-8',
		lg: 'p-8 md:p-12'
	};
</script>

<div
	class={cn(
		'relative overflow-hidden transition-colors duration-150',
		variants[variant],
		paddingClasses[padding],
		withNoise && 'noise',
		klass
	)}
	{...props}
>
	<div>
		{@render children()}
	</div>
</div>
