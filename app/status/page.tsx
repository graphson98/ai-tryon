"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

export default function StatusPage() {
  const sp = useSearchParams();
  const orderId = sp.get("orderId") || "";
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    if (!orderId) return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/job/status?orderId=${encodeURIComponent(orderId)}`);
      const j = await res.json();
      setData(j);
    }, 2500);
    return () => clearInterval(t);
  }, [orderId]);

  if (!orderId) return <main style={{ padding: 16 }}>orderId tidak ada.</main>;

  return (
    <main style={{ maxWidth: 720, margin: "40px auto", padding: 16 }}>
      <h1>Status Order</h1>
      <p><b>{orderId}</b></p>

      <pre style={{ background: "#111", color: "#0f0", padding: 12, overflow: "auto" }}>
        {JSON.stringify(data, null, 2)}
      </pre>

      {data?.status === "DONE" && data?.resultUrl && (
        <div style={{ marginTop: 16 }}>
          <h2>Hasil</h2>
          <img src={data.resultUrl} alt="result" style={{ maxWidth: "100%", borderRadius: 12 }} />
          <p><a href={data.resultUrl} target="_blank" rel="noreferrer">Download</a></p>
        </div>
      )}
    </main>
  );
}
