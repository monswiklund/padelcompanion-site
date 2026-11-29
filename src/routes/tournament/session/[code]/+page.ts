import { redirect } from '@sveltejs/kit';
import { buildTournamentShareUrl } from '$lib/tournament/navigation';
import type { PageLoad } from './$types';

export const prerender = false;

export const load: PageLoad = ({ params }) => {
	redirect(307, buildTournamentShareUrl(params.code));
};
