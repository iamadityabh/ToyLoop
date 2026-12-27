import type { NextConfig } from 'next';
import path from 'node:path';
const config: NextConfig = {
  serverExternalPackages: ['better-sqlite3'],
  outputFileTracingRoot: path.resolve(process.cwd())
};
export default config;
