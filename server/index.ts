import { createApp } from './app'
import { seedIfEmpty, counts, dbPath, legacyBackup } from './db'

seedIfEmpty()
const app = createApp()
const port = Number(process.env.PORT || 8787)
app.listen(port, '127.0.0.1', () => {
  console.log(`Universal Learning Hub 本机版: http://127.0.0.1:${port}  数据文件: ${dbPath}  行数: ${JSON.stringify(counts())}`)
  if (legacyBackup) console.log(`旧版数据库已改名为备份: ${legacyBackup}`)
})
