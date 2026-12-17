// Links that open a tool result in the web app (deep links of Match Generator and Drill Designer).

export const MATCH_GENERATOR = 'https://ttc-match-generator.flocksserver.de/';
export const DRILL_DESIGNER = 'https://flocksserver.github.io/tt-exercises-vis/';

/**
 * The Match Generator with the same setup. Player names are not part of the link (the web app
 * does not take them from URLs on purpose), and valid_only is not offered there.
 */
export function matchGeneratorUrl(p) {
  const q = new URLSearchParams({
    type: p.type,
    players: String(p.players),
    rounds: String(p.rounds),
    tables: String(p.tables),
  });
  if (p.uneven && p.uneven !== 'valid_only') q.set('uneven', p.uneven);
  if (p.distribute) q.set('distribute', p.distribute);
  if (p.sheet) q.set('sheet', p.sheet);
  if (p.language) q.set('lang', p.language);
  return `${MATCH_GENERATOR}?${q}`;
}

/** The Drill Designer with the same drill (rows or sequence). */
export function drillDesignerUrl(p) {
  const q = new URLSearchParams();
  if (p.sequence) {
    q.append('seq', p.sequence.a || '');
    if (!p.multiball && p.sequence.b) q.append('seqb', p.sequence.b);
  } else {
    for (const r of (p.rows || []).slice(0, 10)) {
      q.append('a', r.a || '');
      if (!p.multiball) q.append('b', r.b || '');
    }
  }
  if (p.multiball) q.append('mb', '1');
  if (p.language) q.append('lang', p.language);
  return `${DRILL_DESIGNER}?${q}`;
}
