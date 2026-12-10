function submenu(content, options) {
  return { content, has_submenu: true, submenu: { options } }
}

/** A node menu entry with one submenu per row holding that row's own menu items, for Nodes 2.0, which has no per-row hit test.
 *  Undefined when there are no rows. */
export function rowsSubmenu({ title, rows, rowLabel, rowItems }) {
  if (!rows.length) return undefined
  return submenu(
    title,
    rows.map((row, index) => submenu(rowLabel(row, index), rowItems(row, index)))
  )
}
