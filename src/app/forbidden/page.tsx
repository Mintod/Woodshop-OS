import Link from "next/link";

export default async function Forbidden({ searchParams }: { searchParams: Promise<{ need?: string }> }) {
  const { need } = await searchParams;
  return (
    <div className="floor mx-auto max-w-md p-8 text-center">
      <h1 className="text-3xl font-bold">Not available for your role</h1>
      <p className="mt-3 text-slate-600">Ask a shop manager if you need access{need ? ` (${need})` : ""}.</p>
      <Link href="/" className="floor-btn mt-6 bg-raw text-white">Go home</Link>
    </div>
  );
}
