<script lang="ts">
	import Icons from '$lib/components/Icons.svelte';
	import type { Snippet } from 'svelte';
	import { cn } from '$lib/shared/utils';

	interface Props {
		type?: 'info' | 'warning' | 'success' | 'accent';
		children: Snippet;
		class?: string;
	}

	const { type = 'info', children, class: className = '' }: Props = $props();

	const styles = {
		info: 'bg-muted border-border text-muted-foreground',
		warning: 'bg-peach border-border text-warning-ink',
		success: 'bg-success/10 border-success/20 text-success',
		accent: 'bg-accent/10 border-accent/20 text-accent-ink'
	};
</script>

<div
	class={cn(
		'flex items-start gap-4 rounded-2xl border px-6 py-4 text-xs font-semibold tracking-normal  backdrop-blur-md transition-all',
		styles[type],
		className
	)}
>
	<div class="mt-0.5 shrink-0">
		{#if type === 'info'}
			<Icons name="info" size={16} />
		{:else if type === 'success'}
			<Icons name="check" size={16} />
		{:else}
			<Icons name="warning" size={16} />
		{/if}
	</div>
	<div class="flex-1 leading-relaxed">
		{@render children()}
	</div>
</div>
