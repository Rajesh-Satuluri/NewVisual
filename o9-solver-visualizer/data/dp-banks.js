// dp-banks.js — the Demand Planning quiz and self-explain banks, kept apart
// from the Supply banks so each side's review deck, mastery and dashboard
// count only its own modules. One file per module group avoids edit clashes.
import * as g1 from './dp/g1.js';
import * as g2 from './dp/g2.js';
import * as g3 from './dp/g3.js';
import * as g4 from './dp/g4.js';
import * as g5 from './dp/g5.js';
import * as g6 from './dp/g6.js';
import * as g7 from './dp/g7.js';
import * as g8 from './dp/g8.js';

const GROUPS = [g1, g2, g3, g4, g5, g6, g7, g8];
export const DP_QUIZ_BANK = Object.assign({}, ...GROUPS.map(g => g.QUIZ));
export const DP_SELF_EXPLAIN = Object.assign({}, ...GROUPS.map(g => g.SELF_EXPLAIN));
