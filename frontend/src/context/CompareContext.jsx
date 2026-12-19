import { createContext, useCallback, useContext, useEffect, useState } from 'react'

// Programs picked for "Compare" (max 4), shared by Discover, the maps,
// the compare tray and the Compare page. Kept in localStorage so the
// selection survives a page reload. Saved comparisons are stored there too.
const MAX = 4
const KEY = 'unimap_compare'
const SAVED_KEY = 'unimap_saved_comparisons'

const CompareContext = createContext(null)

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

export function CompareProvider({ children }) {
  const [ids, setIds] = useState(() => read(KEY, []))
  const [saved, setSaved] = useState(() => read(SAVED_KEY, []))

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(ids)), [ids])
  useEffect(() => localStorage.setItem(SAVED_KEY, JSON.stringify(saved)), [saved])

  const has = useCallback((id) => ids.includes(id), [ids])
  const toggle = useCallback(
    (id) => setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX ? cur : [...cur, id])),
    [],
  )
  const remove = useCallback((id) => setIds((cur) => cur.filter((x) => x !== id)), [])
  const clear = useCallback(() => setIds([]), [])
  const setAll = useCallback((list) => setIds(list.slice(0, MAX)), [])
  const move = useCallback(
    (from, to) =>
      setIds((cur) => {
        const next = [...cur]
        const [item] = next.splice(from, 1)
        next.splice(to, 0, item)
        return next
      }),
    [],
  )

  const saveComparison = useCallback(
    (name) =>
      setSaved((cur) => [{ id: Date.now(), name, programIds: ids, savedAt: new Date().toISOString() }, ...cur].slice(0, 12)),
    [ids],
  )
  const deleteSaved = useCallback((id) => setSaved((cur) => cur.filter((s) => s.id !== id)), [])

  return (
    <CompareContext.Provider
      value={{ ids, max: MAX, full: ids.length >= MAX, has, toggle, remove, clear, setAll, move, saved, saveComparison, deleteSaved }}
    >
      {children}
    </CompareContext.Provider>
  )
}

export const useCompare = () => useContext(CompareContext)
