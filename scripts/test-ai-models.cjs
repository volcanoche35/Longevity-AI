/**
 * AI model zinciri — env modelleri + kod içi son çare (ZDR uyumlu yedek).
 * Çalıştırma: node scripts/test-ai-models.cjs
 */
const assert = require('node:assert/strict')
const { libPath } = require('./ts-harness.cjs')
const fs = require('node:fs')
const path = require('node:path')

const { modelChain } = require(libPath('ai.ts'))

const chain = modelChain(['deepseek/deepseek-v4-flash-0731', 'qwen/qwen3.7-flash'])
assert.equal(chain[0], 'deepseek/deepseek-v4-flash-0731')
assert.equal(chain[1], 'qwen/qwen3.7-flash')
assert.ok(chain.includes('google/gemini-3-flash-preview'), 'son çare modeli zincirde olmalı')
assert.equal(new Set(chain).size, chain.length, 'zincirde tekrar olmamalı')

assert.deepEqual(modelChain([]), ['google/gemini-3-flash-preview'])
assert.deepEqual(modelChain([undefined, null, '  ']), ['google/gemini-3-flash-preview'])
assert.equal(modelChain(['google/gemini-3-flash-preview']).length, 1, 'aynı model iki kez eklenmez')
assert.deepEqual(modelChain(['  model-a  ', 'model-a']), ['model-a', 'google/gemini-3-flash-preview'])

const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'lib', 'ai.ts'), 'utf8')
assert.ok(/max_tokens:\s*6000/.test(src), 'reasoning bütçesi için max_tokens 6000')
assert.ok(/attempt < 2/.test(src), 'boş içerikte aynı model bir kez yeniden denenir')
assert.ok(/reasoning:\s*\{\s*enabled:\s*false\s*\}/.test(src), 'reasoning kapalı (boş içerik/hız için)')
assert.ok(/catch \(error\)/.test(src), 'fetch hatası (zaman aşımı/ağ) yedek modele devreder')
console.log('PASS: AI model zinciri (env + son çare) ve boş içerik tekrarı')
