import { generateRoom } from './rooms.ts';
import type { Challenge } from './rooms.ts';

self.onmessage = (event: MessageEvent<Challenge>) => {
  try { self.postMessage({ room: generateRoom(event.data) }); }
  catch { self.postMessage({ error: 'This room could not be built. Try a new room.' }); }
};
