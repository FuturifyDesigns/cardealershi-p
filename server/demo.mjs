process.env.DEMO_MODE = '1'
process.env.NODE_ENV = 'development'
process.env.COOKIE_SECURE = '0'
process.env.HOST = '127.0.0.1'
process.env.DATA_DIR = 'data/demo'
await import('./index.mjs')
