export const HELP_SKILL_LEVELS = {
	title: 'Skill Levels Guide',
	content: `
**1-3**: Beginner - Learning basics, inconsistent rallies
**4-5**: Intermediate - Consistent shots, developing strategy
**6-7**: Advanced - Strong technique, tactical awareness
**8-9**: Expert - Tournament level, excellent court coverage
**10**: Pro - Professional or semi-professional level
  `.trim()
};

export const HELP_WINNERS_INTRO = {
	title: 'Winners Court',
	content: `
**What is it?**
A skill-based court promotion system where winners move up and losers move down.

**How it works:**
• Court 1 is the "Winners Court" (top court)
• Winners take the higher courts among the players selected for the next round
• When players wait in the standby queue, those with fewer matches play first
• Twist Mode ("Split Partners") rotates teammates on each court

**✅ Pros:**
• Competitive and exciting
• Natural skill separation
• Everyone rotates in fairly when courts are full

**⚠️ Cons:**
• Can feel discouraging for beginners
• Needs 8+ players for multi-court movement

**Recommended Setup:**
• 4–16+ players (non-multiples of 4 rotate through the queue)
• Configurable court count up to 1 court per 4 players
• Keep "Twist Mode" on for partner variety
  `.trim()
};

const standingsRule =
	'Total points win by default. Ties go to more wins, then more draws, then fewer points conceded. Players still tied share the place.';

export const HELP_AMERICANO = {
	title: 'Americano Format',
	content: `
**What is it?**
A round-robin format where everyone plays WITH every other player at least once.

**How it works:**
• Partners rotate each round
• Fixed schedule generated upfront
• Individual points accumulate
• ${standingsRule}

**✅ Pros:**
• Fair - everyone plays together
• Social - meet all players
• Predictable duration

**⚠️ Cons:**
• Less competitive edge
• Fixed rounds (no adaptation)

**Recommended Setup:**
• 8-12 players (best with 8)
• 2 courts
• 24 points per match
• "Total Points" scoring
  `.trim()
};

export const HELP_MEXICANO = {
	title: 'Mexicano Format',
	content: `
**What is it?**
Dynamic doubles based on the current standings and previous matchups.

**How it works:**
• After each round, rankings update
• Players with fewer matches get priority for available places
• Your pairing pattern determines how players are teamed up
• Creates balanced teams each round
• ${standingsRule}

**✅ Pros:**
• Self-balancing teams
• Competitive throughout
• Good for mixed skill groups

**⚠️ Cons:**
• Less social mixing
• Requires ranking focus

**Recommended Setup:**
• 8-16 players
• 2-4 courts
• 24 points per match
• "Optimal" pairing strategy
  `.trim()
};

export const HELP_TEAM = {
	title: 'Team Americano',
	content: `
**What is it?**
Fixed teams play round-robin against all other teams.

**How it works:**
• Pre-set 2-person teams
• All teams play each other
• Team points accumulate
• ${standingsRule}

**✅ Pros:**
• Team chemistry builds
• Clear team standings
• Great for couples/friends

**⚠️ Cons:**
• Skill imbalance possible
• Less variety

**Recommended Setup:**
• 4-8 teams (8-16 players)
• 2 courts
• 24 points per match
  `.trim()
};

export const HELP_TEAM_MEXICANO = {
	title: 'Team Mexicano',
	content: `
**What is it?**
Fixed teams with dynamic matchups based on rankings.

**How it works:**
• Pre-set teams stay together
• Matchups based on live team standings
• Teams with fewer matches get priority for available courts
• Top-ranked matchup takes Court 1

**✅ Pros:**
• Team chemistry + competitive balance
• Exciting close matches

**⚠️ Cons:**
• Less variety in opponents

**Recommended Setup:**
• 4-8 teams
• 2 courts
• "Total Points" (24) or "Race to 21" scoring
  `.trim()
};

export const HELP_DIVISION = {
	title: 'Division Format',
	content: `
**What is it?**
League-style round robin grouped by division, followed by Top 4 playoffs.

**How it works:**
• Assign teams to one or more divisions, each with its own courts
• Every division plays a complete round robin (Win = 3 MP, Draw = 1 MP, Loss = 0 MP)
• Ties break by point difference, most points scored, or shared rank
• After league rounds finish, the top 4 teams per division advance to Semifinals and Final

**✅ Pros:**
• True league standings by skill group
• Clear qualification and knockout finish

**⚠️ Cons:**
• Teams stay fixed within their division
  `.trim()
};

export const HELP_BRACKET = {
	title: 'Bracket Tournament',
	content: `
**What is it?**
Single elimination knockout — win to advance, lose and you're out!

**How it works:**
• First-round byes are distributed evenly when team count isn't a power of 2
• Win to advance; tied scores do not advance a winner
• Finals determine the champion

**✅ Pros:**
• Classic tournament feel
• Clear winner
• High stakes excitement

**⚠️ Cons:**
• Eliminated players stop playing
• Short for some participants

**Recommended Setup:**
• 4, 8, or 16 teams (any count from 4 to 128 works with automatic byes)
  `.trim()
};

export const HELP_SCORING = {
	title: 'Scoring Options',
	content: `
**Total Points**
Play to a fixed total (e.g. 24 points, adjustable in steps of 2 from 4 to 64).
Ideal when you want consistent round lengths and ties stay possible.

**Race To**
First side to reach the target score wins (e.g. Race to 14 or 21, adjustable by 1 from 4 to 64).
More competitive with variable match lengths.

**Timed**
Play for a set number of minutes (e.g. 11 minutes, adjustable by 1 from 4 to 64).
Highest score when time expires wins — best for tight court bookings.
  `.trim()
};

export const HELP_COURTS = {
	title: 'Court Settings',
	content: `
**Number of Courts (1–16)**
Choose how many courts you have available (4 players per court in solo modes, 2 teams per court in team modes).

**Automatic Capacity & Fair Rotation**
If fewer players or teams are added than your chosen courts need, the draw safely runs on as many full courts as the roster can fill.
Whenever players sit out, our fair rotation algorithm tracks bye counts and rotation credit so everyone gets balanced court time.
  `.trim()
};

export const HELP_TEAM_MODE = {
	title: 'Team Mode',
	content: `
**Fixed Teams vs Rotating Partners**
Turn Team Mode on to keep 2-player pairs together as a single unit for the whole tournament (Team Americano or Team Mexicano).
Turn it off for individual play where partners rotate every round.
  `.trim()
};

export const HELP_SKILL_BALANCE = {
	title: 'Balance by Skill Level',
	content: `
**Closer Americano Matches**
Available in individual Americano. Assign each player a skill level from 1 (beginner) to 10 (pro) in Step 2 (unrated players default to 5).
The schedule balances opposing pairs by combined level while still ensuring every player partners with every other player.
  `.trim()
};

export const HELP_REPEATS = {
	title: 'Partner & Opponent Repeats',
	content: `
**Control Repeat Matchups**
In individual Mexicano, limits how often the same two players team up as partners within a ranking group.
In Team Mexicano, limits how often the same two teams face each other.
Options range from No repeats through Max 1x–3x up to Unlimited. If a round cannot avoid repeats within a group, the engine minimizes them automatically.
  `.trim()
};

export const HELP_PAIRING_STYLE = {
	title: 'Pairing Style',
	content: `
**How Mexicano Pairs Each 4-Slot Group**
• **Optimal**: Chooses the fairest balanced pairing while avoiding recent repeats.
• **1&3 vs 2&4** (or 1 vs 3, 2 vs 4): Classic Mexicano seeding — 1st and 3rd play 2nd and 4th.
• **1&2 vs 3&4**: Top two ranked face 3rd and 4th.
• **1&4 vs 2&3**: Highest and lowest ranked in the group pair up against the middle two.
  `.trim()
};

export const HELP_STRICT_PATTERN = {
	title: 'Strict Pattern',
	content: `
**Enforce Exact Rank Seeding**
When using a fixed ranking pattern (1&3 vs 2&4, 1&2 vs 3&4, or 1&4 vs 2&3), turning Strict Pattern on forces that exact seeding every round — even if it causes repeat partners or opponents.
Keep it off to allow smart swaps within the group when repeats occur. Disabled when Pairing Style is set to Optimal.
  `.trim()
};

export const HELP_COURT_NAMES = {
	title: 'Court Names & Labels',
	content: `
**Customize Court Display**
• **Numbered (1)**: Compact numeric labels (1, 2, 3...) for scorecards and TV view.
• **Court Label (Court 1)**: Standard readable court headers.
• **Custom Names**: Enter your club's real court names (e.g. Center Court, Padel 4) for every active court.
  `.trim()
};

export const HELP_FIXED_PAIRS = {
	title: 'Fixed Pairs (Preferred Partners)',
	content: `
**Lock Specific Duos in Mexicano**
Pair up two players so they always play on the same side while still competing in an individual Mexicano standings table against everyone else.
Leave an even number of unpaired players so nobody is stranded without a partner.
  `.trim()
};

export const HELP_TWIST_MODE = {
	title: 'Twist Mode (Split Partners)',
	content: `
**Partner Rotation in Winners Court**
• **On (Split Partners)**: Teammates split after each round so winners and losers mix partners on their next court.
• **Off (Stay Together)**: Winning and losing pairs stay together whenever both players are on court in the next round.
  `.trim()
};

export const HELP_TIEBREAKER = {
	title: 'Division Tiebreaker',
	content: `
**Breaking Match Point Ties**
League standings award 3 match points for a win, 1 for a draw, and 0 for a loss. When teams finish level on match points:
• **Game Difference**: Highest net point difference (scored minus conceded), then wins and points scored.
• **Most Games Won**: Highest total points scored first, then point difference.
• **Shared (Equal)**: Tied teams share the same rank when match points are equal.
  `.trim()
};

export const HELP_BRACKET_SEEDING = {
	title: 'Bracket Size & Seeding',
	content: `
**Automatic Power-of-2 Draw**
The knockout grid automatically sizes up to the next power of 2 (4, 8, 16, 32, 64, or 128 slots).
Your player or team list order determines seeding. When the entrant count is not a power of 2, automatic first-round byes are distributed evenly to top seeds so they advance straight to Round 2.
  `.trim()
};

export interface ModeExplainer {
	title: string;
	summary: string;
	bestFor: string;
	highlights: string[];
}

export const MODE_EXPLAINERS: Record<
	'americano' | 'team' | 'mexicano' | 'teamMexicano' | 'winners-court' | 'division' | 'bracket',
	ModeExplainer
> = {
	americano: {
		title: 'Americano',
		summary:
			'Social round-robin where every player partners with everyone else across a complete upfront schedule while scoring individual points.',
		bestFor: 'Social groups & mixed sessions where everyone should mix equally',
		highlights: [
			'Full partner rotation generated upfront with fair rest balancing',
			'Optional 1–10 skill balancing keeps games close without breaking rotations',
			'Individual leaderboard ranked by total points, wins, and fewest conceded'
		]
	},
	team: {
		title: 'Team Americano',
		summary:
			'Fixed 2-player pairs play a complete round-robin schedule so every team meets every other team across the session.',
		bestFor: 'Established pairs who want to play every opponent fairly',
		highlights: [
			'Pre-set teams stay together for the entire tournament',
			'Balanced round-robin fixtures generated upfront with fair rest rotation',
			'Team standings ranked by total points, wins, and point difference'
		]
	},
	mexicano: {
		title: 'Mexicano',
		summary:
			'Dynamic round-by-round matchmaking that pairs players by live standings so matches stay tighter and more competitive every round.',
		bestFor: 'Competitive mix-ins & wide skill ranges chasing close games',
		highlights: [
			'Round 1 draws randomly; later rounds group adjacent ranks on court',
			'Supports Optimal or seeded patterns (1&3 vs 2&4) plus optional Fixed Pairs',
			'Players with fewer matches get priority when rotating off the bench'
		]
	},
	teamMexicano: {
		title: 'Team Mexicano',
		summary:
			'Fixed pairs face dynamically matched opponents based on live team standings, placing the top-ranked clash on Court 1.',
		bestFor: 'Competitive pairs wanting evenly matched opponents every round',
		highlights: [
			'Teams stay fixed while opponents update each round from live rankings',
			'Court 1 always hosts the highest-ranked matchup of the round',
			'Fair standby rotation prioritizes teams with fewer matches played'
		]
	},
	'winners-court': {
		title: 'Winners Court',
		summary:
			'Live court-ladder format where match winners climb toward Court 1 and losers drop down a court after every round.',
		bestFor: 'High-energy club nights with natural skill separation',
		highlights: [
			'Court 1 is the Winners Court; winners move up and losers move down',
			'Twist Mode splits partners each round or keeps winning pairs together',
			'Standby queue rotates waiting players back in by fewest matches played'
		]
	},
	division: {
		title: 'Division & Playoffs',
		summary:
			'Group teams into skill-based divisions for a full round-robin league, then advance the Top 4 in each division to knockout playoffs.',
		bestFor: 'Club leagues & multi-tier tournaments ending in seeded finals',
		highlights: [
			'Independent courts and complete round-robin fixtures per division',
			'League scoring awards 3 pts for a win, 1 for a draw, 0 for a loss',
			'Divisions with 4+ teams automatically unlock Semifinals and Finals'
		]
	},
	bracket: {
		title: 'Knockout Bracket',
		summary:
			'Single-elimination knockout draw seeded from your entrant list — win to advance to the next round until one champion remains.',
		bestFor: 'Cup tournaments & finals days with clear head-to-head stakes',
		highlights: [
			'Automatic power-of-2 grid (4 to 128 slots) with evenly placed first-round byes',
			'Seeds follow your entrant order; tied scores cannot advance a winner',
			'Live bracket tree tracks every match through to the Final'
		]
	}
};
