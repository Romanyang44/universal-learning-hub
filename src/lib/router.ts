export type ViewName = 'home' | 'courses' | 'course' | 'lesson' | 'labs' | 'lab' | 'notes' | 'review' | 'tutor'

export interface Route {
  name: ViewName
  id?: number
}

const PLAIN_VIEWS: ViewName[] = ['home', 'courses', 'labs', 'notes', 'review', 'tutor']
const DETAIL_VIEWS: ViewName[] = ['course', 'lesson', 'lab']

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  const name = parts[0] as ViewName | undefined
  if (name && DETAIL_VIEWS.includes(name)) {
    const id = Number(parts[1])
    if (Number.isInteger(id) && id > 0) return { name, id }
    return { name: 'home' }
  }
  if (name && PLAIN_VIEWS.includes(name)) return { name }
  return { name: 'home' }
}

export function routeToHash(route: Route): string {
  if (route.id && DETAIL_VIEWS.includes(route.name)) return `#/${route.name}/${route.id}`
  if (route.name === 'home' || PLAIN_VIEWS.includes(route.name)) return `#/${route.name}`
  return '#/home'
}
