import { readBoard } from './core.ts';
import { groves } from './groves.ts';

export const chapters = [
  {
    name: 'Honey Hill', tint: '#ff9e68', sky: '#6f3660',
    discovery: 'The moon has slipped beneath the hills. A hundred sleepy caterpillars are waiting for a light to hatch by.',
    ending: 'A speck of moonlight trembles in the last blossom. It spells the name of a blue moth across the river.',
  },
  {
    name: 'Riverglass', tint: '#50e5e6', sky: '#154f7c',
    discovery: 'Tide joins the search. Two moths can reach places neither could alone.',
    ending: 'Together they lift a silver ribbon from the water. It leads up into the trees.',
  },
  {
    name: 'Canopy Choir', tint: '#a1e599', sky: '#196561',
    discovery: 'A chord is missing from the night song. Light every flower to hear it.',
    ending: 'All the tree frogs sing at once. The echo opens a passage in the still water below.',
  },
  {
    name: 'Twin Wells', tint: '#b7a4ff', sky: '#4b3585',
    discovery: 'Every well here has a twin. What falls into one rises from the other.',
    ending: 'The moths slip through the last well and surface in a garden that ticks like a clock.',
  },
  {
    name: 'Clockvine', tint: '#ffad73', sky: '#843855',
    discovery: 'A vine stirs on every wingbeat. Count the flights until a path opens.',
    ending: 'The vines part. A gust catches the ribbon and draws a silver line across the sky.',
  },
  {
    name: 'Sailgrass', tint: '#69d8ff', sky: '#205599',
    discovery: 'The hilltop grasses bend where the wind turns. Follow their tips.',
    ending: 'From the hilltop they see the ribbon far below, knotted around three peaks.',
  },
  {
    name: 'The Narrows', tint: '#ff8eb3', sky: '#77386e',
    discovery: 'Winds, wells and shutters meet in the pass. A long flight is still a single beat.',
    ending: 'The last knot unties. Something rattles like a seed inside a shell.',
  },
  {
    name: 'Amber Banks', tint: '#ffc364', sky: '#754132',
    discovery: 'The banks are strewn with empty husks. Each one can stop a moth only once.',
    ending: 'Inside the last husk lies a map etched in pollen, with a path down to the sea.',
  },
  {
    name: 'Drift Garden', tint: '#56edb6', sky: '#09616d',
    discovery: 'The map is changing. Leave a husk intact until the moment you need it.',
    ending: 'A wave washes the pollen away. Numbers gleam on the petals beneath it.',
  },
  {
    name: 'Star Ledger', tint: '#e6a7ff', sky: '#5d3687',
    discovery: 'The flowers spell a message when read in order. Start at one.',
    ending: '“I have the moon,” reads the last line. It bears the mark of a pink wing.',
  },
  {
    name: 'Lantern Watch', tint: '#f4d765', sky: '#72484a',
    discovery: 'A line of watch lanterns guards the harbour. The ringed ones go dark as soon as their keeper leaves.',
    ending: 'Two steady lights call out to a boat in the fog. Its bell rings twice.',
  },
  {
    name: 'Bell Crossing', tint: '#82dbf7', sky: '#285588',
    discovery: 'The bell keeps time as the boat crosses. Sun and Tide must take turns to stay above the waves.',
    ending: 'The last bell sounds. From a tangle of thread on the pier, a pink moth waves back.',
  },
  {
    name: 'Silk Harbour', tint: '#ff8994', sky: '#902e59',
    discovery: 'Rose has caught the fallen moon in a web of silk. Three pairs of wings must carry it home.',
    ending: 'One by one, the silk threads come loose. The moon lifts just above the treetops.',
  },
  {
    name: 'Moonrise', tint: '#ffdc93', sky: '#384395',
    discovery: 'The hill is in sight. Light the way back before the little ones wake.',
    ending: 'The moon sails free. Below, a hundred small green heads push through their shells. For the very first time, they see the sky.',
  },
] as const;

export const perChapter = groves[0]!.length;
export const total = chapters.length * perChapter;
export const chapterOf = (index: number) => Math.floor(index / perChapter);
export const boardAt = (index: number) => readBoard(groves[chapterOf(index)]![index % perChapter]!);
