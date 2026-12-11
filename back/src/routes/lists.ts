import express from 'express';
import { STATUS_LABELS } from '../domain/colors.js';
import { countUsage, propagateRename, type UsageField } from '../repos/complaints.js';
import { addName, deleteName, listNames, renameName, type ListKind } from '../repos/lists.js';
import { addStatus, deleteStatus, listStatuses, renameStatus } from '../repos/statuses.js';
import { bodyOf, cut, locked, strip } from './util.js';

interface Ops {
  list: () => Promise<unknown[]>;
  add: (name: string) => Promise<unknown[]>;
  rename: (o: string, n: string) => Promise<boolean>;
  remove: (name: string) => Promise<void>;
  field: UsageField;
}

const NATIVE = new Set(Object.values(STATUS_LABELS));

function nameList(kind: ListKind, field: UsageField): Ops {
  return {
    list: () => listNames(kind),
    add: (n) => addName(kind, n),
    rename: (o, n) => renameName(kind, o, n),
    remove: (n) => deleteName(kind, n),
    field,
  };
}

function mount(r: express.Router, path: string, key: string, ops: Ops, guardNative: boolean): void {
  r.get(`/api/${path}`, async (_req, res) => {
    res.json({ [key]: await ops.list() });
  });

  r.post(`/api/${path}`, locked(async (req, res) => {
    const name = cut(strip(bodyOf(req).name), 60);
    if (guardNative && NATIVE.has(name)) {
      res.status(400).json({ ok: false, error: 'Esse nome já é um status nativo da API.' });
      return;
    }
    res.json({ ok: true, [key]: name ? await ops.add(name) : await ops.list() });
  }));

  r.post(`/api/${path}/rename`, locked(async (req, res) => {
    const b = bodyOf(req);
    const oldName = strip(b.old);
    const newName = cut(strip(b.new), 60);
    if (guardNative && NATIVE.has(oldName)) {
      res.status(400).json({ ok: false, error: 'Status nativo não pode ser renomeado.' });
      return;
    }
    if (!newName) {
      res.status(400).json({ ok: false, error: 'Nome novo é obrigatório.' });
      return;
    }
    if (!(await ops.rename(oldName, newName))) {
      res.status(400).json({ ok: false, error: 'Já existe um item com esse nome.' });
      return;
    }
    await propagateRename(ops.field, oldName, newName);
    res.json({ ok: true });
  }));

  r.post(`/api/${path}/delete`, locked(async (req, res) => {
    const name = strip(bodyOf(req).name);
    if (guardNative && NATIVE.has(name)) {
      res.status(400).json({ ok: false, error: 'Status nativo não pode ser excluído.' });
      return;
    }
    const used = await countUsage(ops.field, name);
    if (used > 0) {
      res.status(400).json({ ok: false, error: `${used} reclamação(ões) usam isso — reatribua antes de excluir.` });
      return;
    }
    await ops.remove(name);
    res.json({ ok: true });
  }));
}

export function listsRouter(): express.Router {
  const r = express.Router();
  mount(r, 'tags', 'tags', nameList('tags', 'tag_origem'), false);
  mount(r, 'categorias', 'categorias', nameList('categorias', 'categoria'), false);
  mount(r, 'responsaveis', 'responsaveis', nameList('responsaveis', 'responsavel'), false);
  mount(
    r,
    'statuses',
    'statuses',
    { list: listStatuses, add: addStatus, rename: renameStatus, remove: deleteStatus, field: 'status' },
    true,
  );
  return r;
}
