/**
 * Shimul, the chat assistant's face: an original illustration (not a staff
 * photo) of a guest host greeting with folded hands, a red shimul flower in
 * her hair. Named after the silk-cotton tree that flowers across Purulia each
 * spring. Designed on the "Chamtaburu booking avatar" canvas.
 *
 * Decorative by default (the text next to it names Shimul); pass `label` when
 * the picture stands alone. `eyes="smile"` is for the big welcome picture only:
 * closed smiling eyes look asleep at small sizes.
 */
export function ShimulAvatar({
  size,
  eyes = 'open',
  label,
  className = '',
}: {
  size: number;
  eyes?: 'open' | 'smile';
  label?: string;
  className?: string;
}) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={`shrink-0 rounded-full ${className}`}
      {...a11y}
    >
      <clipPath id="shimul-clip">
        <circle cx="60" cy="60" r="60" />
      </clipPath>
      <g clipPath="url(#shimul-clip)">
        <circle cx="60" cy="60" r="60" fill="#E3ECDF" />
        <path
          d="M0 80C16 70 30 70 42 75C56 66 72 62 88 70C100 66 110 68 120 73V120H0Z"
          fill="#CFDDC9"
        />
        {/* hair behind, neck, saree */}
        <path
          d="M36 48C35 28 46 19 60 19C74 19 85 28 84 48L86 72C81 77 74 76 71 70H49C46 76 39 77 34 72Z"
          fill="#2B2118"
        />
        <rect x="53" y="62" width="14" height="21" rx="5" fill="#B57549" />
        <path d="M14 120C16 94 34 81 60 81C86 81 104 94 106 120Z" fill="#3E5C45" />
        <path d="M51 81Q60 90 69 81Z" fill="#B57549" />
        <path
          d="M41 84C44 90 47 95 49 100"
          stroke="#E9D9B0"
          strokeWidth="2.6"
          fill="none"
          strokeLinecap="round"
        />
        {/* ears, earrings, face, hair in front */}
        <circle cx="40.5" cy="51" r="4" fill="#B97A4C" />
        <circle cx="79.5" cy="51" r="4" fill="#B97A4C" />
        <circle cx="40.5" cy="58" r="2.2" fill="#E2B13C" />
        <circle cx="79.5" cy="58" r="2.2" fill="#E2B13C" />
        <ellipse cx="60" cy="48" rx="19.5" ry="22" fill="#C98B5B" />
        <path
          d="M39.5 48C38 34 46 24.5 58 24.5C71 24.5 82 32 80.5 48C77 39 70 33.5 61 33C57 36 50 39 44 40.5C42 42 40.5 45 39.5 48Z"
          fill="#2B2118"
        />
        <g stroke="#2B2118" strokeWidth="1.5" fill="none" strokeLinecap="round">
          <path d="M48 43.5q4-2.2 8-.4" />
          <path d="M64 43.1q4-1.8 8 .4" />
        </g>
        {eyes === 'smile' ? (
          <g stroke="#2B2118" strokeWidth="2.4" fill="none" strokeLinecap="round">
            <path d="M48.5 50q3.5-3.5 7 0" />
            <path d="M64.5 50q3.5-3.5 7 0" />
          </g>
        ) : (
          <g>
            <ellipse cx="52" cy="49.5" rx="2.5" ry="3.1" fill="#2B2118" />
            <ellipse cx="68" cy="49.5" rx="2.5" ry="3.1" fill="#2B2118" />
            <circle cx="52.9" cy="48.4" r=".9" fill="#FFF" />
            <circle cx="68.9" cy="48.4" r=".9" fill="#FFF" />
          </g>
        )}
        <circle cx="46.5" cy="57" r="3.4" fill="#E08A6A" opacity=".45" />
        <circle cx="73.5" cy="57" r="3.4" fill="#E08A6A" opacity=".45" />
        <path
          d="M60 52q-1.6 3.2.6 4.2"
          stroke="#A86A42"
          strokeWidth="1.3"
          fill="none"
          strokeLinecap="round"
        />
        <path d="M53.5 59Q60 66.5 66.5 59Q60 61 53.5 59Z" fill="#8A3E26" />
        {/* the shimul flower */}
        <g transform="translate(77 30)">
          {[0, 72, 144, 216, 288].map((r, i) => (
            <ellipse
              key={r}
              cy="-4.6"
              rx="3.6"
              ry="5.6"
              fill={i % 2 ? '#DB4B36' : '#C8372D'}
              transform={`rotate(${r})`}
            />
          ))}
          <circle r="2.4" fill="#F2C14E" />
        </g>
        {/* folded hands (namaste), sleeves and bangles */}
        <path d="M60 82C54 87 52.5 96 53.5 106L60 107Z" fill="#C98B5B" />
        <path d="M60 82C66 87 67.5 96 66.5 106L60 107Z" fill="#BB7C4E" />
        <path d="M60 84V106" stroke="#A0653D" strokeWidth="1.2" />
        <path d="M16 112C28 104 40 100 53 99L55 108C44 110 34 114 26 120H14Z" fill="#557A5E" />
        <path d="M104 112C92 104 80 100 67 99L65 108C76 110 86 114 94 120H106Z" fill="#557A5E" />
        <g stroke="#E2B13C" strokeWidth="2.2" strokeLinecap="round">
          <path d="M53 99L55 108" />
          <path d="M67 99L65 108" />
        </g>
      </g>
    </svg>
  );
}
