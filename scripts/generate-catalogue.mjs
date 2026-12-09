#!/usr/bin/env node
// One-time catalogue generator for "Just Us".
// Resolves every movie in data/movies.json against TMDB and writes real
// poster/backdrop paths, runtimes and overviews back into the catalogue.
//
//   TMDB_API_KEY=your_key node scripts/generate-catalogue.mjs
//
// Works with a TMDB v3 API key or a v4 "API Read Access Token" (starts with eyJ).
// The key is read from the environment only. It never ends up in the website.
// Add --no-verify to skip the image URL checks.

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = process.env.TMDB_API_KEY;
const VERIFY = !process.argv.includes('--no-verify');

if (!KEY) {
  console.error('Missing TMDB_API_KEY. Get a free key at https://www.themoviedb.org/settings/api');
  console.error('Then run:  TMDB_API_KEY=your_key node scripts/generate-catalogue.mjs');
  process.exit(1);
}

const API = 'https://api.themoviedb.org/3';
const bearer = KEY.startsWith('eyJ');
const headers = { accept: 'application/json', ...(bearer ? { Authorization: `Bearer ${KEY}` } : {}) };
const withKey = (u) => (bearer ? u : `${u}${u.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(KEY)}`);

async function api(p) {
  const r = await fetch(withKey(API + p), { headers });
  if (!r.ok) throw new Error(`TMDB ${r.status} for ${p.split('?')[0]}`);
  return r.json();
}

const norm = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
const yearOf = (r) => parseInt((r.release_date || '').slice(0, 4), 10) || 0;

async function findId(m) {
  if (m.tmdbId) return { id: m.tmdbId, exact: true };
  const q = encodeURIComponent(m.title);
  for (const url of [`/search/movie?query=${q}&year=${m.year}&include_adult=false`, `/search/movie?query=${q}&include_adult=false`]) {
    const { results = [] } = await api(url);
    const near = results.filter((r) => Math.abs(yearOf(r) - m.year) <= 1);
    if (!near.length) continue;
    const exact = near.filter((r) => norm(r.title) === norm(m.title));
    const pool = exact.length ? exact : near;
    pool.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    return { id: pool[0].id, exact: exact.length > 0 };
  }
  return null;
}

async function imageOk(base, size, p) {
  if (!p) return null;
  if (!VERIFY) return p;
  try {
    const r = await fetch(`${base}${size}${p}`, { method: 'HEAD' });
    return r.ok ? p : null;
  } catch {
    return null;
  }
}

const file = path.join(root, 'data', 'movies.json');
const catalogue = JSON.parse(await readFile(file, 'utf8'));
const base = catalogue.imageBase || 'https://image.tmdb.org/t/p/';
let ok = 0, noPoster = 0, missing = [];

for (const col of catalogue.collections) {
  for (const m of col.movies) {
    try {
      const hit = await findId(m);
      if (!hit) { missing.push(m.title); console.warn(`  ! not found: ${m.title} (${m.year})`); continue; }
      const d = await api(`/movie/${hit.id}?language=en-US`);
      m.tmdbId = hit.id;
      m.runtime = d.runtime || m.runtime || null;
      m.overview = d.overview || m.overview || '';
      m.poster = await imageOk(base, 'w342', d.poster_path);
      m.backdrop = await imageOk(base, 'w1280', d.backdrop_path);
      if (!m.poster) noPoster++;
      ok++;
      console.log(`${hit.exact ? '  ok ' : '  ~  '} ${m.title} (${m.year}) -> "${d.title}" [${hit.id}]${m.poster ? '' : '  (no poster)'}`);
    } catch (e) {
      missing.push(m.title);
      console.warn(`  ! ${m.title}: ${e.message}`);
    }
  }
}

catalogue.generatedFromTMDB = true;
catalogue.generatedAt = new Date().toISOString();
await writeFile(file, JSON.stringify(catalogue, null, 2) + '\n');
await writeFile(path.join(root, 'data', 'movies.js'), 'window.JUST_US_MOVIES = ' + JSON.stringify(catalogue, null, 1) + ';\n');

console.log(`\nResolved ${ok} movies. Without poster: ${noPoster}. Not found / errors: ${missing.length}${missing.length ? ' (' + missing.join(', ') + ')' : ''}`);
console.log('Lines marked "~" matched by year but not by exact title. Skim them to confirm they are the right film.');
console.log('Wrote data/movies.json and data/movies.js. Reload the site.');
