import Link from "next/link";
import { SITE_NAME } from "@/lib/site";
import { SiteCredit } from "@/components/ui/SiteCredit";

export default function PrivacyPage() {
  return (
    <main className="max-w-3xl mx-auto p-6 space-y-4 text-sm leading-6">
      <Link href="/" className="text-xs font-bold text-gray-600">
        ← Voltar
      </Link>
      <h1 className="text-2xl font-black">Privacidade</h1>
      <p>
        O {SITE_NAME} usa seus dados só para receber, preparar e entregar o
        pedido: nome, WhatsApp, endereço e itens escolhidos.
      </p>
      <p>
        Não vendemos cadastro. O histórico fica na loja para repetir o pedido e
        acompanhar o status. Você pode pedir a exclusão em{" "}
        <strong>Meus pedidos</strong> ou pelo WhatsApp da loja.
      </p>
      <p>
        O pagamento em PIX, cartão ou dinheiro é combinado na entrega ou
        retirada. Não guardamos dados de cartão.
      </p>
      <SiteCredit />
    </main>
  );
}
