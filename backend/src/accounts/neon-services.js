// Supplies server-side Neon connections for database, identity and other Neon services.
// Browser requests reach these services through the configured application routes.

import { S3Client } from '@aws-sdk/client-s3';
import { createRealtime } from '@neon/realtime/server';
import { neon } from '@neondatabase/serverless';

function requireSetting(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing Neon setting: ${name}`);
  return value;
}

let sql;
let storage;
let realtime;

export function getDatabase() {
  return (sql ??= neon(requireSetting('DATABASE_URL')));
}

export function getAuthSettings() {
  return {
    baseUrl: requireSetting('NEON_AUTH_BASE_URL'),
    jwksUrl: requireSetting('NEON_AUTH_JWKS_URL'),
  };
}

export function getObjectStorage() {
  return (storage ??= new S3Client({
    endpoint: requireSetting('AWS_ENDPOINT_URL_S3'),
    region: requireSetting('AWS_REGION'),
    forcePathStyle: true,
    credentials: {
      accessKeyId: requireSetting('AWS_ACCESS_KEY_ID'),
      secretAccessKey: requireSetting('AWS_SECRET_ACCESS_KEY'),
    },
  }));
}

export function getRealtime() {
  const database = new URL(requireSetting('DATABASE_URL'));
  return (realtime ??= createRealtime({
    db: decodeURIComponent(database.pathname.slice(1)),
    url: requireSetting('NEON_REALTIME_URL'),
    secret: requireSetting('NEON_REALTIME_SECRET'),
  }));
}
