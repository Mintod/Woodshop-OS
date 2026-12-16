"use client";
export function PrintButton() {
  return (
    <button onClick={() => window.print()} style={{ padding: "8px 16px", fontWeight: 700 }}>
      Print
    </button>
  );
}
