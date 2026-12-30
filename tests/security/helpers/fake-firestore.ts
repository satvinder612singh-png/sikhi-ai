/**
 * Minimal in-memory Firestore (Admin SDK subset) used to exercise the real route
 * code with SYNTHETIC data only. It models the behaviours the security fixes
 * depend on: create() failing when a doc exists (gRPC code 6), batched writes,
 * and transactions that read-then-write.
 */

type Data = Record<string, unknown>;

export class FakeDocSnap {
  constructor(
    public ref: FakeDocRef,
    private _data: Data | undefined
  ) {}
  get exists() {
    return this._data !== undefined;
  }
  get id() {
    return this.ref.id;
  }
  data() {
    return this._data === undefined ? undefined : structuredCloneSafe(this._data);
  }
  get(field: string) {
    return field.split(".").reduce<unknown>((v, key) => (v as Data | undefined)?.[key], this.data());
  }
}

function structuredCloneSafe<T>(v: T): T {
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T);
}

function mergeDeep(base: Data, patch: Data): Data {
  const out: Data = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      typeof out[k] === "object" &&
      out[k] &&
      !Array.isArray(out[k]) &&
      (v as { constructor?: unknown }).constructor === Object
    ) {
      out[k] = mergeDeep(out[k] as Data, v as Data);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export class FakeDocRef {
  constructor(
    private store: FakeFirestore,
    public path: string
  ) {}
  get id() {
    return this.path.split("/").pop() as string;
  }
  get parent() {
    return new FakeCollectionRef(this.store, this.path.split("/").slice(0, -1).join("/"));
  }
  collection(name: string) {
    return new FakeCollectionRef(this.store, `${this.path}/${name}`);
  }
  async get() {
    return new FakeDocSnap(this, this.store.docs.get(this.path));
  }
  async set(data: Data, opts?: { merge?: boolean }) {
    this.store.applySet(this.path, data, opts);
  }
  async create(data: Data) {
    this.store.applyCreate(this.path, data);
  }
  async update(data: Data) {
    if (!this.store.docs.has(this.path)) throw codeError(5, "NOT_FOUND");
    this.store.applySet(this.path, data, { merge: true });
  }
  async delete() {
    this.store.docs.delete(this.path);
  }
}

function codeError(code: number, message: string) {
  const e = new Error(message) as Error & { code: number };
  e.code = code;
  return e;
}

class FakeQuery {
  protected filters: Array<{ field: string; op: string; value: unknown }> = [];
  protected max = Infinity;
  protected sort: { field: string; dir: number } | null = null;
  protected only: string[] | null = null;
  constructor(
    protected store: FakeFirestore,
    protected collectionPath: string
  ) {}
  private copy() {
    const q = new FakeQuery(this.store, this.collectionPath);
    q.filters = [...this.filters];
    q.max = this.max;
    q.sort = this.sort;
    q.only = this.only;
    return q;
  }
  where(field: string, op: string, value: unknown) {
    const q = this.copy();
    q.filters.push({ field, op, value });
    return q;
  }
  limit(n: number) {
    const q = this.copy();
    q.max = n;
    return q;
  }
  orderBy(field?: string, dir: "asc" | "desc" = "asc") {
    const q = this.copy();
    if (field) q.sort = { field, dir: dir === "desc" ? -1 : 1 };
    return q;
  }
  select(...fields: string[]) {
    const q = this.copy();
    q.only = fields;
    return q;
  }
  async get() {
    const prefix = `${this.collectionPath}/`;
    const docs: FakeDocSnap[] = [];
    for (const [path, data] of this.store.docs) {
      if (!path.startsWith(prefix) || path.slice(prefix.length).includes("/")) continue;
      const ok = this.filters.every((f) => {
        const actual = data[f.field];
        if (f.op === "==") return actual === f.value;
        if (f.op === "!=") return actual !== f.value;
        if (f.op === "in") return Array.isArray(f.value) && f.value.includes(actual);
        return true;
      });
      if (ok) docs.push(new FakeDocSnap(new FakeDocRef(this.store, path), this.only ? Object.fromEntries(Object.entries(data).filter(([k]) => this.only!.includes(k))) : data));
    }
    // Numbers are put in order. Other values keep the order they were written in, as before.
    const { sort } = this;
    if (sort) docs.sort((a, b) => { const x = a.get(sort.field), y = b.get(sort.field); return typeof x === "number" && typeof y === "number" ? (x - y) * sort.dir : 0; });
    if (docs.length > this.max) docs.length = this.max;
    return { docs, empty: docs.length === 0, size: docs.length, forEach: (cb: (d: FakeDocSnap) => void) => docs.forEach(cb) };
  }
}

export class FakeCollectionRef extends FakeQuery {
  constructor(store: FakeFirestore, path: string) {
    super(store, path);
  }
  doc(id?: string) {
    const docId = id || `auto_${Math.random().toString(36).slice(2, 10)}`;
    return new FakeDocRef(this.store, `${this.collectionPath}/${docId}`);
  }
}

type BatchOp =
  | { kind: "set"; ref: FakeDocRef; data: Data; opts?: { merge?: boolean } }
  | { kind: "create"; ref: FakeDocRef; data: Data }
  | { kind: "delete"; ref: FakeDocRef };

export class FakeFirestore {
  docs = new Map<string, Data>();
  /** Records every committed write path (for "nothing else was touched" asserts). */
  writes: string[] = [];

  applySet(path: string, data: Data, opts?: { merge?: boolean }) {
    const prev = this.docs.get(path);
    this.docs.set(path, opts?.merge && prev ? mergeDeep(prev, data) : { ...data });
    this.writes.push(path);
  }
  applyCreate(path: string, data: Data) {
    if (this.docs.has(path)) throw codeError(6, "ALREADY_EXISTS");
    this.docs.set(path, { ...data });
    this.writes.push(path);
  }

  collection(name: string) {
    return new FakeCollectionRef(this, name);
  }
  doc(path: string) {
    return new FakeDocRef(this, path);
  }
  settings() {}
  /** The last argument may be read options, as in the real library. */
  async getAll(...refs: (FakeDocRef | { fieldMask?: string[] })[]) {
    return Promise.all(refs.filter((ref): ref is FakeDocRef => ref instanceof FakeDocRef).map((ref) => ref.get()));
  }

  seed(path: string, data: Data) {
    this.docs.set(path, data);
  }
  read(path: string) {
    return this.docs.get(path);
  }

  batch() {
    const ops: BatchOp[] = [];
    const batch = {
      set: (ref: FakeDocRef, data: Data, opts?: { merge?: boolean }) => {
        ops.push({ kind: "set", ref, data, opts });
        return batch;
      },
      create: (ref: FakeDocRef, data: Data) => {
        ops.push({ kind: "create", ref, data });
        return batch;
      },
      update: (ref: FakeDocRef, data: Data) => {
        ops.push({ kind: "set", ref, data, opts: { merge: true } });
        return batch;
      },
      delete: (ref: FakeDocRef) => {
        ops.push({ kind: "delete", ref });
        return batch;
      },
      commit: async () => {
        // Atomic: validate all creates first, then apply.
        for (const op of ops) {
          if (op.kind === "create" && this.docs.has(op.ref.path)) {
            throw codeError(6, "ALREADY_EXISTS");
          }
        }
        for (const op of ops) {
          if (op.kind === "set") this.applySet(op.ref.path, op.data, op.opts);
          else if (op.kind === "create") this.applyCreate(op.ref.path, op.data);
          else this.docs.delete(op.ref.path);
        }
      },
    };
    return batch;
  }

  // Real Firestore retries a transaction whose reads changed under it; running
  // transactions one at a time gives the same observable result.
  private txQueue: Promise<unknown> = Promise.resolve();
  runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
    const run = this.txQueue.then(() => this.runTransactionNow(fn));
    this.txQueue = run.catch(() => undefined);
    return run;
  }
  private async runTransactionNow<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
    const ops: BatchOp[] = [];
    const tx = {
      get: async (ref: FakeDocRef) => ref.get(),
      set: (ref: FakeDocRef, data: Data, opts?: { merge?: boolean }) => {
        ops.push({ kind: "set", ref, data, opts });
      },
      create: (ref: FakeDocRef, data: Data) => {
        ops.push({ kind: "create", ref, data });
      },
      update: (ref: FakeDocRef, data: Data) => {
        ops.push({ kind: "set", ref, data, opts: { merge: true } });
      },
      delete: (ref: FakeDocRef) => {
        ops.push({ kind: "delete", ref });
      },
    };
    const result = await fn(tx);
    for (const op of ops) {
      if (op.kind === "set") this.applySet(op.ref.path, op.data, op.opts);
      else if (op.kind === "create") this.applyCreate(op.ref.path, op.data);
      else this.docs.delete(op.ref.path);
    }
    return result;
  }
}

/** Fake Cloud Storage bucket recording delete() calls. */
export class FakeBucket {
  name: string;
  objects = new Map<string, { metadata: Record<string, string>; data?: Buffer }>();
  deleted: string[] = [];
  /** Test hook: the next call of this kind throws once (simulates a crash/outage). */
  failNext = new Set<"move" | "delete">();
  constructor(name = "demo-bucket.appspot.com") {
    this.name = name;
  }
  addObject(path: string, ownerUid?: string) {
    this.objects.set(path, { metadata: ownerUid ? { ownerUid } : {} });
  }
  file(path: string) {
    return {
      getMetadata: async () => {
        const o = this.objects.get(path);
        if (!o) throw new Error("No such object");
        return [{ metadata: o.metadata }];
      },
      exists: async () => [this.objects.has(path)],
      move: async (dest: string) => {
        if (this.failNext.delete("move")) throw new Error("storage outage");
        const o = this.objects.get(path);
        if (!o) throw new Error("No such object");
        this.objects.set(dest, o);
        this.objects.delete(path);
      },
      delete: async () => {
        if (this.failNext.delete("delete")) throw new Error("storage outage");
        this.deleted.push(path);
        this.objects.delete(path);
      },
      save: async (buf: unknown, opts: { metadata?: { metadata?: Record<string, string> } }) => {
        this.objects.set(path, { metadata: opts?.metadata?.metadata || {}, ...(buf instanceof Uint8Array ? { data: Buffer.from(buf) } : {}) });
      },
      download: async () => {
        const o = this.objects.get(path);
        if (!o?.data) throw new Error("No such object");
        return [Buffer.from(o.data)];
      },
    };
  }
}
