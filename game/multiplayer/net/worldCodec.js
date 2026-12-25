// Copies game objects from one machine to the other, field by field, with no code for any one class.
// Each object is sent once under a net id, then only its changed fields. The copy is made with
// Object.create(prototype): no constructor runs, so a class that crosses keeps its behaviour in
// methods and plain fields, never in a function field (those are left out). Values on the wire:
//   numbers, strings, booleans, null, arrays   as they are (numbers rounded: see roundNumber)
//   another object                              { $o: net id }
//   a shared object (the game, a Firedog)       { $r: token }
//   an image or sound element                   { $dom: id }
//   a canvas drawn at runtime                   { $cv: [width, height, PNG data URL] }, once
//   undefined, Infinity, NaN                    { $u: 1 }, { $n: 'Infinity' }
//   Map, Set, typed array                       { $map }, { $set }, { $ta: type, v }
//   anything else                               { $x: 1 } (null on the other side)

// A dash marks the enemies it hit so that it hits each once: only for the machine that dashed.
export const LOCAL_ONLY_FIELDS = new Set(['_lastDashHitId', '_lastDashEffectId', '_lastDashKameFxId']);
// an enemy at 1/3 of a life is not at 0.33
export const EXACT_FIELDS = new Set(['lives']);
export const NET_FIELD_PREFIX = '_net';

export const PLAIN_OBJECT = 0;
export const NULL_PROTOTYPE = 1;

const UNSENDABLE = new Set([
    'CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D', 'CanvasGradient', 'CanvasPattern',
    'ImageBitmap', 'OffscreenCanvas', 'Path2D', 'ImageData', 'WeakMap', 'WeakSet', 'WeakRef', 'Promise',
]);
const TYPED_ARRAYS = {
    Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array,
    Int32Array, Uint32Array, Float32Array, Float64Array,
};

export const MAX_CANVAS_URL_LENGTH = 48 * 1024;

const SKIP = Symbol('skip');
const NOTHING = Object.freeze({ $x: 1 });
const UNDEFINED = Object.freeze({ $u: 1 });

const isDomNode = (value) => typeof Node !== 'undefined' && value instanceof Node;
const isCanvas = (value) => typeof HTMLCanvasElement !== 'undefined' && value instanceof HTMLCanvasElement;

const canvasCache = new WeakMap();
function encodeCanvas(canvas) {
    let encoded = canvasCache.get(canvas);
    if (encoded) return encoded;
    try {
        const url = canvas.toDataURL('image/png');
        encoded = typeof url === 'string' && url.startsWith('data:image/png') && url.length <= MAX_CANVAS_URL_LENGTH
            ? { $cv: [canvas.width, canvas.height, url] }
            : NOTHING;
    } catch (_) {
        encoded = NOTHING;
    }
    canvasCache.set(canvas, encoded);
    return encoded;
}

function decodeCanvas(encoded) {
    const [width, height, url] = Array.isArray(encoded.$cv) ? encoded.$cv : [];
    const doc = globalThis.document;
    if (!doc || typeof url !== 'string' || !url.startsWith('data:image/png') || url.length > MAX_CANVAS_URL_LENGTH) return null;
    const canvas = doc.createElement('canvas');
    canvas.width = Math.max(0, Math.min(4096, Number(width) || 0));
    canvas.height = Math.max(0, Math.min(4096, Number(height) || 0));
    if (typeof Image === 'function') {
        const image = new Image();
        image.onload = () => canvas.getContext('2d')?.drawImage(image, 0, 0);
        image.src = url;
    }
    return canvas;
}

// Classes by names both machines agree on, from module namespaces in a fixed order (worldClasses.js).
// A class exported by two modules keeps the name from the first.
export class ClassRegistry {
    constructor(modules = []) {
        this._keyOfPrototype = new Map();
        this._prototypeOfKey = new Map();
        this.unknown = new Set();
        for (const [tag, namespace] of modules) this.add(tag, namespace);
    }

    add(tag, namespace) {
        for (const name of Object.keys(namespace).sort()) {
            const value = namespace[name];
            if (typeof value !== 'function' || !value.prototype) continue;
            if (this._keyOfPrototype.has(value.prototype)) continue;
            const key = `${tag}.${name}`;
            this._keyOfPrototype.set(value.prototype, key);
            this._prototypeOfKey.set(key, value.prototype);
        }
        return this;
    }

    get size() {
        return this._prototypeOfKey.size;
    }

    has(key) {
        return this._prototypeOfKey.has(key);
    }

    // An unregistered class goes as a plain object: its fields arrive, its methods do not.
    keyOf(object) {
        const prototype = Object.getPrototypeOf(object);
        if (prototype === Object.prototype) return PLAIN_OBJECT;
        if (prototype === null) return NULL_PROTOTYPE;
        const key = this._keyOfPrototype.get(prototype);
        if (key !== undefined) return key;
        this.unknown.add(prototype.constructor?.name ?? '?');
        return PLAIN_OBJECT;
    }

    prototypeOf(key) {
        if (key === NULL_PROTOTYPE) return null;
        return this._prototypeOfKey.get(key) ?? Object.prototype;
    }
}

// A change: 2 decimals (3 significant digits below 1), off by at most 0.005 px.
export function roundNumber(value) {
    if (Number.isInteger(value)) return value;
    if (Math.abs(value) >= 1) return Math.round(value * 100) / 100;
    return Number(value.toPrecision(3));
}

// A first send: 4 decimals (5 significant digits below 1).
export function roundFirstNumber(value) {
    if (Number.isInteger(value)) return value;
    if (Math.abs(value) >= 1) return Math.round(value * 10000) / 10000;
    return Number(value.toPrecision(5));
}

function roundEncoded(value, field, round = roundNumber) {
    if (typeof value === 'number') return EXACT_FIELDS.has(field) ? value : round(value);
    if (Array.isArray(value)) return value.map((x) => roundEncoded(x, null, round));
    if (value && typeof value === 'object') {
        if ('$ta' in value) return { $ta: value.$ta, v: value.v.map((x) => roundEncoded(x, null, round)) };
        if ('$map' in value) return { $map: value.$map.map(([k, v]) => [roundEncoded(k, null, round), roundEncoded(v, null, round)]) };
        if ('$set' in value) return { $set: value.$set.map((x) => roundEncoded(x, null, round)) };
    }
    return value;
}

function roundFirst(fields) {
    const out = {};
    for (const field of Object.keys(fields)) out[field] = roundEncoded(fields[field], field, roundFirstNumber);
    return out;
}

export class WorldEncoder {
    constructor(registry, { refOf = () => undefined, round = true, functionFields = new Set() } = {}) {
        this.registry = registry;
        this.refOf = refOf;
        this.round = round;
        this._ids = new WeakMap();
        this._nextId = 1;
        this._sent = new Map();
        this._sentLists = null;
        this._visiting = new Set();
        this.functionFields = functionFields;
    }

    idOf(object) {
        let id = this._ids.get(object);
        if (id === undefined) {
            id = this._nextId++;
            this._ids.set(object, id);
        }
        return id;
    }

    sentIdOf(object) {
        const id = this._ids.get(object);
        return id !== undefined && this._sent.has(id) ? id : undefined;
    }

    reset() {
        this._sent.clear();
        this._sentLists = null;
    }

    // Returns what brings the other side from the last encode to now:
    //   n: [[id, class, values, shape]] new objects    sh: [[field, ...]] their shapes, if new
    //   u: [[id, fields]] changed fields               r: [id] no longer reachable
    //   l: { name: [id] } the lists, when they changed
    encode(lists) {
        const table = new Map();
        const listIds = {};
        for (const name of Object.keys(lists)) {
            listIds[name] = [];
            for (const object of lists[name]) {
                if (object && typeof object === 'object') listIds[name].push(this._object(object, table));
            }
        }

        const part = { n: [], u: [], r: [] };
        const shapes = new Map();
        for (const [id, entry] of table) {
            const before = this._sent.get(id);
            const now = new Map();
            let changed = null;
            for (const field of Object.keys(entry.fields)) {
                const exact = entry.fields[field];
                const value = this.round ? roundEncoded(exact, field) : exact;
                const json = JSON.stringify(value);
                now.set(field, json);
                if (before && before.get(field) !== json) (changed ??= {})[field] = value;
            }
            if (before) {
                for (const field of before.keys()) {
                    if (!now.has(field)) (changed ??= {})[field] = UNDEFINED;
                }
            }
            this._sent.set(id, now);
            if (!before) part.n.push(firstSend(id, entry.key, this.round ? roundFirst(entry.fields) : entry.fields, shapes, part));
            else if (changed) part.u.push([id, changed]);
        }
        for (const id of [...this._sent.keys()]) {
            if (!table.has(id)) {
                this._sent.delete(id);
                part.r.push(id);
            }
        }

        const listsJson = JSON.stringify(listIds);
        if (listsJson !== this._sentLists) {
            this._sentLists = listsJson;
            part.l = listIds;
        }
        return part;
    }

    static once(registry, lists, options) {
        const part = new WorldEncoder(registry, options).encode(lists);
        return part.sh ? { l: part.l, n: part.n, sh: part.sh } : { l: part.l, n: part.n };
    }

    _object(object, table) {
        const id = this.idOf(object);
        if (table.has(id)) return id;
        const entry = { key: this.registry.keyOf(object), fields: {} };
        table.set(id, entry); // before its fields, so a loop back to it ends here
        for (const field of Object.keys(object)) {
            if (LOCAL_ONLY_FIELDS.has(field) || field.startsWith(NET_FIELD_PREFIX)) continue;
            if (typeof object[field] === 'function') {
                const name = typeof entry.key === 'string' ? entry.key : (Object.getPrototypeOf(object)?.constructor?.name ?? 'Object');
                this.functionFields.add(`${name}.${field}`);
                continue;
            }
            const value = this._value(object[field], table);
            if (value !== SKIP) entry.fields[field] = value;
        }
        return id;
    }

    _value(value, table) {
        if (value === null) return null;
        switch (typeof value) {
            case 'number': return this._number(value);
            case 'string':
            case 'boolean': return value;
            case 'undefined': return UNDEFINED;
            case 'object': break;
            default: return SKIP;
        }

        const ref = this.refOf(value);
        if (ref !== undefined) return { $r: ref };

        if (isDomNode(value)) {
            const id = value.id;
            if (id && globalThis.document?.getElementById(id) === value) return { $dom: id };
            return isCanvas(value) ? encodeCanvas(value) : NOTHING;
        }
        const typeName = value.constructor?.name;
        if (UNSENDABLE.has(typeName)) return NOTHING;
        if (ArrayBuffer.isView(value)) {
            return TYPED_ARRAYS[typeName] ? { $ta: typeName, v: Array.from(value, (n) => this._number(n)) } : NOTHING;
        }

        if (Array.isArray(value) || value instanceof Map || value instanceof Set) {
            if (this._visiting.has(value)) return NOTHING;
            this._visiting.add(value);
            try {
                const item = (x) => {
                    const encoded = this._value(x, table);
                    return encoded === SKIP ? null : encoded;
                };
                if (Array.isArray(value)) return value.map(item);
                if (value instanceof Map) return { $map: [...value].map(([k, v]) => [item(k), item(v)]) };
                return { $set: [...value].map(item) };
            } finally {
                this._visiting.delete(value);
            }
        }

        return { $o: this._object(value, table) };
    }

    _number(value) {
        return Number.isFinite(value) ? value : { $n: String(value) };
    }
}

function firstSend(id, key, fields, shapes, part) {
    const names = Object.keys(fields);
    const signature = JSON.stringify([key, names]);
    let shape = shapes.get(signature);
    if (shape === undefined) {
        part.sh ??= [];
        shape = part.sh.length;
        part.sh.push(names);
        shapes.set(signature, shape);
    }
    return [id, key, names.map((name) => fields[name]), shape];
}

export function entryFields(part, entry) {
    if (!Array.isArray(entry)) return null;
    const [, , values, shape] = entry;
    if (shape === undefined) return values && typeof values === 'object' && !Array.isArray(values) ? values : {};
    const names = Number.isInteger(shape) && Array.isArray(part?.sh) ? part.sh[shape] : undefined;
    if (!Array.isArray(names) || !Array.isArray(values) || names.length !== values.length) return null;
    const fields = {};
    names.forEach((name, index) => {
        if (typeof name === 'string' && name !== '__proto__') fields[name] = values[index];
    });
    return fields;
}

export class WorldDecoder {
    constructor(registry, { resolveRef = () => null } = {}) {
        this.registry = registry;
        this.resolveRef = resolveRef;
        this.objects = new Map();
        this.lists = {};
        this._ids = new WeakMap();
        this.missing = 0;
    }

    idOf(object) {
        return this._ids.get(object);
    }

    apply(part) {
        const added = [];
        const removed = [];
        const created = [];
        const full = !!part.k;
        const before = full ? new Map(this.objects) : null;
        for (const entry of part.n ?? []) {
            if (!Array.isArray(entry)) continue;
            const [id, key] = entry;
            const fields = entryFields(part, entry);
            if (fields === null) {
                this.missing++;
                continue;
            }
            const prototype = this.registry.prototypeOf(key);
            let object = this.objects.get(id);
            if (full && object && Object.getPrototypeOf(object) === prototype) {
                before.delete(id);
                for (const field of Object.keys(object)) {
                    if (!(field in (fields ?? {})) && !field.startsWith(NET_FIELD_PREFIX)) delete object[field];
                }
            } else {
                object = Object.create(prototype);
                this.objects.set(id, object);
                this._ids.set(object, id);
                added.push(object);
            }
            created.push([object, fields ?? {}]);
        }
        if (full) {
            for (const [id, object] of before) {
                if (this.objects.get(id) !== object) continue;
                this.objects.delete(id);
                removed.push(object);
            }
        }
        // fields after every new object exists, so they can point at each other
        for (const [object, fields] of created) this._fill(object, fields);
        for (const entry of part.u ?? []) {
            if (!Array.isArray(entry)) continue;
            const [id, fields] = entry;
            const object = this.objects.get(id);
            if (object) this._fill(object, fields);
            else this.missing++;
        }
        for (const id of Array.isArray(part.r) ? part.r : []) {
            const object = this.objects.get(id);
            if (!object) continue;
            this.objects.delete(id);
            removed.push(object);
        }
        if (part.l && typeof part.l === 'object') {
            const lists = {};
            for (const name of Object.keys(part.l)) {
                lists[name] = [];
                for (const id of Array.isArray(part.l[name]) ? part.l[name] : []) {
                    const object = this.objects.get(id);
                    if (object) lists[name].push(object);
                    else this.missing++;
                }
            }
            this.lists = lists;
        }
        return { added, removed };
    }

    decodeValue(encoded) {
        return this._value(encoded);
    }

    _fill(object, fields) {
        if (!fields || typeof fields !== 'object') return;
        for (const field of Object.keys(fields)) {
            if (field === '__proto__') continue;
            const value = this._value(fields[field]);
            try {
                object[field] = value;
            } catch (_) {
                // a getter-only property on the prototype: give the copy its own
                Object.defineProperty(object, field, { value, writable: true, enumerable: true, configurable: true });
            }
        }
    }

    _value(encoded) {
        if (encoded === null || typeof encoded !== 'object') return encoded;
        if (Array.isArray(encoded)) return encoded.map((x) => this._value(x));
        if ('$o' in encoded) return this.objects.get(encoded.$o) ?? null;
        if ('$r' in encoded) return this.resolveRef(encoded.$r) ?? null;
        if ('$u' in encoded) return undefined;
        if ('$n' in encoded) return Number(encoded.$n);
        if ('$dom' in encoded) return globalThis.document?.getElementById(String(encoded.$dom)) ?? null;
        if ('$x' in encoded) return null;
        if ('$cv' in encoded) return decodeCanvas(encoded);
        if ('$map' in encoded) {
            const pairs = Array.isArray(encoded.$map) ? encoded.$map : [];
            return new Map(pairs.map((pair) => [this._value(pair?.[0]), this._value(pair?.[1])]));
        }
        if ('$set' in encoded) {
            return new Set((Array.isArray(encoded.$set) ? encoded.$set : []).map((x) => this._value(x)));
        }
        if ('$ta' in encoded) {
            const Type = Object.hasOwn(TYPED_ARRAYS, encoded.$ta) ? TYPED_ARRAYS[encoded.$ta] : null;
            const values = Array.isArray(encoded.v) ? encoded.v : [];
            return Type ? new Type(values) : values;
        }
        return null;
    }
}
