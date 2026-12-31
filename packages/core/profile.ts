export interface Profile {
  displayName: string
  homeSubtitle: string
  appSubtitle: string
}

export const defaultProfile: Profile = {
  displayName: '',
  homeSubtitle: '今天推进一个知识单元',
  appSubtitle: '本机版 · 数据在自己电脑',
}
