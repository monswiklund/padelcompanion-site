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
Play to a fixed total (e.g., 24 points, adjustable by 2 up to 64).
Good for consistent match lengths.

**Race To**
First team to reach the target wins (e.g., Race to 14 or Race to 21, adjustable by 1 up to 64).
More competitive, variable length.

**Timed**
Play for set minutes (e.g., 11 minutes), highest score wins.
Predictable timing for scheduling.
  `.trim()
};

export const HELP_COURTS = {
	title: 'Court Settings',
	content: `
**Number of Courts**
More courts = faster rounds, but needs more players.
Ideal: 4 players per court.

**Queue Rotation**
If players aren't divisible by 4, some sit out each round and rotate in next round.
  `.trim()
};
