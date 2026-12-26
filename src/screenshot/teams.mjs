// Result view model: the identifier's answer per icon plus the user's pick from its candidate list.
// picks: { '<team>-<slot>': candidate index }; index 0 (or no entry) keeps the identifier's answer.

export const pickKey = (team, slot) => `${team}-${slot}`;

export const iconAt = (result, team, slot) => (
  result.icons.find((o) => o.team === team && o.slot === slot)
);

// Candidate 0 is the identifier's answer (for level 'none' its unconfident best guess, name
// unknown), then the runner-ups. Every candidate: { ids, name, icon, ncc }.
export function candidates(o) {
  return [{
    ids: o.ids.length ? o.ids : o.guess ?? [],
    name: o.cards[0]?.name ?? null,
    icon: o.icon,
    ncc: o.ncc,
  }, ...o.alt];
}

// Teams with each member's card replaced by the picked candidate; a picked runner-up gets level
// 'manual'.
export function pickedTeams(result, picks) {
  return result.teams.map((t) => ({
    ...t,
    members: t.members.map((m) => {
      const i = picks[pickKey(t.team, m.slot)] ?? 0;
      if (!i) return m;
      const c = candidates(iconAt(result, t.team, m.slot))[i];
      const { ids: _, ...rest } = m;
      return {
        ...rest,
        id: c.ids[0],
        name: c.name,
        ...(c.ids.length > 1 ? { ids: c.ids } : {}),
        level: 'manual',
      };
    }),
  }));
}

export function teamJson(result, teams) {
  return {
    source: 'screenshot',
    screen: result.screen,
    teams: teams.map((t) => ({
      team: t.team,
      members: t.members.map(({ digitConf: _d, prop: _p, ...m }) => m),
    })),
  };
}
