import { seedIfEmpty, counts, dbPath } from './db'
console.log(seedIfEmpty() ? '已导入种子数据' : '数据库已有数据，跳过导入（不会覆盖）')
console.log('数据文件:', dbPath)
console.log('逐表行数:', counts())
