// The chosen sidekick: JARVIS's orb (jarvis.js, drawn by the kit's vector path), with the agent layer on top.
// The palette is the HUD's blues, darkest to brightest: Void, Deep, Meta, Arc, Ice.
Jarvis.register(Jarvis.ditherKit({
  id: 'sidekick', label: 'Sidekick', matrix: true, pixel: 1.3, glow: 0.55, speed: 80,
  pal: [[2, 8, 16], [11, 53, 80], [79, 166, 204], [111, 214, 255], [228, 248, 255]],
  plugin: (kit) => Jarvis.agentPlugin?.(kit) ?? null,
}));
