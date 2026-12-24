import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { render, validate } from '../src/cve.js'

const demo = JSON.parse(await readFile(new URL('../examples/cve/demo.json', import.meta.url)))
test('renders demonstration and unknown coverage', () => {
  const html = render(demo)
  assert.match(html, /ДЕМО/)
  assert.match(html, /CVE-2099-10001/)
  assert.match(html, /Это не означает отсутствие уязвимостей/)
})
test('escapes untrusted content and rejects unsafe source URLs', () => {
  const input = structuredClone(demo)
  input.products[0].version = '<script>alert(1)</script>'
  assert.ok(!render(input).includes('<script>'))
  input.products[0].findings[0].sources = ['javascript:alert(1)']
  assert.throws(() => validate(input), /HTTPS/)
})
test('rejects duplicate CVEs and missing editor', () => {
  const input = structuredClone(demo)
  input.products[0].findings.push(input.products[0].findings[0])
  assert.throws(() => validate(input), /duplicate/)
  assert.throws(() => validate({...demo, products: demo.products.slice(0, 2)}), /three products/)
})
