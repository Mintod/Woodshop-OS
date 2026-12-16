export default function Offline() {
  return (
    <div className="floor mx-auto max-w-md p-8 text-center">
      <h1 className="text-3xl font-bold">You&apos;re offline</h1>
      <p className="mt-3">This page hasn&apos;t been saved on this tablet yet. Pages you scanned before still open, and actions you take are saved and sent when Wi-Fi is back.</p>
      <a href="/" className="floor-btn mt-6 bg-raw text-white">Go home</a>
    </div>
  );
}
