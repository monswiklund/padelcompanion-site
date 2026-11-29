<script lang="ts">
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Icons from '$lib/components/Icons.svelte';
</script>

<div class="relative mx-auto w-full max-w-sm">
	<!-- Spotlight glow behind the stats preview -->
	<div
		class="pointer-events-none absolute inset-0 -z-10 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-400/5 blur-[100px]"
	></div>

	<!-- Main Smartphone Stats Container -->
	<div
		class="relative rounded-[32px] border-4 border-[#27272a] bg-[#121215] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.8),0_0_40px_rgba(56,189,248,0.1)]"
	>
		<!-- Screen Header -->
		<div class="mb-5 flex items-center justify-between border-b border-white/5 pb-3">
			<div class="flex items-center gap-2">
				<div
					class="flex h-6 w-6 items-center justify-center rounded-full border border-sky-400/30 bg-sky-400/10 text-[10px] font-black text-sky-400"
				>
					M
				</div>
				<span class="text-xs font-black tracking-tight text-white">Stats & Progress</span>
			</div>
			<span class="text-[9px] font-black tracking-wider text-muted-foreground uppercase"
				>All Season</span
			>
		</div>

		<!-- Metrics Grid -->
		<div class="mb-5 grid grid-cols-3 gap-2.5">
			<div
				class="rounded-2xl border border-white/5 bg-white/[0.01] p-3 text-center transition-all hover:border-sky-400/20"
			>
				<span class="block text-xl font-black tracking-tight text-sky-400">56</span>
				<span class="text-[8px] font-black tracking-wider text-muted-foreground uppercase"
					>Matches</span
				>
			</div>
			<div
				class="rounded-2xl border border-white/5 bg-white/[0.01] p-3 text-center transition-all hover:border-sky-400/20"
			>
				<span class="block text-xl font-black tracking-tight text-sky-400">67%</span>
				<span class="text-[8px] font-black tracking-wider text-muted-foreground uppercase"
					>Wins</span
				>
			</div>
			<div
				class="rounded-2xl border border-white/5 bg-white/[0.01] p-3 text-center transition-all hover:border-sky-400/20"
			>
				<span class="block text-xl font-black tracking-tight text-sky-400">#24</span>
				<span class="text-[8px] font-black tracking-wider text-muted-foreground uppercase"
					>Ranking</span
				>
			</div>
		</div>

		<!-- Progress Chart -->
		<div class="mb-5 rounded-2xl border border-white/5 bg-white/[0.02] p-4">
			<div class="mb-4 flex items-center justify-between">
				<span class="text-[9px] font-black tracking-wider text-muted-foreground uppercase"
					>Form Trend (Winrate %)</span
				>
				<span class="text-[9px] font-black text-sky-400">+12% this month</span>
			</div>
			<div class="flex h-24 items-end justify-between gap-2.5">
				{#each [40, 52, 45, 68, 58, 75, 67] as h, i}
					<div class="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
						<div
							style="height: {h}%"
							class="w-full rounded-t-[3px] bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.2)] transition-all duration-700"
						></div>
						<span class="text-[8px] font-bold text-white/30 uppercase">W.{18 + i}</span>
					</div>
				{/each}
			</div>
		</div>

		<!-- Two Sub Cards: Utmaningar & Achievements -->
		<div class="space-y-2.5">
			<!-- Utmaningar -->
			<div class="flex items-center gap-3.5 rounded-2xl border border-white/5 bg-[#18181b] p-3">
				<div
					class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/20 bg-amber-400/10 text-amber-400"
				>
					<Icons name="calendar" class="h-5 w-5" />
				</div>
				<div class="min-w-0 flex-1">
					<div class="flex items-center justify-between">
						<span class="text-xs leading-tight font-black text-white">Weekly Challenge</span>
						<span class="text-[9px] font-bold text-amber-400">2 / 3</span>
					</div>
					<p class="mt-0.5 truncate text-[9px] text-zinc-400">
						Play three matches in a tournament.
					</p>
				</div>
			</div>

			<!-- Achievements -->
			<div class="flex items-center gap-3.5 rounded-2xl border border-white/5 bg-[#18181b] p-3">
				<div
					class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-400/20 bg-purple-400/10 text-purple-400"
				>
					<Icons name="crown" class="h-5 w-5" />
				</div>
				<div class="min-w-0 flex-1">
					<div class="flex items-center justify-between">
						<span class="text-xs leading-tight font-black text-white">Achievements</span>
						<span
							class="rounded border border-purple-400/20 bg-purple-400/10 px-1 text-[8px] font-black text-purple-400 uppercase"
							>9/12</span
						>
					</div>
					<p class="mt-0.5 truncate text-[9px] text-zinc-400">
						Win 5 Winners Court matches in a row.
					</p>
				</div>
			</div>
		</div>
	</div>
</div>
