import { db } from '../config/db.js';

export async function listCategories() {
  const [rows] = await db.execute(
    'SELECT id, category_name, sort FROM sign_category ORDER BY sort ASC, id ASC',
  );
  return rows.map((row) => ({
    id: row.id,
    categoryName: row.category_name,
    sort: row.sort,
  }));
}

export async function categoryExists(id) {
  const [rows] = await db.execute(
    'SELECT id FROM sign_category WHERE id = ? LIMIT 1',
    [id],
  );
  return rows.length > 0;
}
