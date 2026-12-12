import { quilt } from './core.ts';
import { patterns } from './patterns.ts';

// Each of the nine quilts adds a square to the town's winter blanket.
export const chapters = [
  {
    title: 'Button Lane', cat: 'Pip', coat: '#f39a51', sky: '#81c6c5',
    story: 'A gust tore the winter blanket off the washing line. Pip has found the first scrap. Find the cats sleeping under it.',
    end: 'Pip tugs a scarlet thread. It runs through a crack in the bakery door.',
  },
  {
    title: 'Bun & Butter', cat: 'Biscuit', coat: '#f2c581', sky: '#f9b582',
    story: 'Biscuit borrowed the bells from the shop door. Count the tails around each bell to find her floury pawprints.',
    end: 'Biscuit rolls out a patch as flat as pie dough. Two corners bear the same letter.',
  },
  {
    title: 'The Post Loft', cat: 'Stamp', coat: '#8199b7', sky: '#95badb',
    story: 'Stamp delivered every letter twice. Only one end of each matching pair hides a cat.',
    end: 'The postbag is empty except for two matching caps. They smell of fresh hay.',
  },
  {
    title: 'Hayloft Twins', cat: 'Clover', coat: '#c5a08c', sky: '#acd38c',
    story: 'Clover and her twin share everything except a bed. Leave a gap between cats, even when a patch needs two.',
    end: 'The twins unroll their patch. A silver bell skips off the edge and over the quay.',
  },
  {
    title: 'Ferry Steps', cat: 'Skipper', coat: '#fff2d8', sky: '#79cbda',
    story: 'Skipper keeps time by the ferry bells. Each bell counts all eight neighbours, across the seams.',
    end: 'Skipper hauls up a parcel wrapped in blue wool. The label says “To both of you.”',
  },
  {
    title: 'The Dye Works', cat: 'Indigo', coat: '#7784b2', sky: '#bdade6',
    story: 'Indigo hangs the wet patches in pairs. Even in a street of twins, only one cat gets each letter.',
    end: 'The dye runs into the drains. Under the blue, someone stitched a tiny diamond.',
  },
  {
    title: 'Glass Alley', cat: 'Prism', coat: '#efaabd', sky: '#ff9e96',
    story: 'Prism set mirrors into the cloth. Diamonds look only at their four corners. Bells still listen in every direction.',
    end: 'In the last mirror, Prism sees the missing fringe on a market stall.',
  },
  {
    title: 'Pocket Market', cat: 'Pepper', coat: '#9da8a0', sky: '#ce9cc6',
    story: 'Pepper cut the cloth into little pockets. Fit two cats in each line but just one in each stitched patch.',
    end: 'Pepper pulls a long needle from the fringe. It has one last job to do.',
  },
  {
    title: 'Midnight Hall', cat: 'Nova', coat: '#ebb26a', sky: '#7f90ce',
    story: 'Nova is sewing the scraps together. Watch the patch count on every quilt. The last seam crosses the whole town.',
    end: 'Nine scraps, one warm blanket. The cats carry it from roof to roof until every chimney in Thimblewick has a woolly hat.',
  },
];

export const perChapter = 14;
export const total = patterns.length;
export const boardAt = (index: number) => quilt(patterns[index]!);
export const chapterAt = (index: number) => chapters[Math.floor(index / perChapter)]!;
export const stitch = (index: number) => 1 + index % perChapter;
export const atSeam = (index: number) => stitch(index) === perChapter;
