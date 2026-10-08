export async function sendMail(input: { to: string; subject: string; text: string; html: string }) {
  const key = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.MAIL_FROM?.trim() || "Pedidos Bertioga <noreply@pedidosbertioga.com.br>";
  if (!key) {
    throw new Error("E-mail ainda não está configurado neste servidor.");
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      text: input.text,
      html: input.html,
    }),
  });
  if (!response.ok) {
    throw new Error("Não deu para enviar o e-mail agora.");
  }
}

export function mailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}
