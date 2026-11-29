import { get, writable } from 'svelte/store';
import { fixedSetupRounds, setupStartError } from '../../booking';
import { createId } from '$lib/shared/utils';
import { tournament } from '$lib/stores/tournament.svelte';
import { showToast } from '$lib/shared/utils';
import { showConfirmModal, showCountdown } from '../../core/modals';
import { rankedStandings, usesIndividualStandings } from '../../scoring/playerStats';
import { saveToHistory } from '../../history/repository';
import { generateMexicanoFirstRound, generateTeamMexicanoFirstRound } from '../../scoring';

export const startingTournament = writable(false);

export function showRoundReady(
	round: { number: number; name?: string; matches: { court: number }[] },
	previous: string
) {
	const courts = new Set(round.matches.map((match) => match.court)).size;
	const label = round.name || `Round ${round.number}`;
	showToast(`${label} is ready`, {
		type: 'success',
		detail: `${previous} · ${courts} ${courts === 1 ? 'court' : 'courts'}`
	});
}

/**
 * Generate tournament schedule.
 * Updates global tournament store and triggers count.
 */
export async function generateSchedule(): Promise<any> {
	if (tournament.state.isLocked || get(startingTournament)) return null;
	startingTournament.set(true);
	const path = window.location.pathname;
	try {
		await showCountdown();
		if (window.location.pathname !== path || tournament.state.isLocked) return null;
		return await generateDraw();
	} catch (error) {
		console.error('Could not start the tournament', error);
		showToast('Could not start the tournament. Check the setup and try again.', 'error');
		return null;
	} finally {
		startingTournament.set(false);
	}
}

async function generateDraw() {
	// Validate the current roster after the countdown, immediately before creating the draw.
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
	let startDetail = 'Tournament started';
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
			startDetail = `Courts reduced from ${oldCourts} to ${maxPossibleCourts}`;
		} else {
			startDetail = 'Some courts will be empty this round';
		}
	}

	let generatedSchedule: any[];
	let generatedAllRounds: any[] | null = null;
	let bracket, winnersCourt;

	if (['americano', 'team', 'division'].includes(state.format)) {
		generatedAllRounds = fixedSetupRounds({ ...state, courts: effectiveCourts });
		generatedSchedule = [generatedAllRounds[0]];
	} else if (state.format === 'bracket') {
		const teams = state.players.map((p) => ({ id: p.id, name: p.name }));
		const { generateBracket } = await import('../../bracket/bracketGeneration');
		bracket = generateBracket(teams);
		generatedSchedule = [];
	} else if (state.format === 'winners-court') {
		const { generateWinnersCourt } = await import('../../winnersCourt/winnersCourtCore');
		const wcPlayers = state.players.map((p) => ({ id: p.id, name: p.name, side: null }));
		winnersCourt = generateWinnersCourt(wcPlayers, {
			poolCount: 1,
			courtsPerPool: { A: Math.floor(state.players.length / 4) },
			twist: state.winnersCourt?.twist ?? true
		});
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

	// Commit the draw after generation succeeds.
	tournament.snapshot();
	if (state.format !== 'division' && state.courts !== effectiveCourts)
		tournament.updateField('courts', effectiveCourts);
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

	if (bracket) tournament.updateField('bracket', bracket);
	if (winnersCourt) tournament.updateField('winnersCourt', winnersCourt);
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

	if (generatedSchedule[0]) showRoundReady(generatedSchedule[0], startDetail);
	else
		showToast(state.format === 'bracket' ? 'The bracket is ready' : 'Round 1 is ready', {
			type: 'success',
			detail: startDetail
		});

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
			const error = tournament.finishTournament((finished) =>
				saveToHistory(finished as unknown as Parameters<typeof saveToHistory>[0])
			);
			if (error) {
				showToast(error, 'error');
				return;
			}
			showToast('Tournament saved to history', 'success');
			showFinalStandingsCallback?.(rankedStandings(tournament.state));
		}
	);
}
