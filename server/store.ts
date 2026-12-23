import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { OrderState } from '../src/domain/engine';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;

/**
 * У каждого посетителя своя копия заявки, чтобы проверяющие не мешали друг другу.
 * В базе хранится только хеш ключа: по утёкшей базе чужую заявку не открыть.
 */
export class OrderStore {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS orders (
        token_hash TEXT PRIMARY KEY,
        number     TEXT NOT NULL,
        state      TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS orders_updated_at ON orders (updated_at);
    `);
  }

  create(number: string, state: OrderState, now: number): string {
    this.cleanUp(now);
    const token = randomBytes(32).toString('base64url');
    this.db
      .prepare('INSERT INTO orders (token_hash, number, state, updated_at) VALUES (?, ?, ?, ?)')
      .run(hash(token), number, JSON.stringify(state), now);
    return token;
  }

  find(token: string): { number: string; state: OrderState } | null {
    const row = this.db
      .prepare('SELECT number, state FROM orders WHERE token_hash = ?')
      .get(hash(token));
    if (!row) return null;
    return { number: String(row.number), state: JSON.parse(String(row.state)) as OrderState };
  }

  save(token: string, state: OrderState, now: number): void {
    this.db
      .prepare('UPDATE orders SET state = ?, updated_at = ? WHERE token_hash = ?')
      .run(JSON.stringify(state), now, hash(token));
  }

  close(): void {
    this.db.close();
  }

  /** Удаляет копии старше суток и не даёт базе расти бесконечно. */
  private cleanUp(now: number): void {
    this.db.prepare('DELETE FROM orders WHERE updated_at < ?').run(now - DAY_MS);
    this.db
      .prepare(
        `DELETE FROM orders WHERE token_hash IN (
           SELECT token_hash FROM orders ORDER BY updated_at DESC LIMIT -1 OFFSET ?
         )`,
      )
      .run(MAX_SESSIONS - 1);
  }
}

function hash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
