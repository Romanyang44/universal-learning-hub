import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function makeTempDir(prefix = 'ulh-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

export function removeDir(dir: string) {
  fs.rmSync(dir, { recursive: true, force: true })
}
