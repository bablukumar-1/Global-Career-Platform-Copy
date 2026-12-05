import mongoose from 'mongoose';
import { env } from './env.js';

/**
 * Maps Mongoose connection readyState codes to human-readable status strings.
 * @type {Record<number, string>}
 */
const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
};

/**
 * Establishes the MongoDB connection via Mongoose with explicit timeouts.
 * Does not log credentials or full connection URIs.
 *
 * @returns {Promise<void>}
 * @throws {Error} When initial connection fails.
 */
export async function connectDatabase() {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('connected', () => {
    console.info('[DB] MongoDB connected');
  });

  mongoose.connection.on('error', (err) => {
    console.error(`[DB] MongoDB connection error: ${err.message}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[DB] MongoDB disconnected');
  });

  await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000
  });
}

/**
 * Gracefully closes the active MongoDB connection.
 *
 * @returns {Promise<void>}
 */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
    console.info('[DB] MongoDB connection closed');
  }
}

/**
 * Returns sanitized database connectivity status for health checks.
 *
 * @returns {{ status: string, connected: boolean }}
 */
export function getDatabaseHealth() {
  const state = mongoose.connection.readyState;
  return {
    status: READY_STATE_LABELS[state] ?? 'unknown',
    connected: state === 1
  };
}
