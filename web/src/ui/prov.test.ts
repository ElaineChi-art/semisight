// node --experimental-strip-types --test web/src/ui/prov.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { provProblems, provLine, type Prov } from './prov.ts'

const ok: Prov = {
  artifact_id: 'p1.results.v2', title: 'P1', generated_at: '2026-12-21T14:00:00', code_version: 'git:abc1234', producer: 'python scripts/run_p1.py',
  inputs: [{ name: 'secom.data', source_url: 'https://archive.ics.uci.edu/dataset/179/secom', retrieved: '2026-12-21', license: 'CC BY 4.0' }],
  method: '依時間切分後訓練與評估', limitations: ['樣本少'],
}

test('完整的 provenance 通過', () => { assert.deepEqual(provProblems(ok), []) })
test('沒有 provenance → 拒絕', () => { assert.deepEqual(provProblems(undefined), ['沒有 provenance']) })
test('缺來源網址 → 拒絕', () => { assert.ok(provProblems({ ...ok, inputs: [{ ...ok.inputs[0], source_url: '' }] }).includes('inputs[0]')) })
test('程式版本寫 uncommitted → 拒絕', () => { assert.ok(provProblems({ ...ok, code_version: 'uncommitted' }).includes('code_version')) })
test('沒寫限制 → 拒絕', () => { assert.ok(provProblems({ ...ok, limitations: [] }).includes('limitations')) })
test('標成即時 → 拒絕', () => { assert.ok(provProblems({ ...ok, realtime: true as unknown as false }).length > 0) })
test('徽章文字含來源、取得日、版本', () => { assert.equal(provLine(ok), 'secom.data · 取得 2026-12-21 · p1.results.v2 · git:abc1234') })
