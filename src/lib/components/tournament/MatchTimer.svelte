<script lang="ts">
	import Icons from '$lib/components/Icons.svelte';
	import { onDestroy } from 'svelte';
	import { tournament } from '$lib/stores/tournament.svelte';
	import { showToast } from '$lib/shared/utils';
	import { showConfirmModal } from '$lib/tournament/core/modals';

	const timer = $derived(tournament.state.timer);
	const scoringMode = $derived(tournament.state.scoringMode);
	const roundStartedAt = $derived(tournament.state.roundStartedAt);
	const sessionStartedAt = $derived(tournament.state.sessionStartedAt);
	const isTimed = $derived(scoringMode === 'time');

	let roundSeconds = $state(0);
	let totalSeconds = $state(0);
	let intervalId: ReturnType<typeof setInterval> | null = null;
	let flashTimeoutId: ReturnType<typeof setTimeout> | null = null;
	let audioCtx: AudioContext | null = null;
	let lastBeepSecond = -1;

	function computeTimedRemaining(now: number): number {
		if (timer.isRunning && timer.endsAt != null) {
			return Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
		}
		return Math.max(0, timer.remainingSeconds ?? 0);
	}

	function syncClocks() {
		const now = Date.now();
		if (sessionStartedAt) {
			totalSeconds = Math.max(0, Math.floor((now - sessionStartedAt) / 1000));
		}

		if (isTimed) {
			const next = computeTimedRemaining(now);
			roundSeconds = next;
			if (timer.isRunning && timer.status !== 'completed') {
				if (next <= 0) {
					handleComplete();
				} else if (next <= 3 && next !== lastBeepSecond) {
					lastBeepSecond = next;
					void playBeep(440, 0.2);
				}
			}
		} else if (roundStartedAt && (timer.isRunning || timer.status !== 'paused')) {
			roundSeconds = Math.max(0, Math.floor((now - roundStartedAt) / 1000));
		}
	}

	$effect(() => {
		// Track reactive dependencies so local clocks stay in sync with store updates.
		void timer.isRunning;
		void timer.status;
		void timer.remainingSeconds;
		void timer.endsAt;
		void isTimed;
		void roundStartedAt;
		void sessionStartedAt;
		syncClocks();
	});

	$effect(() => {
		if (typeof document === 'undefined') return;
		const onVisibilityChange = () => {
			if (document.visibilityState === 'visible') {
				syncClocks();
			}
		};
		document.addEventListener('visibilitychange', onVisibilityChange);

		if (timer.isRunning && timer.status !== 'completed') {
			intervalId = setInterval(() => {
				syncClocks();
			}, 1000);
		}

		return () => {
			document.removeEventListener('visibilitychange', onVisibilityChange);
			if (intervalId) {
				clearInterval(intervalId);
				intervalId = null;
			}
		};
	});

	onDestroy(() => {
		if (intervalId) clearInterval(intervalId);
		if (flashTimeoutId) clearTimeout(flashTimeoutId);
		if (typeof document !== 'undefined') {
			document.body.classList.remove('timer-finished-flash');
		}
		if (audioCtx && audioCtx.state !== 'closed') {
			void audioCtx.close().catch(() => {});
		}
	});

	function handleComplete() {
		lastBeepSecond = -1;
		tournament.updateTimer({
			isRunning: false,
			status: 'completed',
			remainingSeconds: 0,
			endsAt: null
		});
		void playBeep(880, 1.0);
		showToast('Round time is up', 'info');
		document.body.classList.add('timer-finished-flash');
		if (flashTimeoutId) clearTimeout(flashTimeoutId);
		flashTimeoutId = setTimeout(() => document.body.classList.remove('timer-finished-flash'), 1000);
	}

	function toggleStart() {
		if (timer.isRunning) {
			const remaining = isTimed ? computeTimedRemaining(Date.now()) : timer.remainingSeconds;
			tournament.updateTimer({
				isRunning: false,
				status: 'paused',
				remainingSeconds: remaining,
				endsAt: null
			});
			return;
		}

		lastBeepSecond = -1;
		if (isTimed) {
			const shouldReset =
				timer.status === 'completed' || timer.remainingSeconds <= 0 || roundSeconds <= 0;
			const startSeconds = shouldReset ? timer.duration * 60 : roundSeconds;
			roundSeconds = startSeconds;
			tournament.updateTimer({
				isRunning: true,
				status: 'running',
				remainingSeconds: startSeconds,
				endsAt: Date.now() + startSeconds * 1000
			});
		} else {
			tournament.updateTimer({
				isRunning: true,
				status: 'running',
				endsAt: null
			});
		}
		void playBeep(880, 0.1);
	}

	function resetRound() {
		showConfirmModal(
			'Reset round clock?',
			isTimed
				? 'Return the countdown to its starting time?'
				: 'Start counting this round from zero?',
			'Reset clock',
			() => {
				lastBeepSecond = -1;
				if (isTimed) {
					const seconds = timer.duration * 60;
					tournament.updateTimer({
						isRunning: false,
						status: 'idle',
						remainingSeconds: seconds,
						endsAt: null
					});
				} else {
					tournament.updateField('roundStartedAt', Date.now());
					roundSeconds = 0;
				}
				showToast('Round clock reset', 'success');
			}
		);
	}

	function formatTime(secs: number) {
		const h = Math.floor(secs / 3600);
		const m = Math.floor((secs % 3600) / 60);
		const s = Math.floor(secs % 60);
		const timeStr = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
		return h > 0 ? `${h}:${timeStr}` : timeStr;
	}

	async function playBeep(freq: number, dur: number) {
		try {
			const AudioCtx =
				window.AudioContext ||
				(window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
			if (!audioCtx || audioCtx.state === 'closed') {
				audioCtx = new AudioCtx();
			}
			if (audioCtx.state === 'suspended') {
				await audioCtx.resume();
			}
			const osc = audioCtx.createOscillator();
			const gain = audioCtx.createGain();
			osc.type = 'sine';
			osc.frequency.value = freq;
			osc.connect(gain);
			gain.connect(audioCtx.destination);
			osc.start();
			gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
			gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
			osc.stop(audioCtx.currentTime + dur);
		} catch {
			// Audio feedback is optional.
		}
	}

	const isCompleted = $derived(timer.status === 'completed');
	const isLow = $derived(isTimed && roundSeconds <= 60);
	const isCritical = $derived(isTimed && (isCompleted || (roundSeconds > 0 && roundSeconds <= 10)));
	const totalDurationSeconds = $derived(
		Math.max(1, (timer.duration || tournament.state.pointsPerMatch || 12) * 60)
	);
	const remainingRatio = $derived(
		isTimed ? Math.max(0, Math.min(1, roundSeconds / totalDurationSeconds)) : 0
	);
</script>

<div class="round-clock" class:timed={isTimed}>
	<button
		type="button"
		class="clock-toggle"
		class:running={timer.isRunning && !isCompleted}
		onclick={toggleStart}
		title={timer.isRunning ? 'Pause round clock' : 'Start round clock'}
		aria-label={timer.isRunning ? 'Pause round clock' : 'Start round clock'}
	>
		<Icons name={timer.isRunning ? 'pause' : 'play'} size={19} />
	</button>
	<button
		type="button"
		class="clock-value"
		class:low={isLow && !isCritical}
		class:critical={isCritical}
		onclick={resetRound}
		title="Reset round clock"
		aria-label="Reset round clock"
		aria-describedby="round-clock-time"
	>
		<span
			>{isCompleted
				? 'Time up'
				: timer.isRunning
					? 'Running'
					: timer.status === 'paused'
						? 'Paused'
						: 'Round clock'}</span
		>
		<strong id="round-clock-time">{formatTime(roundSeconds)}</strong>
	</button>
	<div class="session-clock clock-value">
		<span>Session</span><strong>{formatTime(totalSeconds)}</strong>
	</div>
	{#if isTimed}
		<div
			class="clock-progress"
			class:low={isLow && !isCritical}
			class:critical={isCritical}
			aria-hidden="true"
		>
			<div style:transform={`scaleX(${remainingRatio})`}></div>
		</div>
	{/if}
</div>

<style>
	.round-clock {
		position: relative;
		display: flex;
		align-items: center;
	}
	.round-clock.timed {
		padding-bottom: 0.35rem;
	}
	.clock-toggle {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		color: var(--accent-ink);
		border-radius: var(--control-radius);
		background: var(--mint);
		transition: background-color 150ms ease;
	}
	@media (prefers-reduced-motion: no-preference) {
		.clock-toggle.running {
			animation: clock-breathe 2.2s ease-in-out infinite;
		}
	}
	@keyframes clock-breathe {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.72;
		}
	}
	.clock-value {
		display: grid;
		align-content: center;
		min-height: 44px;
		padding: 0 0.4rem;
		text-align: start;
	}
	.clock-value span {
		font-size: 0.75rem;
		color: var(--muted-foreground);
	}
	.clock-value strong {
		font: 700 1.5rem/1 var(--font-display);
		font-variant-numeric: tabular-nums;
	}
	.clock-value.low strong {
		color: var(--warning-ink);
	}
	.clock-value.critical strong {
		color: var(--destructive);
	}
	.clock-progress {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 3px;
		border-radius: 999px;
		background: var(--border);
		overflow: hidden;
	}
	.clock-progress > div {
		width: 100%;
		height: 100%;
		transform-origin: left;
		background: var(--primary);
		transition:
			transform 300ms linear,
			background-color 200ms ease;
	}
	.clock-progress.low > div {
		background: var(--warning-ink);
	}
	.clock-progress.critical > div {
		background: var(--destructive);
	}
	.round-clock button:hover {
		background: var(--muted);
	}
	.round-clock button:focus-visible {
		outline: 2px solid var(--ring);
		outline-offset: -2px;
	}
	.session-clock {
		display: none;
	}
	@container (min-width: 44rem) {
		.session-clock {
			display: grid;
			margin-inline-start: 0.5rem;
		}
		.session-clock strong {
			color: var(--muted-foreground);
		}
	}
</style>
