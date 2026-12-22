const { randomUUID } = require("crypto");

const deepClone = (obj) => (obj === undefined ? undefined : JSON.parse(JSON.stringify(obj)));

const matchesFilter = (doc, filter = {}) => {
  for (const [key, cond] of Object.entries(filter)) {
    const val = doc[key];
    if (cond && typeof cond === "object" && !Array.isArray(cond)) {
      if ("$gt" in cond && !(val > cond.$gt)) return false;
      if ("$gte" in cond && !(val >= cond.$gte)) return false;
      if ("$lt" in cond && !(val < cond.$lt)) return false;
      if ("$lte" in cond && !(val <= cond.$lte)) return false;
      if ("$ne" in cond && val === cond.$ne) return false;
      if ("$in" in cond && !cond.$in.includes(val)) return false;
    } else if (String(val) !== String(cond)) {
      return false;
    }
  }
  return true;
};

const wrapDoc = (raw, store, stripPassword = true) => {
  if (!raw) return null;
  const doc = { ...raw };
  Object.defineProperty(doc, "toJSON", {
    enumerable: false,
    value() {
      const copy = { ...doc };
      copy.id = String(copy._id);
      delete copy._id;
      delete copy.__v;
      if (stripPassword) delete copy.password;
      return copy;
    },
  });
  Object.defineProperty(doc, "save", {
    enumerable: false,
    value: async () => {
      const idx = store.findIndex((item) => String(item._id) === String(doc._id));
      const updated = { ...doc, updatedAt: new Date() };
      if (idx >= 0) store[idx] = updated;
      else store.push(updated);
      Object.assign(doc, updated);
      return doc;
    },
  });
  return doc;
};

class Query {
  constructor(execFn, isArray = false, stripPassword = true) {
    this._execFn = execFn;
    this._isArray = isArray;
    this._stripPassword = stripPassword;
    this._sortSpec = null;
    this._limitNum = null;
    this._select = null;
    this._lean = false;
  }

  sort(spec) {
    this._sortSpec = spec;
    return this;
  }

  limit(n) {
    this._limitNum = n;
    return this;
  }

  select(sel) {
    this._select = sel;
    return this;
  }

  lean() {
    this._lean = true;
    return this;
  }

  async _run() {
    let result = await this._execFn();
    if (this._isArray) {
      let rows = [...result];
      if (this._sortSpec) {
        const entries = Object.entries(this._sortSpec);
        rows.sort((a, b) => {
          for (const [k, dir] of entries) {
            if (a[k] < b[k]) return -1 * dir;
            if (a[k] > b[k]) return 1 * dir;
          }
          return 0;
        });
      }
      if (typeof this._limitNum === "number") {
        rows = rows.slice(0, this._limitNum);
      }
      return rows.map((r) => {
        const copy = deepClone(r);
        if (this._stripPassword && this._select !== "+password") delete copy.password;
        return this._lean ? copy : wrapDoc(copy, [], this._stripPassword);
      });
    }
    if (!result) return null;
    const copy = deepClone(result);
    if (this._stripPassword && this._select !== "+password") delete copy.password;
    return this._lean ? copy : wrapDoc(copy, this._storeRef || [], this._stripPassword);
  }

  then(resolve, reject) {
    return this._run().then(resolve, reject);
  }
}

const createInMemoryModel = ({ uniqueKeys = [], stripPassword = false } = {}) => {
  const store = [];

  const checkUnique = (doc, ignoreId = null) => {
    for (const keyGroup of uniqueKeys) {
      const collision = store.find((item) => {
        if (ignoreId && String(item._id) === String(ignoreId)) return false;
        return keyGroup.every((k) => String(item[k]) === String(doc[k]));
      });
      if (collision) {
        const err = new Error(`E11000 duplicate key error on ${keyGroup.join(",")}`);
        err.code = 11000;
        throw err;
      }
    }
  };

  return {
    _store: store,
    async deleteMany(filter = {}) {
      for (let i = store.length - 1; i >= 0; i -= 1) {
        if (matchesFilter(store[i], filter)) store.splice(i, 1);
      }
    },
    async create(data) {
      const now = new Date();
      const doc = {
        _id: randomUUID(),
        createdAt: now,
        updatedAt: now,
        ...deepClone(data),
      };
      if (doc.email) doc.email = doc.email.toLowerCase().trim();
      checkUnique(doc);
      store.push(doc);
      return wrapDoc(doc, store, stripPassword);
    },
    find(filter = {}) {
      return new Query(() => store.filter((d) => matchesFilter(d, filter)), true, stripPassword);
    },
    findOne(filter = {}) {
      const q = new Query(
        () => store.find((d) => matchesFilter(d, filter)) || null,
        false,
        stripPassword
      );
      q._storeRef = store;
      return q;
    },
    findById(id) {
      const q = new Query(
        () => store.find((d) => String(d._id) === String(id)) || null,
        false,
        stripPassword
      );
      q._storeRef = store;
      return q;
    },
    findOneAndUpdate(filter, update = {}, options = {}) {
      const q = new Query(() => {
        const idx = store.findIndex((d) => matchesFilter(d, filter));
        if (idx < 0) return null;
        const target = store[idx];
        const prev = deepClone(target);
        if (update.$set) {
          for (const [k, v] of Object.entries(update.$set)) {
            target[k] = deepClone(v);
          }
        }
        if (update.$inc) {
          for (const [k, delta] of Object.entries(update.$inc)) {
            target[k] = (Number(target[k]) || 0) + delta;
          }
        }
        target.updatedAt = new Date();
        return options.new ? target : prev;
      }, false, stripPassword);
      q._storeRef = store;
      return q;
    },
    async aggregate(pipeline = []) {
      let rows = deepClone(store);
      for (const stage of pipeline) {
        if (stage.$match) {
          rows = rows.filter((r) => matchesFilter(r, stage.$match));
        } else if (stage.$group) {
          const grouped = new Map();
          for (const row of rows) {
            const key = String(row.userId);
            if (!grouped.has(key)) {
              grouped.set(key, {
                _id: row.userId,
                userName: row.userName,
                totalPoints: 0,
                correctPredictions: 0,
                totalPredictions: 0,
              });
            }
            const acc = grouped.get(key);
            acc.userName = row.userName;
            acc.totalPoints += Number(row.points) || 0;
            if (row.points === 10) acc.correctPredictions += 1;
            acc.totalPredictions += 1;
          }
          rows = [...grouped.values()];
        } else if (stage.$sort) {
          const entries = Object.entries(stage.$sort);
          rows.sort((a, b) => {
            for (const [k, dir] of entries) {
              if (a[k] < b[k]) return -1 * dir;
              if (a[k] > b[k]) return 1 * dir;
            }
            return 0;
          });
        } else if (stage.$limit) {
          rows = rows.slice(0, stage.$limit);
        }
      }
      return rows;
    },
  };
};

const installInMemoryModels = () => {
  const originals = {};
  const specs = [
    ["../../models/user.model", { uniqueKeys: [["email"]], stripPassword: true }],
    ["../../models/match.model", { uniqueKeys: [["matchId"]] }],
    ["../../models/ball.model", { uniqueKeys: [["matchId", "seq"]] }],
    [
      "../../models/prediction.model",
      { uniqueKeys: [["userId", "matchId", "matchCycle", "innings", "over"]] },
    ],
    ["../../models/chat.model", { uniqueKeys: [] }],
  ];

  const methods = [
    "deleteMany",
    "create",
    "find",
    "findOne",
    "findById",
    "findOneAndUpdate",
    "aggregate",
  ];

  for (const [relPath, opts] of specs) {
    const Model = require(relPath);
    const fake = createInMemoryModel(opts);
    originals[relPath] = {};
    for (const m of methods) {
      originals[relPath][m] = Model[m];
      Model[m] = fake[m].bind(fake);
    }
  }

  return () => {
    for (const [relPath, origMethods] of Object.entries(originals)) {
      const Model = require(relPath);
      for (const [m, fn] of Object.entries(origMethods)) {
        Model[m] = fn;
      }
    }
  };
};

module.exports = { installInMemoryModels };
