import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir:'tests',
  workers:1,
  timeout:45000,
  use:{
    baseURL:process.env.MOTORHOUSE_TEST_BASE || 'http://127.0.0.1:4283',
    channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome',
    trace:'retain-on-failure',
  },
})
