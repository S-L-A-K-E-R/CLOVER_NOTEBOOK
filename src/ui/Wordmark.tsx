import "./wordmark.css";

// The two-line title of the brand kit (02-Wordmarks/Clover-Notebook). It is
// drawn inline so that its colors can follow the theme.

const letterC =
  "M220 0H690L800 110V222H338L230 330V670L338 778H800V890L690 1000H220L0 780V220Z";
const heart =
  "M0 -20L-108 -128C-149 -169 -119 -240 -64 -240C-36 -240 -15 -226 0 -204C15 -226 36 -240 64 -240C119 -240 149 -169 108 -128Z";
// Each letter is its horizontal position and its outline.
type Letter = [number, string];
const lover: Letter[] = [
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
const notebook: Letter[] = [
  [0, "M0 100V0H18L65 67V0H84V100H66L19 33V100Z"],
  [
    180,
    "M50 -1.5C80 -1.5 100 19 100 50S80 101.5 50 101.5S0 81 0 50S20 -1.5 50 -1.5ZM50 16C31 16 19 29 19 50S31 84 50 84S81 71 81 50S69 16 50 16Z",
  ],
  [376, "M0 0H84V17H51.5V100H32.5V17H0Z"],
  [556, "M0 0H72V17H19V41H66V58H19V83H72V100H0Z"],
  [
    724,
    "M0 0H43C64 0 76 9 76 26C76 36 70 44 61 48C73 51 80 59 80 72C80 90 66 100 45 100H0ZM19 16V41.5H42C52 41.5 57 37 57 29C57 20 52 16 42 16ZM19 57V84H45C55 84 61 79 61 70C61 62 55 57 45 57Z",
  ],
  [
    900,
    "M50 -1.5C80 -1.5 100 19 100 50S80 101.5 50 101.5S0 81 0 50S20 -1.5 50 -1.5ZM50 16C31 16 19 29 19 50S31 84 50 84S81 71 81 50S69 16 50 16Z",
  ],
  [
    1096,
    "M50 -1.5C80 -1.5 100 19 100 50S80 101.5 50 101.5S0 81 0 50S20 -1.5 50 -1.5ZM50 16C31 16 19 29 19 50S31 84 50 84S81 71 81 50S69 16 50 16Z",
  ],
  [1292, "M0 0H19V45L62 0H86L45 44L89 100H65L32 57L19 70V100H0Z"],
];

const Letters = ({ letters }: { letters: Letter[] }) =>
  letters.map(([x, outline]) => (
    <path
      key={x}
      transform={`translate(${x})`}
      fillRule="evenodd"
      d={outline}
    />
  ));

export function Wordmark() {
  return (
    <svg
      className="wordmark"
      viewBox="0 0 592 156"
      role="img"
      aria-label="CLOVER NOTEBOOK"
    >
      <g transform="translate(3 3) scale(0.15)">
        <path d={letterC} />
        <g className="wordmark-hearts" transform="translate(520 500)">
          {[0, 90, 180, 270].map((angle) => (
            <path key={angle} transform={`rotate(${angle})`} d={heart} />
          ))}
        </g>
      </g>
      <g transform="translate(134)">
        <Letters letters={lover} />
      </g>
      <g
        className="wordmark-second"
        transform="translate(136 120) scale(0.3244 0.29)"
      >
        <Letters letters={notebook} />
      </g>
    </svg>
  );
}
