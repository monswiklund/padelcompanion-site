import { fixedSetupRounds, setupStartError } from '../../booking';
import { createId } from '$lib/shared/utils';
import { tournament } from '$lib/stores/tournament.svelte';
import { showToast } from '$lib/shared/utils';
import { showConfirmModal, showCountdown } from '../../core/modals';
import { rankedStandings, usesIndividualStandings } from '../../scoring/playerStats';
import { saveToHistory } from '../../history/repository';
import { generateMexicanoFirstRound, generateTeamMexicanoFirstRound } from '../../scoring';

/**
 * Generate tournament schedule.
 * Updates global tournament store and triggers count.
 */
export async function generateSchedule(): Promise<any> {
	if (tournament.state.isLocked) return null;
	// Validate the current roster after the countdown, immediately before creating the draw.
	await showCountdown();
	const state = tournament.state;
	if (state.isLocked) return null;
	const isTeam =
		state.format === 'team' || state.format === 'teamMexicano' || state.format === 'division';
	const error = setupStartError(state);
	if (error) {
		showToast(error, 'error');
		return null;
	}
	const playersNeededPerCourt = isTeam || state.format === 'bracket' ? 2 : 4;

	let effectiveCourts = state.courts;
	if (state.format === 'division') {
		effectiveCourts = state.divisions
			? state.divisions.reduce((sum: number, div: any) => sum + Math.max(1, div.courts ?? 0), 0)
			: 2;
	}

	const maxPossibleCourts = Math.floor(state.players.length / playersNeededPerCourt);

	if (effectiveCourts > maxPossibleCourts) {
		if (state.format !== 'division') {
			const oldCourts = state.courts;
			effectiveCourts = maxPossibleCourts;
			tournament.updateField('courts', maxPossibleCourts);
			showToast(`Adjusted courts: ${oldCourts} → ${maxPossibleCourts}`);
		} else {
			showToast(`Warning: Limited teams means some courts may be empty!`, 'warning');
		}
	}

	// Pre-generation setup
	tournament.snapshot();
	tournament.updateField('tournamentId', createId());
	tournament.updateField('completedAt', null);
	tournament.updateField('currentRound', 1);
	tournament.updateField(
		'leaderboard',
		state.players.map((p: any, index: number) => ({
			id: p.id,
			name: p.name,
			division: p.division,
			divisionId: p.divisionId,
			points: 0,
			wins: 0,
			losses: 0,
			draws: 0,
			matchPoints: 0,
			played: 0,
			pointsLost: 0,
			byeCount: 0,
			playedWith: [],
			playedAgainst: [],
			previousRank: usesIndividualStandings(state.format) ? 1 : index + 1
		}))
	);

	let generatedSchedule: any[];
	let generatedAllRounds: any[] | null = null;

	if (['americano', 'team', 'division'].includes(state.format)) {
		generatedAllRounds = fixedSetupRounds(state);
		generatedSchedule = [generatedAllRounds[0]];
	} else if (state.format === 'bracket') {
		const teams = state.players.map((p) => ({ id: p.id, name: p.name }));
		const { generateBracket } = await import('../../bracket/bracketGeneration');
		tournament.updateField('bracket', generateBracket(teams));
		generatedSchedule = [];
	} else if (state.format === 'winners-court') {
		const { generateWinnersCourt } = await import('../../winnersCourt/winnersCourtCore');
		const wcPlayers = state.players.map((p) => ({ id: p.id, name: p.name, side: null }));
		const winnersCourt = generateWinnersCourt(wcPlayers, {
			poolCount: 1,
			courtsPerPool: { A: Math.floor(state.players.length / 4) },
			twist: state.winnersCourt?.twist ?? true
		});
		tournament.updateField('winnersCourt', winnersCourt);
		generatedSchedule = [];
	} else if (state.format === 'teamMexicano') {
		generatedSchedule = generateTeamMexicanoFirstRound(state.players, effectiveCourts) as any[];
		generatedAllRounds = null;
	} else {
		generatedSchedule = generateMexicanoFirstRound(
			state.players as any[],
			effectiveCourts,
			state.preferredPartners as any[]
		) as any[];
		generatedAllRounds = null;
	}

	tournament.updateField('schedule', generatedSchedule);
	tournament.updateField('allRounds', generatedAllRounds);
	tournament.updateField('isLocked', true);
	if (state.scoringMode === 'time')
		tournament.updateTimer({
			duration: state.pointsPerMatch,
			remainingSeconds: state.pointsPerMatch * 60,
			isRunning: false,
			status: 'idle'
		});
	tournament.updateField('roundStartedAt', Date.now());
	tournament.updateField('sessionStartedAt', Date.now());
	tournament.save();

	showToast(`🎾 Tournament started! Round 1 ready`, 'success');

	return {
		schedule: generatedSchedule,
		allRounds: generatedAllRounds,
		leaderboard: tournament.state.leaderboard,
		currentRound: 1,
		isLocked: true
	};
}

/**
 * Reset tournament schedule (confirmation modal).
 */
export function resetSchedule(): void {
	showConfirmModal(
		'Reset Tournament?',
		'This will clear all rounds and scores.',
		'Reset',
		() => {
			tournament.snapshot();
			tournament.updateField('schedule', []);
			tournament.updateField('currentRound', 0);
			tournament.updateField('leaderboard', []);
			tournament.updateField('allRounds', null);
			tournament.updateField('isLocked', false);
			tournament.updateField('hideLeaderboard', true);
			tournament.updateField('manualByes', []);
			tournament.save();
			showToast('Tournament reset', 'success');
		},
		true
	);
}

/**
 * End tournament and show final standings.
 */
export function endTournament(showFinalStandingsCallback?: (standings: any[]) => void): void {
	showConfirmModal(
		'Finish Tournament',
		'Save the final standings to history?',
		'Finish & Celebrate',
		() => {
			const error = tournament.finishTournament();
			if (error) {
				showToast(error, 'error');
				return;
			}
			saveToHistory(tournament.state as any);
			showToast('Tournament saved to history', 'success');
			showFinalStandingsCallback?.(rankedStandings(tournament.state));
		}
	);
}
