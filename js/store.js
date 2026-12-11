// Tiny shared state: rule settings, training stats and map setup, saved in localStorage.
import { DEFAULT_RULES } from './combat.js';

const KEY = 'soi-trainer-v1';

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

const saved = load();

export const state = {
  rules: { specialDice: saved.rules?.specialDice ?? DEFAULT_RULES.specialDice, maxDice: DEFAULT_RULES.maxDice },
  training: { attempts: 0, hits: 0, close: 0, streak: 0, best: 0, ...(saved.training || {}) },
  map: saved.map || null, // Map tab sandbox: units and owners per board
  game: saved.game || null, // Game tab: hotseat game in progress
};

export function save() {
  localStorage.setItem(KEY, JSON.stringify({ rules: state.rules, training: state.training, map: state.map, game: state.game }));
}

const listeners = new Map();

export function on(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
}

export function emit(event, payload) {
  for (const fn of listeners.get(event) || []) fn(payload);
}

export function setRule(name, value) {
  state.rules = { ...state.rules, [name]: value };
  save();
  emit('rules', state.rules);
}
