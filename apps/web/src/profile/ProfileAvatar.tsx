import type { Avatar } from "@exchange/shared";

// Local illustrations only. Neither a URL nor image data is accepted.
const pictures = {
  orange: <><circle cx="25" cy="29" r="14" fill="#e68c3d"/><path d="M24 16Q8 16 10 6Q21 4 24 16" fill="#568065"/><path d="M24 17q0-8 6-10M16 26l2-3"/></>,
  film: <><rect x="6" y="15" width="38" height="25" rx="3" fill="#799990"/><path d="M14 15l3-6h12l3 6" fill="#f3bd63"/><circle cx="26" cy="27" r="9" fill="#fff9e8"/><circle cx="26" cy="27" r="5" fill="#35484a"/><path d="M10 20h3"/></>,
  map: <><path d="M7 13l12-5 12 5 12-5v29l-12 5-12-5-12 5z" fill="#ebc079"/><path d="M19 8v29l12 5V13z" fill="#91b6a5"/><path d="M11 32q6-15 11-8t16-7" strokeDasharray="2 4"/></>,
  book: <><path d="M5 12q8-4 20 2 12-6 20-2v28q-9-4-20 1-11-5-20-1z" fill="#b65a45"/><path d="M8 9q9-2 17 4 8-6 17-4v26q-9-2-17 4-8-6-17-4z" fill="#fff9ed"/><path d="M25 13v26M13 17l7 2m-7 4 7 2m10-6 7-2"/></>,
  music: <><path d="M19 33V13l21-6v22M19 20l21-6" strokeWidth="3"/><g fill="#ba5a4d"><ellipse cx="13" cy="36" rx="7" ry="5"/><ellipse cx="34" cy="31" rx="7" ry="5"/></g></>,
  plant: <><path d="M25 32Q20 17 30 7M25 26l-8-8" fill="none"/><path d="M25 24Q23 9 9 12q0 12 16 12M25 16Q26 3 40 6q0 11-15 10" fill="#759972"/><path d="M13 28h24l-5 16H18z" fill="#d37b53"/></>,
  town: <><path d="M6 40V21l10-10 10 10v19z" fill="#df995f"/><path d="M24 40V15l10-9 10 9v25z" fill="#88a99d"/><path d="M12 40V29h7v11M30 20h1m6 0h1m-8 7h1m6 0h1" strokeWidth="3"/></>,
  cup: <><path d="M32 20q15-5 11 7-2 5-12 4M17 14q-5-3 0-8m9 8q-5-3 0-8" fill="none"/><path d="M7 18h29q0 20-14 20T7 18" fill="#dda95f"/><path d="M6 41h33"/></>,
};

export function ProfileAvatar({ avatar, name }: { avatar?: Avatar | null; name: string }) {
  return <span aria-hidden="true" className="profile-avatar">
    {avatar ? <svg viewBox="0 0 50 50" stroke="#343e37" strokeWidth="1.8"
      strokeLinejoin="round" strokeLinecap="round" fill="none">{pictures[avatar]}</svg>
      : Array.from(name.trim())[0]?.toUpperCase() || "·"}
  </span>;
}
