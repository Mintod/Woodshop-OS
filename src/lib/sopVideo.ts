/** Clean up a pasted video link. Only https links are allowed; anything else returns null. */
export function cleanVideoUrl(input: string | null | undefined): string | null {
  const s = input?.trim();
  if (!s) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    return u.protocol === "https:" && u.hostname.includes(".") ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Player address for YouTube and Vimeo links, or null when the link can only be opened in a new tab. */
export function videoEmbedUrl(url: string): string | null {
  const clean = cleanVideoUrl(url);
  if (!clean) return null;
  const u = new URL(clean);
  const host = u.hostname.replace(/^(www|m)\./, "");
  const parts = u.pathname.split("/").filter(Boolean);
  let yt: string | null | undefined;
  if (host === "youtu.be") yt = parts[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") yt = parts[0] === "watch" ? u.searchParams.get("v") : ["shorts", "embed", "live"].includes(parts[0]) ? parts[1] : null;
  if (yt && /^[\w-]{6,20}$/.test(yt)) return `https://www.youtube-nocookie.com/embed/${yt}`;
  if (host === "vimeo.com" && /^\d+$/.test(parts[0] ?? "")) {
    const hash = parts[1] ?? u.searchParams.get("h"); // unlisted videos carry a hash
    return `https://player.vimeo.com/video/${parts[0]}${hash && /^\w+$/.test(hash) ? `?h=${hash}` : ""}`;
  }
  return null;
}
