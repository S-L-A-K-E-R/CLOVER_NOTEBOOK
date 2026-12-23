import "./brand.css";

// The logos of the brand kit, drawn inline so that they follow the theme and
// stay sharp at every size. Icons for the browser and for installing the app
// are files in public/icons/.

const letterC =
  "M220 0H690L800 110V222H338L230 330V670L338 778H800V890L690 1000H220L0 780V220Z";
const heart =
  "M0 -20L-108 -128C-149 -169 -119 -240 -64 -240C-36 -240 -15 -226 0 -204C15 -226 36 -240 64 -240C119 -240 149 -169 108 -128Z";
// Up to about 40 pixels the hearts sit further apart, or they would merge.
const smallHeart =
  "M0 -31L-104 -135C-147 -178 -116 -241 -63 -241C-36 -241 -16 -225 0 -205C16 -225 36 -241 63 -241C116 -241 147 -178 104 -135Z";

// Each letter is its horizontal position and its outline.
type Letter = [number, string];
// The angular letters after the C of the title.
const angular: Letter[] = [
  [0, "M0 0H26V76H73V100H0Z"],
  [
    80,
    "M22 0H69L91 22V78L69 100H22L0 78V22ZM32 23L26 29V71L32 77H59L65 71V29L59 23Z",
  ],
  [173, "M0 0H28L50 64L72 0H100L62 100H38Z"],
  [276, "M0 0H76V22H26V39H68V60H26V78H76V100H0Z"],
  [
    363,
    "M0 0H65L84 19V48L66 66L89 100H58L38 68H26V100H0ZM26 22V46H52L58 40V28L52 22Z",
  ],
];
// The letters beside the icon in the top bar.
const clover: Letter[] = [
  [
    0,
    "M50 -1.5C71 -1.5 89 10 94 32L75 36C71 23 62 16 50 16C31 16 19 29 19 50S31 84 50 84C64 84 72 77 76 64L94 69C88 90 72 101.5 50 101.5C20 101.5 0 81 0 50S20 -1.5 50 -1.5Z",
  ],
  [108, "M0 0H19V83H68V100H0Z"],
  [
    190,
    "M50 -1.5C80 -1.5 100 19 100 50S80 101.5 50 101.5S0 81 0 50S20 -1.5 50 -1.5ZM50 16C31 16 19 29 19 50S31 84 50 84S81 71 81 50S69 16 50 16Z",
  ],
  [304, "M0 0H21L48 76L75 0H96L59 100H37Z"],
  [414, "M0 0H72V17H19V41H66V58H19V83H72V100H0Z"],
  [
    500,
    "M0 0H43C65 0 79 11 79 32C79 47 71 58 57 62L83 100H60L37 65H19V100H0ZM19 16V49H42C54 49 60 43 60 32C60 21 54 16 42 16Z",
  ],
];
const notebook = [
  "M0 100V0H18L65 67V0H84V100H66L19 33V100Z",
  "M50 -1.5C80 -1.5 100 19 100 50S80 101.5 50 101.5S0 81 0 50S20 -1.5 50 -1.5ZM50 16C31 16 19 29 19 50S31 84 50 84S81 71 81 50S69 16 50 16Z",
  "M0 0H84V17H51.5V100H32.5V17H0Z",
  "M0 0H72V17H19V41H66V58H19V83H72V100H0Z",
  "M0 0H43C64 0 76 9 76 26C76 36 70 44 61 48C73 51 80 59 80 72C80 90 66 100 45 100H0ZM19 16V41.5H42C52 41.5 57 37 57 29C57 20 52 16 42 16ZM19 57V84H45C55 84 61 79 61 70C61 62 55 57 45 57Z",
  "M50 -1.5C80 -1.5 100 19 100 50S80 101.5 50 101.5S0 81 0 50S20 -1.5 50 -1.5ZM50 16C31 16 19 29 19 50S31 84 50 84S81 71 81 50S69 16 50 16Z",
  "M50 -1.5C80 -1.5 100 19 100 50S80 101.5 50 101.5S0 81 0 50S20 -1.5 50 -1.5ZM50 16C31 16 19 29 19 50S31 84 50 84S81 71 81 50S69 16 50 16Z",
  "M0 0H19V45L62 0H86L45 44L89 100H65L32 57L19 70V100H0Z",
];
const spread = (positions: number[]) =>
  notebook.map((outline, i): Letter => [positions[i], outline]);
// NOTEBOOK is widely spaced under the title and compact in the top bar.
const wideNotebook = spread([0, 180, 376, 556, 724, 900, 1096, 1292]);
const compactNotebook = spread([0, 102, 220, 322, 412, 510, 628, 746]);

const Letters = ({ letters }: { letters: Letter[] }) =>
  letters.map(([x, outline]) => (
    <path
      key={x}
      transform={`translate(${x})`}
      fillRule="evenodd"
      d={outline}
    />
  ));

const Symbol = ({ small = false }) => (
  <>
    <path d={letterC} />
    <g className="brand-hearts" transform="translate(520 500)">
      {[0, 90, 180, 270].map((angle) => (
        <path
          key={angle}
          transform={`rotate(${angle})`}
          d={small ? smallHeart : heart}
        />
      ))}
    </g>
  </>
);

// The C of the logo alone, in the text color. It marks a C file.
export function LetterMark() {
  return (
    <svg className="letter-mark" viewBox="0 0 800 1000" aria-hidden="true">
      <path d={letterC} />
    </svg>
  );
}

// The C with four hearts. It is decoration: a name must stand beside it.
export function BrandMark({ small = false }: { small?: boolean }) {
  return (
    <svg className="brand-mark" viewBox="0 0 800 1000" aria-hidden="true">
      <Symbol small={small} />
    </svg>
  );
}

// The title on two lines, for the start page and credits.
export function BrandTitle() {
  return (
    <svg
      className="brand-title"
      viewBox="0 0 592 156"
      role="img"
      aria-label="CLOVER NOTEBOOK"
    >
      <g transform="translate(3 3) scale(0.15)">
        <Symbol />
      </g>
      <g transform="translate(134)">
        <Letters letters={angular} />
      </g>
      <g
        className="brand-second"
        transform="translate(136 120) scale(0.3244 0.29)"
      >
        <Letters letters={wideNotebook} />
      </g>
    </svg>
  );
}

// The icon and name on one line, for the top bar. Its parts are separate so that
// small windows can leave some out. NOTEBOOK slides in from behind CLOVER while
// a notebook is open, and back when another file takes its place.
export function BrandSignature({ notebook }: { notebook: boolean }) {
  return (
    <div
      className="brand"
      role="img"
      aria-label={notebook ? "CLOVER NOTEBOOK" : "CLOVER"}
      data-notebook={notebook || undefined}
    >
      <BrandMark small />
      <svg className="brand-name" viewBox="-2 -4 587 108">
        <Letters letters={clover} />
      </svg>
      <span className="brand-extension">
        <svg className="brand-second" viewBox="0 -2 835 104">
          <Letters letters={compactNotebook} />
        </svg>
      </span>
    </div>
  );
}
