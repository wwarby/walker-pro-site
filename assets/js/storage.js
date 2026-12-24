// What the pages keep in the browser: the chosen watch and the screen being set up. Some people's browsers block site
// storage (all cookies blocked, some private windows) or have none left, and then even touching localStorage throws.
// Nothing may break for them: the page works, and just doesn't remember.
export function recall(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function remember(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered this time
  }
}
