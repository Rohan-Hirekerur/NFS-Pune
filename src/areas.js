// The parts of the city: finished ones, and first drafts that are still being worked on. The ones around the car are open at the same time (src/game/around.js).
import { garage } from './keep.js';
// ?area= in the address wins, then the one the player was in last. The first in the list is finished, and the game starts there.
export const choose = (areas, ...wanted) => {
  for (const w of wanted) {
    const a = areas.find((q) => q.id === w);
    if (a) return a;
  }
  return areas[0];
};
export async function loadAreas(get) {
  const areas = await get('/areas/index.json', 'json');
  return { areas, here: choose(areas, new URLSearchParams(location.search).get('area'), garage.get().area) };
}
