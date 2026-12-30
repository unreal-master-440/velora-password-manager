import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto'
import {
  closeSync,
  fsyncSync,
  openSync,
  readFileSync,
  readSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'

export class UserError extends Error {}
export const maxFile = 64 * 1024 * 1024
// V1: 8-byte marker, 16-byte salt, 12-byte IV, 16-byte tag, ciphertext.
// The marker also fixes the scrypt parameters. Authenticate the whole header.
const portable = Buffer.from('VELORA01')
// V2: marker, 2-byte wrapped key length, Windows-protected key, IV, tag, body.
const local = Buffer.from('VELORA02')
export type Secrets = { key: Buffer; prefix: Buffer }
export interface KeyProtection {
  wrap(key: Buffer): Promise<Buffer>
  unwrap(wrapped: Buffer): Promise<Buffer>
}
export function isPortable(contents: Buffer) {
  return contents.subarray(0, 8).equals(portable)
}

export function legacyFile(file: string) {
  const header = Buffer.alloc(8)
  const handle = openSync(file, 'r')
  try {
    return readSync(handle, header, 0, 8, 0) === 8 && isPortable(header)
  } finally {
    closeSync(handle)
  }
}

export async function localSecrets(protector: KeyProtection): Promise<Secrets> {
  const key = randomBytes(32)
  try {
    const wrapped = await protector.wrap(key)
    if (!wrapped.length || wrapped.length > 65535) throw new UserError('Windows не смогла защитить ключ.')
    const size = Buffer.alloc(2)
    size.writeUInt16BE(wrapped.length)
    return { key, prefix: Buffer.concat([local, size, wrapped]) }
  } catch (e) {
    key.fill(0)
    throw e
  }
}

export async function derive(master: string, salt = randomBytes(16)): Promise<Secrets> {
  const password = Buffer.from(master, 'utf8')
  try {
    const key = await new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 }, (err, result) =>
        err ? reject(err) : resolve(result),
      )
    })
    return { key, prefix: Buffer.concat([portable, salt]) }
  } finally {
    password.fill(0)
  }
}

export function encrypt(data: unknown, secrets: Secrets) {
  const iv = randomBytes(12)
  const header = Buffer.concat([secrets.prefix, iv])
  const cipher = createCipheriv('aes-256-gcm', secrets.key, iv)
  cipher.setAAD(header)
  const plain = Buffer.from(JSON.stringify(data))
  try {
    if (plain.length + header.length + 16 > maxFile) throw new UserError('Размер хранилища превышает 64 МБ.')
    const body = Buffer.concat([cipher.update(plain), cipher.final()])
    return Buffer.concat([header, cipher.getAuthTag(), body])
  } finally {
    plain.fill(0)
  }
}

export function readEncrypted(file: string) {
  const stat = statSync(file)
  if (!stat.isFile() || stat.size > maxFile || stat.size <= 52)
    throw new UserError('Некорректный размер файла хранилища.')
  const contents = readFileSync(file)
  if (!isPortable(contents) && !contents.subarray(0, 8).equals(local))
    throw new UserError('Формат файла не поддерживается.')
  return contents
}

export async function decrypt(contents: Buffer, master: string, protector: KeyProtection) {
  const portableFile = isPortable(contents)
  const prefixSize = portableFile ? 24 : 10 + contents.readUInt16BE(8)
  const headerSize = prefixSize + 12
  const overhead = headerSize + 16
  if (overhead >= contents.length) throw new UserError('Файл повреждён.')
  if (portableFile && !master) throw new UserError('Для этой копии нужен пароль.')
  const secrets: Secrets = portableFile
    ? await derive(master, Buffer.from(contents.subarray(8, 24)))
    : {
        key: await protector.unwrap(contents.subarray(10, prefixSize)),
        prefix: Buffer.from(contents.subarray(0, prefixSize)),
      }
  try {
    const cipher = createDecipheriv('aes-256-gcm', secrets.key, contents.subarray(prefixSize, headerSize))
    cipher.setAAD(contents.subarray(0, headerSize))
    cipher.setAuthTag(contents.subarray(headerSize, overhead))
    const plain = cipher.update(contents.subarray(overhead))
    try {
      cipher.final()
      const data: unknown = JSON.parse(plain.toString('utf8'))
      return { secrets, data }
    } finally {
      plain.fill(0)
    }
  } catch {
    secrets.key.fill(0)
    throw new UserError('Неверный пароль или файл повреждён.')
  }
}

export function atomicWrite(file: string, bytes: Buffer) {
  const temp = file + '.' + randomBytes(8).toString('hex') + '.tmp'
  const fd = openSync(temp, 'wx', 0o600)
  try {
    try {
      writeFileSync(fd, bytes)
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    renameSync(temp, file)
  } catch (err) {
    try {
      unlinkSync(temp)
    } catch {
      /* Only encrypted bytes can remain. */
    }
    throw err
  }
}
