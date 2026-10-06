#!/usr/bin/env node

/**
 * Keep-Alive Script for Supabase Project
 * This script periodically pings your Supabase project to prevent it from pausing due to inactivity.
 * 
 * Usage: node keep-alive.js [interval_minutes]
 * Default interval: 30 minutes
 */

import { fileURLToPath } from 'node:url';

process.loadEnvFile(fileURLToPath(new URL('.env', import.meta.url)));

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
const DEFAULT_INTERVAL_MINUTES = 30;
const runOnce = process.argv.includes('--once');
const intervalArgument = process.argv.slice(2).find((argument) => argument !== '--once');
const intervalMinutes = intervalArgument ? Number(intervalArgument) : DEFAULT_INTERVAL_MINUTES;

if (!supabaseUrl || !anonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env');
}

if (!Number.isFinite(intervalMinutes) || intervalMinutes <= 0) {
  throw new Error('Interval must be a positive number of minutes');
}

async function pingSupabase() {
  const endpoint = new URL('/rest/v1/products?select=id&limit=1', supabaseUrl);
  const response = await fetch(endpoint, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`Supabase returned HTTP ${response.status}`);
  }

  await response.arrayBuffer();
  console.log(`[${new Date().toISOString()}] Supabase read successful: HTTP ${response.status}`);
}

async function runKeepAlive() {
  console.log(`Starting Supabase keep-alive for: ${supabaseUrl}`);
  console.log(`Ping interval: ${intervalMinutes} minutes`);

  try {
    await pingSupabase();
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Supabase read failed: ${error.message}`);
  }

  if (runOnce) return;

  const intervalMs = intervalMinutes * 60 * 1000;
  setInterval(async () => {
    try {
      await pingSupabase();
    } catch (error) {
      console.error(`[${new Date().toISOString()}] Supabase read failed: ${error.message}`);
    }
  }, intervalMs);
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\nKeep-alive script stopped by user');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\nKeep-alive script terminated');
  process.exit(0);
});

runKeepAlive().catch(error => {
  console.error('Failed to start keep-alive:', error);
  process.exit(1);
});
