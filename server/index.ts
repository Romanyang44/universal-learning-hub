import { createApp } from './app'
import { seedIfEmpty, counts, dbPath, legacyBackup } from './db'
import { config } from './config'

seedIfEmpty()
const app = createApp()
app.listen(config.port, '127.0.0.1', () => {
  console.log(`Universal Learning Hub 本机版: http://127.0.0.1:${config.port}  数据文件: ${dbPath}  行数: ${JSON.stringify(counts())}`)
  if (legacyBackup) console.log(`旧版数据库已改名为备份: ${legacyBackup}`)
})
