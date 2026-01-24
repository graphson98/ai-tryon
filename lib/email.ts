import { Resend } from "resend";

let _resend: Resend | null = null;

function getResend() {
  if (_resend) return _resend;

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    throw new Error("Missing RESEND_API_KEY (set di Vercel Environment Variables)");
  }

  _resend = new Resend(key);
  return _resend;
}

export async function sendResultEmail(params: {
  to: string;
  orderId: string;
  resultUrl: string;
}) {
  const { to, orderId, resultUrl } = params;

  const from = process.env.RESEND_FROM;
  if (!from) {
    throw new Error("Missing RESEND_FROM (set di Vercel Environment Variables)");
  }

  const resend = getResend();

  await resend.emails.send({
    from,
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
