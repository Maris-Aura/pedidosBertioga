/** Links públicos do iFood por loja do app (só para pré-preencher a importação). */
export const IFOOD_STORE_LINKS: Record<
  string,
  { label: string; url: string; note?: string }
> = {
  "store-acai": {
    label: "Fast Cuscuz e Açaí",
    url: "https://www.ifood.com.br/delivery/bertioga-sp/fast-cuscuz--acai-maitinga/bd057d81-4a7a-42b7-8fd0-66e6297cb1f4",
  },
  "store-burger": {
    label: "Carioca Burguers",
    // Cole o link do iFood da Carioca aqui quando tiver — o painel já usa este valor.
    url: "",
    note: "Quando tiver o link do iFood da Carioca, cole no painel (ou aqui neste arquivo) e importe o cardápio.",
  },
};

export function ifoodLinkForStore(storeId: string) {
  return IFOOD_STORE_LINKS[storeId] ?? null;
}
