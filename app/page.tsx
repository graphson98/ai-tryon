"use client";

import { useMemo, useState } from "react";

type Category = "KAOS_KEMEJA" | "MUKENA";

export default function HomePage() {
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState<Category>("MUKENA");
  const [file, setFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string>("");
  const [paymentUrl, setPaymentUrl] = useState<string>("");
  const [orderId, setOrderId] = useState<string>("");

  const canSubmit = useMemo(() => {
    const okEmail = email.includes("@") && email.includes(".");
    const okCategory = category === "KAOS_KEMEJA" || category === "MUKENA";
    return okEmail && okCategory && !!file && !loading;
  }, [email, category, file, loading]);

  async function handleCreateOrder() {
    setMsg("");
    setPaymentUrl("");
    setOrderId("");

    if (!file) return setMsg("Pilih foto pakaian dulu ya.");
    if (!email) return setMsg("Email wajib diisi.");
    if (!email.includes("@") || !email.includes(".")) return setMsg("Email belum valid.");
    if (!(category === "KAOS_KEMEJA" || category === "MUKENA")) return setMsg("Kategori tidak valid.");

    try {
      setLoading(true);
      setMsg("Menyiapkan order...");

      // ✅ Kirim sebagai multipart/form-data (bukan JSON)
      const fd = new FormData();
      fd.append("email", email.trim());
      fd.append("category", category);
      fd.append("file", file); // ✅ KEY PENTING: "file"

      const res = await fetch("/api/create-order", {
        method: "POST",
        body: fd,
      });

      // ✅ Parse JSON aman (kalau bukan JSON, kasih potongan text)
      let data: any = null;
      const text = await res.text();
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { ok: false, error: "Response bukan JSON", detail: text?.slice(0, 200) };
      }

      if (!res.ok || !data?.ok) {
        // tampilkan error detail dari server biar jelas
        const issues =
          Array.isArray(data?.issues) && data.issues.length
            ? ` | issues: ${data.issues.map((i: any) => i?.message).join(", ")}`
            : "";

        const detail = data?.detail ? ` | detail: ${String(data.detail).slice(0, 160)}` : "";
        throw new Error((data?.error || `Gagal membuat order (HTTP ${res.status})`) + issues + detail);
      }

      // Harapnya API mengembalikan { ok: true, orderId, paymentUrl? }
      setOrderId(data.orderId || "");
      setPaymentUrl(data.paymentUrl || "");

      if (data.paymentUrl) {
        setMsg("Order siap ✅ Silakan klik tombol Bayar.");
      } else {
        // Kalau paymentUrl memang belum dibuat di backend, minimal redirect ke status
        setMsg("Order dibuat ✅ (paymentUrl belum ada). Mengarahkan ke status...");
        setTimeout(() => {
          window.location.href = `/status?orderId=${encodeURIComponent(data.orderId)}`;
        }, 600);
      }
    } catch (e: any) {
      setMsg(e?.message || "Terjadi error.");
      console.error("create-order error:", e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      {/* Header */}
      <header className="border-b border-white/10 bg-neutral-950/60 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-white/10 grid place-items-center">
              <span className="text-lg">🧥</span>
            </div>
            <div>
              <p className="text-sm text-neutral-400">AI Try-On</p>
              <h1 className="text-base font-semibold">Pakaian → Model Realistis</h1>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2">
            <span className="text-xs text-neutral-400">V1</span>
            <span className="rounded-full bg-emerald-500/15 text-emerald-300 px-3 py-1 text-xs border border-emerald-500/20">
              Online
            </span>
          </div>
        </div>
      </header>

      {/* Body */}
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left: Form */}
          <section className="rounded-2xl border border-white/10 bg-white/5 p-6 shadow-[0_0_0_1px_rgba(255,255,255,0.02)]">
            <h2 className="text-xl font-semibold">Buat hasil foto model dari pakaianmu</h2>
            <p className="mt-1 text-sm text-neutral-300">
              Upload foto pakaian → bayar → hasil otomatis dibuat & dikirim ke email.
            </p>

            <div className="mt-6 space-y-4">
              {/* Email */}
              <div>
                <label className="text-sm text-neutral-200">Email penerima</label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contoh: kamu@email.com"
                  className="mt-2 w-full rounded-xl border border-white/10 bg-neutral-900 px-4 py-3 text-sm outline-none focus:border-white/25"
                />
                <p className="mt-2 text-xs text-neutral-500">
                  Pastikan email benar. Hasil akan dikirim otomatis.
                </p>
              </div>

              {/* Category */}
              <div>
                <label className="text-sm text-neutral-200">Kategori</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as Category)}
                  className="mt-2 w-full rounded-xl border border-white/10 bg-neutral-900 px-4 py-3 text-sm outline-none focus:border-white/25"
                >
                  <option value="KAOS_KEMEJA">Kaos / Kemeja</option>
                  <option value="MUKENA">Mukena</option>
                </select>
              </div>

              {/* Upload */}
              <div>
                <label className="text-sm text-neutral-200">Foto pakaian</label>

                <div className="mt-2 rounded-2xl border border-dashed border-white/15 bg-neutral-900 p-4">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="block w-full text-sm text-neutral-200
                      file:mr-4 file:rounded-xl file:border-0 file:bg-white/10 file:px-4 file:py-2 file:text-sm file:text-neutral-100 hover:file:bg-white/15"
                  />

                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <div className="rounded-xl bg-white/5 p-3">
                      <p className="text-xs text-neutral-400">Tips foto bagus</p>
                      <ul className="mt-2 text-xs text-neutral-300 list-disc pl-4 space-y-1">
                        <li>Pakaian terlihat utuh</li>
                        <li>Latar terang & bersih</li>
                        <li>Tidak blur</li>
                      </ul>
                    </div>

                    <div className="rounded-xl bg-white/5 p-3">
                      <p className="text-xs text-neutral-400">Yang dihasilkan</p>
                      <ul className="mt-2 text-xs text-neutral-300 list-disc pl-4 space-y-1">
                        <li>Foto model realistis</li>
                        <li>Siap posting & katalog</li>
                        <li>Dikirim via email</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {file && (
                  <p className="mt-2 text-xs text-neutral-400">
                    File dipilih: <span className="text-neutral-200">{file.name}</span>
                  </p>
                )}
              </div>

              {/* Action */}
              <button
                onClick={handleCreateOrder}
                disabled={!canSubmit}
                className="w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-neutral-950
                  disabled:opacity-40 disabled:cursor-not-allowed hover:bg-emerald-400 transition"
              >
                {loading ? "Memproses..." : "Lanjut Bayar"}
              </button>

              {/* Message */}
              {msg && (
                <div className="rounded-xl border border-white/10 bg-neutral-900 p-3 text-sm text-neutral-200">
                  {msg}
                </div>
              )}

              {/* Payment */}
              {(paymentUrl || orderId) && (
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-neutral-400">Order ID</p>
                      <p className="font-mono text-sm text-neutral-100">{orderId || "-"}</p>
                    </div>

                    {paymentUrl ? (
                      <a
                        href={paymentUrl}
                        className="rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/15 transition"
                      >
                        Buka Pembayaran →
                      </a>
                    ) : (
                      <span className="text-xs text-neutral-400">Payment URL belum ada</span>
                    )}
                  </div>

                  <p className="mt-3 text-xs text-neutral-400">
                    Setelah pembayaran berhasil, sistem akan memproses otomatis dan mengirim hasil ke email.
                  </p>
                </div>
              )}

              <div className="text-xs text-neutral-500">
                Dengan klik <b>Lanjut Bayar</b>, kamu setuju foto diproses untuk menghasilkan gambar AI.
              </div>
            </div>
          </section>

          {/* Right: Steps */}
          <section className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <h3 className="text-lg font-semibold">Cara kerja (otomatis)</h3>

            <div className="mt-4 space-y-3">
              {[
                { t: "Upload foto pakaian", d: "Pilih foto yang jelas dan utuh." },
                { t: "Bayar via Lynk", d: "Selesai bayar, webhook memicu proses." },
                { t: "AI generate hasil", d: "Proses berjalan otomatis di server." },
                { t: "Hasil dikirim email", d: "Link hasil masuk ke email kamu." },
              ].map((s, i) => (
                <div key={i} className="flex gap-3 rounded-2xl bg-neutral-900 p-4 border border-white/10">
                  <div className="h-9 w-9 rounded-xl bg-white/10 grid place-items-center text-sm">
                    {i + 1}
                  </div>
                  <div>
                    <p className="text-sm font-semibold">{s.t}</p>
                    <p className="text-xs text-neutral-400 mt-1">{s.d}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 rounded-2xl bg-gradient-to-b from-white/10 to-transparent p-5 border border-white/10">
              <p className="text-sm font-semibold">Target kita versi V1</p>
              <ul className="mt-3 text-xs text-neutral-300 list-disc pl-4 space-y-1">
                <li>UI rapi & mudah dipakai customer</li>
                <li>Order → bayar → proses → email (end-to-end)</li>
                <li>Minimal 1 kategori yang hasilnya bagus</li>
              </ul>

              <div className="mt-4 flex gap-2">
                <a
                  href="/status?orderId=TEST"
                  className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/15 transition"
                >
                  Cek Halaman Status →
                </a>
                <span className="text-xs text-neutral-500 self-center">(nanti orderId asli otomatis)</span>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <footer className="mt-10 text-center text-xs text-neutral-500">
          © {new Date().getFullYear()} Ruang Sistem Hidup • AI Try-On
        </footer>
      </main>
    </div>
  );
}
