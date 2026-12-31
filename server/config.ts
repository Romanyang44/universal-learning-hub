import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export const config = {
  root,
  port: Number(process.env.PORT || 8787),
  dataDir: process.env.ULH_DATA_DIR || path.join(root, 'data'),
  distDir: path.join(root, 'dist'),
}
