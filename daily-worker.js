/* Plays the day's challenge hands-off in the background, so there is a score to beat without ever holding up the screen. */
importScripts('engine.js', 'challenges.js');
self.onmessage = async e => {
  const {key, t, seed, id} = e.data;
  try { const DATA = await (await fetch('data.json')).json(); self.postMessage({key, house: self.CH.house(self.E, DATA, t, seed, id)}); }
  catch (err) { self.postMessage({key, house: null}); }
};
