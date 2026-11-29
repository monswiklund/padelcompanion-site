import { writable } from 'svelte/store';
import { launchConfetti } from '../confetti';

export interface ModalState {
	isOpen: boolean;
	type: 'alert' | 'confirm' | 'input' | 'info' | 'standings';
	title: string;
	message?: string;
	placeholder?: string;
	description?: string;
	initialValue?: string;
	inputLabel?: string;
	confirmText?: string;
	isDanger?: boolean;
	secondaryText?: string | null;
	onConfirm?: (value?: any) => void;
	onSecondary?: () => void;
	onDismiss?: () => void;
	standings?: Standing[];
}

export const activeModal = writable<ModalState | null>(null);

export function showConfirmModal(
	title: string,
	message: string,
	confirmText = 'Confirm',
	onConfirm: () => void,
	isDanger = false,
	secondaryText: string | null = null,
	onSecondary: (() => void) | null = null
): void {
	activeModal.set({
		isOpen: true,
		type: 'confirm',
		title,
		message,
		confirmText,
		isDanger,
		secondaryText,
		onConfirm: () => {
			activeModal.set(null);
			onConfirm();
		},
		onSecondary: () => {
			activeModal.set(null);
			if (onSecondary) onSecondary();
		},
		onDismiss: () => activeModal.set(null)
	});
}

export function showInputModal(
	title: string,
	placeholder: string,
	onConfirm: (value: string) => void,
	description = '',
	options?: { initialValue?: string; inputLabel?: string; confirmText?: string }
): void {
	activeModal.set({
		isOpen: true,
		type: 'input',
		title,
		placeholder,
		description,
		initialValue: options?.initialValue,
		inputLabel: options?.inputLabel,
		confirmText: options?.confirmText,
		onConfirm: (val) => {
			activeModal.set(null);
			onConfirm(val);
		},
		onDismiss: () => activeModal.set(null)
	});
}

export function showAlertModal(title: string, message: string, onDismiss?: () => void): void {
	activeModal.set({
		isOpen: true,
		type: 'alert',
		title,
		message,
		onConfirm: () => {
			activeModal.set(null);
			if (onDismiss) onDismiss();
		},
		onDismiss: () => {
			activeModal.set(null);
			if (onDismiss) onDismiss();
		}
	});
}

export function showInfoModal(title: string, htmlContent: string): void {
	activeModal.set({
		isOpen: true,
		type: 'info',
		title,
		message: htmlContent,
		onDismiss: () => activeModal.set(null)
	});
}

interface Standing {
	currentRank: number;
	name: string;
	points: number;
	played: number;
}

export function showFinalStandings(standings: Standing[]): void {
	launchConfetti();
	activeModal.set({
		isOpen: true,
		type: 'standings',
		title: 'Tournament Complete! 🏆',
		standings,
		onDismiss: () => {
			activeModal.set(null);
			const leaderboard = document.getElementById('leaderboard-full');
			if (leaderboard) {
				leaderboard.scrollIntoView({ behavior: 'smooth' });
			}
		}
	});
}

export function closeFinalModal(): void {
	activeModal.set(null);
}

// Countdown utility
export function showCountdown(): Promise<void> {
	if (typeof document === 'undefined') return Promise.resolve();
	if (
		typeof window !== 'undefined' &&
		window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
	) {
		return Promise.resolve();
	}

	return new Promise((resolve) => {
		const overlay = document.createElement('div');
		overlay.className =
			'fixed inset-0 z-[999] flex items-center justify-center bg-background/70 backdrop-blur-sm cursor-pointer select-none';
		overlay.setAttribute('role', 'status');
		overlay.setAttribute('aria-live', 'polite');
		overlay.setAttribute('aria-label', 'Starting tournament countdown. Press Escape or click to skip.');
		overlay.tabIndex = -1;
		overlay.innerHTML =
			'<div class="rounded-card border border-border bg-popover/90 px-12 py-8 text-7xl font-black text-foreground shadow-lg transition-all duration-200">3</div>';
		document.body.appendChild(overlay);
		overlay.focus({ preventScroll: true });

		let finished = false;
		let timeoutId: ReturnType<typeof setTimeout> | null = null;

		const cleanup = () => {
			document.removeEventListener('keydown', handleKeyDown);
			overlay.removeEventListener('click', skipCountdown);
		};

		const closeOverlay = () => {
			if (finished) return;
			finished = true;
			if (timeoutId) clearTimeout(timeoutId);
			cleanup();
			overlay.classList.add('opacity-0', 'transition-opacity', 'duration-200');
			setTimeout(() => {
				overlay.remove();
				resolve();
			}, 200);
		};

		const skipCountdown = () => {
			closeOverlay();
		};

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				skipCountdown();
			}
		};

		overlay.addEventListener('click', skipCountdown);
		document.addEventListener('keydown', handleKeyDown);

		const numberEl = overlay.querySelector('div') as HTMLElement;
		const sequence = ['3', '2', '1', 'GO!'];
		let index = 0;

		const showNext = () => {
			if (finished) return;

			if (index >= sequence.length) {
				closeOverlay();
				return;
			}

			const val = sequence[index];
			numberEl.textContent = val;

			if (val === 'GO!') {
				numberEl.className =
					'rounded-card border border-success/30 bg-success/10 px-12 py-8 text-6xl font-black text-success shadow-lg transition-all duration-200';
			} else {
				numberEl.className =
					'rounded-card border border-border bg-popover/90 px-12 py-8 text-7xl font-black text-foreground shadow-lg transition-all duration-200';
			}

			index++;
			timeoutId = setTimeout(showNext, val === 'GO!' ? 400 : 500);
		};

		timeoutId = setTimeout(showNext, 100);
	});
}
