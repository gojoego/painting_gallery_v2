export function Biography({ text }: { text: string }) {
  if (!text.trim()) return null;
  return <p className="artist-biography whitespace-pre-wrap wrap-anywhere">{text}</p>;
}
