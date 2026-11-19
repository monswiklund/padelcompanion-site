<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	onMount(() => {
		goto('/tournament/generator/', { replaceState: true });
	});
</script>

<svelte:head>
	<title>Padel Tournament Engine | Padel Companion</title>
	<meta
		name="description"
		content="Create Americano, Mexicano, bracket, division, and Winners Court padel tournaments."
	/>
	<link rel="canonical" href="https://padelcompanion.se/tournament/" />
	<meta property="og:type" content="website" />
	<meta property="og:url" content="https://padelcompanion.se/tournament/" />
	<meta property="og:title" content="Padel Tournament Engine | Padel Companion" />
	<meta
		property="og:description"
		content="Create and run padel tournaments directly in your browser."
	/>
	<meta property="og:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
</svelte:head>

<div class="min-h-dvh bg-background px-6 py-32 text-foreground">
	<section class="mx-auto max-w-3xl text-center">
		<p class="production-label mb-5 justify-center text-accent-ink">Padel Companion</p>
		<h1 class="section-heading mx-auto">Padel Tournament Engine</h1>
		<p class="mx-auto mt-6 max-w-xl text-muted-foreground">
			Create Americano, Mexicano, bracket, division, and Winners Court tournaments.
		</p>
		<a
			href="/tournament/generator/"
			class="data-label mt-10 inline-flex min-h-12 items-center bg-accent px-6 py-3 text-accent-foreground"
		>
			Open Tournament Generator
		</a>
	</section>
</div>
