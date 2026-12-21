import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wilson, poisson } from './stats.ts'
const near = (a: number, b: number, e: number) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`)
test('Wilson：10 件中 5 件 → 0.237–0.763', () => { const [a, b] = wilson(5, 10); near(a, .2366, .001); near(b, .7634, .001) })
test('Wilson：0 件與全中不超出 0–1', () => { assert.equal(wilson(0, 20)[0], 0); near(wilson(0, 20)[1], .161, .001); near(wilson(20, 20)[1], 1, 1e-9) })
test('Poisson：10 件 → 約 4.8–18.4', () => { const [a, b] = poisson(10); near(a, 4.79, .05); near(b, 18.39, .05) })
test('Poisson：0 件 → 下限 0、上限約 3.7', () => { assert.equal(poisson(0)[0], 0); near(poisson(0)[1], 3.69, .15) })
