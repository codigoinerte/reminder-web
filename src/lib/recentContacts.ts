/** Contactos usados recientemente (solo en este navegador). */
const KEY = 'recent_contacts'
const MAX = 12

export type RecentContact = { name: string; number: string }

export function listRecentContacts(): RecentContact[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    return raw.filter(
      (c): c is RecentContact =>
        !!c && typeof c.name === 'string' && typeof c.number === 'string',
    )
  } catch {
    return []
  }
}

export function saveRecentContact(c: RecentContact) {
  try {
    const next = [c, ...listRecentContacts().filter((x) => x.number !== c.number)].slice(0, MAX)
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* sin almacenamiento: no es crítico */
  }
}
