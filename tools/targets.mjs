/**
 * What to learn from a position of a saved game, for one player: goal(step, player), 0 to 2.
 * Looking back from the end, the final result is mixed at every saved estimate with that estimate
 * (blend: how much of what came later is kept). So the estimates soon after a position count most,
 * and the real result still has a say. blend 1, or a game without estimates: the result only.
 */
export function targets(g, blend) {
  const mixed = g.out.map(() => []);
  for (const [k, p, v] of g.vals || []) mixed[p].push([k, v]);
  mixed.forEach((list, p) => {
    let later = g.out[p];
    for (let i = list.length - 1; i >= 0; i--) { later = blend * later + (1 - blend) * list[i][1]; list[i][1] = later; }
  });
  return (step, p) => (step === undefined ? undefined : mixed[p].find(([k]) => k >= step)?.[1]) ?? g.out[p];
}
