import { useRef, type PointerEvent } from "react";
import floatingLearnerImg from "../../../assets/Floating Learner with Bright Idea.png";
import type { HealthResponse } from "../../../types/api";

interface CartoonStageHeroProps {
  health: HealthResponse | null;
}

/**
 * Interactive multi-layer animated stage for the Hero 3D cartoon (`1536x1024`, 3:2 aspect).
 * Orbital light rings, lightbulb burst rays, tablet tap ripples, pointer parallax,
 * and live service readiness card.
 */
export function CartoonStageHero({ health }: CartoonStageHeroProps) {
  const stageRef = useRef<HTMLDivElement>(null);

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const node = stageRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    node.style.setProperty("--px", nx.toFixed(3));
    node.style.setProperty("--py", ny.toFixed(3));
  }

  function handlePointerLeave() {
    const node = stageRef.current;
    if (!node) return;
    node.style.setProperty("--px", "0");
    node.style.setProperty("--py", "0");
  }

  const isHealthy = health?.status === "ok" && health?.database === "connected";
  const statusLabel = health
    ? isHealthy
      ? "Platform Online & Ready"
      : "Service Needs Attention"
    : "Checking Availability...";

  return (
    <div
      ref={stageRef}
      className="hero-cartoon"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="hero-cartoon__aura" aria-hidden="true" />

      <svg
        className="hero-cartoon__orbits"
        viewBox="0 0 600 400"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="yintrenSapphireOrbit" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#fbbf24" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.6" />
          </linearGradient>
        </defs>

        <g className="orbit-group orbit-group--one">
          <ellipse
            cx="306"
            cy="214"
            rx="242"
            ry="94"
            transform="rotate(-17 306 214)"
            stroke="url(#yintrenSapphireOrbit)"
            strokeWidth="2.2"
            strokeDasharray="7 9"
          />
          <circle cx="536" cy="144" r="6" fill="#fbbf24" className="orbit-node" />
          <circle cx="84" cy="285" r="5.5" fill="#38bdf8" className="orbit-node" />
        </g>

        <g className="orbit-group orbit-group--two">
          <ellipse
            cx="306"
            cy="208"
            rx="208"
            ry="124"
            transform="rotate(24 306 208)"
            stroke="#93c5fd"
            strokeOpacity="0.34"
            strokeWidth="1.6"
            strokeDasharray="3 8"
          />
          <circle cx="484" cy="296" r="5.5" fill="#34d399" className="orbit-node" />
        </g>
      </svg>

      <div className="hero-cartoon__sparkles" aria-hidden="true">
        <span className="spark spark--1" />
        <span className="spark spark--2" />
        <span className="spark spark--3" />
        <span className="spark spark--4" />
        <span className="spark spark--ring" />
      </div>

      <div className="hero-cartoon__shadow" aria-hidden="true" />

      <div className="hero-cartoon__body">
        <img
          src={floatingLearnerImg}
          alt="3D illustration of a student exploring internship opportunities on a tablet with a glowing idea lightbulb"
          className="hero-cartoon__img"
        />

        <div className="bulb-fx" aria-hidden="true">
          <span className="bulb-fx__glow" />
          <span className="bulb-fx__ring bulb-fx__ring--a" />
          <span className="bulb-fx__ring bulb-fx__ring--b" />
          <svg className="bulb-fx__sunburst" viewBox="0 0 120 120" fill="none">
            <circle
              cx="60"
              cy="60"
              r="46"
              stroke="#fbbf24"
              strokeWidth="2.5"
              strokeDasharray="4 14"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <div className="tablet-fx" aria-hidden="true">
          <span className="tablet-fx__ripple tablet-fx__ripple--1" />
          <span className="tablet-fx__ripple tablet-fx__ripple--2" />
        </div>
      </div>

      <div className="hero-float-chip hero-float-chip--top" aria-hidden="true">
        <span className="hero-float-chip__dot hero-float-chip__dot--amber" />
        <div>
          <strong>Invite-Only Onboarding</strong>
          <span>Students, Faculty &amp; Mentors</span>
        </div>
      </div>

      <div className="hero-stats-card" aria-hidden="true">
        <div className="hero-stats-card__top">
          <span className={`hero-health-dot ${isHealthy ? "is-ok" : "is-warn"}`} />
          <span className="hero-stats-card__title">{statusLabel}</span>
        </div>
        <div className="hero-stats-card__bars">
          <div className="hero-stats-card__item">
            <div className="bar bar--emerald">
              <span className="bar__knob" />
            </div>
            <span>Students</span>
          </div>
          <div className="hero-stats-card__item">
            <div className="bar bar--blue">
              <span className="bar__knob" />
            </div>
            <span>Universities</span>
          </div>
          <div className="hero-stats-card__item">
            <div className="bar bar--amber">
              <span className="bar__knob" />
            </div>
            <span>Employers</span>
          </div>
        </div>
      </div>
    </div>
  );
}
