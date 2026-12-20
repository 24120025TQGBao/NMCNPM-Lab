// Serves the unchanged production bundle + actual backend; refuses all mutations.
import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(new URL('../backend/package.json', import.meta.url))
if (!process.env.QA_ENV_FILE) throw Error('QA_ENV_FILE required')
require('dotenv').config({ path: process.env.QA_ENV_FILE, quiet: true })
const express = require('express')
const { createApp } = await import('../backend/src/app.js')
const app = express(), api = createApp()
app.use((req, res, next) => ['GET', 'HEAD'].includes(req.method) ? next() : res.sendStatus(405))
app.use((req, res, next) => req.path.startsWith('/api/') ? api(req, res, next) : next())
app.use(express.static(path.resolve('frontend/dist'), { dotfiles: 'allow' }))
app.use((req, res) => res.sendFile(path.resolve('frontend/dist/index.html'), { dotfiles: 'allow' }))
const server = app.listen(Number(process.env.QA_PORT || 5189), '127.0.0.1', () => console.log('QA readonly UI listening on loopback'))
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)))
