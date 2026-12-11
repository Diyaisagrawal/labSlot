export const addDays = (date, days) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * Selection must stay one continuous block of at most `max` hours.
 * Clicking next to the block extends it; clicking an end shrinks it;
 * anything else starts a new block.
 */
export function nextSelection(selected, hour, max) {
  const first = selected[0];
  const last = selected[selected.length - 1];

  if (selected.includes(hour)) {
    if (hour === first) return selected.slice(1);
    if (hour === last) return selected.slice(0, -1);
    return [hour];
  }
  if (selected.length > 0 && selected.length < max) {
    if (hour === first - 1) return [hour, ...selected];
    if (hour === last + 1) return [...selected, hour];
  }
  return [hour];
}
