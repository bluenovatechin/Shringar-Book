import { HONEYPOT_FIELD } from "@/lib/honeypot";

/** Hidden from people, screen readers and keyboard; only bots fill it. See lib/honeypot.ts. */
export default function Honeypot() {
  return (
    <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
      <label>
        Leave this empty
        <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}
