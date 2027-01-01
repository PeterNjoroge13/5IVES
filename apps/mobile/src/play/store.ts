/**
 * A tiny stand-in for Firestore that lives in memory, for the play version only. It knows just enough for
 * the real server code and the real app to run in one page: the admin calls below, and listeners.
 */
type Data = Record<string, unknown>;
type Op = '==' | 'in' | '<' | '<=' | '>' | '>=' | 'array-contains' | 'array-contains-any';
type Filter = { field: string; op: Op; value: unknown };
type Plan = { filters: Filter[]; order: { field: string; down: boolean }[]; max: number };
type Write = { kind: 'create' | 'set' | 'merge' | 'update' | 'delete'; path: string; data?: Data };

const copy = <T>(x: T): T => (x === undefined ? x : (JSON.parse(JSON.stringify(x)) as T));
const REMOVE = { __play: 'remove' } as const;
const isRemove = (x: unknown) => typeof x === 'object' && x !== null && '__play' in x;
export const FieldValue = { delete: () => REMOVE };
const isMap = (x: unknown): x is Data => typeof x === 'object' && x !== null && !Array.isArray(x) && !isRemove(x);

class StoreError extends Error {
  constructor(readonly code: number, message: string) {
    super(message);
  }
}

const pick = (data: Data | undefined, field: string): unknown =>
  field.split('.').reduce<unknown>((at, key) => (isMap(at) ? at[key] : undefined), data);

const passes = (data: Data, { field, op, value }: Filter): boolean => {
  const mine = pick(data, field);
  const list = Array.isArray(mine) ? (mine as unknown[]) : [];
  switch (op) {
    case '==': return mine === value;
    case 'in': return (value as unknown[]).includes(mine);
    case 'array-contains': return list.includes(value);
    case 'array-contains-any': return (value as unknown[]).some((v) => list.includes(v));
  }
  if (typeof mine !== typeof value || mine === null) return false;
  const [a, b] = [mine as number, value as number];
  return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
};

const split = (path: string): [parent: string, id: string] => {
  const at = path.lastIndexOf('/');
  return [path.slice(0, at), path.slice(at + 1)];
};
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => b.toString(16).padStart(2, '0')).join('');

export class Store {
  private folders = new Map<string, Map<string, Data>>();
  private watchers = new Set<() => void>();
  private telling = false;
  private line: Promise<unknown> = Promise.resolve();

  read(path: string): Data | undefined {
    const [parent, id] = split(path);
    return copy(this.folders.get(parent)?.get(id));
  }
  list(parents: (folder: string) => boolean, plan: Plan): { path: string; data: Data }[] {
    const found: { path: string; data: Data }[] = [];
    for (const [folder, docs] of this.folders)
      if (parents(folder))
        for (const [id, data] of docs)
          if (plan.filters.every((f) => passes(data, f)) && plan.order.every((o) => pick(data, o.field) !== undefined)) found.push({ path: `${folder}/${id}`, data });
    found.sort((a, b) => {
      for (const { field, down } of plan.order) {
        const [x, y] = [pick(a.data, field) as number, pick(b.data, field) as number];
        if (x !== y) return (x < y ? -1 : 1) * (down ? -1 : 1);
      }
      return a.path < b.path ? -1 : 1;
    });
    return found.slice(0, plan.max).map((d) => copy(d));
  }

  /** All or nothing, like the real thing. */
  write(all: Write[]): void {
    const next = new Map<string, Data | undefined>();
    const now = (path: string) => (next.has(path) ? next.get(path) : this.read(path));
    for (const { kind, path, data = {} } of all) {
      const old = now(path);
      if (kind === 'create' && old) throw new StoreError(6, `${path} already exists`);
      if (kind === 'update' && !old) throw new StoreError(5, `${path} does not exist`);
      if (kind === 'delete') next.set(path, undefined);
      else if (kind === 'update') {
        const fresh = old as Data;
        for (const [key, value] of Object.entries(data)) {
          const keys = key.split('.');
          const last = keys.pop() as string;
          let at = fresh;
          for (const k of keys) at = (isMap(at[k]) ? at[k] : (at[k] = {})) as Data;
          if (isRemove(value)) delete at[last];
          else at[last] = copy(value);
        }
        next.set(path, fresh);
      } else next.set(path, kind === 'merge' ? this.blend(old ?? {}, data) : copy(data));
    }
    for (const [path, data] of next) {
      const [parent, id] = split(path);
      const folder = this.folders.get(parent) ?? new Map<string, Data>();
      if (data) folder.set(id, data);
      else folder.delete(id);
      this.folders.set(parent, folder);
    }
    this.tell();
  }
  private blend(old: Data, data: Data): Data {
    for (const [key, value] of Object.entries(data)) {
      const was = old[key];
      if (isRemove(value)) delete old[key];
      else old[key] = isMap(value) && isMap(was) ? this.blend(was, value) : copy(value);
    }
    return old;
  }

  /** One at a time, so nothing one of them read can change before it writes. */
  inTurn<T>(task: () => Promise<T>): Promise<T> {
    const mine = this.line.then(task);
    this.line = mine.catch(() => undefined);
    return mine;
  }

  watch(fn: () => void): () => void {
    this.watchers.add(fn);
    return () => void this.watchers.delete(fn);
  }
  private tell() {
    if (this.telling) return;
    this.telling = true;
    queueMicrotask(() => {
      this.telling = false;
      for (const fn of [...this.watchers]) fn();
    });
  }

  removeUnder(path: string): void {
    for (const folder of [...this.folders.keys()]) if (folder.startsWith(`${path}/`)) this.folders.delete(folder);
    this.write([{ kind: 'delete', path }]);
  }
  clear(): void {
    this.folders.clear();
    this.tell();
  }
  save(skip: (folder: string) => boolean): string {
    return JSON.stringify([...this.folders].filter(([f, docs]) => docs.size && !skip(f)).map(([f, docs]) => [f, [...docs]]));
  }
  load(saved: string): void {
    this.folders = new Map((JSON.parse(saved) as [string, [string, Data][]][]).map(([f, docs]) => [f, new Map(docs)]));
    this.tell();
  }
}

/* The same shapes as firebase-admin. */

export class Snap {
  constructor(readonly ref: Doc, private readonly value: Data | undefined) {}
  get id() { return this.ref.id; }
  get exists() { return this.value !== undefined; }
  data() { return copy(this.value); }
  get(field: string) { return pick(this.value, field); }
}
const many = (docs: Snap[]) => ({ docs, size: docs.length, empty: docs.length === 0, forEach: (fn: (d: Snap) => void) => docs.forEach(fn) });

export class Query {
  constructor(
    readonly store: Store,
    private readonly folders: (folder: string) => boolean,
    private readonly plan: Plan = { filters: [], order: [], max: Infinity },
  ) {}
  private with(p: Partial<Plan>) { return new Query(this.store, this.folders, { ...this.plan, ...p }); }
  where(field: string, op: Op, value: unknown) { return this.with({ filters: [...this.plan.filters, { field, op, value }] }); }
  orderBy(field: string, way: 'asc' | 'desc' = 'asc') { return this.with({ order: [...this.plan.order, { field, down: way === 'desc' }] }); }
  limit(max: number) { return this.with({ max }); }
  select() { return this; }
  now() { return many(this.store.list(this.folders, this.plan).map((d) => new Snap(new Doc(this.store, d.path), d.data))); }
  async get() { return this.now(); }
}

export class Folder extends Query {
  constructor(store: Store, readonly path: string) {
    super(store, (f) => f === path);
  }
  get id() { return split(this.path)[1]; }
  get parent(): Doc | null { return this.path.includes('/') ? new Doc(this.store, split(this.path)[0]) : null; }
  doc(id: string = newId()) { return new Doc(this.store, `${this.path}/${id}`); }
}

export class Doc {
  constructor(readonly store: Store, readonly path: string) {}
  get id() { return split(this.path)[1]; }
  get parent() { return new Folder(this.store, split(this.path)[0]); }
  collection(name: string) { return new Folder(this.store, `${this.path}/${name}`); }
  now() { return new Snap(this, this.store.read(this.path)); }
  async get() { return this.now(); }
  async create(data: Data) { this.store.write([{ kind: 'create', path: this.path, data }]); }
  async set(data: Data, o?: { merge?: boolean }) { this.store.write([{ kind: o?.merge ? 'merge' : 'set', path: this.path, data }]); }
  async update(data: Data) { this.store.write([{ kind: 'update', path: this.path, data }]); }
  async delete() { this.store.write([{ kind: 'delete', path: this.path }]); }
}

class Batch {
  protected readonly writes: Write[] = [];
  constructor(protected readonly store: Store) {}
  private add(kind: Write['kind'], ref: Doc, data?: Data) {
    this.writes.push({ kind, path: ref.path, data });
    return this;
  }
  create(ref: Doc, data: Data) { return this.add('create', ref, data); }
  set(ref: Doc, data: Data, o?: { merge?: boolean }) { return this.add(o?.merge ? 'merge' : 'set', ref, data); }
  update(ref: Doc, data: Data) { return this.add('update', ref, data); }
  delete(ref: Doc) { return this.add('delete', ref); }
  async commit() { this.store.write(this.writes); }
}
class Tx extends Batch {
  async get(what: Doc | Query) { return what.now(); }
  async getAll(...refs: unknown[]) { return refs.filter((r) => r instanceof Doc).map((r) => r.now()); }
}

export const adminDb = (store: Store) => ({
  doc: (path: string) => new Doc(store, path),
  collection: (path: string) => new Folder(store, path),
  collectionGroup: (name: string) => new Query(store, (f) => f === name || f.endsWith(`/${name}`)),
  batch: () => new Batch(store),
  // The last one may be options, such as which fields to read. Everything is read here.
  getAll: async (...refs: unknown[]) => refs.filter((r) => r instanceof Doc).map((r) => r.now()),
  runTransaction: <T>(body: (tx: Tx) => Promise<T>): Promise<T> =>
    store.inTurn(async () => {
      const tx = new Tx(store);
      const result = await body(tx);
      await tx.commit();
      return result;
    }),
  recursiveDelete: async (ref: Doc) => store.removeUnder(ref.path),
});
