<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { buildBreadcrumbJsonLd, serializeJsonLd } from '$lib/seo/structuredData';

	const breadcrumbJsonLd = buildBreadcrumbJsonLd([
		{ name: 'Home', url: 'https://padelcompanion.se/' },
		{ name: 'Tournament Engine', url: 'https://padelcompanion.se/tournament/' }
	]);

	onMount(() => {
		goto('/tournament/generator/', { replaceState: true });
	});
</script>

<svelte:head>
	<title>Padel Tournament Engine | Padel Companion</title>
	<meta
		name="description"
		content="Create and run Americano, Mexicano, Winners Court, division, and knockout bracket padel tournaments directly in your browser."
	/>
	<link rel="canonical" href="https://padelcompanion.se/tournament/" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Padel Companion" />
	<meta property="og:locale" content="en_US" />
	<meta property="og:url" content="https://padelcompanion.se/tournament/" />
	<meta property="og:title" content="Padel Tournament Engine | Padel Companion" />
	<meta
		property="og:description"
		content="Create and run Americano, Mexicano, Winners Court, division, and knockout bracket padel tournaments directly in your browser."
	/>
	<meta property="og:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta property="og:image:alt" content="Padel Companion app icon" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Padel Tournament Engine | Padel Companion" />
	<meta
		name="twitter:description"
		content="Create and run Americano, Mexicano, Winners Court, division, and knockout bracket padel tournaments directly in your browser."
	/>
	<meta name="twitter:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta name="twitter:image:alt" content="Padel Companion app icon" />
	{@html '<script type="application/ld+json">' + serializeJsonLd(breadcrumbJsonLd) + '<' + '/script>'}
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
