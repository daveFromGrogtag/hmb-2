import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { deleteApp, initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { storefront } from './infigo/api.js';
import { validateRules } from './infigo/mapping.js';
import { orderStore } from './infigo/store.js';
import { syncSite } from './infigo/sync.js';

function env(name) {
  if (!process.env[name]?.trim()) throw new Error(`Missing ${name}. See README.md for local setup.`);
  return process.env[name];
}

async function loadConfig() {
  let config;
  try {
    config = JSON.parse(await readFile('infigo.local.json', 'utf8'));
  } catch {
    throw new Error('Create a valid infigo.local.json from infigo.example.json.');
  }
  const { sites, rules } = config;
  validateRules(rules);
  if (!Array.isArray(sites) || !sites.length) throw new Error('Configure at least one site.');
  const ids = new Set();
  for (const site of sites) {
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(site.id || '') || ids.has(site.id) ||
        !/^INFIGO_[A-Z0-9_]+_KEY$/.test(site.keyEnv)) throw new Error('Check site IDs and keyEnv names.');
    ids.add(site.id);
    if (!URL.canParse(site.origin)) throw new Error(`Invalid origin for ${site.id}.`);
    const url = new URL(site.origin);
    if (url.protocol !== 'https:' || url.href !== url.origin + '/' || url.hostname.endsWith('.com.com')) {
      throw new Error(`Expected an HTTPS origin for ${site.id}.`);
    }
    site.origin = url.origin;
    const key = env(site.keyEnv);
    if (key.includes(':')) throw new Error(`Use only the API key in ${site.keyEnv}.`);
  }
  return config;
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { apply: { type: 'boolean' }, help: { type: 'boolean' } }, allowPositionals: true,
  });
  const mode = positionals[0] ?? 'sync';
  if (values.help || positionals.length > 1 || !['import', 'complete', 'sync'].includes(mode)) {
    console.log('Usage: npm run infigo -- [import|complete|sync] [--apply]\nDefaults to previewing both directions.');
    if (!values.help) process.exitCode = 1;
    return;
  }

  const { sites, rules } = await loadConfig();
  const app = initializeApp({
    projectId: env('PUBLIC_FIREBASE_PROJECT_ID'), apiKey: env('PUBLIC_FIREBASE_API_KEY'),
    authDomain: env('PUBLIC_FIREBASE_AUTH_DOMAIN'), appId: env('PUBLIC_FIREBASE_APP_ID'),
  });
  try {
    console.log(`${values.apply ? 'APPLY' : 'PREVIEW'} ${mode} · Firebase project ${app.options.projectId}`);
    await signInWithEmailAndPassword(getAuth(app), env('INFIGO_FIREBASE_EMAIL'), env('INFIGO_FIREBASE_PASSWORD'));
    const store = orderStore(getFirestore(app));
    const config = mode === 'complete' ? [] : await store.options();
    let errors = 0;
    for (const site of sites) {
      errors += await syncSite({
        site, rules, store, config, mode, apply: Boolean(values.apply), api: storefront(site, env(site.keyEnv)),
      });
    }
    if (errors) {
      console.error(`${errors} error(s). Check the affected orders and rerun.`);
      process.exitCode = 1;
    }
  } finally {
    await deleteApp(app);
  }
}

main().catch(error => {
  console.error(error.code || error.message);
  process.exitCode = 1;
});
