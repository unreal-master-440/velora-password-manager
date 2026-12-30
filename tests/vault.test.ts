import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { randomBytes } from 'node:crypto'
import { encrypt, localSecrets } from '../src/main/crypto'
import { VaultStore } from '../src/main/vault'
import { TimedClipboard } from '../src/main/clipboard'
import { generate } from '../src/renderer/src/generator'

// In-memory stand-in for the per-user Windows key service.
const keys = new Map<string, Buffer>()
const profileKeys = {
  async wrap(key: Buffer) {
    const ticket = randomBytes(32)
    keys.set(ticket.toString('hex'), Buffer.from(key))
    return ticket
  },
  async unwrap(ticket: Buffer) {
    const key = keys.get(ticket.toString('hex'))
    if (!key) throw new Error('Wrong Windows profile')
    return Buffer.from(key)
  },
}
const master = 'Only for testing 1234'
const sample = {
  label: 'Test record',
  email: 'test@example.org',
  password: '!Private#only12345',
  notes: 'A personal note',
}
function temp(t: test.TestContext) {
  const path = mkdtempSync(join(tmpdir(), 'velora-test-'))
  t.after(() => rmSync(path, { recursive: true, force: true }))
  return new VaultStore(join(path, 'vault.enc'), profileKeys)
}

test('Account groups, redacted snapshots, edits, settings and locking survive restart', async (t) => {
  const store = temp(t)
  assert.equal((await store.open()).minutes, 5)
  const fields = { name: 'My Service', category: 'Работа', favorite: true }
  const service = store.change({ type: 'service', fields }).services[0].id
  assert.throws(() => store.change({ type: 'service', fields }))
  const a = store.change({ type: 'account', service, fields: sample }).services[0].accounts[0]
  assert.ok(!('password' in a))
  store.change({ type: 'account', service, fields: { ...sample, label: 'Second' } })
  store.change({ type: 'account', service, id: a.id, fields: { ...sample, email: 'edited@example.org' } })
  store.change({ type: 'minutes', minutes: 15 })
  const bytes = readFileSync(store.file)
  for (const text of [master, fields.name, sample.password, sample.notes, sample.email])
    assert.equal(bytes.includes(text), false)
  store.lock()
  assert.throws(() => store.account(a.id))
  assert.throws(() => store.change({ type: 'deleteService', id: service }))
  const restarted = new VaultStore(store.file, profileKeys)
  const data = await restarted.open()
  assert.equal(data.minutes, 15)
  assert.equal(data.services[0].accounts.length, 2)
  assert.equal(restarted.account(a.id).email, 'edited@example.org')
  assert.equal(restarted.account(a.id).password, sample.password)
  assert.equal(restarted.account(a.id).createdAt, a.createdAt)
  assert.equal(restarted.change({ type: 'deleteAccount', service, id: a.id }).services[0].accounts.length, 1)
})

test('Old vaults accept new categories and preserve them in encrypted backups', async (t) => {
  const store = temp(t)
  const restore = temp(t)
  const fields = { name: 'Inbox', category: 'Работа', favorite: false }
  const original = { ...fields, id: 'b4a3b939-48c6-49bd-97ad-cf69c4c46e94', accounts: [] }
  writeFileSync(store.file, encrypt({ services: [original], minutes: 5 }, await localSecrets(profileKeys)))
  assert.deepEqual((await store.open()).services[0], original)
  store.change({ type: 'addCategory', name: '  Семейные   проекты  ' })
  for (const name of [' ', 'работа', 'СЕМЕЙНЫЕ проекты', 'Без категории', 'Все категории', 'x'.repeat(49)])
    assert.throws(() => store.change({ type: 'addCategory', name }))
  const assign = (category: string) =>
    store.change({ type: 'service', id: original.id, fields: { ...fields, category } })
  assert.throws(() => assign('Нет такой категории'))
  const name = 'Семейные проекты'
  assign(name)
  store.change({ type: 'addCategory', name: 'Свободная' })
  await store.export(restore.file)
  assert.equal(readFileSync(restore.file).includes(name), false)
  const restored = await restore.open()
  assert.equal(restored.services[0].category, name)
  assert.ok(restored.categories.includes(name))
  assert.ok(restored.categories.includes('Свободная'))
})

test('A failed import never replaces live data. A verified backup restores to a new profile', async (t) => {
  const a = temp(t),
    b = temp(t)
  await a.open()
  await b.open()
  a.change({ type: 'service', fields: { name: 'Example', category: null, favorite: false } })
  const copy = a.file + '.backup'
  await a.export(copy, master)
  const bytes = readFileSync(copy)
  assert.notDeepEqual(bytes, readFileSync(a.file))
  const before = readFileSync(b.file)
  await assert.rejects(b.open('wrong', copy))
  const changed = Buffer.from(bytes)
  changed[changed.length - 1] ^= 1
  writeFileSync(copy, changed)
  await assert.rejects(b.open(master, copy))
  assert.deepEqual(before, readFileSync(b.file))
  assert.equal(b.minutes, 5)
  writeFileSync(copy, bytes)
  assert.equal((await b.open(master, copy)).services[0].name, 'Example')
  b.lock()
  assert.equal(b.legacy, false)
  assert.equal((await b.open()).services[0].name, 'Example')
  b.lock()
  const opening = b.open()
  b.lock()
  await assert.rejects(opening)
  assert.equal(b.minutes, undefined)
})

test('Local backups are profile-bound; legacy files migrate only after authentication', async (t) => {
  const a = temp(t),
    b = temp(t)
  await a.open()
  a.change({ type: 'service', fields: { name: 'Legacy', category: null, favorite: true } })
  await a.export(b.file)
  const differentProfile = new VaultStore(b.file, {
    ...profileKeys,
    async unwrap() {
      throw new Error('Other profile')
    },
  })
  await assert.rejects(differentProfile.open())
  assert.equal((await b.open()).services[0].name, 'Legacy')
  b.lock()
  await a.export(b.file, master)
  assert.equal(b.legacy, true)
  const old = readFileSync(b.file)
  await assert.rejects(b.open())
  await assert.rejects(b.open('wrong'))
  assert.deepEqual(readFileSync(b.file), old)
  await b.open(master)
  assert.equal(b.legacy, false)
  b.lock()
  assert.equal((await b.open()).services[0].name, 'Legacy')
})

test('Password timeout respects later clipboard contents and non-secret copies', async () => {
  let current = ''
  const clipboard = new TimedClipboard(
    {
      writeText: async (s) => {
        current = s
      },
      readText: async () => current,
      clear: () => {
        current = ''
      },
    },
    20,
  )
  await clipboard.copy('test', true)
  await delay(45)
  assert.equal(current, '')
  await clipboard.copy('old', true)
  current = 'from another app'
  await delay(45)
  assert.equal(current, 'from another app')
  await Promise.all([clipboard.copy('secret', true), clipboard.copy('email', false)])
  await clipboard.clear()
  assert.equal(current, 'email')
})

test('Generator honors all option combinations', () => {
  for (const length of [12, 32, 64])
    for (let i = 0; i < 8; i++) {
      const upper = !!(i & 1),
        digits = !!(i & 2),
        special = !!(i & 4)
      const password = generate({ length, upper, digits, special })
      assert.equal(password.length, length)
      assert.match(password, /[a-z]/)
      assert.equal(/[A-Z]/.test(password), upper)
      assert.equal(/[0-9]/.test(password), digits)
      assert.equal(/[^a-z0-9]/i.test(password), special)
    }
})
