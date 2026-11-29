<script lang="ts">
	import Icons from '$lib/components/Icons.svelte';
	import { fade } from 'svelte/transition';

	let activeTab = $state<'home' | 'history' | 'players' | 'insights'>('home');

	const playersList = [
		{ name: 'Mans', avatar: 'M', stat: 'Level 6.5 · 512 Wins' },
		{ name: 'Marcus', avatar: 'M', stat: 'Level 5.0 · 412 Wins' },
		{ name: 'Anna', avatar: 'A', stat: 'Level 4.5 · 285 Wins' },
		{ name: 'David', avatar: 'D', stat: 'Level 4.0 · 156 Wins' }
	];
</script>

<div
	class="relative z-10 flex h-[480px] w-[240px] flex-col rounded-[32px] border-[4px] border-[#27272a] bg-[#121215] shadow-[0_0_0_2px_#09090b,0_20px_50px_rgba(0,0,0,0.8),0_0_60px_rgba(56,189,248,0.15)] md:h-[600px] md:w-[300px] md:rounded-[40px] md:border-5"
>
	<!-- Side Buttons -->
	<div
		class="absolute top-[100px] -right-[6px] -z-10 h-[60px] w-[3px] rounded-r-[2px] bg-[#27272a]"
	></div>
	<div class="absolute top-[90px] -left-[6px] -z-10">
		<div class="mb-[10px] h-[40px] w-[3px] rounded-l-[2px] bg-[#27272a]"></div>
		<div class="h-[40px] w-[3px] rounded-l-[2px] bg-[#27272a]"></div>
	</div>

	<div
		class="relative flex h-full w-full flex-col overflow-hidden rounded-[28px] bg-black md:rounded-[36px]"
	>
		<!-- Dynamic Island -->
		<div
			class="absolute top-[10px] left-1/2 z-[100] h-[22px] w-[80px] -translate-x-1/2 rounded-[20px] border border-white/5 bg-[#121215] shadow-md"
		></div>

		<!-- Status Bar -->
		<div
			class="z-10 flex justify-between px-6 pt-[14px] text-[10px] font-bold text-white opacity-85 select-none"
		>
			<span>09:41</span>
			<div class="flex items-center gap-1">
				<Icons name="globe" class="h-3 w-3 opacity-70" />
				<div class="h-2 w-3 rounded-[2px] bg-white/80"></div>
			</div>
		</div>

		<!-- Screen Content Area -->
		<div class="custom-scrollbar flex-1 overflow-y-auto px-5 pt-4 pb-20 select-none">
			{#key activeTab}
				<div in:fade={{ duration: 150 }} class="space-y-4 pt-1">
					{#if activeTab === 'home'}
						<div class="flex items-center justify-between">
							<div class="text-left">
								<span class="text-[9px] font-black tracking-widest text-sky-400 uppercase"
									>Padel Companion</span
								>
								<h3 class="text-base leading-tight font-black text-white">Hey Mans! 👋</h3>
							</div>
							<div
								class="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-xs font-black text-sky-400"
							>
								M
							</div>
						</div>

						<!-- Banner card for Americano -->
						<div class="flex flex-col gap-2">
							<span
								class="text-left text-[9px] font-black tracking-wider text-muted-foreground uppercase"
								>Recommended Format</span
							>
							<button
								class="relative flex cursor-pointer flex-col gap-2.5 overflow-hidden rounded-2xl border border-sky-400/30 bg-gradient-to-br from-[#18181b] to-[#121215] p-4 text-left shadow-[0_4px_20px_rgba(56,189,248,0.1)] transition-all hover:border-sky-400/50 active:scale-95"
							>
								<div
									class="absolute -right-6 -bottom-6 h-20 w-20 rounded-full bg-sky-400/5 blur-xl"
								></div>
								<div class="flex w-full items-center justify-between">
									<span
										class="rounded border border-sky-400/20 bg-sky-400/10 px-2 py-0.5 text-[8px] font-black tracking-wider text-sky-400 uppercase"
										>Popular</span
									>
									<Icons name="trophy" class="h-4.5 w-4.5 text-sky-400" />
								</div>
								<div>
									<h4 class="text-sm font-black text-white">Americano</h4>
									<p class="mt-0.5 text-[9px] text-zinc-400">
										Play with rotating partners and count every point. A fair and exciting
										matchmaking system.
									</p>
								</div>
								<div class="mt-1 flex items-center gap-1.5 text-[9px] font-bold text-sky-400">
									<span>Start tournament now</span>
									<span><Icons name="arrow-right" size={16} /></span>
								</div>
							</button>
						</div>

						<!-- More Formats list -->
						<div class="flex flex-col gap-2">
							<span
								class="text-left text-[9px] font-black tracking-wider text-muted-foreground uppercase"
								>More Formats</span
							>

							<!-- Mexicano -->
							<button
								class="flex cursor-pointer items-center justify-between rounded-xl border border-white/5 bg-[#18181b] p-3 text-left transition-all hover:bg-white/[0.03]"
							>
								<div class="flex items-center gap-3">
									<div
										class="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/20 bg-amber-400/10 text-amber-400"
									>
										<Icons name="users" class="h-4 w-4" />
									</div>
									<div class="flex flex-col">
										<span class="text-xs font-bold text-white">Mexicano</span>
										<span class="text-[9px] text-muted-foreground"
											>Matchmaking based on standings</span
										>
									</div>
								</div>
								<span class="text-xs text-muted-foreground">›</span>
							</button>

							<!-- Winners Court -->
							<button
								class="flex cursor-pointer items-center justify-between rounded-xl border border-white/5 bg-[#18181b] p-3 text-left transition-all hover:bg-white/[0.03]"
							>
								<div class="flex items-center gap-3">
									<div
										class="flex h-7 w-7 items-center justify-center rounded-lg border border-purple-400/20 bg-purple-400/10 text-purple-400"
									>
										<Icons name="crown" class="h-4 w-4" />
									</div>
									<div class="flex flex-col">
										<span class="text-xs font-bold text-white">Winner's Court</span>
										<span class="text-[9px] text-muted-foreground"
											>Climb your way to center court</span
										>
									</div>
								</div>
								<span class="text-xs text-muted-foreground">›</span>
							</button>
						</div>
					{:else if activeTab === 'history'}
						<h4 class="mb-1 text-left text-xs font-black tracking-wider text-white uppercase">
							Match History
						</h4>

						<div
							class="flex flex-col gap-2 rounded-xl border border-white/5 bg-[#18181b] p-3 text-left shadow-md"
						>
							<div class="flex items-center justify-between text-[9px] text-zinc-400">
								<span>Yesterday, 18:30</span>
								<span
									class="rounded border border-emerald-400/20 bg-emerald-400/10 px-1.5 py-0.5 text-[8px] font-black text-emerald-400"
									>WIN</span
								>
							</div>
							<div class="flex items-baseline gap-1 text-lg leading-none font-black text-white">
								24 - 16
								<span class="text-[9px] font-normal text-muted-foreground">pts</span>
							</div>
							<div class="text-[9px] text-muted-foreground">Played as Americano</div>
						</div>

						<div
							class="flex flex-col gap-2 rounded-xl border border-white/5 bg-[#18181b] p-3 text-left shadow-md"
						>
							<div class="flex items-center justify-between text-[9px] text-zinc-400">
								<span>Jul 2, 19:45</span>
								<span
									class="rounded border border-amber-400/20 bg-amber-400/10 px-1.5 py-0.5 text-[8px] font-black text-amber-400"
									>DRAW</span
								>
							</div>
							<div class="flex items-baseline gap-1 text-lg leading-none font-black text-white">
								12 - 12
								<span class="text-[9px] font-normal text-muted-foreground">pts</span>
							</div>
							<div class="text-[9px] text-muted-foreground">Played as Mexicano</div>
						</div>
					{:else if activeTab === 'players'}
						<h4 class="mb-1 text-left text-xs font-black tracking-wider text-white uppercase">
							Nearby Players
						</h4>
						<div class="flex flex-col gap-2 text-left">
							{#each playersList as player}
								<div
									class="flex items-center gap-3 rounded-xl border border-white/5 bg-[#18181b] p-2.5 shadow-sm"
								>
									<div
										class="flex h-7 w-7 items-center justify-center rounded-full bg-sky-400 text-[10px] font-black text-zinc-950"
									>
										{player.avatar}
									</div>
									<div class="flex flex-col">
										<span class="text-xs font-bold text-white">{player.name}</span>
										<span class="text-[9px] leading-none text-muted-foreground">{player.stat}</span>
									</div>
								</div>
							{/each}
						</div>
					{:else if activeTab === 'insights'}
						<h4 class="mb-1 text-left text-xs font-black tracking-wider text-white uppercase">
							Stats & Insights
						</h4>
						<div class="grid grid-cols-2 gap-2 text-left">
							<div class="rounded-xl border border-white/5 bg-[#18181b] p-2.5 text-center">
								<span class="block text-base font-black text-sky-400">67%</span>
								<span class="text-[8px] font-bold text-muted-foreground uppercase">Wins</span>
							</div>
							<div class="rounded-xl border border-white/5 bg-[#18181b] p-2.5 text-center">
								<span class="block text-base font-black text-sky-400">#24</span>
								<span class="text-[8px] font-bold text-muted-foreground uppercase">Ranking</span>
							</div>
						</div>

						<!-- Miniature chart -->
						<div class="mt-1 rounded-xl border border-white/5 bg-white/[0.02] p-2.5 text-left">
							<span class="mb-2 block text-[8px] font-black text-muted-foreground uppercase"
								>Form Trend</span
							>
							<div class="flex h-14 items-end justify-between gap-1">
								{#each [35, 60, 48, 85, 67, 95] as h}
									<div
										style="height: {h}%"
										class="flex-1 rounded-t-[2px] bg-[#38bdf8] shadow-[0_0_10px_rgba(56,189,248,0.2)]"
									></div>
								{/each}
							</div>
						</div>
					{/if}
				</div>
			{/key}
		</div>

		<!-- Bottom Navigation Bar -->
		<div
			class="z-10 flex h-[50px] items-center justify-around border-t border-white/10 bg-[#18181b] px-1 pb-1 select-none"
		>
			<button
				onclick={() => (activeTab = 'home')}
				class="flex h-[44px] w-[44px] cursor-pointer flex-col items-center justify-center gap-1 py-1 text-[8px] font-black uppercase transition-colors
					{activeTab === 'home' ? 'text-sky-400' : 'text-muted-foreground hover:text-white'}"
			>
				<Icons name="home" class="h-4.5 w-4.5" />
				Home
			</button>
			<button
				onclick={() => (activeTab = 'history')}
				class="flex h-[44px] w-[44px] cursor-pointer flex-col items-center justify-center gap-1 py-1 text-[8px] font-black uppercase transition-colors
					{activeTab === 'history' ? 'text-sky-400' : 'text-muted-foreground hover:text-white'}"
			>
				<Icons name="history" class="h-4.5 w-4.5" />
				History
			</button>
			<button
				onclick={() => (activeTab = 'players')}
				class="flex h-[44px] w-[44px] cursor-pointer flex-col items-center justify-center gap-1 py-1 text-[8px] font-black uppercase transition-colors
					{activeTab === 'players' ? 'text-sky-400' : 'text-muted-foreground hover:text-white'}"
			>
				<Icons name="users" class="h-4.5 w-4.5" />
				Players
			</button>
			<button
				onclick={() => (activeTab = 'insights')}
				class="flex h-[44px] w-[44px] cursor-pointer flex-col items-center justify-center gap-1 py-1 text-[8px] font-black uppercase transition-colors
					{activeTab === 'insights' ? 'text-sky-400' : 'text-muted-foreground hover:text-white'}"
			>
				<Icons name="barchart" class="h-4.5 w-4.5" />
				Stats
			</button>
		</div>
	</div>
</div>
