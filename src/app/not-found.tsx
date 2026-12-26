import Link from "next/link";
import styles from "./not-found.module.css";

export default function NotFound() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1>Страница не найдена</h1>
        <p>Возможно, адрес изменился или в ссылке опечатка.</p>
        <Link href="/">Вернуться на главную</Link>
      </div>
    </main>
  );
}
