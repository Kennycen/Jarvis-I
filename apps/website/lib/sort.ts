// Bubble sort, written out step by step for the demo's picture.
export type SortStep = { bars: number[]; look: [number, number] | null; done: number; say: string };

export function bubbleSort(start: number[]): SortStep[] {
  const bars = [...start], steps: SortStep[] = [{ bars: [...bars], look: null, done: 0, say: 'Compare neighbours, and swap them when the left one is taller.' }];
  for (let end = bars.length - 1; end > 0; end--) {
    let swapped = false;
    for (let i = 0; i < end; i++) {
      const [a, b] = [bars[i], bars[i + 1]], swap = a > b;
      if (swap) { [bars[i], bars[i + 1]] = [b, a]; swapped = true; }
      steps.push({ bars: [...bars], look: [i, i + 1], done: bars.length - 1 - end, say: swap ? `${a} is taller than ${b}, so they swap.` : `${a} is shorter than ${b}, so they stay.` });
    }
    if (!swapped) break;
  }
  steps.push({ bars: [...bars], look: null, done: bars.length, say: 'No swaps left. Everything is in order.' });
  return steps;
}
