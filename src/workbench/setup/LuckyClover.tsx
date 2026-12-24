const leaf =
  "M12 11.4C8.6 9.6 6.6 6.9 8.2 4.8C9.4 3.2 11.3 3.6 12 5.2C12.7 3.6 14.6 3.2 15.8 4.8C17.4 6.9 15.4 9.6 12 11.4Z";

/** A clover with four leaves that fills up, one for each level. */
export function LuckyClover({ leaves }: { leaves: number }) {
  return (
    <svg className="lucky-clover" viewBox="2 2 20 20" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          className={i < leaves ? "grown" : ""}
          d={leaf}
          transform={`rotate(${45 + i * 90} 12 12)`}
        />
      ))}
    </svg>
  );
}
