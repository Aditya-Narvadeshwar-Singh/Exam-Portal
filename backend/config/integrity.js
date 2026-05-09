const DEFAULT_WEIGHTS = {
  fullscreen_exit: 20,
  tab_hidden: 15,
  window_blur: 10,
  copy: 8,
  paste: 12,
  rapid_focus_loss: 25
};

function computeCredibilityScore(events, weights = DEFAULT_WEIGHTS) {
  let score = 100;
  const counts = {};

  for (const e of events) {
    const type = e.type;
    counts[type] = (counts[type] || 0) + 1;
    const w = weights[type] || 0;
    score -= w;
  }

  // Extra penalty for repeated behaviors
  for (const [type, cnt] of Object.entries(counts)) {
    if (cnt >= 3) score -= Math.min(15, (cnt - 2) * 5);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, summary: { counts, weights } };
}

module.exports = { DEFAULT_WEIGHTS, computeCredibilityScore };

