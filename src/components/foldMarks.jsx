// TASKS.csv #5853 — the small line drawings of a side panel's shared parts, drawn here so that StepPane, AdvancedFold and tileParts need no icon library (many tests bundle those alone)
const Mark = ({ d }) => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
export const PencilMark = () => <Mark d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4" />;
export const SlidersMark = () => <Mark d="M3 5h11M18 5h3M3 12h5M12 12h9M3 19h9M16 19h5M14 3v4M8 10v4M16 17v4" />;
export const RightMark = () => <Mark d="M9 6l6 6-6 6" />;
export const DownMark = () => <Mark d="M6 9l6 6 6-6" />;
export const MinusMark = () => <Mark d="M5 12h14" />;
export const PlusMark = () => <Mark d="M5 12h14M12 5v14" />;
