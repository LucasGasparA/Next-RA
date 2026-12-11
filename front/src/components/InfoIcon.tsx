export function InfoIcon({ text }: { text: string }) {
  return (
    <span className="info" tabIndex={0}>
      ?<span className="bubble">{text}</span>
    </span>
  );
}
