/**
 * Akhanda's own icons, drawn in the style of the logo: cut hexagon corners, a leaf-like slope and one tinted area.
 * They take the colour of the text around them.
 */
interface IconProps extends React.SVGProps<SVGSVGElement> {
  /** The tinted area behind the lines */
  tint?: string;
}

function Icon({ tint, children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="square" {...props}>
      {tint && <path d={tint} fill="currentColor" fillOpacity=".28" stroke="none" />}
      {children}
    </svg>
  );
}

const icon = (lines: string, tint?: string) =>
  function AkhandaIcon(props: React.SVGProps<SVGSVGElement>) {
    return (
      <Icon tint={tint} {...props}>
        <path d={lines} />
      </Icon>
    );
  };

const HEXAGON = "M12 2.5 20.5 7.2v9.6L12 21.5l-8.5-4.7V7.2Z";

/** The logo's leaf inside scan corners */
export const ScanLine = (props: React.SVGProps<SVGSVGElement>) => (
  <Icon {...props}>
    <path d="M3 8V5l2-2h3M16 3h3l2 2v3M21 16v3l-2 2h-3M8 21H5l-2-2v-3" />
    <path d="M7.5 17C6 10.5 10.5 6.5 17.5 7c.5 7-3.5 11.5-10 10Z" fill="currentColor" stroke="none" />
  </Icon>
);
export const Barcode = icon("M3 7V5l2-2h2M17 3h2l2 2v2M21 17v2l-2 2h-2M7 21H5l-2-2v-2M7.5 8v8M11 8v8M13.5 8v8M17 8v8", "M7 8h4v8H7Z");
export const Camera = icon("M3 9l2-2h3l2-3h4l2 3h3l2 2v9l-2 2H5l-2-2ZM12 10l3 1.7v3.5L12 17l-3-1.8v-3.5Z", "M12 10l3 1.7v3.5L12 17l-3-1.8v-3.5Z");
export const ImageIcon = icon("M3 6l3-3h15v15l-3 3H3ZM3 17l5-5 4 4 3-3 6 5M16 7.5v.1", "M3 17l5-5 4 4 3-3 6 5-3 3H3Z");
export const RotateCcw = icon("M4 4v5h5M4.5 9 9 4.5h6l5 5V15l-5 5H9l-4.5-4.5");
export const ArrowLeft = icon("M20 12H5M11 5l-7 7 7 7", "M11 5l-7 7 7 7Z");
export const ArrowRight = icon("M4 12h15M13 5l7 7-7 7", "M13 5l7 7-7 7Z");
export const ChevronDown = icon("M5 9l7 7 7-7", "M5 9l7 7 7-7Z");
export const Pencil = icon("M4 20l1-5L16 4l4 4L9 19ZM13 7l4 4", "M4 20l1-5L13 7l4 4-8 8Z");
export const LogIn = icon("M10 3h8l3 3v12l-3 3h-8M3 12h11M10 8l4 4-4 4", "M10 8l4 4-4 4Z");
export const LogOut = icon("M14 3H6L3 6v12l3 3h8M9 12h11M17 8l4 4-4 4", "M17 8l4 4-4 4Z");
export const Download = icon("M12 3v11M7 10l5 5 5-5M3 16v2l3 3h12l3-3v-2", "M7 10l5 5 5-5Z");
export const Trash2 = icon("M4 6.5h16M9 6.5V3h6v3.5M6 6.5 7 21h10l1-14.5M10.5 11v5.5M13.5 11v5.5", "M6 6.5 7 21h10l1-14.5Z");
export const ShieldCheck = icon(`${HEXAGON}M8 12l3 3 5-6`, HEXAGON);
export const Check = icon("M4 13l5 5L20 6");
export const X = icon("M5.5 5.5l13 13M18.5 5.5l-13 13");
export const Plus = icon("M12 4v16M4 12h16");
export const Globe = icon(`${HEXAGON}M3.5 12h17M12 2.5 8 8v8l4 5.5L16 16V8Z`, "M12 2.5 8 8v8l4 5.5L16 16V8Z");
export const History = icon(`${HEXAGON}M12 7v5.5l3.5 2`, "M12 2.5 20.5 7.2v7.3L12 12.5Z");
export const House = icon("M3 11l9-8 9 8v7l-3 3H6l-3-3ZM9 21v-6l3-2 3 2v6", "M9 21v-6l3-2 3 2v6Z");
export const UserRound = icon("M12 3l4 2.3v4.4L12 12 8 9.7V5.3ZM4 21v-2.5l4-3.5h8l4 3.5V21Z", "M4 21v-2.5l4-3.5h8l4 3.5V21Z");
export const Mic = icon("M12 3l3 2v6.5l-3 2-3-2V5ZM5.5 11v2.5l4 3.5h5l4-3.5V11M12 17v4", "M12 3l3 2v6.5l-3 2-3-2V5Z");
export const Send = icon("M3 4l18 8-18 8 3.5-8ZM6.5 12H13", "M3 4l18 8H6.5Z");
export const Square = icon("M8 5h8l3 3v8l-3 3H8l-3-3V8Z", "M8 5h8l3 3v8l-3 3H8l-3-3V8Z");
export const Volume2 = icon("M3 9.5h4L12 5v14l-5-4.5H3ZM15.5 9l2 3-2 3M18.5 6l3 6-3 6", "M3 9.5h4L12 5v14l-5-4.5H3Z");
export const AlertTriangle = icon("M12 3l10 17-1 1H3l-1-1ZM12 10v4.5M12 17.7v.1", "M12 3l10 17-1 1H3l-1-1Z");
export const CircleAlert = icon(`${HEXAGON}M12 7.5v5M12 16v.1`, HEXAGON);
/** A doctor's cross in the logo's hexagon */
export const Stethoscope = icon(`${HEXAGON}M12 8v8M8 12h8`, HEXAGON);
export const Building = icon("M4 21V8l7-5v18M11 9l9 3v9H3M7 9v.1M7 13v.1M7 17v.1M15.5 15v.1M15.5 18v.1", "M11 9l9 3v9h-9Z");
export const Phone = icon("M4 4h4l2 5-2.5 2 5.5 5.5 2-2.5 5 2v4l-1 1C11 21 3 13 3 5Z", "M4 4h4l2 5-2.5 2L4 9Z");
export const Radio = icon("M7 7l-3 5 3 5M17 7l3 5-3 5M12 11l1.5 1-1.5 1.2L10.5 12Z");

export const Star = (props: React.SVGProps<SVGSVGElement>) => (
  <Icon {...props}>
    <path d="M12 2.5c.8 5.5 3.5 8.5 9.5 9.5-6 1-8.7 4-9.5 9.5-.8-5.5-3.5-8.5-9.5-9.5 6-1 8.7-4 9.5-9.5Z" />
  </Icon>
);

/** The logo's hexagon with a gap; add animate-spin */
export const Loader2 = (props: React.SVGProps<SVGSVGElement>) => (
  <Icon {...props}>
    <path d={HEXAGON} strokeOpacity=".25" />
    <path d="M12 2.5 20.5 7.2v9.6" />
  </Icon>
);

export const Scale = icon("M12 3v17M7 20h10M4 7h16M4 7l-2.5 7h5ZM20 7l-2.5 7h5Z", "M4 7l-2.5 7h5ZM20 7l-2.5 7h5Z");
export const Flask = icon("M9 3h6M10 3v6L4 19l2 2h12l2-2-6-10V3M7 14.5h10", "M7 14.5h10L20 19l-2 2H6l-2-2Z");
export const Share = icon("M12 15V3M7.5 7 12 3l4.5 4M5 11v8l2 2h10l2-2v-8", "M5 14h14v5l-2 2H7l-2-2Z");
export const Search = icon("M10.5 3 16.5 6.4v7L10.5 17l-6-3.6v-7ZM15.5 15.5 21 21", "M10.5 3 16.5 6.4v7L10.5 17l-6-3.6v-7Z");
export const Bookmark = icon("M6 3h12v18l-6-4.5L6 21Z", "M6 3h12v18l-6-4.5L6 21Z");
export const BookmarkOn = (props: React.SVGProps<SVGSVGElement>) => (
  <Icon {...props}>
    <path d="M6 3h12v18l-6-4.5L6 21Z" fill="currentColor" />
  </Icon>
);
/** Food in a bowl */
export const Bowl = icon("M3 11h18l-2 6-4 4H9l-4-4ZM9 7V4M14 7V3", "M3 11h18l-2 6-4 4H9l-4-4Z");
export const Calendar = icon("M4 6h16v14H4ZM4 10h16M8 3v5M16 3v5", "M4 6h16v4H4Z");
export const Printer = icon("M7 9V3h10v6M7 17H4v-8h16v8h-3M7 14h10v7H7Z", "M7 14h10v7H7Z");
