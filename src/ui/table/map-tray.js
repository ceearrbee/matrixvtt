/** Where each tool lies in the tray. The pictures of every set are drawn on these places. Pure, so tests need no DOM. */

/** Left, top, width and height in px, and how far the counter is turned, in degrees. */
export const PLACES = Object.freeze({
  select: [14, 46, 60, 40, 0.74], measure: [79, 46, 60, 40, 1.1], ping: [144, 46, 60, 40, 0.3],
  'view-as': [14, 97, 125, 40, -0.2], fog: [144, 97, 60, 40, 0.57],
  walls: [14, 142, 60, 40, -0.43], lights: [79, 142, 60, 40, -0.7], pins: [144, 142, 60, 40, 1.03],
  paths: [14, 187, 60, 40, -0.69], token: [79, 187, 60, 40, 0.08], grid: [144, 187, 60, 40, 0.01],
  pencil: [14, 238, 60, 40, 0.69], line: [79, 238, 60, 40, -1.03], rect: [144, 238, 60, 40, -0.32],
  circle: [14, 283, 60, 40, -0.44], template: [79, 283, 60, 40, -0.95], erase: [144, 283, 60, 40, 0.91],
  red: [14, 334, 23, 23, 0], blue: [47.4, 334, 23, 23, 0], green: [80.8, 334, 23, 23, 0],
  yellow: [114.2, 334, 23, 23, 0], black: [147.6, 334, 23, 23, 0], white: [181, 334, 23, 23, 0],
  thin: [14, 364, 34, 26, 0.14], normal: [53, 364, 34, 26, -1.06], thick: [92, 364, 34, 26, 1.3], 'clear-drawings': [131, 364, 73, 26, -0.51],
  undo: [14, 401, 32, 28, -0.34], redo: [53.5, 401, 32, 28, -0.98], 'zoom-out': [93, 401, 32, 28, -1.21],
  'zoom-in': [132.5, 401, 32, 28, -1.41], 'zoom-fit': [172, 401, 32, 28, -1.31],
});

/** The tray from top to foot. Each group brings its own slice of the picture, so one that is left out leaves no gap. */
export const TRAY_GROUPS = Object.freeze([
  { id: 'play', name: 'Look and point', top: 0, height: 92, ids: ['select', 'measure', 'ping'] },
  { id: 'setup', name: 'Map setup', top: 92, height: 141, ids: ['view-as', 'fog', 'walls', 'lights', 'pins', 'paths', 'token', 'grid'] },
  {
    id: 'draw', name: 'Draw', top: 233, height: 163,
    ids: ['pencil', 'line', 'rect', 'circle', 'template', 'erase', 'red', 'blue', 'green', 'yellow', 'black', 'white', 'thin', 'normal', 'thick', 'clear-drawings'],
  },
  { id: 'view', name: 'Undo and zoom', top: 396, height: 47, ids: ['undo', 'redo', 'zoom-out', 'zoom-in', 'zoom-fit'] },
]);

export function placeStyle(id) {
  const [x, y, w, tall, turn] = PLACES[id];
  return `--x: ${x}; --y: ${y}; --w: ${w}; --h: ${tall}; --turn: ${-turn}deg`;
}
