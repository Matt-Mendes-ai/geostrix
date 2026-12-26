// #5779 — a chip's number in bold inside its translated text: pass the text with "\u0001" where the value goes
export default function BoldValue({ text, value }) {
  const [before, after = ""] = text.split("\u0001");
  return <>{before}<b>{value}</b>{after}</>;
}
