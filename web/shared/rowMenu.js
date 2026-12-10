function submenu(content, options) {
  return { content, has_submenu: true, submenu: { options } }
}

/**
 * A node menu entry with one submenu per row, holding the items that row's own menu shows.
 * Nodes 2.0 has no per-row hit test, so a row menu reached by right-clicking a canvas-drawn row needs this route too.
 * Returns undefined when there are no rows.
 */
export function rowsSubmenu({ title, rows, rowLabel, rowItems }) {
  if (!rows.length) return undefined
  return submenu(
    title,
    rows.map((row, index) => submenu(rowLabel(row, index), rowItems(row, index)))
  )
}
