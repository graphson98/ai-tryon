"use client";

import { useState } from "react";

export default function Home() {
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState<"KAOS_KEMEJA" | "MUKENA">("KAOS_KEMEJA");
  const [imageBase64, setImageBase64] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [next, setNext] = useState<{ orderId: string; lynkUrl: string; statusUrl: string } | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImageBase64(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function createOrder() {
    setLoading(true);
    setNext(null);
    const res = await fetch("/api/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, category, imageBase64 }),
    });
    const data = await res.json();
    setLoading(false);

    if (!res.ok) {
      alert(data?.error || "Gagal");
      return;
    }
    setNext(data);
  }

  return (
    <main style={{ maxWidth: 520, margin: "40px auto", padding: 16 }}>
      <h1>AI Try-On (Pakaian)</h1>
      <p>Upload pakaian → bayar → hasil otomatis jadi + dikirim email.</p>

      <label>Email</label>
      <input value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: "100%", padding: 10, marginBottom: 12 }} />

      <label>Kategori</label>
      <select value={category} onChange={(e) => setCategory(e.target.value as any)} style={{ width: "100%", padding: 10, marginBottom: 12 }}>
        <option value="KAOS_KEMEJA">Kaos / Kemeja</option>
        <option value="MUKENA">Mukena</option>
      </select>

      <label>Foto pakaian</label>
      <input type="file" accept="image/*" onChange={onFile} style={{ marginBottom: 12 }} />

      <button disabled={!email || !imageBase64 || loading} onClick={createOrder} style={{ padding: 12, width: "100%" }}>
        {loading ? "Menyiapkan..." : "Lanjut Bayar"}
      </button>

      {next && (
        <div style={{ marginTop: 16, padding: 12, border: "1px solid #ddd" }}>
          <div><b>Order:</b> {next.orderId}</div>
          <div style={{ marginTop: 8 }}>
            <a href={next.lynkUrl} target="_blank" rel="noreferrer">👉 Bayar di Lynk</a>
          </div>
          <div style={{ marginTop: 8 }}>
            <a href={next.statusUrl} target="_blank" rel="noreferrer">Lihat status hasil</a>
          </div>
        </div>
      )}
    </main>
  );
}
