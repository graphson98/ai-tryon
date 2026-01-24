import { Suspense } from "react";
import StatusClient from "./StatusClient";

export default function Page() {
  return (
    <Suspense fallback={<main style={{ padding: 16 }}>Loading...</main>}>
      <StatusClient />
    </Suspense>
  );
}
