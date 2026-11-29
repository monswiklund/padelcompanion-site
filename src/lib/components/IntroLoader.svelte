<script lang="ts">
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';

	interface Props {
		onComplete?: () => void;
	}

	let { onComplete }: Props = $props();
	let visible = $state(true);
	let progress = $state(0);
	let textRevealed = $state(false);

	onMount(() => {
		// Respect reduced motion
		const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (prefersReduced) {
			visible = false;
			if (onComplete) onComplete();
			return;
		}

		window.scrollTo(0, 0);

		// Animate wordmark reveal
		setTimeout(() => {
			textRevealed = true;
		}, 120);

		// Progress bar animation
		const startTime = performance.now();
		const duration = 1280;

		function updateProgress(now: number) {
			const elapsed = now - startTime;
			const p = Math.min(1, elapsed / duration);
			progress = Math.floor(p * 100);
			if (p < 1) {
				requestAnimationFrame(updateProgress);
			} else {
				// Finish loader and curtain exit
				setTimeout(() => {
					visible = false;
					if (onComplete) onComplete();
				}, 200);
			}
		}

		requestAnimationFrame(updateProgress);
	});
</script>

{#if visible}
	<div
		transition:fade={{ duration: 600 }}
		class="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-[#071014] text-[#f5f7f8] select-none"
	>
		<!-- Branded Mark & Wordmark -->
		<div class="mb-8 flex flex-col items-center gap-4 text-center">
			<div
				class="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/5 shadow-2xl"
			>
				<!-- Custom CSS court line brand emblem -->
				<div class="absolute inset-2 rounded-lg border border-accent/40"></div>
				<div
					class="absolute h-full w-[1px] bg-gradient-to-b from-transparent via-[#007AFF] to-transparent"
				></div>
				<div class="h-2 w-2 rounded-full bg-accent"></div>
			</div>

			<div class="overflow-hidden">
				<h1
					class="font-display text-2xl font-semibold tracking-normal transition-transform duration-700 ease-out"
					style="transform: translateY({textRevealed ? '0%' : '110%'})"
				>
					PADEL<span class="text-accent-ink">COMPANION</span>
				</h1>
			</div>
		</div>

		<!-- Progress Bar Track -->
		<div class="h-[2px] w-48 overflow-hidden rounded-full bg-white/10">
			<div
				class="h-full bg-gradient-to-r from-[#007AFF] via-[#5790e6] to-[#007AFF] transition-all duration-150 ease-out"
				style="width: {progress}%"
			></div>
		</div>

		<span class="mt-3 font-display text-xs font-bold tracking-normal text-white/40">
			{progress}%
		</span>
	</div>
{/if}
