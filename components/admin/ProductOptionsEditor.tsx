"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  duplicateComplementGroup,
  getComplementGroupsByStore,
  getProductComplementLink,
  removeComplementGroup,
  saveComplementGroup,
  setProductComplementGroups,
  setProductComplementLimits,
  subscribeDemoDb,
} from "@/lib/demo-db";
import { formatCurrency } from "@/lib/format";
import type { CatalogProduct, ComplementGroup, ComplementItem } from "@/lib/types";

type GroupDraft = {
  id: string;
  name: string;
  min_quantity: number;
  max_quantity: number;
  is_required: boolean;
  items: {
    id: string;
    name: string;
    price: number;
    description: string;
    is_available: boolean;
  }[];
};

const PRESETS = [
  { label: "Complementos grátis", name: "Complementos grátis", min: 0, max: 3 },
  { label: "Adicionais pagos", name: "Adicionais pagos", min: 0, max: 8 },
  { label: "Escolha 1 (tamanho, ponto...)", name: "Escolha 1", min: 1, max: 1 },
];

function emptyGroup(name: string, min: number, max: number): GroupDraft {
  return {
    id: crypto.randomUUID(),
    name,
    min_quantity: min,
    max_quantity: max,
    is_required: min > 0,
    items: [],
  };
}

function toDraft(group: ComplementGroup & { items: ComplementItem[] }): GroupDraft {
  return {
    id: group.id,
    name: group.name,
    min_quantity: group.min_quantity,
    max_quantity: group.max_quantity,
    is_required: group.is_required,
    items: group.items.map((item) => ({
      id: item.id,
      name: item.name,
      price: item.price,
      description: item.description ?? "",
      is_available: item.is_available !== false,
    })),
  };
}

function persistDraft(storeId: string, draft: GroupDraft) {
  saveComplementGroup(
    {
      id: draft.id,
      store_id: storeId,
      name: draft.name.trim() || "Complementos",
      min_quantity: draft.min_quantity,
      max_quantity: Math.max(draft.min_quantity, draft.max_quantity),
      is_required: draft.is_required || draft.min_quantity > 0,
      created_at: new Date().toISOString(),
    },
    draft.items
      .filter((item) => item.name.trim())
      .map((item) => ({
        id: item.id,
        group_id: draft.id,
        name: item.name.trim(),
        price: item.price,
        description: item.description.trim(),
        is_available: item.is_available,
      })),
  );
}

/** Aba global: criar/editar/excluir grupos reutilizáveis. */
export function GlobalComplementsPanel({ storeId }: { storeId: string }) {
  const [groups, setGroups] = useState(() => getComplementGroupsByStore(storeId));
  const [editing, setEditing] = useState<GroupDraft | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [itemName, setItemName] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [dirty, setDirty] = useState(false);
  const editingRef = useRef<GroupDraft | null>(null);

  useEffect(() => {
    editingRef.current = editing;
  }, [editing]);

  useEffect(() => {
    const load = () => {
      // Enquanto edita, não atualiza a lista (evita itens “voltando” na tela).
      if (editingRef.current) return;
      setGroups(getComplementGroupsByStore(storeId));
    };
    load();
    return subscribeDemoDb(load);
  }, [storeId]);

  function startNew(name: string, min: number, max: number) {
    const draft = emptyGroup(name, min, max);
    editingRef.current = draft;
    setEditing(draft);
    setOpenId(draft.id);
    setDirty(false);
  }

  function startEdit(group: ComplementGroup & { items: ComplementItem[] }) {
    const draft = toDraft(group);
    editingRef.current = draft;
    setEditing(draft);
    setOpenId(group.id);
    setDirty(false);
    setItemName("");
    setItemPrice("");
  }

  function patchEditing(updater: (prev: GroupDraft) => GroupDraft) {
    setEditing((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      editingRef.current = next;
      return next;
    });
    setDirty(true);
  }

  function saveEditing() {
    const current = editingRef.current;
    if (!current) return;
    if (!current.name.trim()) {
      window.alert("Dê um nome ao grupo antes de salvar.");
      return;
    }
    let draft = current;
    if (itemName.trim()) {
      draft = {
        ...draft,
        items: [
          ...draft.items,
          {
            id: crypto.randomUUID(),
            name: itemName.trim(),
            price: Number(itemPrice.replace(",", ".")) || 0,
            description: "",
            is_available: true,
          },
        ],
      };
    }
    const namedItems = draft.items.filter((item) => item.name.trim());
    if (namedItems.length === 0) {
      const ok = window.confirm(
        "Este grupo está sem itens. Salvar assim mesmo? Você pode editar depois.",
      );
      if (!ok) return;
    }
    const finalDraft = { ...draft, items: namedItems };
    persistDraft(storeId, finalDraft);
    editingRef.current = null;
    setEditing(null);
    setOpenId(null);
    setItemName("");
    setItemPrice("");
    setDirty(false);
    setGroups(getComplementGroupsByStore(storeId));
  }

  function cancelEditing() {
    editingRef.current = null;
    setEditing(null);
    setOpenId(null);
    setItemName("");
    setItemPrice("");
    setDirty(false);
    setGroups(getComplementGroupsByStore(storeId));
  }

  function addItem(event: FormEvent) {
    event.preventDefault();
    if (!itemName.trim()) return;
    const name = itemName.trim();
    const price = Number(itemPrice.replace(",", ".")) || 0;
    patchEditing((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: crypto.randomUUID(),
          name,
          price,
          description: "",
          is_available: true,
        },
      ],
    }));
    setItemName("");
    setItemPrice("");
  }

  function removeItem(itemId: string) {
    patchEditing((prev) => ({
      ...prev,
      items: prev.items.filter((entry) => entry.id !== itemId),
    }));
  }

  function toggleItemAvailable(itemId: string) {
    patchEditing((prev) => ({
      ...prev,
      items: prev.items.map((entry) =>
        entry.id === itemId
          ? { ...entry, is_available: !entry.is_available }
          : entry,
      ),
    }));
  }

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-gray-500">
        Cadastre grupos e vincule nos produtos. Se o mesmo tamanho (ex.: 550 ml)
        tiver preço diferente em outro produto, use <strong>Duplicar</strong> ou,
        no produto, <strong>Grupo só deste produto</strong>.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => startNew("Novo grupo", 0, 5)}
          className="text-[11px] font-bold bg-slate-900 text-white px-2.5 py-1.5 rounded-lg"
        >
          + Novo grupo
        </button>
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => startNew(preset.name, preset.min, preset.max)}
            className="text-[11px] font-bold border px-2.5 py-1.5 rounded-lg bg-white"
          >
            + {preset.label}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5">
        Em <strong>Excluir</strong> o item some da lista. Depois clique em{" "}
        <strong>Salvar grupo</strong> para gravar de verdade.
      </p>

      {editing ? (
        <div className="border-2 border-slate-900 rounded-xl bg-white p-3 space-y-2">
          <p className="text-xs font-black">
            {groups.some((item) => item.id === editing.id) ? "Editar grupo" : "Novo grupo"}
            {dirty ? (
              <span className="ml-2 font-bold text-amber-700">· alterações não salvas</span>
            ) : null}
          </p>
          <div className="grid gap-2 sm:grid-cols-[1fr_4.5rem_4.5rem]">
            <input
              value={editing.name}
              onChange={(event) =>
                patchEditing((prev) => ({ ...prev, name: event.target.value }))
              }
              placeholder="Nome do grupo"
              className="border rounded-lg p-2 text-sm"
            />
            <label className="text-[10px] font-bold text-gray-500">
              Mínimo
              <input
                type="number"
                min={0}
                value={editing.min_quantity}
                onChange={(event) => {
                  const min_quantity = Math.max(0, Number(event.target.value) || 0);
                  patchEditing((prev) => ({
                    ...prev,
                    min_quantity,
                    is_required: min_quantity > 0,
                    max_quantity: Math.max(min_quantity, prev.max_quantity),
                  }));
                }}
                className="mt-0.5 w-full border rounded-lg p-1.5 text-sm font-normal"
              />
            </label>
            <label className="text-[10px] font-bold text-gray-500">
              Máximo
              <input
                type="number"
                min={1}
                value={editing.max_quantity}
                onChange={(event) =>
                  patchEditing((prev) => ({
                    ...prev,
                    max_quantity: Math.max(1, Number(event.target.value) || 1),
                  }))
                }
                className="mt-0.5 w-full border rounded-lg p-1.5 text-sm font-normal"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold">
            <input
              type="checkbox"
              checked={editing.is_required}
              onChange={(event) => {
                const checked = event.target.checked;
                patchEditing((prev) => ({
                  ...prev,
                  is_required: checked,
                  min_quantity: checked ? Math.max(1, prev.min_quantity) : prev.min_quantity,
                }));
              }}
            />
            Obrigatório
          </label>
          {editing.items.length === 0 ? (
            <p className="text-[11px] text-gray-500">Nenhum item neste grupo.</p>
          ) : null}
          {editing.items.map((item) => (
            <div
              key={item.id}
              className={`flex flex-wrap items-center gap-2 text-xs ${
                item.is_available ? "" : "opacity-60"
              }`}
            >
              <input
                value={item.name}
                onChange={(event) => {
                  const value = event.target.value;
                  patchEditing((prev) => ({
                    ...prev,
                    items: prev.items.map((entry) =>
                      entry.id === item.id ? { ...entry, name: value } : entry,
                    ),
                  }));
                }}
                className="flex-1 min-w-28 border rounded-md p-1.5"
              />
              <input
                value={item.price ? String(item.price) : ""}
                onChange={(event) => {
                  const value = event.target.value;
                  patchEditing((prev) => ({
                    ...prev,
                    items: prev.items.map((entry) =>
                      entry.id === item.id
                        ? {
                            ...entry,
                            price: Number(value.replace(",", ".")) || 0,
                          }
                        : entry,
                    ),
                  }));
                }}
                placeholder="R$ 0"
                className="w-16 border rounded-md p-1.5"
              />
              <button
                type="button"
                onClick={() => toggleItemAvailable(item.id)}
                className={`font-bold ${item.is_available ? "text-slate-600" : "text-amber-700"}`}
              >
                {item.is_available ? "Acabou" : "Voltou"}
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  removeItem(item.id);
                }}
                className="font-bold text-red-600 border border-red-200 px-2 py-1 rounded-md"
                aria-label={`Excluir ${item.name}`}
              >
                Excluir
              </button>
            </div>
          ))}
          <form onSubmit={addItem} className="flex gap-2">
            <input
              value={itemName}
              onChange={(event) => setItemName(event.target.value)}
              placeholder="Novo item"
              className="flex-1 border rounded-lg p-1.5 text-xs"
            />
            <input
              value={itemPrice}
              onChange={(event) => setItemPrice(event.target.value)}
              placeholder="Preço"
              className="w-16 border rounded-lg p-1.5 text-xs"
            />
            <button type="submit" className="text-[11px] font-bold border px-2 rounded-lg">
              +
            </button>
          </form>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={saveEditing}
              className="bg-slate-900 text-white text-xs font-bold px-3 py-2 rounded-lg"
            >
              Salvar grupo
            </button>
            <button
              type="button"
              onClick={cancelEditing}
              className="text-xs font-bold border px-3 py-2 rounded-lg"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : null}

      {groups.length === 0 && !editing ? (
        <p className="text-xs text-gray-500">Nenhum grupo global ainda.</p>
      ) : null}

      {groups.map((group) => {
        const open = openId === group.id && !editing;
        return (
          <div key={group.id} className="border rounded-xl overflow-hidden bg-white">
            <div className="flex items-center gap-2 px-3 py-2">
              <button
                type="button"
                onClick={() => setOpenId(open ? null : group.id)}
                className="flex-1 min-w-0 text-left flex items-center gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold truncate">{group.name}</div>
                  <div className="text-[11px] text-gray-500">
                    {group.items.length} item(ns) · {group.product_count} produto(s) · até{" "}
                    {group.max_quantity}
                    {group.is_required ? " · obrigatório" : ""}
                  </div>
                </div>
                <ChevronDown
                  className={`size-4 text-slate-400 shrink-0 transition-transform ${
                    open ? "rotate-180" : ""
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => startEdit(group)}
                className="text-[11px] font-bold text-slate-700 shrink-0"
              >
                Editar
              </button>
              <button
                type="button"
                onClick={() => {
                  const newId = duplicateComplementGroup(group.id);
                  if (!newId) return;
                  const copied = getComplementGroupsByStore(storeId).find(
                    (item) => item.id === newId,
                  );
                  if (copied) startEdit(copied);
                }}
                className="text-[11px] font-bold text-sky-800 shrink-0"
                title="Cria um grupo separado com os mesmos itens para preços diferentes"
              >
                Duplicar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      `Excluir o grupo "${group.name}"? Ele sai de todos os produtos vinculados.`,
                    )
                  ) {
                    removeComplementGroup(group.id);
                    setGroups(getComplementGroupsByStore(storeId));
                  }
                }}
                className="text-[11px] font-bold text-red-600 shrink-0"
              >
                Excluir
              </button>
            </div>
            {open ? (
              <div className="px-3 pb-3 border-t pt-2 space-y-1">
                {group.items.map((item) => (
                  <div
                    key={item.id}
                    className={`flex justify-between text-xs ${
                      item.is_available ? "" : "opacity-50 line-through"
                    }`}
                  >
                    <span>{item.name}</span>
                    <span className="font-bold">
                      {item.price > 0 ? formatCurrency(item.price) : "Grátis"}
                    </span>
                  </div>
                ))}
                {group.items.length === 0 ? (
                  <p className="text-[11px] text-gray-500">Sem itens neste grupo.</p>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** Checklist para vincular grupos globais a um produto. */
export function ProductComplementLinker({
  product,
}: {
  product: Pick<CatalogProduct, "id" | "store_id" | "name" | "options">;
}) {
  const [groups, setGroups] = useState(() => getComplementGroupsByStore(product.store_id));
  const [selected, setSelected] = useState<string[]>(() =>
    product.options.map((option) => option.id),
  );
  const [customizeId, setCustomizeId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState<
    { id: string; name: string; price: string; is_available: boolean }[]
  >([]);
  const [limitsDraft, setLimitsDraft] = useState<
    Record<string, { min: string; max: string }>
  >({});

  const optionKey = product.options.map((option) => option.id).join("|");

  useEffect(() => {
    setSelected(product.options.map((option) => option.id));
  }, [product.id, optionKey]);

  useEffect(() => {
    const load = () => {
      const nextGroups = getComplementGroupsByStore(product.store_id);
      setGroups(nextGroups);
      setLimitsDraft((current) => {
        const next = { ...current };
        for (const group of nextGroups) {
          if (next[group.id]) continue;
          const link = getProductComplementLink(product.id, group.id);
          const option = product.options.find((item) => item.id === group.id);
          const min =
            typeof link?.min_quantity === "number"
              ? link.min_quantity
              : option?.min_choices ?? group.min_quantity;
          const max =
            typeof link?.max_quantity === "number"
              ? link.max_quantity
              : option?.max_choices ?? group.max_quantity;
          next[group.id] = { min: String(min), max: String(max) };
        }
        return next;
      });
    };
    load();
    return subscribeDemoDb(load);
  }, [product.id, product.store_id, optionKey]);

  function toggle(groupId: string) {
    const next = selected.includes(groupId)
      ? selected.filter((id) => id !== groupId)
      : [...selected, groupId];
    setSelected(next);
    setProductComplementGroups(product.id, product.store_id, next);
  }

  function saveLimits(groupId: string) {
    const draft = limitsDraft[groupId];
    const group = groups.find((item) => item.id === groupId);
    if (!draft || !group) return;
    const min = Math.max(0, Number(draft.min) || 0);
    const max = Math.max(min || 1, Number(draft.max) || 1);
    setProductComplementLimits(product.id, groupId, product.store_id, {
      min_quantity: min,
      max_quantity: max,
    });
    setLimitsDraft((current) => ({
      ...current,
      [groupId]: { min: String(min), max: String(max) },
    }));
  }

  function startCustomize(groupId: string) {
    const group = groups.find((item) => item.id === groupId);
    if (!group) return;
    const newId = duplicateComplementGroup(groupId, {
      forProductId: product.id,
      productName: product.name,
    });
    if (!newId) return;
    const nextSelected = selected.filter((id) => id !== groupId).concat(newId);
    setSelected(nextSelected);
    const copied = getComplementGroupsByStore(product.store_id).find(
      (item) => item.id === newId,
    );
    if (!copied) return;
    const link = getProductComplementLink(product.id, groupId);
    if (link && (typeof link.min_quantity === "number" || typeof link.max_quantity === "number")) {
      setProductComplementLimits(product.id, newId, product.store_id, {
        min_quantity: link.min_quantity ?? copied.min_quantity,
        max_quantity: link.max_quantity ?? copied.max_quantity,
      });
    }
    setCustomizeId(newId);
    setPriceDraft(
      copied.items.map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price ? String(item.price) : "0",
        is_available: item.is_available,
      })),
    );
    setLimitsDraft((current) => ({
      ...current,
      [newId]: {
        min: String(link?.min_quantity ?? copied.min_quantity),
        max: String(link?.max_quantity ?? copied.max_quantity),
      },
    }));
  }

  function saveCustomize() {
    if (!customizeId) return;
    const group =
      groups.find((item) => item.id === customizeId) ??
      getComplementGroupsByStore(product.store_id).find((item) => item.id === customizeId);
    if (!group) return;
    const draftLimits = limitsDraft[customizeId];
    const min = Math.max(0, Number(draftLimits?.min) || group.min_quantity);
    const max = Math.max(min || 1, Number(draftLimits?.max) || group.max_quantity);
    saveComplementGroup(
      {
        id: group.id,
        store_id: product.store_id,
        name: group.name,
        min_quantity: min,
        max_quantity: max,
        is_required: min > 0 || group.is_required,
        created_at: group.created_at,
      },
      priceDraft.map((item) => ({
        id: item.id,
        group_id: customizeId,
        name: item.name,
        price: Number(item.price.replace(",", ".")) || 0,
        description: "",
        is_available: item.is_available,
      })),
    );
    setProductComplementLimits(product.id, customizeId, product.store_id, {
      min_quantity: min,
      max_quantity: max,
    });
    setCustomizeId(null);
    setPriceDraft([]);
  }

  if (groups.length === 0) {
    return (
      <p className="text-xs text-gray-500">
        Nenhum grupo global ainda. Crie em <strong>Cardápio → Complementos</strong>.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-[11px] text-gray-500">
        Marque os grupos deste produto. Ajuste <strong>mín/máx</strong> só deste produto.
        Para preços diferentes (mesmo ml), use <strong>Grupo só deste produto</strong>.
      </p>
      {groups.map((group) => {
        const checked = selected.includes(group.id);
        const customizing = customizeId === group.id;
        const limits = limitsDraft[group.id] ?? {
          min: String(group.min_quantity),
          max: String(group.max_quantity),
        };
        return (
          <div
            key={group.id}
            className={`rounded-xl border px-3 py-2 text-sm space-y-2 ${
              checked ? "border-slate-900 bg-slate-50" : "border-slate-200 bg-white"
            }`}
          >
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-1"
                checked={checked}
                onChange={() => toggle(group.id)}
              />
              <span className="min-w-0 flex-1">
                <span className="font-bold block">{group.name}</span>
                <span className="text-[11px] text-gray-500">
                  {group.items.length} item(ns) · padrão do grupo: {group.min_quantity}–
                  {group.max_quantity}
                  {group.is_required ? " · obrigatório" : ""}
                  {group.product_count > 1 ? ` · ${group.product_count} produtos` : ""}
                </span>
              </span>
            </label>
            {checked && !customizing ? (
              <div className="pl-6 space-y-2">
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-[11px] text-gray-600">
                    Mín. deste produto
                    <input
                      type="number"
                      min={0}
                      value={limits.min}
                      onChange={(event) =>
                        setLimitsDraft((current) => ({
                          ...current,
                          [group.id]: { ...limits, min: event.target.value },
                        }))
                      }
                      className="mt-0.5 block w-16 border rounded-md p-1.5 text-sm"
                    />
                  </label>
                  <label className="text-[11px] text-gray-600">
                    Máx. deste produto
                    <input
                      type="number"
                      min={0}
                      value={limits.max}
                      onChange={(event) =>
                        setLimitsDraft((current) => ({
                          ...current,
                          [group.id]: { ...limits, max: event.target.value },
                        }))
                      }
                      className="mt-0.5 block w-16 border rounded-md p-1.5 text-sm"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => saveLimits(group.id)}
                    className="bg-slate-900 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg"
                  >
                    Salvar mín/máx
                  </button>
                </div>
                {group.items.map((item) => (
                  <div key={item.id} className="flex justify-between text-[11px] text-gray-600">
                    <span>{item.name}</span>
                    <span className="font-bold">
                      {item.price > 0 ? `+ ${formatCurrency(item.price)}` : "Incluso"}
                    </span>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => startCustomize(group.id)}
                  className="text-[11px] font-bold text-sky-800 underline"
                >
                  Grupo só deste produto (preços próprios)
                </button>
              </div>
            ) : null}
            {customizing ? (
              <div className="pl-6 space-y-2 border-t pt-2">
                <p className="text-[11px] font-bold text-slate-700">
                  Ajuste preços e mín/máx só para {product.name}
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-[11px] text-gray-600">
                    Mín.
                    <input
                      type="number"
                      min={0}
                      value={limits.min}
                      onChange={(event) =>
                        setLimitsDraft((current) => ({
                          ...current,
                          [group.id]: { ...limits, min: event.target.value },
                        }))
                      }
                      className="mt-0.5 block w-16 border rounded-md p-1.5 text-sm"
                    />
                  </label>
                  <label className="text-[11px] text-gray-600">
                    Máx.
                    <input
                      type="number"
                      min={0}
                      value={limits.max}
                      onChange={(event) =>
                        setLimitsDraft((current) => ({
                          ...current,
                          [group.id]: { ...limits, max: event.target.value },
                        }))
                      }
                      className="mt-0.5 block w-16 border rounded-md p-1.5 text-sm"
                    />
                  </label>
                </div>
                {priceDraft.map((item) => (
                  <div key={item.id} className="flex items-center gap-2 text-xs">
                    <span className="flex-1 min-w-0 truncate">{item.name}</span>
                    <input
                      value={item.price}
                      onChange={(event) =>
                        setPriceDraft((current) =>
                          current.map((entry) =>
                            entry.id === item.id
                              ? { ...entry, price: event.target.value }
                              : entry,
                          ),
                        )
                      }
                      className="w-20 border rounded-md p-1.5"
                      placeholder="R$"
                    />
                  </div>
                ))}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={saveCustomize}
                    className="bg-slate-900 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg"
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomizeId(null);
                      setPriceDraft([]);
                    }}
                    className="text-[11px] font-bold border px-2.5 py-1.5 rounded-lg"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** @deprecated mantido para formulário de produto novo (seleção ao criar). */
export type OptionGroupDraft = {
  id: string;
  title: string;
  min_choices: number;
  max_choices: number;
  items: { id: string; name: string; price: number; sold_out?: boolean }[];
};

export function emptyOptionGroup(title: string, min: number, max: number): OptionGroupDraft {
  return {
    id: crypto.randomUUID(),
    title,
    min_choices: min,
    max_choices: max,
    items: [],
  };
}

export function persistOptionGroups(
  product: Pick<CatalogProduct, "id" | "store_id">,
  groupIds: string[],
) {
  setProductComplementGroups(product.id, product.store_id, groupIds);
}

export function LiveProductOptions({ product }: { product: CatalogProduct }) {
  return <ProductComplementLinker product={product} />;
}
