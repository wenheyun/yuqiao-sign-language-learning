import { db } from '../config/db.js';

export async function saveStoredFile(fileName, contentType, data) {
  await db.execute(
    `INSERT INTO stored_file (file_name, content_type, size_bytes, content)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (file_name) DO UPDATE SET
       content_type = EXCLUDED.content_type,
       size_bytes = EXCLUDED.size_bytes,
       content = EXCLUDED.content`,
    [fileName, contentType, data.length, data],
  );
}

export async function getStoredFile(fileName) {
  const [rows] = await db.execute(
    'SELECT file_name, content_type, size_bytes, content FROM stored_file WHERE file_name = ?',
    [fileName],
  );
  return rows[0] || null;
}
