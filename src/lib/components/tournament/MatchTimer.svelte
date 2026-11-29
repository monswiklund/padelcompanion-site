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
	let intervalId: any = null;
	let audioCtx: AudioContext | null = null;

	$effect(() => {
		if (isTimed) {
			roundSeconds = timer.remainingSeconds;
		} else if (roundStartedAt) {
			roundSeconds = Math.floor((Date.now() - roundStartedAt) / 1000);
		}

		if (sessionStartedAt) {
			totalSeconds = Math.floor((Date.now() - sessionStartedAt) / 1000);
		}
	});

	$effect(() => {
		if (timer.isRunning && timer.status !== 'completed') {
			if (!intervalId) {
				intervalId = setInterval(() => {
					if (isTimed) {
						if (roundSeconds <= 1) {
							handleComplete();
							roundSeconds = 0;
						} else {
							if (roundSeconds <= 4) playBeep(440, 0.2);
							roundSeconds -= 1;
							tournament.updateTimer({ remainingSeconds: roundSeconds });
						}
					} else {
						roundSeconds += 1;
					}
					totalSeconds += 1;
				}, 1000);
			}
		} else {
			if (intervalId) {
				clearInterval(intervalId);
				intervalId = null;
			}
		}
	});

	onDestroy(() => {
		if (intervalId) clearInterval(intervalId);
	});

	function handleComplete() {
		tournament.updateTimer({ isRunning: false, status: 'completed', remainingSeconds: 0 });
		playBeep(880, 1.0);
		showToast('Round time is up', 'info');
		document.body.classList.add('timer-finished-flash');
		setTimeout(() => document.body.classList.remove('timer-finished-flash'), 1000);
	}

	function toggleStart() {
		const newRunning = !timer.isRunning;
		tournament.updateTimer({
			isRunning: newRunning,
			status: newRunning ? 'running' : 'paused'
		});
		if (newRunning) playBeep(880, 0.1);
	}

	function resetRound() {
		showConfirmModal(
			'Reset round clock?',
			isTimed
				? 'Return the countdown to its starting time?'
				: 'Start counting this round from zero?',
			'Reset clock',
			() => {
				if (isTimed) {
					const seconds = timer.duration * 60;
					tournament.updateTimer({ isRunning: false, status: 'idle', remainingSeconds: seconds });
				} else {
					tournament.updateField('roundStartedAt', Date.now());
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

	function playBeep(freq: number, dur: number) {
		try {
			if (!audioCtx) {
				audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
			}
			if (audioCtx.state === 'suspended') audioCtx.resume();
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
</script>

<div class="round-clock">
	<button
		type="button"
		class="clock-toggle"
		onclick={toggleStart}
		title={timer.isRunning ? 'Pause round clock' : 'Start round clock'}
		aria-label={timer.isRunning ? 'Pause round clock' : 'Start round clock'}
	>
		<Icons name={timer.isRunning ? 'pause' : 'play'} size={19} />
	</button>
	<button
		type="button"
		class="clock-value"
		class:low={isLow}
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
</div>

<style>
	.round-clock {
		display: flex;
		align-items: center;
	}
	.clock-toggle {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		color: var(--accent-ink);
		border-radius: var(--control-radius);
		background: var(--mint);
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
