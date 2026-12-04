import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      BCRYPT_ROUNDS: '4',
      UPLOAD_DIR: 'uploads-test',
      JWT_ACCESS_SECRET: 'test_access_secret_0123456789',
      JWT_REFRESH_SECRET: 'test_refresh_secret_0123456789',
    },
    fileParallelism: false, // tes integrasi berbagi satu DB
    testTimeout: 15000,
  },
});
