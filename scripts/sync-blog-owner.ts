import { pool } from "../src/server/events/db";
import { SiteAccessError, syncBlogOwner } from "../src/server/cms/staff";

async function main() {
  try {
    const status = await syncBlogOwner();
    console.log({ synced: "Доступ автора обновлён.", unchanged: "Доступ автора уже настроен.", disabled: "Доступ автора отключён." }[status]);
  } catch (error) {
    console.error(error instanceof SiteAccessError ? error.message : "Не удалось проверить доступ автора.");
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void main();
