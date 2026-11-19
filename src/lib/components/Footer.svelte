<script lang="ts">
	import { page } from '$app/stores';
	const year = new Date().getFullYear();
	const compact = $derived($page.url.pathname.startsWith('/tournament'));
</script>

<footer class="border-t border-border bg-muted/50">
	<div class="page-shell py-8">
		{#if !compact}
			<div class="grid gap-8 pb-8 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
				<div>
					<a href="/" class="text-lg font-semibold tracking-tight">Padel Companion</a>
					<p class="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
						Less organizing. More time on court.<br />Create rounds, record results and enjoy the
						game.
					</p>
				</div>
				<div>
					<h2 class="mb-3 text-sm font-semibold">Play</h2>
					<div class="grid gap-1 text-sm text-muted-foreground">
						<a class="w-fit py-2 hover:text-foreground" href="/tournament/generator"
							>Create a tournament</a
						><a class="w-fit py-2 hover:text-foreground" href="/tournament/history"
							>Tournament history</a
						><a class="w-fit py-2 hover:text-foreground" href="/support/#android-interest"
							>Android beta access</a
						>
					</div>
				</div>
				<div>
					<h2 class="mb-3 text-sm font-semibold">Need a hand?</h2>
					<div class="grid gap-1 text-sm text-muted-foreground">
						<a class="w-fit py-2 hover:text-foreground" href="/support">Rules & support</a><a
							class="w-fit py-2 hover:text-foreground"
							href="mailto:wiklund.labs@gmail.com">Contact us</a
						>
					</div>
				</div>
			</div>
		{/if}
		<div
			class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-xs text-muted-foreground"
		>
			<p>© {year} Padel Companion</p>
			<div class="flex gap-6">
				<a class="py-2 hover:text-foreground" href="/privacy">Privacy</a><a
					class="py-2 hover:text-foreground"
					href="/terms">Terms</a
				>{#if compact}<a class="py-2 hover:text-foreground" href="/support">Support</a>{/if}
			</div>
		</div>
	</div>
</footer>
