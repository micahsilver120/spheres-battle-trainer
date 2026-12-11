// Available boards. The original board is the default; the updated board is a test option.
import * as original from './original.js';
import * as updated from './updated.js';

export const BOARDS = { original, updated };
export const DEFAULT_BOARD = 'original';
export const BOARD_LIST = Object.values(BOARDS).map((b) => ({ id: b.ID, name: b.NAME }));
