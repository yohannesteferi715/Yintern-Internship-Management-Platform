import megaphoneImg from "../../../assets/3D Cartoon Megaphone Announcement.png";

/**
 * Interactive multi-layer animated stage for the Showcase Megaphone 3D cartoon (`1536x1024`, 3:2 aspect).
 * Acoustic pulse waves radiate from the megaphone sparks while milestone pills float around the skyline.
 */
export function CartoonStageMegaphone() {
  return (
    <div className="megaphone-stage">
      <div className="megaphone-stage__blob" aria-hidden="true" />

      <svg className="megaphone-stage__trails" viewBox="0 0 600 400" fill="none" aria-hidden="true">
        <path
          className="trail-arc trail-arc--1"
          d="M52 290 C 90 120, 260 44, 428 74"
          stroke="#93c5fd"
          strokeOpacity="0.4"
          strokeWidth="2.5"
          strokeDasharray="6 8"
          strokeLinecap="round"
        />
        <path
          className="trail-arc trail-arc--2"
          d="M95 335 C 210 385, 455 345, 535 230"
          stroke="#fbbf24"
          strokeOpacity="0.34"
          strokeWidth="2"
          strokeDasharray="4 10"
          strokeLinecap="round"
        />
      </svg>

      <div className="megaphone-stage__ground-glow" aria-hidden="true" />

      <div className="megaphone-stage__body">
        <img
          src={megaphoneImg}
          alt="3D illustration of a student walking across a skyline announcing internship portals with a megaphone"
          className="megaphone-stage__img"
        />

        <div className="megaphone-waves" aria-hidden="true">
          <svg className="megaphone-waves__svg" viewBox="0 0 180 180" fill="none">
            <path
              className="wave-arc wave-arc--1"
              d="M55 48 C 82 65, 82 115, 55 132"
              stroke="#fbbf24"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              className="wave-arc wave-arc--2"
              d="M84 32 C 122 58, 122 122, 84 148"
              stroke="#38bdf8"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              className="wave-arc wave-arc--3"
              d="M112 18 C 160 52, 160 128, 112 162"
              stroke="#93c5fd"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </svg>
          <span className="wave-dot wave-dot--1" />
          <span className="wave-dot wave-dot--2" />
          <span className="wave-dot wave-dot--3" />
        </div>
      </div>

      <div className="megaphone-doc-pill megaphone-doc-pill--left" aria-hidden="true">
        <span className="megaphone-doc-pill__badge">01</span>
        <span>Invite Verified</span>
      </div>

      <div className="megaphone-doc-pill megaphone-doc-pill--top" aria-hidden="true">
        <span className="megaphone-doc-pill__pulse" />
        <span>Portal Access Ready</span>
      </div>

      <div className="megaphone-summary-card" aria-hidden="true">
        <div className="megaphone-summary-card__title">Connected Internship Ecosystem</div>
        <div className="megaphone-summary-card__sub">Students • Advisors • Mentors</div>
        <div className="megaphone-summary-card__progress">
          <span className="megaphone-summary-card__fill" />
        </div>
        <div className="megaphone-summary-card__roles">
          <span className="role-avatar role-avatar--1">S</span>
          <span className="role-avatar role-avatar--2">U</span>
          <span className="role-avatar role-avatar--3">E</span>
          <span className="role-avatar role-avatar--4">A</span>
        </div>
      </div>
    </div>
  );
}
