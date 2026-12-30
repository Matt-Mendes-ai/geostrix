// TASKS.csv #5853 — what each Grade shell shape does, as a small picture: the ore in gold, the samples as dots
const GOLD = "#e0a339", DOT = "#44525c", DOTS = [[9, 14], [17, 9], [24, 13], [31, 7]];
const dots = (list = DOTS) => list.map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.8" fill={DOT} />);
const PICTURES = {
  auto: <><path d="M4 15C4 7 12 4 19 5s16-3 17 4-8 11-17 10S4 21 4 15Z" fill={GOLD} opacity=".35" /><path d="M20 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill={GOLD} /></>,
  tight: <><g fill={GOLD} opacity=".55"><circle cx="9" cy="14" r="5.5" /><path d="M12 9a5.5 5.5 0 0 1 9-4c3 2 9 3 7 9s-7 4-9 1-8-2-7-6Z" /><circle cx="32" cy="7" r="4.5" /></g>{dots()}</>,
  smooth: <><path d="M3 14C3 5 14 3 22 3s15 0 15 8-9 10-18 10S3 21 3 14Z" fill={GOLD} opacity=".55" />{dots()}</>,
  trend: <><ellipse cx="20" cy="12" rx="18" ry="5" transform="rotate(-20 20 12)" fill={GOLD} opacity=".55" /><path d="M5 18L35 6" stroke={DOT} strokeWidth="1.5" strokeDasharray="3 2" />{dots([[10, 15], [20, 12], [30, 9]])}</>,
  bent: <><path d="M4 17C10 5 17 4 22 9s9 6 14 1" fill="none" stroke={GOLD} strokeOpacity=".55" strokeWidth="8" strokeLinecap="round" />{dots([[7, 12.5], [15, 6.6], [24, 10.8], [33, 12]])}</>, // #5990 — Trend, along a surface
};
export default function ShapePicture({ k }) { return <svg width="40" height="24" viewBox="0 0 40 24" aria-hidden="true">{PICTURES[k]}</svg>; }
