import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY!);

export async function sendResultEmail(params: {
  to: string;
  orderId: string;
  resultUrl: string;
}) {
  const { to, orderId, resultUrl } = params;

  await resend.emails.send({
    from: process.env.RESEND_FROM!,
    to,
    subject: "Hasil Foto Siap! (Sistem Try-On)",
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.5">
        <h2>Hasil kamu sudah jadi ✅</h2>
        <p>Order ID: <b>${orderId}</b></p>
        <p>Download / lihat hasil:</p>
        <p><a href="${resultUrl}">${resultUrl}</a></p>
        <hr/>
        <p style="color:#666">Ruang Sistem Hidup</p>
      </div>
    `,
  });
}
