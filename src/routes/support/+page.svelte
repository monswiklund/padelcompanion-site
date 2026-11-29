<script lang="ts">
	import Icons from '$lib/components/Icons.svelte';
	import {
		buildBreadcrumbJsonLd,
		buildFaqJsonLd,
		serializeJsonLd
	} from '$lib/seo/structuredData';
	const FAQ_DATA = [
		{
			category: 'Getting started',
			items: [
				{
					q: 'What is the difference between the website and the app?',
					a: 'The website is a free, no-account tournament generator for organizers. The separate mobile and watch app is for tracking matches, syncing scores to your phone, keeping personal stats, and comparing results with friends.'
				},
				{
					q: 'Do I need an account for the web generator?',
					a: 'No. You can create and run a tournament directly in your browser without signing in.'
				},
				{
					q: 'Where is my web tournament saved?',
					a: 'Tournament progress and local history are stored in the browser on the device you use. You can also export a JSON backup from tournament history.'
				}
			]
		},
		{
			category: 'Tournament desk',
			items: [
				{
					q: 'How do I run an Americano or Mexicano?',
					a: 'Open the Tournament Generator, select the format and scoring rules, add at least four players, and generate the match schedule. Enter results as each round finishes.'
				},
				{
					q: 'Which tournament formats are available?',
					a: 'The web tools cover Americano, Mexicano, fixed teams, Winners Court, division play, and knockout brackets.'
				},
				{
					q: 'Can I name the courts?',
					a: 'Yes. In tournament settings, choose custom court names and enter the labels used at your club.'
				}
			]
		},
		{
			category: 'Mobile & watch app',
			items: [
				{
					q: 'Can I track a match from my watch?',
					a: 'Yes. The companion app is designed for scoring during play on your watch and syncing the match back to your phone.'
				},
				{
					q: 'Is Android available?',
					a: 'Android availability may vary while the product rolls out. Use the Android updates link on the home page or contact us for the current status.'
				}
			]
		}
	];

	let search = $state('');
	let contactName = $state('');
	let contactEmail = $state('');
	let contactSubject = $state('General inquiry');
	let contactMessage = $state('');

	const filteredFaqs = $derived.by(() => {
		const query = search.trim().toLowerCase();
		if (!query) return FAQ_DATA;

		return FAQ_DATA.map((category) => ({
			...category,
			items: category.items.filter(
				(item) => item.q.toLowerCase().includes(query) || item.a.toLowerCase().includes(query)
			)
		})).filter((category) => category.items.length > 0);
	});

	function handleContactSubmit(event: SubmitEvent) {
		event.preventDefault();
		const subject = encodeURIComponent(`Padel Companion support: ${contactSubject}`);
		const body = encodeURIComponent(
			`Name: ${contactName}\nEmail: ${contactEmail}\n\nMessage:\n${contactMessage}`
		);
		window.location.href = `mailto:wiklund.labs@gmail.com?subject=${subject}&body=${body}`;
	}

	const supportStructuredData = [
		buildFaqJsonLd(
			FAQ_DATA.flatMap((category) =>
				category.items.map((item) => ({
					question: item.q,
					answer: item.a
				}))
			)
		),
		buildBreadcrumbJsonLd([
			{ name: 'Home', url: 'https://padelcompanion.se/' },
			{ name: 'Rules & Support', url: 'https://padelcompanion.se/support/' }
		])
	];
</script>

<svelte:head>
	<title>Rules & Support | Padel Companion</title>
	<meta
		name="description"
		content="Get help with the Padel Companion web tournament generator, iPhone &amp; Apple Watch app, Americano &amp; Mexicano formats, and local tournament history."
	/>
	<link rel="canonical" href="https://padelcompanion.se/support/" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Padel Companion" />
	<meta property="og:locale" content="en_US" />
	<meta property="og:url" content="https://padelcompanion.se/support/" />
	<meta property="og:title" content="Rules & Support | Padel Companion" />
	<meta
		property="og:description"
		content="Get help with the Padel Companion web tournament generator, mobile app, match formats, and local tournament history."
	/>
	<meta property="og:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta property="og:image:alt" content="Padel Companion app icon" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Rules & Support | Padel Companion" />
	<meta
		name="twitter:description"
		content="Get help with the Padel Companion web tournament generator, mobile app, match formats, and local tournament history."
	/>
	<meta name="twitter:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta name="twitter:image:alt" content="Padel Companion app icon" />
	{@html '<script type="application/ld+json">' + serializeJsonLd(supportStructuredData) + '<' + '/script>'}
</svelte:head>

<div class="min-h-dvh">
	<header class="border-b border-border bg-card text-foreground">
		<div class="mx-auto max-w-[1200px] px-5 py-16 lg:py-24">
			<div class="grid gap-10 lg:grid-cols-[1fr_24rem] lg:items-end">
				<div>
					<h1 class="section-heading max-w-[12ch]">Keep the matchday moving.</h1>
					<p class="mt-6 max-w-2xl text-lg leading-8 text-muted-foreground">
						Find the short answer, learn the formats, or send the team a message.
					</p>
				</div>
				<label class="block">
					<span class="data-label mb-2 block text-muted-foreground">Search support</span>
					<input
						type="search"
						enterkeyhint="search"
						placeholder="Try “Americano” or “watch”"
						bind:value={search}
						class="control-field min-h-14 w-full border border-border bg-muted px-4 text-foreground placeholder:text-muted-foreground focus:border-[#f0cf4a] focus:outline-none"
					/>
				</label>
			</div>
		</div>
	</header>

	<div class="mx-auto max-w-[1200px] px-5 py-16 lg:py-24">
		<section aria-labelledby="faq-heading">
			<div class="mb-10 grid gap-5 lg:grid-cols-2 lg:items-end">
				<div>
					<h2 id="faq-heading" class="section-heading">Match notes.</h2>
				</div>
				<p class="max-w-xl text-sm leading-6 text-muted-foreground lg:justify-self-end">
					The browser generator and companion app are separate products. Answers below call out
					which one they refer to.
				</p>
			</div>

			{#if filteredFaqs.length}
				<div class="border-x border-t border-border bg-card">
					{#each filteredFaqs as category}
						<div class="grid border-b border-border lg:grid-cols-[15rem_1fr]">
							<h3
								class="data-label border-b border-border bg-muted p-5 text-success lg:border-r lg:border-b-0"
							>
								{category.category}
							</h3>
							<div>
								{#each category.items as item}
									<details class="group border-b border-border last:border-b-0">
										<summary
											class="flex min-h-16 cursor-pointer list-none items-center justify-between gap-5 px-5 py-4 font-display text-xl font-bold marker:content-none sm:px-7 sm:text-2xl"
										>
											{item.q}
											<span
												aria-hidden="true"
												class="data-value text-accent-ink transition-transform group-open:rotate-45"
												><Icons name="plus" size={20} /></span
											>
										</summary>
										<p class="max-w-3xl px-5 pb-6 text-sm leading-7 text-muted-foreground sm:px-7">
											{item.a}
										</p>
									</details>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<div class="border border-border bg-card p-8">
					<p class="font-display text-2xl font-bold">No notes match “{search}”.</p>
					<p class="mt-2 text-sm text-muted-foreground">
						Try a broader search or contact us below.
					</p>
				</div>
			{/if}
		</section>

		<section
			id="contact"
			class="mt-20 border border-foreground bg-card lg:grid lg:grid-cols-[0.72fr_1.28fr]"
		>
			<div
				id="android-interest"
				class="scroll-mt-28 rounded-2xl bg-mint p-6 text-foreground sm:p-8 lg:p-10"
			>
				<h2 class="font-display text-4xl font-bold sm:text-5xl">Still stuck?</h2>
				<p class="mt-5 max-w-sm text-sm leading-7 text-muted-foreground">
					Send the context, format, and what you expected to happen. The form opens your email app,
					so no message is stored on this site.
				</p>
				<p
					class="mt-5 max-w-sm border-t border-border pt-5 text-sm leading-7 text-muted-foreground"
				>
					Looking for Android? Choose <strong class="text-foreground">Android availability</strong>
					in the form to request beta access.
				</p>
				<div class="mt-8 border-t border-border pt-6 text-sm">
					<a class="underline underline-offset-4" href="mailto:wiklund.labs@gmail.com">
						wiklund.labs@gmail.com
					</a>
					<a
						class="mt-4 block underline underline-offset-4"
						href="https://www.instagram.com/padelcompanion/"
						target="_blank"
						rel="noreferrer"
					>
						@padelcompanion
					</a>
				</div>
			</div>

			<form class="grid gap-5 p-6 sm:grid-cols-2 sm:p-8 lg:p-10" onsubmit={handleContactSubmit}>
				<label class="block">
					<span class="data-label mb-2 block text-muted-foreground">Name</span>
					<input
						required
						autocomplete="name"
						bind:value={contactName}
						class="control-field min-h-12 w-full border border-border bg-background px-4 focus:border-accent focus:outline-none"
					/>
				</label>
				<label class="block">
					<span class="data-label mb-2 block text-muted-foreground">Email</span>
					<input
						required
						type="email"
						autocomplete="email"
						bind:value={contactEmail}
						class="control-field min-h-12 w-full border border-border bg-background px-4 focus:border-accent focus:outline-none"
					/>
				</label>
				<label class="block sm:col-span-2">
					<span class="data-label mb-2 block text-muted-foreground">Subject</span>
					<select
						bind:value={contactSubject}
						class="control-field min-h-12 w-full border border-border bg-background px-4 focus:border-accent focus:outline-none"
					>
						<option>General inquiry</option>
						<option>Bug report</option>
						<option>Feature request</option>
						<option>Android availability</option>
					</select>
				</label>
				<label class="block sm:col-span-2">
					<span class="data-label mb-2 block text-muted-foreground">Message</span>
					<textarea
						required
						rows="6"
						bind:value={contactMessage}
						class="control-field w-full resize-y border border-border bg-background p-4 focus:border-accent focus:outline-none"
					></textarea>
				</label>
				<button
					type="submit"
					class="control-button control-primary data-label min-h-14 bg-accent px-5 text-accent-foreground hover:bg-warning hover:text-warning-ink sm:col-span-2"
				>
					Open email with message <Icons name="arrow-right" size={16} />
				</button>
			</form>
		</section>
	</div>
</div>
