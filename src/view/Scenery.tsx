import { memo } from 'react';

function forest(
  x: number,
  y: number,
  count: number,
  slope: number,
  color: string,
  scale: number,
) {
  return (
    <g fill={color}>
      {Array.from({ length: count }, (_, i) => {
        const height = scale * (0.45 + (0.55 * (Math.sin(i * 78.47 + 3) + 1)) / 2);
        return (
          <use
            key={i}
            href="#fir"
            transform={`translate(${x + 8 * i} ${y + slope * i + Math.sin(i * 0.58) * 4}) scale(${height})`}
          />
        );
      })}
    </g>
  );
}
export const Scenery = memo(function Scenery() {
  return (
    <svg
      className="scenery"
      viewBox="0 0 1000 276"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0.22" y2="1">
          <stop stopColor="#b3dfda" />
          <stop offset=".54" stopColor="#dbefc0" />
          <stop offset="1" stopColor="#80c59b" />
        </linearGradient>
        <linearGradient id="haze">
          <stop stopColor="#e6f8ea" />
          <stop offset=".4" stopColor="#e6f8ea" stopOpacity=".89" />
          <stop offset=".78" stopColor="#e6f8ea" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="peaks" x2=".12" y2="1">
          <stop stopColor="#71bb9a" />
          <stop offset="1" stopColor="#cae58d" />
        </linearGradient>
        <path
          id="fir"
          d="M0 0v-8l-14 2 7-10-5 1 8-14-5 2 7-14-4 1L0-60l7 21-4-2 6 15-5-3 9 15-6-2 8 11-14-3v8Z"
        />
      </defs>
      <path fill="url(#sky)" d="M0 0H1000V276H0z" />
      <g fill="#f7ffdf" opacity=".75">
        <path d="M426 76q8-8 36-9 13-15 37-9 21-32 63-7 18-5 36 13 40 1 55 12Z" />
        <path d="M921 40q9-9 27-7 18-19 33-8 7-13 22-12v27Z" />
        <path d="M582 103q22-6 39-5 12-11 30-9 21-23 47-4 16 0 24 11l44 7Z" />
      </g>
      <circle cx="710" cy="107" r="82" fill="#fff2a4" opacity=".45" />
      <circle cx="710" cy="107" r="63" fill="#fffcd3" />
      <path
        fill="url(#peaks)"
        d="M0 173 352 109 418 150 512 94 546 122 558 120 609 149 666 112 695 128 732 97 784 142 817 130 879 163 987 82 1000 102V276H0Z"
      />
      <path fill="#c1e59a" d="m732 97-14 32-14 4-26 24 22-33zM512 94l-73 60 29-10 24-24Z" />
      <path
        fill="#48a481"
        d="M0 194 365 153 459 175 584 129 647 167 696 151 746 168 870 113 903 124 1000 75V276H0Z"
      />
      <path
        fill="#28846b"
        d="M0 182 397 150 478 185 567 166 646 192 761 156 840 174 941 126 1000 134V276H0Z"
      />
      <path fill="url(#haze)" d="M0 0H1000V276H0z" />
      <g stroke="#315c58" strokeWidth="2" strokeLinecap="round" fill="none">
        <path d="M548 82q6-1 10 4 3-6 10-7m-39 20q4-1 8 3 2-5 7-5m46-30q4-1 7 3 2-4 6-4" />
      </g>
      <g stroke="#20313a" fill="none" strokeWidth="3.2" strokeLinejoin="round">
        <path d="M795 191 824 62l30 129M806 139h36l-42 30h49l-43-30 30-27h-23l28 27m-27-27 16-22h-12l16 22M824 63V42" />
        <path d="M811 83h26m-25-5h24" strokeWidth="4" />
        <path d="m818 81-63 110m75-110 61 107" strokeWidth="1.1" />
        <circle cx="824" cy="43" r="4" fill="#00bd61" />
        <path
          d="M813 33q-9 10 0 20m22-20q9 10 0 20m-30-28q-16 18 0 36m38-36q16 18 0 36m-46-44q-23 26 0 52m54-52q23 26 0 52"
          strokeLinecap="round"
          strokeWidth="2.5"
        />
      </g>
      <path
        fill="#176252"
        d="M0 164Q115 185 220 223T540 217Q643 184 716 196L804 166 872 169 1000 127V276H0Z"
      />
      {forest(904, 169, 16, -2.3, '#176252', 0.7)}
      {forest(675, 211, 16, -2.2, '#176252', 0.43)}
      <path
        fill="#153f3e"
        d="M0 202 160 238 305 237 438 255 500 276 690 209 784 199 823 186 871 192 1000 155V276H0Z"
      />
      {forest(0, 211, 25, 1.5, '#153f3e', 0.82)}
      {forest(704, 222, 40, -1.75, '#153f3e', 0.81)}
      {forest(904, 222, 15, -2.3, '#142e36', 1.72)}
      <path fill="#142e36" d="M0 213 80 232 233 276H0ZM703 276 854 222 1000 184V276Z" />
      {forest(0, 252, 13, 1.2, '#142e36', 1.25)}
    </svg>
  );
});
