// Follows one game and keeps what balance reports need: start locations, who held what each
// round, every special card (who drew it, when and how it was used) and every attack.
// The network doesn't learn from this. Saved with each training game as "track".
//
//   starts  [space, ...]                                        per faction
//   rounds  [{ space: faction, ... }, ...]                      land and sea held at the end of each round
//   cards   [kind, player, round drawn, round used, how]        how: played, unit, desperate, lost or held
//   attacks [round, faction, from, to, attackers, defenders, defending faction or null, taken 1/0]
export function tracker(g) {
  const starts = []; for (const id of Object.keys(g.spaces)) starts[g.spaces[id].owner] = id;
  const rounds = []; const cards = []; const attacks = [];
  const inHand = new Map(); // card id -> [kind, player, round drawn]
  const HOW = { card: 'played', discardForUnit: 'unit', desperate: 'desperate' };
  let round = g.round; let held = null; let attack = null;
  const holdings = () => { const h = {}; for (const id in g.spaces) { const s = g.spaces[id]; if (s.owner !== null && s.units > 0) h[id] = s.owner; } return h; };
  const closeAttack = () => { if (attack) { attack.push(g.spaces[attack[3]]?.owner === attack[1] ? 1 : 0); attacks.push(attack); attack = null; } };
  const hands = (action) => {
    const now = new Map();
    for (let p = 0; p < g.players; p++) for (const c of g.cards.hands[p]) now.set(c.id, [c.kind, p]);
    for (const [id, [kind, p, r]] of inHand) {
      if (now.get(id)?.[1] === p) continue;
      inHand.delete(id);
      cards.push([kind, p, r, g.round, action && action.card === id && action.player === p ? HOW[action.type] || 'lost' : 'lost']);
    }
    for (const [id, [kind, p]] of now) if (!inHand.has(id)) inHand.set(id, [kind, p, g.round]);
  };
  hands(null);
  return {
    before(a) {
      if (a.type === 'attack') attack = [g.round, g.turn.faction, a.from, a.to, g.spaces[a.from]?.units ?? 0, g.spaces[a.to]?.units ?? 0, g.spaces[a.to]?.owner ?? null];
      held = holdings(); // a new round starts with mobilization: what was held just before it
    },
    after(a) {
      hands(a);
      if (g.phase !== 'battle') closeAttack();
      if (g.round !== round) { rounds.push(held); round = g.round; }
    },
    done() {
      closeAttack(); rounds.push(holdings());
      for (const [kind, p, r] of inHand.values()) cards.push([kind, p, r, g.round, 'held']);
      return { starts, rounds, cards, attacks };
    },
  };
}
