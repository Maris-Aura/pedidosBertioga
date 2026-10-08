import { contrastText } from "@/lib/format";

export function ThemePreview({
  color,
  storeName,
}: {
  color: string;
  storeName: string;
}) {
  const ink = contrastText(color);
  const safe = color.startsWith("#") ? color : "#0f172a";

  return (
    <div className="rounded-2xl border overflow-hidden bg-[#f6f4f1]">
      <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wide text-gray-500 bg-white border-b">
        Preview — ainda não salvo
      </div>
      <div className="px-3 py-2 bg-white/90 flex items-center justify-between text-[11px]">
        <span className="font-bold">Meus pedidos</span>
        <span className="font-semibold truncate px-2">{storeName}</span>
        <span className="text-emerald-700 font-bold">Aberta</span>
      </div>
      <div className="h-16 relative" style={{ backgroundColor: safe }}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
        <div className="absolute bottom-2 left-3 text-white text-xs font-semibold">
          Capa e nome da loja
        </div>
      </div>
      <div className="p-3 space-y-2">
        <div className="bg-white rounded-xl p-2 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold">Item do cardápio</div>
            <div className="text-[11px] text-gray-500">R$ 18,00</div>
          </div>
          <span
            className="size-7 rounded-full text-xs font-bold inline-flex items-center justify-center"
            style={{ backgroundColor: safe, color: ink }}
          >
            +
          </span>
        </div>
        <div
          className="rounded-xl px-3 py-2 text-xs font-bold text-center"
          style={{ backgroundColor: safe, color: ink }}
        >
          Ver pedido / Aceitar
        </div>
        <p className="text-[10px] text-gray-500 leading-4">
          Essa cor pinta a capa (se não tiver foto), o botão de adicionar, o
          carrinho e o “Aceitar” na cozinha. O fundo do site continua claro.
        </p>
      </div>
    </div>
  );
}
